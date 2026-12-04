'use client';

import React, { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { encodeFunctionData, parseAbi, type Address } from 'viem';
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  ExternalLink,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import { VeyraLogo } from '@/components/VeyraLogo';
import { VeyraMascot } from '@/components/VeyraMascot';
import { apiRequest } from '@/lib/api';

const ERC20_TRANSFER_ABI = parseAbi([
  'function transfer(address to, uint256 value) returns (bool)',
]);

interface PublicCheckout {
  reference: string;
  businessName: string;
  invoiceReference: string | null;
  description: string;
  denomination: string;
  tokenSymbol: string;
  tokenContract: Address;
  tokenDecimals: number;
  tokenAmountRaw: string;
  tokenAmountFormatted: string;
  chainId: number;
  networkName: string;
  recipientWallet: Address;
  expiresAt: string;
  status: string;
  note: string;
}

export default function PublicCheckoutPage() {
  const params = useParams<{ reference: string }>();
  const reference = params.reference;

  const [checkout, setCheckout] = useState<PublicCheckout | null>(null);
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
        'No browser wallet detected (MetaMask / Rabby / MiniPay). You can send the exact token amount manually to the business treasury wallet below and paste your Celo tx hash.',
      );
      return;
    }

    try {
      setSubmitting(true);
      const accounts = (await eth.request({ method: 'eth_requestAccounts' })) as string[];
      const from = accounts[0];
      if (!from) throw new Error('No wallet account selected');

      // Switch wallet to Celo Mainnet (42220 = 0xa4ec)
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

      const data = encodeFunctionData({
        abi: ERC20_TRANSFER_ABI,
        functionName: 'transfer',
        args: [checkout.recipientWallet, BigInt(checkout.tokenAmountRaw)],
      });

      const hash = (await eth.request({
        method: 'eth_sendTransaction',
        params: [{ from, to: checkout.tokenContract, data, value: '0x0' }],
      })) as string;

      setTxHash(hash);
      await verifySubmittedHash(hash);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Wallet transaction cancelled or failed');
    } finally {
      setSubmitting(false);
    }
  }

  async function verifySubmittedHash(hashToVerify: string) {
    if (!checkout) return;
    setError(null);
    setSubmitting(true);
    try {
      const res = await apiRequest<{
        verified?: boolean;
        idempotentReplay?: boolean;
        explorerUrl?: string;
        status?: string;
        message?: string;
      }>(`/api/v1/payment-requests/${checkout.reference}/submit`, {
        method: 'POST',
        token: null,
        body: { txHash: hashToVerify.trim() },
      });
      setVerifiedReceipt(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'On-chain verification failed');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#F5F4EE] text-[#0A0B0A] py-12 px-5">
      <div className="max-w-[560px] mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <Link href="/">
            <VeyraLogo size="sm" />
          </Link>
          <span className="font-mono-tabular text-[11.5px] uppercase tracking-[0.1em] text-[#5C615B]">
            Celo Mainnet Checkout
          </span>
        </div>

        <div className="bg-white border border-[#0A0B0A]/14 p-7 sm:p-9 shadow-[0_32px_70px_-34px_rgba(10,11,10,0.2)]">
          {loading ? (
            <div className="py-12 text-center font-mono-tabular text-[13px] text-[#5C615B]">
              Loading payment request...
            </div>
          ) : !checkout ? (
            <div className="py-10 text-center space-y-3">
              <AlertTriangle className="w-8 h-8 text-[#B42318] mx-auto" />
              <div className="font-semibold text-[18px]">Payment request unavailable</div>
              <p className="text-[14px] text-[#5C615B]">{error}</p>
            </div>
          ) : verifiedReceipt?.verified || checkout.status === 'paid' ? (
            <div className="py-6 text-center space-y-5">
              <VeyraMascot reaction="celebrate" size={96} className="mx-auto" />
              <div className="inline-flex items-center gap-2 text-[#146C43] font-mono-tabular text-[12px] uppercase tracking-[0.1em]">
                <CheckCircle2 className="w-4 h-4" />
                Verified On-Chain on Celo
              </div>
              <h1 className="text-[26px] font-semibold tracking-[-0.03em]">
                Payment received by {checkout.businessName}
              </h1>
              <div className="font-mono-tabular text-[22px] font-semibold bg-[#F5F4EE] py-3 px-4 border border-[#0A0B0A]/10">
                {checkout.tokenAmountFormatted} {checkout.tokenSymbol}
              </div>
              {verifiedReceipt?.explorerUrl && (
                <a
                  href={verifiedReceipt.explorerUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 font-mono-tabular text-[12.5px] underline"
                >
                  View receipt on CeloScan <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
            </div>
          ) : (
            <div className="space-y-6">
              <div className="border-b border-[#0A0B0A]/10 pb-5">
                <div className="text-[12px] text-[#5C615B]">Payment request from</div>
                <h1 className="mt-1 text-[24px] font-semibold tracking-[-0.03em]">
                  {checkout.businessName}
                </h1>
                {checkout.description && (
                  <p className="text-[14px] text-[#5C615B] mt-1">{checkout.description}</p>
                )}
              </div>

              <div className="bg-[#0A0B0A] text-[#F5F4EE] p-5 flex items-baseline justify-between gap-4">
                <div>
                  <div className="font-mono-tabular text-[11px] uppercase tracking-[0.1em] text-[#D7FF32]">
                    Fixed Amount Due (Non-Editable)
                  </div>
                  <div className="mt-1.5 font-mono-tabular text-[30px] font-semibold tracking-[-0.03em]">
                    {checkout.tokenAmountFormatted} {checkout.tokenSymbol}
                  </div>
                </div>
                <div className="text-right font-mono-tabular text-[11.5px] text-[#F5F4EE]/65">
                  <div>{checkout.networkName}</div>
                  <div>Chain {checkout.chainId}</div>
                </div>
              </div>

              <div className="space-y-3 text-[13px] border border-[#0A0B0A]/12 p-4 bg-[#F5F4EE]/45">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#5C615B]">Reference</span>
                  <span className="font-mono-tabular font-semibold">{checkout.reference}</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#5C615B]">Business Treasury</span>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(checkout.recipientWallet);
                      setCopied(true);
                      setTimeout(() => setCopied(false), 1800);
                    }}
                    className="inline-flex items-center gap-1.5 font-mono-tabular font-medium hover:underline"
                  >
                    <span>
                      {checkout.recipientWallet.slice(0, 8)}...{checkout.recipientWallet.slice(-6)}
                    </span>
                    <Copy className="w-3.5 h-3.5" />
                    {copied && <span className="text-[11px] text-[#146C43]">Copied</span>}
                  </button>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#5C615B]">Expires</span>
                  <span className="font-mono-tabular">
                    {new Date(checkout.expiresAt).toLocaleString()}
                  </span>
                </div>
              </div>

              <div className="text-[12.5px] text-[#5C615B] leading-relaxed">
                {checkout.note} Screenshots or chat receipts do not confirm payment — only
                independent Celo on-chain verification marks this obligation paid.
              </div>

              {error && (
                <div className="border border-[#B42318]/30 bg-[#B42318]/[0.06] text-[#B42318] px-4 py-3 text-[13px]">
                  {error}
                </div>
              )}

              {verifiedReceipt && !verifiedReceipt.verified && (
                <div className="border border-[#9A6700]/30 bg-[#9A6700]/[0.06] text-[#9A6700] px-4 py-3 text-[13px]">
                  Status: <strong>{verifiedReceipt.status}</strong> — {verifiedReceipt.message}
                </div>
              )}

              <button
                type="button"
                disabled={submitting || checkout.status === 'expired'}
                onClick={handleWalletPay}
                className="veyra-connect-btn w-full bg-[#0A0B0A] text-[#F5F4EE] py-4 px-6 text-[15px] font-medium inline-flex items-center justify-center gap-2 disabled:opacity-50"
              >
                <Wallet className="w-4 h-4 text-[#D7FF32]" />
                <span>
                  {checkout.status === 'expired'
                    ? 'Payment Link Expired'
                    : submitting
                      ? 'Processing on Celo...'
                      : `Pay ${checkout.tokenAmountFormatted} ${checkout.tokenSymbol} with Browser Wallet`}
                </span>
              </button>

              {/* Manual Celo tx hash submission */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (txHash.trim()) verifySubmittedHash(txHash);
                }}
                className="pt-4 border-t border-[#0A0B0A]/10 space-y-2.5"
              >
                <label className="block text-[12px] font-medium text-[#5C615B]">
                  Already sent from another Celo wallet? Paste transaction hash to verify on-chain:
                </label>
                <div className="flex gap-2">
                  <input
                    value={txHash}
                    onChange={(e) => setTxHash(e.target.value)}
                    placeholder="0x..."
                    className="flex-1 border border-[#0A0B0A]/18 px-3 py-2 font-mono-tabular text-[12.5px]"
                  />
                  <button
                    type="submit"
                    disabled={submitting || !txHash.trim()}
                    className="px-4 py-2 text-[13px] font-semibold bg-[#D7FF32] text-[#0A0B0A] disabled:opacity-50"
                  >
                    Verify
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>

        <div className="flex items-center justify-center gap-2 text-[12px] text-[#5C615B]">
          <ShieldCheck className="w-4 h-4 text-[#146C43]" />
          <span>Direct to business treasury · Powered by Veyra on Celo</span>
        </div>
      </div>
    </div>
  );
}
