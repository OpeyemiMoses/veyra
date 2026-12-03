import {
  createPublicClient,
  decodeEventLog,
  http,
  parseAbi,
  type Address,
  type Hex,
  type PublicClient,
} from 'viem';
import { celo } from 'viem/chains';
import { getEnv } from '../../config/env.js';
import { getTokenConfig, type SupportedTokenSymbol } from '../../config/assets.js';
import { formatUnitsToDecimal } from '../../lib/money.js';

const ERC20_ABI = parseAbi([
  'function balanceOf(address owner) view returns (uint256)',
  'function decimals() view returns (uint8)',
  'function symbol() view returns (string)',
  'function name() view returns (string)',
  'function allowance(address owner, address spender) view returns (uint256)',
  'event Transfer(address indexed from, address indexed to, uint256 value)',
]);

let cachedPublicClient: PublicClient | null = null;

export function getCeloPublicClient(): PublicClient {
  if (!cachedPublicClient) {
    const env = getEnv();
    cachedPublicClient = createPublicClient({
      chain: celo,
      transport: http(env.CELO_RPC_URL),
    }) as PublicClient;
  }
  return cachedPublicClient;
}

export async function getCeloChainHealth(): Promise<{
  chainId: number;
  blockNumber: bigint;
  rpcUrl: string;
}> {
  const env = getEnv();
  const client = getCeloPublicClient();
  const [chainId, blockNumber] = await Promise.all([
    client.getChainId(),
    client.getBlockNumber(),
  ]);
  return { chainId, blockNumber, rpcUrl: env.CELO_RPC_URL };
}

export async function getOnChainTokenBalance(
  walletAddress: Address,
  tokenSymbol: SupportedTokenSymbol,
): Promise<{
  symbol: SupportedTokenSymbol;
  contractAddress: Address;
  decimals: number;
  balanceRaw: bigint;
  balanceFormatted: string;
}> {
  const token = getTokenConfig(tokenSymbol);
  const client = getCeloPublicClient();
  const balanceRaw = (await client.readContract({
    address: token.contractAddress,
    abi: ERC20_ABI,
    functionName: 'balanceOf',
    args: [walletAddress],
  })) as bigint;

  return {
    symbol: token.symbol,
    contractAddress: token.contractAddress,
    decimals: token.decimals,
    balanceRaw,
    balanceFormatted: formatUnitsToDecimal(balanceRaw, token.decimals),
  };
}

export async function getOnChainNativeBalance(walletAddress: Address): Promise<{
  balanceRaw: bigint;
  balanceFormatted: string;
}> {
  const client = getCeloPublicClient();
  const balanceRaw = await client.getBalance({ address: walletAddress });
  return {
    balanceRaw,
    balanceFormatted: formatUnitsToDecimal(balanceRaw, 18),
  };
}

export async function getOnChainAllowance(
  tokenContract: Address,
  owner: Address,
  spender: Address,
): Promise<bigint> {
  const client = getCeloPublicClient();
  return (await client.readContract({
    address: tokenContract,
    abi: ERC20_ABI,
    functionName: 'allowance',
    args: [owner, spender],
  })) as bigint;
}

export interface VerifiedTransferLog {
  txHash: Hex;
  logIndex: number;
  blockNumber: bigint;
  confirmations: number;
  tokenContract: Address;
  from: Address;
  to: Address;
  amountRaw: bigint;
}

export type OnChainVerificationResult =
  | {
      ok: true;
      transfer: VerifiedTransferLog;
      allTransfersToRecipient: VerifiedTransferLog[];
    }
  | {
      ok: false;
      reason:
        | 'wrong_chain'
        | 'tx_not_found'
        | 'tx_reverted'
        | 'insufficient_confirmations'
        | 'no_matching_transfer_log';
      message: string;
      blockNumber?: bigint;
      confirmations?: number;
      observedTransfers?: Array<{
        tokenContract: Address;
        from: Address;
        to: Address;
        amountRaw: string;
        logIndex: number;
      }>;
    };

/**
 * Independently verify an ERC-20 payment transaction on Celo RPC.
 * Never trusts client-submitted amounts, screenshots, or chat claims.
 */
export async function verifyErc20PaymentOnChain(params: {
  txHash: Hex;
  expectedRecipient: Address;
  expectedTokenContract: Address;
  minConfirmations?: number;
}): Promise<OnChainVerificationResult> {
  const env = getEnv();
  const client = getCeloPublicClient();
  const minConfirmations = params.minConfirmations ?? env.CELO_REQUIRED_CONFIRMATIONS;

  const actualChainId = await client.getChainId();
  if (actualChainId !== env.CELO_CHAIN_ID) {
    return {
      ok: false,
      reason: 'wrong_chain',
      message: `RPC connected to chain ${actualChainId}, expected Celo ${env.CELO_CHAIN_ID}`,
    };
  }

  let receipt;
  try {
    receipt = await client.getTransactionReceipt({ hash: params.txHash });
  } catch {
    return {
      ok: false,
      reason: 'tx_not_found',
      message: `Transaction ${params.txHash} has not been mined on Celo yet`,
    };
  }

  if (receipt.status !== 'success') {
    return {
      ok: false,
      reason: 'tx_reverted',
      message: `Transaction ${params.txHash} reverted on-chain`,
      blockNumber: receipt.blockNumber,
    };
  }

  const latestBlock = await client.getBlockNumber();
  const confirmations = Number(latestBlock >= receipt.blockNumber ? latestBlock - receipt.blockNumber + 1n : 0n);

  if (confirmations < minConfirmations) {
    return {
      ok: false,
      reason: 'insufficient_confirmations',
      message: `Transaction has ${confirmations} confirmation(s), requires ${minConfirmations}`,
      blockNumber: receipt.blockNumber,
      confirmations,
    };
  }

  const expectedRecipientLower = params.expectedRecipient.toLowerCase();
  const expectedTokenLower = params.expectedTokenContract.toLowerCase();

  const observedTransfers: Array<{
    tokenContract: Address;
    from: Address;
    to: Address;
    amountRaw: string;
    logIndex: number;
  }> = [];
  const matchingTransfers: VerifiedTransferLog[] = [];

  for (const log of receipt.logs) {
    try {
      const decoded = decodeEventLog({
        abi: ERC20_ABI,
        data: log.data,
        topics: log.topics,
      });
      if (decoded.eventName !== 'Transfer') continue;

      const from = decoded.args.from as Address;
      const to = decoded.args.to as Address;
      const value = decoded.args.value as bigint;

      observedTransfers.push({
        tokenContract: log.address,
        from,
        to,
        amountRaw: value.toString(),
        logIndex: log.logIndex,
      });

      if (
        log.address.toLowerCase() === expectedTokenLower &&
        to.toLowerCase() === expectedRecipientLower &&
        value > 0n
      ) {
        matchingTransfers.push({
          txHash: params.txHash,
          logIndex: log.logIndex,
          blockNumber: receipt.blockNumber,
          confirmations,
          tokenContract: log.address,
          from,
          to,
          amountRaw: value,
        });
      }
    } catch {
      // Non-Transfer event log; ignore safely
    }
  }

  if (matchingTransfers.length === 0) {
    return {
      ok: false,
      reason: 'no_matching_transfer_log',
      message: `No ERC-20 Transfer of ${params.expectedTokenContract} to ${params.expectedRecipient} found in tx ${params.txHash}`,
      blockNumber: receipt.blockNumber,
      confirmations,
      observedTransfers,
    };
  }

  return {
    ok: true,
    transfer: matchingTransfers[0]!,
    allTransfersToRecipient: matchingTransfers,
  };
}
