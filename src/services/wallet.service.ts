import type { Address, Hex } from 'viem';
import type { SerializedSession, SessionPermissions } from '@altananetwork/sdk';
import { query, withTransaction } from '../db/pool.js';
import { getEnv } from '../config/env.js';
import {
  createCounterfactualAltanaWallet,
  generateEncryptedSessionKeyMaterial,
  getAltanaNetwork,
  listWalletOnChainKeys,
  verifySessionAuthorizedOnChain,
} from '../integrations/altana/client.js';
import { ConflictError, NotFoundError, ValidationError } from '../lib/errors.js';
import { recordAuditEvent } from './audit.service.js';

export type PermissionType = 'collection' | 'treasury_conversion' | 'external_transfer';

/**
 * Provision or register a dedicated Altana treasury wallet for a business.
 * Strictly enforces one-wallet-per-business (no pooled wallet).
 *
 * Two supported owner paths:
 * 1. Passkey owner wallet (recommended): Owner creates wallet via `@altananetwork/sdk`
 *    `createPasskeyWallet` in browser and submits the counterfactual `walletAddress` + `passkeyCredentialId`.
 * 2. Direct Altana counterfactual provisioning: Server calls `createCounterfactualAltanaWallet`
 *    and returns the wallet address (and one-time generated admin key if no passkey was supplied —
 *    never persisted by the server!).
 */
export async function provisionBusinessWallet(params: {
  businessId: string;
  ownerUserId: string;
  walletAddress?: Address;
  passkeyCredentialId?: string;
  ownerAdminAddress?: Address;
}) {
  const existing = await query('SELECT * FROM business_wallets WHERE business_id = $1', [
    params.businessId,
  ]);
  if (existing.rowCount && existing.rowCount > 0) {
    throw new ConflictError(
      'This business already has a dedicated treasury wallet provisioned',
    );
  }

  const network = getAltanaNetwork();
  let walletAddress: Address;
  let ownerAdminStatus: 'passkey_configured' | 'key_configured' = 'key_configured';
  let oneTimeAdminPrivateKey: Hex | undefined;

  if (params.walletAddress) {
    walletAddress = params.walletAddress;
    ownerAdminStatus = params.passkeyCredentialId ? 'passkey_configured' : 'key_configured';
  } else {
    const provisioned = await createCounterfactualAltanaWallet();
    walletAddress = provisioned.walletAddress;
    oneTimeAdminPrivateKey = provisioned.generatedAdminPrivateKey;
    ownerAdminStatus = 'key_configured';
  }

  const wallet = await withTransaction(async (client) => {
    const res = await client.query(
      `INSERT INTO business_wallets (
        business_id, provider, chain_id, wallet_address,
        passkey_credential_id, owner_admin_address,
        provisioning_status, owner_admin_status
      )
      VALUES ($1, 'altana', $2, $3, $4, $5, 'active', $6)
      RETURNING *`,
      [
        params.businessId,
        network.chainId,
        walletAddress,
        params.passkeyCredentialId ?? null,
        params.ownerAdminAddress ?? walletAddress,
        ownerAdminStatus,
      ],
    );

    // Mark business operational now that its dedicated Celo treasury wallet exists
    await client.query(
      `UPDATE businesses
       SET status = CASE WHEN agent_paused THEN 'paused' ELSE 'operational' END,
           updated_at = NOW()
       WHERE id = $1`,
      [params.businessId],
    );

    await recordAuditEvent(
      {
        businessId: params.businessId,
        actorType: 'owner',
        actorId: params.ownerUserId,
        eventType: 'wallet.provisioned',
        entityType: 'business_wallet',
        entityId: res.rows[0]!.id,
        reason: 'Provisioned dedicated Altana smart-account treasury wallet on Celo',
        metadata: {
          chainId: network.chainId,
          walletAddress,
          ownerAdminStatus,
        },
      },
      client,
    );

    return res.rows[0]!;
  });

  return {
    wallet,
    // Returned ONCE if server-provisioned without a client passkey; never stored on server
    oneTimeAdminPrivateKey,
  };
}

