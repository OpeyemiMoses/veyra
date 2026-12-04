'use client';

import React, { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { encodeFunctionData, parseAbi, type Address } from 'viem';
import { appendErc8021Attribution } from '@/lib/erc8021';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Copy,
  ExternalLink,
  ShieldCheck,
} from 'lucide-react';
import { VeyraLogo } from '@/components/VeyraLogo';
import { VeyraMascot } from '@/components/VeyraMascot';
import { ReceiptCard, ReceiptQrGraphic } from '@/components/ReceiptCard';
import { apiRequest } from '@/lib/api';

const ERC20_TRANSFER_ABI = parseAbi([
  'function transfer(address to, uint256 value) returns (bool)',
]);

interface AlternatePaymentOption {
  tokenSymbol: 'cNGN' | 'USDT';
  tokenContract: Address;
  tokenDecimals: number;
  tokenAmountRaw: string;
  tokenAmountFormatted: string;
  note: string;
}

interface PublicCheckout {
  reference: string;
  businessName: string;
  invoiceReference: string | null;
  description: string;
  denomination: string;
  tokenSymbol: 'cNGN' | 'USDT';
  tokenContract: Address;
  tokenDecimals: number;
  tokenAmountRaw: string;
  tokenAmountFormatted: string;
  chainId: number;
  networkName: string;
  recipientWallet: Address;
  expiresAt: string;
  status: string;
  alternatePaymentOption?: AlternatePaymentOption | null;
  note: string;
}

function formatTokenAmount(raw: string): string {
  const num = Number(raw);
  if (!Number.isFinite(num)) return raw;
  return num.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 6 });
}

