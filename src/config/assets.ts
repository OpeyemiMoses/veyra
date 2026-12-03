import type { Address } from 'viem';
import { getEnv } from './env.js';

export type SupportedDenomination = 'NGN' | 'USD';
export type SupportedTokenSymbol = 'cNGN' | 'USDT';

export interface DenominationConfig {
  code: SupportedDenomination;
  minorDecimals: number;
  defaultSettlementAsset: SupportedTokenSymbol;
  displaySymbol: string;
}

export interface TokenAssetConfig {
  symbol: SupportedTokenSymbol;
  name: string;
  chainId: number;
  contractAddress: Address;
  decimals: number;
  peggedDenomination: SupportedDenomination;
}

export const DENOMINATIONS: Record<SupportedDenomination, DenominationConfig> = {
  NGN: {
    code: 'NGN',
    minorDecimals: 2, // kobo
    defaultSettlementAsset: 'cNGN',
    displaySymbol: 'NGN',
  },
  USD: {
    code: 'USD',
    minorDecimals: 2, // cents
    defaultSettlementAsset: 'USDT',
    displaySymbol: 'USD',
  },
};

export function getSupportedTokens(): Record<SupportedTokenSymbol, TokenAssetConfig> {
  const env = getEnv();
  return {
    cNGN: {
      symbol: 'cNGN',
      name: 'cNGN',
      chainId: env.CELO_CHAIN_ID,
      contractAddress: env.CELO_CNGN_ADDRESS as Address,
      decimals: env.CELO_CNGN_DECIMALS,
      peggedDenomination: 'NGN',
    },
    USDT: {
      symbol: 'USDT',
      name: 'Tether USD',
      chainId: env.CELO_CHAIN_ID,
      contractAddress: env.CELO_USDT_ADDRESS as Address,
      decimals: env.CELO_USDT_DECIMALS,
      peggedDenomination: 'USD',
    },
  };
}

export function getTokenConfig(symbol: SupportedTokenSymbol): TokenAssetConfig {
  return getSupportedTokens()[symbol];
}

export function findTokenByAddress(contractAddress: string): TokenAssetConfig | undefined {
  const normalized = contractAddress.toLowerCase();
  return Object.values(getSupportedTokens()).find(
    (t) => t.contractAddress.toLowerCase() === normalized,
  );
}

/**
 * Locked MVP settlement rule:
 * Checkout matches receivable denomination 1:1 to its pegged Celo asset
 * (NGN -> cNGN, USD -> USDT). Cross-asset FX (cNGN <-> USDT) is strictly
 * a separate post-collection treasury operation via Textile FX v2.
 */
export function assertMatchingSettlementAsset(
  denomination: SupportedDenomination,
  settlementAsset: SupportedTokenSymbol,
): void {
  const expected = DENOMINATIONS[denomination].defaultSettlementAsset;
  if (settlementAsset !== expected) {
    throw new Error(
      `MVP checkout requires matching asset for ${denomination}: expected ${expected}, received ${settlementAsset}. Use post-collection Textile FX treasury conversion for cross-currency settlement.`,
    );
  }
}