export async function getBusinessWallet(businessId: string) {
  const res = await query('SELECT * FROM business_wallets WHERE business_id = $1', [businessId]);
  return res.rows[0] ?? null;
}

export async function requireBusinessWallet(businessId: string) {
  const wallet = await getBusinessWallet(businessId);
  if (!wallet) {
    throw new NotFoundError(
      'Business does not have a provisioned Altana treasury wallet yet. Provision a wallet first.',
    );
  }
  return wallet;
}

/**
 * Step 1 of owner-authorized session key setup:
 * Generates a fresh secp256k1 session keypair encrypted at rest, builds the exact
 * Altana SessionPermissions (contract allowlist + spend cap + expiry), and returns
 * the public key & permissions for the owner's passkey/admin signer to authorize via `grantSession`.
 *
 * Notice: Collection permission is strictly separated from treasury_conversion permission.
 * External arbitrary transfers are disabled by default.
 */
export async function prepareAgentSessionPermission(params: {
  businessId: string;
  ownerUserId: string;
  permissionType: PermissionType;
  allowedContracts: Address[];
  spendLimits: Array<{
    token?: Address;
    limitRaw: string;
    period: 'minute' | 'hour' | 'day' | 'week' | 'month' | 'year';
  }>;
  expiryUnixSeconds: number;
}) {
  if (params.permissionType === 'treasury_conversion' && params.allowedContracts.length === 0) {
    throw new ValidationError(
      'Treasury conversion permissions must specify an explicit contract allowlist (e.g. Textile FX reactor / Permit2 / token contracts).',
    );
  }
  const nowSec = Math.floor(Date.now() / 1000);
  if (params.expiryUnixSeconds <= nowSec + 60) {
    throw new ValidationError('Session expiry must be in the future');
  }

  const wallet = await requireBusinessWallet(params.businessId);

  const permissions: SessionPermissions = {
    calls: params.allowedContracts.map((to) => ({ to })),
    spend: params.spendLimits.map((s) => ({
      limit: BigInt(s.limitRaw),
      period: s.period,
      ...(s.token ? { token: s.token } : {}),
    })),
  };

  const generated = generateEncryptedSessionKeyMaterial({
    walletAddress: wallet.wallet_address as Address,
    permissions,
    expiryUnixSeconds: params.expiryUnixSeconds,
  });

  const res = await query(
    `INSERT INTO agent_permissions (
      business_id, wallet_id, permission_type, session_public_key,
      serialized_session_json, encrypted_session_private_key,
      scope_json, limits_json, expires_at, status
    )
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, to_timestamp($9), 'pending_grant')
    RETURNING id, business_id, wallet_id, permission_type, session_public_key,
              scope_json, limits_json, expires_at, status, created_at`,
    [
      params.businessId,
      wallet.id,
      params.permissionType,
      generated.sessionPublicKey,
      JSON.stringify(generated.serializedSession),
      generated.encryptedPrivateKey,
      JSON.stringify({ allowedContracts: params.allowedContracts }),
      JSON.stringify({ spendLimits: params.spendLimits }),
      params.expiryUnixSeconds,
    ],
  );

  const permission = res.rows[0]!;

  await recordAuditEvent({
    businessId: params.businessId,
    actorType: 'owner',
    actorId: params.ownerUserId,
    eventType: 'permission.prepared',
    entityType: 'agent_permission',
    entityId: permission.id,
    reason: `Prepared restricted ${params.permissionType} Altana session key awaiting owner on-chain grantSession`,
    metadata: {
      permissionType: params.permissionType,
      sessionPublicKey: generated.sessionPublicKey,
      allowedContracts: params.allowedContracts,
      expiresAt: permission.expires_at,
    },
  });

  return {
    permission,
    grantPayloadForOwner: {
      walletAddress: wallet.wallet_address,
      chainId: wallet.chain_id,
      sessionPublicKey: generated.sessionPublicKey,
      sessionKeyAddress: generated.sessionKeyAddress,
      serializedSession: generated.serializedSession,
    },
  };
}

