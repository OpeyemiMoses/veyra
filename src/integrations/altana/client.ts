import {
  CELO,
  CELO_SEPOLIA,
  accountHasKey,
  createClient,
  deserializeSession,
  encodeErc8004AgentUri,
  erc8004AgentCount,
  erc8004Registry,
  getErc8004Agent,
  getKey,
  getKeys,
  keyHashForSessionOrKey,
  registerErc8004Agent,
  serializeSession,
  setErc8004AgentUri,
  signerFromPrivateKey,
  withErc8004Registration,
  type Call,
  type Client,
  type Erc8004RegistrationFile,
  type ExecuteResult,
  type FeeCurrenciesResult,
  type NetworkConfig,
  type SerializedSession,
  type SessionPermissions,
} from '@altananetwork/sdk';
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts';
import { createPublicClient, http, type Address, type Hex } from 'viem';
import { getEnv } from '../../config/env.js';
import { decryptSecret, encryptSecret } from '../../lib/crypto.js';
import { PolicyBlockedError } from '../../lib/errors.js';

let cachedClient: Client | null = null;

export function getAltanaNetwork(): NetworkConfig {
  const env = getEnv();
  const base = env.ALTANA_CHAIN === 'celo-sepolia' ? CELO_SEPOLIA : CELO;
  // Scope provisioning strictly to the configured Celo network (avoid extraneous Ethereum L1 relay dependency)
  return { ...base, provisionAlso: [] };
}

export function getAltanaAppCodes(): string[] {
  const env = getEnv();
  const codes: string[] = [];
  if (env.ERC8021_BUILDER_CODE && /^[a-z0-9_]{1,32}$/.test(env.ERC8021_BUILDER_CODE)) {
    codes.push(env.ERC8021_BUILDER_CODE);
  }
  codes.push('veyra');
  return codes;
}

export function getAltanaClient(): Client {
  if (!cachedClient) {
    const env = getEnv();
    const network = getAltanaNetwork();
    cachedClient = createClient({
      chains: [network],
      defaultChainId: network.chainId,
      appCode: getAltanaAppCodes(),
      agentIdentity: {
        name: 'Veyra',
        description:
          'AI-powered business revenue recovery and treasury operator on Celo with owner-scoped Altana sessions and Textile FX v2 settlement.',
        endpoint: env.APP_BASE_URL,
      },
    });
  }
  return cachedClient;
}

export async function getAltanaFeeCurrencies(): Promise<FeeCurrenciesResult> {
  const client = getAltanaClient();
  return client.feeCurrencies();
}

/**
 * Generates a fresh secp256k1 session keypair for a business agent permission.
 * The private key is encrypted with AES-256-GCM before storage and NEVER returned to clients.
 * The business owner authorizes this sessionPublicKey on-chain using their passkey / admin signer.
 */
export function generateEncryptedSessionKeyMaterial(params: {
  walletAddress: Address;
  permissions: SessionPermissions;
  expiryUnixSeconds: number;
}): {
  sessionPublicKey: Hex;
  sessionKeyAddress: Address;
  serializedSession: SerializedSession;
  encryptedPrivateKey: string;
} {
  const privateKey = generatePrivateKey();
  const account = privateKeyToAccount(privateKey);
  const signer = signerFromPrivateKey(privateKey);

  const sessionObj = {
    walletAddress: params.walletAddress,
    signer,
    publicKey: signer.publicKey,
    permissions: params.permissions,
    expiry: params.expiryUnixSeconds,
  };

  const serializedSession = serializeSession(sessionObj);
  const encryptedPrivateKey = encryptSecret(privateKey);

  return {
    sessionPublicKey: signer.publicKey,
    sessionKeyAddress: account.address,
    serializedSession,
    encryptedPrivateKey,
  };
}

/**
 * Fail-closed on-chain verification that a session key is currently authorized
 * on the business's Altana smart account and has not been revoked or expired.
 */
export async function verifySessionAuthorizedOnChain(params: {
  walletAddress: Address;
  serializedSession: SerializedSession;
  encryptedPrivateKey: string;
}): Promise<{
  authorized: boolean;
  keyHash: Hex;
  reason?: string;
}> {
  const nowSeconds = Math.floor(Date.now() / 1000);
  if (params.serializedSession.expiry <= nowSeconds) {
    return {
      authorized: false,
      keyHash: '0x' as Hex,
      reason: 'Session key has expired according to stored expiry timestamp',
    };
  }

  const network = getAltanaNetwork();
  const publicClient = createPublicClient({
    chain: network.chain,
    transport: http(network.publicRpcUrl),
  });
  const privateKey = decryptSecret(params.encryptedPrivateKey) as Hex;
  const signer = signerFromPrivateKey(privateKey);
  const session = deserializeSession(params.serializedSession, signer);
  const keyHash = keyHashForSessionOrKey(session);

  try {
    const hasKey = await accountHasKey(publicClient, params.walletAddress, keyHash);
    if (!hasKey) {
      return {
        authorized: false,
        keyHash,
        reason: 'Session key is not authorized on-chain (ungranted or revoked)',
      };
    }

    const onChainKey = await getKey(publicClient, params.walletAddress, keyHash);
    if (onChainKey && Number(onChainKey.expiry) > 0 && Number(onChainKey.expiry) <= nowSeconds) {
      return {
        authorized: false,
        keyHash,
        reason: 'Session key is expired on-chain',
      };
    }

    return { authorized: true, keyHash };
  } catch (err) {
    // Fail-closed: if we cannot verify permission state on-chain, block execution
    return {
      authorized: false,
      keyHash,
      reason: `Failed to verify on-chain session state (fail-closed): ${err instanceof Error ? err.message : String(err)}`,
    };
  }
}