export default function PublicCheckoutPage() {
  const params = useParams<{ reference: string }>();
  const reference = params.reference;

  const [checkout, setCheckout] = useState<PublicCheckout | null>(null);
  const [selectedAsset, setSelectedAsset] = useState<'primary' | 'alternate'>('primary');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [txHash, setTxHash] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [verifiedReceipt, setVerifiedReceipt] = useState<{
    verified?: boolean;
    explorerUrl?: string;
    message?: string;
    status?: string;
  } | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!reference) return;
    apiRequest<{ checkout: PublicCheckout }>(`/api/v1/payment-requests/${reference}`, {
      token: null,
    })
      .then((res) => setCheckout(res.checkout))
      .catch((err) => setError(err instanceof Error ? err.message : 'Payment request not found'))
      .finally(() => setLoading(false));
  }, [reference]);

  async function handleWalletPay() {
    if (!checkout) return;
    setError(null);
    const eth = (window as unknown as { ethereum?: { request: (args: unknown) => Promise<unknown> } })
      .ethereum;
    if (!eth) {
      setError(
        'No browser wallet detected (MetaMask / Rabby / MiniPay). Send the exact amount to the business treasury address below and paste your transaction hash to verify.',
      );
      return;
    }

    try {
      setSubmitting(true);
      const accounts = (await eth.request({ method: 'eth_requestAccounts' })) as string[];
      const from = accounts[0];
      if (!from) throw new Error('No wallet account selected');

      try {
        await eth.request({
          method: 'wallet_switchEthereumChain',
          params: [{ chainId: '0xa4ec' }],
        });
      } catch {
        await eth.request({
          method: 'wallet_addEthereumChain',
          params: [
            {
              chainId: '0xa4ec',
              chainName: 'Celo Mainnet',
              nativeCurrency: { name: 'CELO', symbol: 'CELO', decimals: 18 },
              rpcUrls: ['https://forno.celo.org'],
              blockExplorerUrls: ['https://celoscan.io'],
            },
          ],
        });
      }

      const activeOption =
        selectedAsset === 'alternate' && checkout.alternatePaymentOption
          ? checkout.alternatePaymentOption
          : checkout;

      const rawData = encodeFunctionData({
        abi: ERC20_TRANSFER_ABI,
        functionName: 'transfer',
        args: [checkout.recipientWallet, BigInt(activeOption.tokenAmountRaw)],
      });
      const data = appendErc8021Attribution(rawData);

      const hash = (await eth.request({
        method: 'eth_sendTransaction',
        params: [{ from, to: activeOption.tokenContract, data, value: '0x0' }],
      })) as string;

      setTxHash(hash);
      await verifySubmittedHash(hash, true, activeOption.tokenSymbol);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Wallet transaction cancelled or failed');
    } finally {
      setSubmitting(false);
    }
  }

  async function verifySubmittedHash(
    hashToVerify: string,
    autoPoll = false,
    paidAssetOverride?: 'cNGN' | 'USDT',
  ) {
    if (!checkout) return;
    setError(null);
    setSubmitting(true);
    const chosenAsset =
      paidAssetOverride ??
      (selectedAsset === 'alternate' && checkout.alternatePaymentOption
        ? checkout.alternatePaymentOption.tokenSymbol
        : checkout.tokenSymbol);
    try {
      const maxAttempts = autoPoll ? 15 : 4;
      for (let attempt = 0; attempt < maxAttempts; attempt++) {
        const res = await apiRequest<{
          verified?: boolean;
          idempotentReplay?: boolean;
          explorerUrl?: string;
          status?: string;
          message?: string;
        }>(`/api/v1/payment-requests/${checkout.reference}/submit`, {
          method: 'POST',
          token: null,
          body: { txHash: hashToVerify.trim(), paidAsset: chosenAsset },
        });
        setVerifiedReceipt(res);
        if (res.verified || res.status !== 'confirming') {
          return;
        }
        if (attempt < maxAttempts - 1) {
          await new Promise((r) => setTimeout(r, 2000));
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'On-chain verification failed');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen w-full overflow-x-clip bg-[#F5F4EE] text-[#0A0B0A] py-12 px-4 sm:px-5 flex flex-col justify-center">
      <div className="max-w-[500px] w-full mx-auto space-y-6">
        <div className="flex items-center justify-between px-1">
          <Link href="/">
            <VeyraLogo size="sm" />
          </Link>
          <span className="text-[12.5px] text-[#5C615B]">Verified Celo Checkout</span>
        </div>

        {loading ? (
          <div className="rounded-[24px] bg-white border border-[#0A0B0A]/10 py-14 text-center text-[13.5px] text-[#5C615B]">
            Loading payment receipt...
          </div>
        ) : !checkout ? (
          <div className="rounded-[24px] bg-white border border-[#0A0B0A]/10 p-10 text-center space-y-3">
            <AlertTriangle className="w-8 h-8 text-[#B42318] mx-auto" />
            <div className="font-semibold text-[18px]">Payment link unavailable</div>
            <p className="text-[14px] text-[#5C615B]">{error}</p>
          </div>
        ) : verifiedReceipt?.verified || checkout.status === 'paid' ? (
          <ReceiptCard
            top={
              <div className="py-4 text-center space-y-4">
                <VeyraMascot reaction="celebrate" size={92} className="mx-auto" />
                <div className="inline-flex items-center gap-1.5 text-[#146C43] text-[12.5px] font-medium">
                  <CheckCircle2 className="w-4 h-4" />
                  Verified on Celo
                </div>
                <h1 className="text-[26px] font-semibold tracking-[-0.03em]">
                  Paid to {checkout.businessName}
                </h1>
                <div className="font-mono-tabular text-[26px] font-semibold">
                  {formatTokenAmount(checkout.tokenAmountFormatted)} {checkout.tokenSymbol}
                </div>
              </div>
            }
            bottom={
              <div className="flex items-center justify-between text-[13px]">
                <span className="text-[#5C615B]">Ref {checkout.reference}</span>
                {verifiedReceipt?.explorerUrl ? (
                  <a
                    href={verifiedReceipt.explorerUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 font-medium text-[#0A0B0A] hover:underline"
                  >
                    View on CeloScan <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                ) : (
                  <span className="font-medium text-[#146C43]">Settled</span>
                )}
              </div>
            }
          />
        ) : (
          <ReceiptCard
            top={
              <div className="space-y-5">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-[14px] text-[#5C615B]">Pay link</span>
                  {checkout.alternatePaymentOption ? (
                    <div className="inline-flex rounded-full bg-[#F0EFEA] p-0.5">
                      <button
                        type="button"
                        onClick={() => setSelectedAsset('primary')}
                        className={`px-3 py-1 rounded-full font-mono-tabular text-[12px] font-medium transition-colors ${
                          selectedAsset === 'primary'
                            ? 'bg-[#0A0B0A] text-[#F5F4EE]'
                            : 'text-[#5C615B] hover:text-[#0A0B0A]'
                        }`}
                      >
                        {checkout.tokenSymbol}
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelectedAsset('alternate')}
                        className={`px-3 py-1 rounded-full font-mono-tabular text-[12px] font-medium transition-colors ${
                          selectedAsset === 'alternate'
                            ? 'bg-[#0A0B0A] text-[#F5F4EE]'
                            : 'text-[#5C615B] hover:text-[#0A0B0A]'
                        }`}
                      >
                        {checkout.alternatePaymentOption.tokenSymbol}
                      </button>
                    </div>
                  ) : (
                    <span className="px-3.5 py-1 rounded-full bg-[#F0EFEA] font-mono-tabular text-[12.5px] font-medium text-[#0A0B0A]">
                      {checkout.tokenSymbol}
                    </span>
                  )}
                </div>

                <div>
                  <div className="text-[13px] text-[#7B807A]">To</div>
                  <h1 className="mt-1 text-[28px] sm:text-[32px] font-semibold tracking-[-0.03em] leading-tight">
                    {checkout.businessName}
                  </h1>
                  <p className="mt-2 text-[14.5px] text-[#5C615B]">
                    Fixed amount:{' '}
                    <span className="font-mono-tabular font-semibold text-[#0A0B0A]">
                      {selectedAsset === 'alternate' && checkout.alternatePaymentOption
                        ? `${formatTokenAmount(checkout.alternatePaymentOption.tokenAmountFormatted)} ${checkout.alternatePaymentOption.tokenSymbol}`
                        : `${formatTokenAmount(checkout.tokenAmountFormatted)} ${checkout.tokenSymbol}`}
                    </span>
                    {checkout.description ? ` · ${checkout.description}` : ''}
                  </p>
                  {selectedAsset === 'alternate' && checkout.alternatePaymentOption && (
                    <p className="mt-1.5 text-[12.5px] text-[#146C43]">
                      Settles your {formatTokenAmount(checkout.tokenAmountFormatted)} {checkout.tokenSymbol} invoice using live Textile FX pricing.
                    </p>
                  )}
                </div>

                <div className="pt-2 flex items-center justify-between text-[12.5px] text-[#5C615B]">
                  <span>Business wallet</span>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(checkout.recipientWallet);
                      setCopied(true);
                      setTimeout(() => setCopied(false), 1800);
                    }}
                    className="inline-flex items-center gap-1.5 font-mono-tabular text-[#0A0B0A] hover:underline"
                  >
                    <span>
                      {checkout.recipientWallet.slice(0, 8)}...{checkout.recipientWallet.slice(-6)}
                    </span>
                    <Copy className="w-3.5 h-3.5" />
                    {copied && <span className="text-[11px] text-[#146C43]">Copied</span>}
                  </button>
                </div>
              </div>
            }
            bottom={
              <div className="space-y-5">
                <div className="flex items-center justify-between gap-4">
                  <div className="flex items-center gap-7">
                    <div>
                      <div className="text-[12px] text-[#5C615B]">Network</div>
                      <div className="mt-0.5 font-mono-tabular text-[15px] font-semibold">Celo</div>
                    </div>
                    <div>
                      <div className="text-[12px] text-[#5C615B]">Reference</div>
                      <div className="mt-0.5 font-mono-tabular text-[14px] font-semibold">
                        {checkout.reference}
                      </div>
                    </div>
                  </div>
                  <ReceiptQrGraphic seed={checkout.reference} size={66} />
                </div>

                {error && (
                  <div className="rounded-xl border border-[#B42318]/30 bg-[#B42318]/[0.06] text-[#B42318] px-3.5 py-2.5 text-[12.5px] break-words [overflow-wrap:anywhere]">
                    {error}
                  </div>
                )}

                {verifiedReceipt && !verifiedReceipt.verified && (
                  <div className="rounded-xl border border-[#9A6700]/30 bg-[#9A6700]/[0.06] text-[#9A6700] px-3.5 py-2.5 text-[12.5px] break-words [overflow-wrap:anywhere]">
                    <div className="font-semibold">
                      {verifiedReceipt.status === 'confirming'
                        ? 'Confirming on Celo Mainnet...'
                        : `Status: ${verifiedReceipt.status}`}
                    </div>
                    <div className="mt-0.5 opacity-90">{verifiedReceipt.message}</div>
                  </div>
                )}

                <button
                  type="button"
                  disabled={submitting || checkout.status === 'expired'}
                  onClick={handleWalletPay}
                  className="veyra-connect-btn w-full rounded-full bg-[#0A0B0A] text-[#F5F4EE] py-3.5 px-6 text-[14.5px] font-medium inline-flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  <span>
                    {checkout.status === 'expired'
                      ? 'Payment Link Expired'
                      : submitting
                        ? 'Processing on Celo...'
                        : `Pay with Wallet`}
                  </span>
                  <ArrowRight className="w-4 h-4 text-[#D7FF32]" />
                </button>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (txHash.trim()) verifySubmittedHash(txHash, true);
                  }}
                  className="pt-3 border-t border-[#0A0B0A]/10 space-y-2"
                >
                  <label className="block text-[12px] text-[#5C615B]">
                    Already paid from another Celo wallet? Paste transaction hash to verify:
                  </label>
                  <div className="flex gap-2 min-w-0">
                    <input
                      value={txHash}
                      onChange={(e) => setTxHash(e.target.value)}
                      placeholder="0x..."
                      className="min-w-0 flex-1 rounded-full bg-white border border-[#0A0B0A]/14 px-4 py-2 font-mono-tabular text-[12.5px]"
                    />
                    <button
                      type="submit"
                      disabled={submitting || !txHash.trim()}
                      className="shrink-0 px-4 py-2 rounded-full text-[12.5px] font-semibold bg-[#D7FF32] text-[#0A0B0A] disabled:opacity-50"
                    >
                      Verify
                    </button>
                  </div>
                </form>
              </div>
            }
          />
        )}

        <div className="flex items-center justify-center gap-2 text-[12px] text-[#5C615B]">
          <ShieldCheck className="w-4 h-4 text-[#146C43]" />
          <span>Direct to business treasury · Powered by Veyra</span>
        </div>
      </div>
    </div>
  );
}