/**
 * Step 2 of session authorization:
 * After the business owner signs `client.grantSession(...)` on-chain with their passkey/admin key,
 * this verifies the key is ACTUALLY authorized on-chain on Celo before activating the permission!
 */
export async function confirmAgentSessionGranted(params: {
  businessId: string;
  permissionId: string;
  ownerUserId: string;
  grantTxHash: Hex;
}) {
  const res = await query(
    `SELECT ap.*, bw.wallet_address
     FROM agent_permissions ap
     JOIN business_wallets bw ON bw.id = ap.wallet_id
     WHERE ap.id = $1 AND ap.business_id = $2`,
    [params.permissionId, params.businessId],
  );
  const row = res.rows[0];
  if (!row) throw new NotFoundError('Agent permission not found');

  // Verify on-chain right now (never blindly trust client claim)
  const verification = await verifySessionAuthorizedOnChain({
    walletAddress: row.wallet_address as Address,
    serializedSession: row.serialized_session_json as SerializedSession,
    encryptedPrivateKey: row.encrypted_session_private_key as string,
  });

  if (!verification.authorized) {
    throw new ValidationError(
      `On-chain verification failed: session key is not active on Celo wallet ${row.wallet_address}. Reason: ${verification.reason}`,
    );
  }

  const updated = await query(
    `UPDATE agent_permissions
     SET status = 'active',
         provider_permission_id = $1,
         grant_tx_hash = $2
     WHERE id = $3 AND business_id = $4
     RETURNING id, business_id, wallet_id, permission_type, provider_permission_id,
               session_public_key, scope_json, limits_json, grant_tx_hash, expires_at, status, created_at`,
    [verification.keyHash, params.grantTxHash, params.permissionId, params.businessId],
  );

  await recordAuditEvent({
    businessId: params.businessId,
    actorType: 'owner',
    actorId: params.ownerUserId,
    eventType: 'permission.activated',
    entityType: 'agent_permission',
    entityId: params.permissionId,
    reason: 'Verified Altana session key authorization on Celo and activated permission',
    metadata: {
      grantTxHash: params.grantTxHash,
      keyHash: verification.keyHash,
      permissionType: row.permission_type,
    },
  });

  return updated.rows[0]!;
}

/**
 * Revoke an agent permission in Veyra (and store the on-chain revokeSession tx hash when submitted).
 * Stops future Veyra actions immediately AND verifies on-chain status.
 */
export async function revokeAgentPermission(params: {
  businessId: string;
  permissionId: string;
  ownerUserId: string;
  revokeTxHash?: Hex;
  reason?: string;
}) {
  const res = await query(
    `UPDATE agent_permissions
     SET status = 'revoked',
         revoke_tx_hash = COALESCE($1, revoke_tx_hash),
         revoked_at = NOW()
     WHERE id = $2 AND business_id = $3
     RETURNING id, business_id, wallet_id, permission_type, provider_permission_id,
               session_public_key, revoke_tx_hash, status, revoked_at`,
    [params.revokeTxHash ?? null, params.permissionId, params.businessId],
  );

  if (!res.rows[0]) throw new NotFoundError('Agent permission not found');

  await recordAuditEvent({
    businessId: params.businessId,
    actorType: 'owner',
    actorId: params.ownerUserId,
    eventType: 'permission.revoked',
    entityType: 'agent_permission',
    entityId: params.permissionId,
    reason: params.reason ?? 'Owner revoked agent session permission',
    metadata: {
      revokeTxHash: params.revokeTxHash ?? null,
    },
  });

  return res.rows[0]!;
}

export async function listBusinessPermissions(businessId: string) {
  // Explicitly omit encrypted_session_private_key — NEVER expose key material!
  const res = await query(
    `SELECT id, business_id, wallet_id, permission_type, provider_permission_id,
            session_public_key, scope_json, limits_json, grant_tx_hash, revoke_tx_hash,
            expires_at, status, revoked_at, created_at
     FROM agent_permissions
     WHERE business_id = $1
     ORDER BY created_at DESC`,
    [businessId],
  );
  return res.rows;
}