/**
 * Execute one or more calls from a business's Altana smart account using its scoped session key.
 * Enforces fail-closed on-chain session verification immediately before execution.
 * Automatically appends ERC-8021 attribution via Altana client config.
 */
export async function executeWithAltanaSession(params: {
  walletAddress: Address;
  serializedSession: SerializedSession;
  encryptedPrivateKey: string;
  calls: readonly Call[];
  feeToken?: Address | readonly Address[];
}): Promise<ExecuteResult> {
  const check = await verifySessionAuthorizedOnChain({
    walletAddress: params.walletAddress,
    serializedSession: params.serializedSession,
    encryptedPrivateKey: params.encryptedPrivateKey,
  });

  if (!check.authorized) {
    throw new PolicyBlockedError(
      `Altana execution blocked (fail-closed): ${check.reason ?? 'session unauthorized'}`,
      { walletAddress: params.walletAddress, keyHash: check.keyHash },
    );
  }

  const client = getAltanaClient();
  const privateKey = decryptSecret(params.encryptedPrivateKey) as Hex;
  const signer = signerFromPrivateKey(privateKey);
  const session = deserializeSession(params.serializedSession, signer);

  return client.execute({
    session,
    calls: params.calls,
    feeToken: params.feeToken,
  });
}

export async function listWalletOnChainKeys(walletAddress: Address) {
  const network = getAltanaNetwork();
  const publicClient = createPublicClient({
    chain: network.chain,
    transport: http(network.publicRpcUrl),
  });
  return getKeys(publicClient, walletAddress);
}

/**
 * Provision a counterfactual Altana wallet for an owner-provided signer key or fresh key.
 * Note: For WebAuthn passkey wallets (recommended owner flow), the browser calls
 * `client.createPasskeyWallet(...)` directly so the passkey never touches the server,
 * and registers the resulting `walletAddress` via the wallet registration API.
 */
export async function createCounterfactualAltanaWallet(adminPrivateKey?: Hex): Promise<{
  walletAddress: Address;
  generatedAdminPrivateKey?: Hex;
}> {
  const client = getAltanaClient();
  if (adminPrivateKey) {
    const signer = signerFromPrivateKey(adminPrivateKey);
    const wallet = await client.createWallet({ signer });
    return { walletAddress: wallet.address };
  }
  const freshKey = generatePrivateKey();
  const signer = signerFromPrivateKey(freshKey);
  const wallet = await client.createWallet({ signer });
  return {
    walletAddress: wallet.address,
    generatedAdminPrivateKey: freshKey,
  };
}

/**
 * ERC-8004 Identity Helpers (backed by canonical Celo Mainnet registry 0x8004A169FB4a3325136EB29fA0ceB6D2e539a432).
 */
export async function lookupErc8004Identity(agentId: bigint): Promise<{
  registryAddress: Address;
  chainId: number;
  agentId: string;
  owner: Address;
  agentUri: string;
}> {
  const network = getAltanaNetwork();
  const registryAddress = erc8004Registry(network.chainId);
  const record = await getErc8004Agent(network, agentId);
  return {
    registryAddress,
    chainId: network.chainId,
    agentId: agentId.toString(),
    owner: record.owner,
    agentUri: record.agentUri,
  };
}

export async function getErc8004OwnedCount(ownerAddress: Address): Promise<bigint> {
  const network = getAltanaNetwork();
  return erc8004AgentCount(network, ownerAddress);
}

/**
 * Two-phase ERC-8004 registration via an Altana wallet & admin signer (used by CLI script).
 */
export async function registerErc8004IdentityOnChain(params: {
  adminPrivateKey: Hex;
  name: string;
  description: string;
  endpointUrl: string;
  feeToken?: Address;
}): Promise<{
  walletAddress: Address;
  registryAddress: Address;
  chainId: number;
  agentId: bigint;
  registrationTxHash?: Hex;
  uriUpdateTxHash?: Hex;
  agentUri: string;
}> {
  const network = getAltanaNetwork();
  const client = getAltanaClient();
  const signer = signerFromPrivateKey(params.adminPrivateKey);
  const wallet = await client.createWallet({ signer });

  const initialRecord: Erc8004RegistrationFile = {
    type: 'https://eips.ethereum.org/EIPS/eip-8004#registration-v1',
    name: params.name,
    description: params.description,
    services: [
      {
        name: 'veyra-api',
        endpoint: params.endpointUrl,
        version: '1.0.0',
      },
    ],
    registrations: [],
  };

  const phase1Uri = encodeErc8004AgentUri(initialRecord);
  const phase1 = await registerErc8004Agent(
    wallet,
    signer,
    { agentUri: phase1Uri },
    { network, feeToken: params.feeToken },
  );

  const completedRecord = withErc8004Registration(initialRecord, phase1.agentId, network.chainId);
  const finalUri = encodeErc8004AgentUri(completedRecord);
  const phase2 = await setErc8004AgentUri(
    wallet,
    signer,
    { agentId: phase1.agentId, agentUri: finalUri },
    { network, feeToken: params.feeToken },
  );

  return {
    walletAddress: wallet.address,
    registryAddress: erc8004Registry(network.chainId),
    chainId: network.chainId,
    agentId: phase1.agentId,
    registrationTxHash: phase1.transactionHash,
    uriUpdateTxHash: phase2.transactionHash,
    agentUri: finalUri,
  };
}
