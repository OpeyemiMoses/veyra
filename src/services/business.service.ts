import { query, withTransaction } from '../db/pool.js';
import type { PoolClient } from 'pg';
import { getEnv } from '../config/env.js';
import type { SupportedDenomination } from '../config/assets.js';
import { NotFoundError } from '../lib/errors.js';
import { recordAuditEvent } from './audit.service.js';
import { DEFAULT_POLICIES } from './policy.service.js';

const CANONICAL_OPERATOR_WALLET = '0x5AFFDeC852B5015d0714601c1aa71E35917cc844';
const CANONICAL_REGISTRATION_TX =
  '0x8a230f3b8afe9351e561e1005bae439857df95618da6e4c1f4d4e3a2b3b266a1';

/**
 * Ensures Veyra's canonical on-chain ERC-8004 Operator Identity (#10237) is persisted in
 * `agent_identities` so every newly onboarded business workspace binds to the same verified operator.
 */
export async function ensureCanonicalOperatorIdentityId(client?: PoolClient): Promise<string | null> {
  const env = getEnv();
  const agentId = (env.ERC8004_AGENT_ID || '10237').trim();
  const run = client ? client.query.bind(client) : query;
  const existing = await run<{ id: string }>(
    `SELECT id FROM agent_identities
     WHERE chain_id = $1 AND LOWER(registry_address) = LOWER($2) AND erc8004_identifier = $3
     LIMIT 1`,
    [env.CELO_CHAIN_ID, env.ERC8004_REGISTRY_ADDRESS, agentId],
  );
  if (existing.rows[0]?.id) return existing.rows[0].id;

  const inserted = await run<{ id: string }>(
    `INSERT INTO agent_identities (
      agent_type, erc8004_identifier, registry_address, chain_id,
      owner_wallet_address, agent_uri, registration_tx_hash, status
    )
    VALUES ('veyra_operator', $1, $2, $3, $4, $5, $6, 'active')
    ON CONFLICT (chain_id, registry_address, erc8004_identifier)
    DO UPDATE SET status = 'active'
    RETURNING id`,
    [
      agentId,
      env.ERC8004_REGISTRY_ADDRESS,
      env.CELO_CHAIN_ID,
      CANONICAL_OPERATOR_WALLET,
      env.ERC8004_AGENT_URI || `${env.APP_BASE_URL}/api/v1/health`,
      CANONICAL_REGISTRATION_TX,
    ],
  );
  return inserted.rows[0]?.id ?? null;
}

export async function createBusiness(params: {
  ownerUserId: string;
  name: string;
  legalName?: string;
  businessType?: string;
  description?: string;
  operatingDenomination: SupportedDenomination;
  timezone?: string;
}) {
  return withTransaction(async (client) => {
    const bizRes = await client.query(
      `INSERT INTO businesses (
        name, legal_name, business_type, description,
        operating_denomination, timezone, status
      )
      VALUES ($1, $2, $3, $4, $5, $6, 'setup_pending')
      RETURNING *`,
      [
        params.name.trim(),
        params.legalName?.trim() ?? null,
        params.businessType?.trim() ?? 'general',
        params.description?.trim() ?? '',
        params.operatingDenomination,
        params.timezone ?? 'Africa/Lagos',
      ],
    );
    const business = bizRes.rows[0]!;

    await client.query(
      `INSERT INTO business_members (business_id, user_id, role, status)
       VALUES ($1, $2, 'owner', 'active')`,
      [business.id, params.ownerUserId],
    );

    // Seed isolated per-business agent instance bound to Veyra's canonical ERC-8004 Operator (#10237)
    const canonicalIdentityId = await ensureCanonicalOperatorIdentityId(client);
    await client.query(
      `INSERT INTO business_agent_instances (business_id, agent_identity_id, status)
       VALUES ($1, $2, 'active')`,
      [business.id, canonicalIdentityId],
    );

    // Seed default deterministic policies (version 1) for this business
    for (const [policyType, config] of Object.entries(DEFAULT_POLICIES)) {
      await client.query(
        `INSERT INTO business_policies (business_id, policy_type, version, configuration_json, status, created_by)
         VALUES ($1, $2, 1, $3, 'active', $4)`,
        [business.id, policyType, JSON.stringify(config), params.ownerUserId],
      );
    }

    // Set as owner's active business for WhatsApp & UI context
    await client.query(
      `UPDATE users SET active_business_id = $1, updated_at = NOW() WHERE id = $2`,
      [business.id, params.ownerUserId],
    );

    await recordAuditEvent(
      {
        businessId: business.id,
        actorType: 'owner',
        actorId: params.ownerUserId,
        eventType: 'business.created',
        entityType: 'business',
        entityId: business.id,
        reason: 'Owner created isolated business workspace',
        metadata: {
          name: business.name,
          operatingDenomination: business.operating_denomination,
        },
      },
      client,
    );

    return business;
  });
}