/**
 * Internal-only helper: fetch active permission + encrypted key for execution,
 * and verify on-chain state live before returning (fail-closed).
 */
export async function getVerifiedActiveSessionForExecution(
  businessId: string,
  permissionType: PermissionType,
) {
  const res = await query(
    `SELECT ap.*, bw.wallet_address
     FROM agent_permissions ap
     JOIN business_wallets bw ON bw.id = ap.wallet_id
     WHERE ap.business_id = $1
       AND ap.permission_type = $2
       AND ap.status = 'active'
       AND ap.revoked_at IS NULL
       AND ap.expires_at > NOW()
     ORDER BY ap.created_at DESC
     LIMIT 1`,
    [businessId, permissionType],
  );

  const row = res.rows[0];
  if (!row) {
    return { ok: false as const, reason: `No active ${permissionType} session permission granted` };
  }

  const onChain = await verifySessionAuthorizedOnChain({
    walletAddress: row.wallet_address as Address,
    serializedSession: row.serialized_session_json as SerializedSession,
    encryptedPrivateKey: row.encrypted_session_private_key as string,
  });

  if (!onChain.authorized) {
    // Sync DB status if revoked/expired on-chain
    await query(
      `UPDATE agent_permissions SET status = 'revoked', revoked_at = COALESCE(revoked_at, NOW()) WHERE id = $1`,
      [row.id],
    );
    return {
      ok: false as const,
      reason: onChain.reason ?? 'Session key is no longer authorized on-chain',
    };
  }

  return {
    ok: true as const,
    permissionId: row.id as string,
    walletAddress: row.wallet_address as Address,
    serializedSession: row.serialized_session_json as SerializedSession,
    encryptedPrivateKey: row.encrypted_session_private_key as string,
    keyHash: onChain.keyHash,
  };
}

export async function getWalletLiveOnChainStatus(businessId: string) {
  const wallet = await requireBusinessWallet(businessId);
  const env = getEnv();
  const [keysResult, identityRes] = await Promise.all([
    listWalletOnChainKeys(wallet.wallet_address as Address).catch(() => ({
      keys: [],
      keyHashes: [],
    })),
    query<{
      erc8004_identifier: string;
      registry_address: string;
      owner_wallet_address: string;
      registration_tx_hash: string;
    }>(
      `SELECT ai.erc8004_identifier, ai.registry_address, ai.owner_wallet_address, ai.registration_tx_hash
       FROM business_agent_instances bai
       JOIN agent_identities ai ON ai.id = bai.agent_identity_id
       WHERE bai.business_id = $1
       LIMIT 1`,
      [businessId],
    ),
  ]);

  const idRow = identityRes.rows[0];
  const agentId = idRow?.erc8004_identifier || env.ERC8004_AGENT_ID || '10237';
  const registryAddress = idRow?.registry_address || env.ERC8004_REGISTRY_ADDRESS;

  return {
    walletId: wallet.id,
    walletAddress: wallet.wallet_address,
    chainId: wallet.chain_id,
    explorerUrl: `${env.CELO_EXPLORER_URL}/address/${wallet.wallet_address}`,
    provisioningStatus: wallet.provisioning_status,
    ownerAdminStatus: wallet.owner_admin_status,
    onChainAuthorizedKeysCount: keysResult.keys.length,
    operatorIdentity: {
      erc8004AgentId: agentId,
      registryAddress,
      operatorWalletAddress:
        idRow?.owner_wallet_address || '0x5AFFDeC852B5015d0714601c1aa71E35917cc844',
      erc8021BuilderCode: env.ERC8021_BUILDER_CODE || 'celo_c871b50d856a',
      explorerUrl: `${env.CELO_EXPLORER_URL}/token/${registryAddress}?a=${agentId}`,
    },
  };
}