export async function listUserBusinesses(userId: string) {
  const res = await query(
    `SELECT b.*, bm.role,
            bw.wallet_address, bw.provisioning_status AS wallet_provisioning_status,
            bw.owner_admin_status
     FROM business_members bm
     JOIN businesses b ON b.id = bm.business_id
     LEFT JOIN business_wallets bw ON bw.business_id = b.id
     WHERE bm.user_id = $1 AND bm.status = 'active'
     ORDER BY b.created_at DESC`,
    [userId],
  );
  return res.rows;
}

export async function getBusinessById(businessId: string) {
  const res = await query(
    `SELECT b.*,
            bw.id AS wallet_id, bw.wallet_address, bw.chain_id AS wallet_chain_id,
            bw.provisioning_status AS wallet_provisioning_status,
            bw.owner_admin_status,
            bai.status AS agent_instance_status, bai.agent_identity_id
     FROM businesses b
     LEFT JOIN business_wallets bw ON bw.business_id = b.id
     LEFT JOIN business_agent_instances bai ON bai.business_id = b.id
     WHERE b.id = $1`,
    [businessId],
  );
  if (!res.rows[0]) {
    throw new NotFoundError('Business not found');
  }
  return res.rows[0];
}

export async function updateBusiness(
  businessId: string,
  actorUserId: string,
  patch: {
    name?: string;
    legalName?: string;
    businessType?: string;
    description?: string;
    timezone?: string;
  },
) {
  const fields: string[] = [];
  const params: unknown[] = [];

  if (patch.name !== undefined) {
    params.push(patch.name.trim());
    fields.push(`name = $${params.length}`);
  }
  if (patch.legalName !== undefined) {
    params.push(patch.legalName.trim());
    fields.push(`legal_name = $${params.length}`);
  }
  if (patch.businessType !== undefined) {
    params.push(patch.businessType.trim());
    fields.push(`business_type = $${params.length}`);
  }
  if (patch.description !== undefined) {
    params.push(patch.description.trim());
    fields.push(`description = $${params.length}`);
  }
  if (patch.timezone !== undefined) {
    params.push(patch.timezone.trim());
    fields.push(`timezone = $${params.length}`);
  }

  if (fields.length === 0) return getBusinessById(businessId);

  params.push(businessId);
  const res = await query(
    `UPDATE businesses
     SET ${fields.join(', ')}, updated_at = NOW()
     WHERE id = $${params.length}
     RETURNING *`,
    params,
  );
  if (!res.rows[0]) throw new NotFoundError('Business not found');

  await recordAuditEvent({
    businessId,
    actorType: 'owner',
    actorId: actorUserId,
    eventType: 'business.updated',
    entityType: 'business',
    entityId: businessId,
    reason: 'Business profile updated by owner',
    metadata: patch,
  });

  return res.rows[0];
}

export async function switchActiveBusiness(userId: string, businessId: string) {
  await query('UPDATE users SET active_business_id = $1, updated_at = NOW() WHERE id = $2', [
    businessId,
    userId,
  ]);
  return getBusinessById(businessId);
}

export async function setBusinessAgentPaused(
  businessId: string,
  actorUserId: string,
  paused: boolean,
  reason: string,
) {
  const res = await query(
    `UPDATE businesses
     SET agent_paused = $1,
         status = CASE WHEN $1 = TRUE THEN 'paused' ELSE status END,
         updated_at = NOW()
     WHERE id = $2
     RETURNING *`,
    [paused, businessId],
  );
  if (!res.rows[0]) throw new NotFoundError('Business not found');

  await query(
    `UPDATE business_agent_instances SET status = $1 WHERE business_id = $2`,
    [paused ? 'paused' : 'active', businessId],
  );

  await recordAuditEvent({
    businessId,
    actorType: 'owner',
    actorId: actorUserId,
    eventType: paused ? 'agent.paused' : 'agent.resumed',
    entityType: 'business',
    entityId: businessId,
    reason,
  });

  return res.rows[0];
}
