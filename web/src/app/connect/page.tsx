'use client';

import React, { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import {
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  KeyRound,
  Lock,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import { Navbar } from '@/components/Navbar';
import { VeyraMascot } from '@/components/VeyraMascot';
import { ReceiptCard, ReceiptQrGraphic } from '@/components/ReceiptCard';
import { apiRequest, getStoredAuthToken, setStoredAuthToken } from '@/lib/api';

type Step = 'auth' | 'business' | 'wallet' | 'ready';

function ConnectFlowInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const isNewBizMode = searchParams.get('newBusiness') === '1';

  const [step, setStep] = useState<Step>('auth');
  const [authMode, setAuthMode] = useState<'register' | 'login'>('register');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Step 1: Auth
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [whatsappPhone, setWhatsappPhone] = useState('');

  // Step 2: Business
  const [businessName, setBusinessName] = useState('');
  const [businessType, setBusinessType] = useState('general');
  const [denomination, setDenomination] = useState<'NGN' | 'USD'>('NGN');
  const [createdBusinessId, setCreatedBusinessId] = useState<string | null>(null);

  // Step 3: Wallet
  const [walletAddress, setWalletAddress] = useState<string | null>(null);
  const [oneTimeKey, setOneTimeKey] = useState<string | null>(null);

  useEffect(() => {
    const existingToken = getStoredAuthToken();
    if (existingToken && isNewBizMode) {
      setStep('business');
    }
  }, [isNewBizMode]);

  async function handleAuthSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      if (authMode === 'login') {
        const res = await apiRequest<{ token: string }>('/api/v1/auth/login', {
          method: 'POST',
          token: null,
          body: { email, password },
        });
        setStoredAuthToken(res.token);
        const bizList = await apiRequest<{ businesses: Array<{ id: string }> }>(
          '/api/v1/businesses',
          { token: res.token },
        );
        if (bizList.businesses.length > 0 && !isNewBizMode) {
          router.push('/dashboard');
          return;
        }
        setStep('business');
      } else {
        const res = await apiRequest<{ token: string }>('/api/v1/auth/register', {
          method: 'POST',
          token: null,
          body: {
            email,
            password,
            displayName,
            ...(whatsappPhone.trim() ? { whatsappPhone: whatsappPhone.trim() } : {}),
          },
        });
        setStoredAuthToken(res.token);
        setStep('business');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setLoading(false);
    }
  }

  async function handleBusinessSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await apiRequest<{ business: { id: string } }>('/api/v1/businesses', {
        method: 'POST',
        body: {
          name: businessName,
          businessType,
          operatingDenomination: denomination,
          timezone: 'Africa/Lagos',
        },
      });
      setCreatedBusinessId(res.business.id);
      setStep('wallet');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create business workspace');
    } finally {
      setLoading(false);
    }
  }

  async function handleProvisionWallet() {
    if (!createdBusinessId) return;
    setError(null);
    setLoading(true);
    try {
      const res = await apiRequest<{
        wallet: { wallet_address: string };
        oneTimeAdminPrivateKey?: string;
      }>(`/api/v1/businesses/${createdBusinessId}/wallet/provision`, {
        method: 'POST',
        body: {},
      });
      setWalletAddress(res.wallet.wallet_address);
      setOneTimeKey(res.oneTimeAdminPrivateKey ?? null);
      setStep('ready');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Wallet provisioning failed');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen w-full overflow-x-clip bg-[#F5F4EE] text-[#0A0B0A]">
      <Navbar mode="onboarding" />

      <main className="pt-28 md:pt-36 pb-20 px-4 sm:px-6 md:px-10 max-w-[1180px] w-full mx-auto">
        <div className="grid lg:grid-cols-12 gap-10 lg:gap-12 items-start">
          {/* Left editorial authority column */}
          <div className="lg:col-span-5 min-w-0 space-y-8">
            <div>
              <div className="font-mono-tabular text-[11.5px] uppercase tracking-[0.14em] text-[#5C615B] mb-3">
                Owner Onboarding
              </div>
              <h1 className="text-[36px] sm:text-[46px] font-semibold tracking-[-0.038em] leading-[1.04]">
                Set up your{' '}
                <span className="font-serif-editorial italic font-normal">isolated</span> business
                workspace.
              </h1>
              <p className="mt-4 text-[15.5px] leading-relaxed text-[#5C615B]">
                Every business receives its own Altana smart wallet on Celo, its own collection and
                treasury rules, and complete workspace isolation. You remain the administrator at
                every step.
              </p>
            </div>

            {/* Step progress indicator */}
            <div className="space-y-3 border-t border-[#0A0B0A]/10 pt-6">
              {[
                { id: 'auth', num: '01', label: 'Owner account & WhatsApp link' },
                { id: 'business', num: '02', label: 'Isolated business workspace' },
                { id: 'wallet', num: '03', label: 'Dedicated Celo treasury wallet' },
              ].map((s) => {
                const done =
                  (s.id === 'auth' && step !== 'auth') ||
                  (s.id === 'business' && (step === 'wallet' || step === 'ready')) ||
                  (s.id === 'wallet' && step === 'ready');
                const current = s.id === step;
                return (
                  <div
                    key={s.id}
                    className={`flex items-center gap-3 text-[14px] ${
                      current
                        ? 'text-[#0A0B0A] font-semibold'
                        : done
                          ? 'text-[#146C43]'
                          : 'text-[#7B807A]'
                    }`}
                  >
                    <span className="font-mono-tabular text-[12px] w-6">
                      {done ? '✓' : s.num}
                    </span>
                    <span>{s.label}</span>
                  </div>
                );
              })}
            </div>

            {/* Authority guarantee in unified dark ReceiptCard style */}
            <ReceiptCard
              variant="dark"
              top={
                <div className="space-y-3">
                  <div className="flex items-center gap-2 text-[12.5px] font-medium text-[#D7FF32]">
                    <ShieldCheck className="w-4 h-4" />
                    Owner Authority Guarantee
                  </div>
                  <p className="text-[13.5px] leading-relaxed text-[#F5F4EE]/75">
                    Veyra never pools business funds and never enables outgoing transfers by
                    default. Collection and treasury permissions stay separated and revocable in one
                    transaction.
                  </p>
                </div>
              }
              bottom={
                <div className="flex items-center justify-between text-[12px] text-[#F5F4EE]/65">
                  <span>Non-custodial Celo wallet</span>
                  <span className="font-mono-tabular text-[#D7FF32]">1 Business = 1 Wallet</span>
                </div>
              }
            />
          </div>

          {/* Right interactive perforated ReceiptCard */}
          <div className="lg:col-span-7 min-w-0">
            {step === 'auth' && (
              <form onSubmit={handleAuthSubmit}>
                <ReceiptCard
                  top={
                    <div className="space-y-6">
                      <div className="flex flex-wrap items-center justify-between gap-4">
                        <div>
                          <div className="text-[13px] text-[#5C615B]">Step 01 · Owner Access</div>
                          <h2 className="mt-0.5 text-[24px] font-semibold tracking-[-0.03em]">
                            {authMode === 'register' ? 'Create owner account' : 'Sign in to Veyra'}
                          </h2>
                        </div>
                        <div className="inline-flex rounded-full bg-[#F0EFEA] p-1">
                          <button
                            type="button"
                            onClick={() => setAuthMode('register')}
                            className={`px-4 py-1.5 rounded-full text-[12.5px] font-medium transition-colors ${
                              authMode === 'register'
                                ? 'bg-[#0A0B0A] text-[#F5F4EE]'
                                : 'text-[#5C615B] hover:text-[#0A0B0A]'
                            }`}
                          >
                            Register
                          </button>
                          <button
                            type="button"
                            onClick={() => setAuthMode('login')}
                            className={`px-4 py-1.5 rounded-full text-[12.5px] font-medium transition-colors ${
                              authMode === 'login'
                                ? 'bg-[#0A0B0A] text-[#F5F4EE]'
                                : 'text-[#5C615B] hover:text-[#0A0B0A]'
                            }`}
                          >
                            Sign in
                          </button>
                        </div>
                      </div>

                      {error && (
                        <div className="rounded-xl border border-[#B42318]/30 bg-[#B42318]/[0.06] text-[#B42318] px-4 py-3 text-[13.5px]">
                          {error}
                        </div>
                      )}

                      <div className="space-y-4">
                        {authMode === 'register' && (
                          <div>
                            <label className="block text-[12.5px] font-medium text-[#5C615B] mb-1.5">
                              Full name
                            </label>
                            <input
                              type="text"
                              required
                              value={displayName}
                              onChange={(e) => setDisplayName(e.target.value)}
                              placeholder="e.g. John Doe"
                              className="w-full rounded-xl border border-[#0A0B0A]/14 focus:border-[#0A0B0A] focus:outline-none px-4 py-3 text-[14.5px] bg-[#F5F4EE]/45"
                            />
                          </div>
                        )}

                        <div>
                          <label className="block text-[12.5px] font-medium text-[#5C615B] mb-1.5">
                            Work email
                          </label>
                          <input
                            type="email"
                            required
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            placeholder="you@company.com"
                            className="w-full rounded-xl border border-[#0A0B0A]/14 focus:border-[#0A0B0A] focus:outline-none px-4 py-3 text-[14.5px] bg-[#F5F4EE]/45"
                          />
                        </div>

                        <div>
                          <label className="block text-[12.5px] font-medium text-[#5C615B] mb-1.5">
                            Password
                          </label>
                          <input
                            type="password"
                            required
                            minLength={8}
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            placeholder="At least 8 characters"
                            className="w-full rounded-xl border border-[#0A0B0A]/14 focus:border-[#0A0B0A] focus:outline-none px-4 py-3 text-[14.5px] bg-[#F5F4EE]/45"
                          />
                        </div>

                        {authMode === 'register' && (
                          <div>
                            <label className="block text-[12.5px] font-medium text-[#5C615B] mb-1.5">
                              Owner WhatsApp number{' '}
                              <span className="text-[#7B807A] font-normal">
                                (optional — enables WhatsApp bot)
                              </span>
                            </label>
                            <input
                              type="tel"
                              value={whatsappPhone}
                              onChange={(e) => setWhatsappPhone(e.target.value)}
                              placeholder="+2348000000000"
                              className="w-full rounded-xl border border-[#0A0B0A]/14 focus:border-[#0A0B0A] focus:outline-none px-4 py-3 text-[14.5px] font-mono-tabular bg-[#F5F4EE]/45"
                            />
                          </div>
                        )}
                      </div>
                    </div>
                  }
                  bottom={
                    <div className="space-y-4">
                      <div className="flex items-center justify-between text-[12.5px] text-[#5C615B]">
                        <span>Multi-business ready</span>
                        <span>Isolated per workspace</span>
                      </div>
                      <button
                        type="submit"
                        disabled={loading}
                        className="veyra-connect-btn w-full rounded-full bg-[#0A0B0A] text-[#F5F4EE] py-3.5 px-6 text-[14.5px] font-medium inline-flex items-center justify-center gap-2 disabled:opacity-50"
                      >
                        <span>
                          {loading
                            ? 'Authenticating...'
                            : authMode === 'register'
                              ? 'Continue to Business Setup'
                              : 'Sign in to Workspace'}
                        </span>
                        <ArrowRight className="w-4 h-4 text-[#D7FF32]" />
                      </button>
                    </div>
                  }
                />
              </form>
            )}

            {step === 'business' && (
              <form onSubmit={handleBusinessSubmit}>
                <ReceiptCard
                  top={
                    <div className="space-y-6">
                      <div className="flex items-center justify-between">
                        <div>
                          <div className="text-[13px] text-[#5C615B]">Step 02 · Workspace</div>
                          <h2 className="mt-0.5 text-[24px] font-semibold tracking-[-0.03em]">
                            Create your business workspace
                          </h2>
                        </div>
                        <span className="px-3 py-1 rounded-full bg-[#F0EFEA] font-mono-tabular text-[12px] font-medium">
                          {denomination}
                        </span>
                      </div>

                      {error && (
                        <div className="rounded-xl border border-[#B42318]/30 bg-[#B42318]/[0.06] text-[#B42318] px-4 py-3 text-[13.5px]">
                          {error}
                        </div>
                      )}

                      <div className="space-y-4">
                        <div>
                          <label className="block text-[12.5px] font-medium text-[#5C615B] mb-1.5">
                            Business name
                          </label>
                          <input
                            type="text"
                            required
                            value={businessName}
                            onChange={(e) => setBusinessName(e.target.value)}
                            placeholder="e.g. Brightline Industrial Supply"
                            className="w-full rounded-xl border border-[#0A0B0A]/14 focus:border-[#0A0B0A] focus:outline-none px-4 py-3 text-[14.5px] bg-[#F5F4EE]/45"
                          />
                        </div>

                        <div className="grid sm:grid-cols-2 gap-4">
                          <div>
                            <label className="block text-[12.5px] font-medium text-[#5C615B] mb-1.5">
                              Operating currency
                            </label>
                            <select
                              value={denomination}
                              onChange={(e) => setDenomination(e.target.value as 'NGN' | 'USD')}
                              className="w-full rounded-xl border border-[#0A0B0A]/14 focus:border-[#0A0B0A] focus:outline-none px-4 py-3 text-[14.5px] bg-[#F5F4EE]/45"
                            >
                              <option value="NGN">NGN (settles in cNGN)</option>
                              <option value="USD">USD (settles in USD₮)</option>
                            </select>
                          </div>
                          <div>
                            <label className="block text-[12.5px] font-medium text-[#5C615B] mb-1.5">
                              Business segment
                            </label>
                            <select
                              value={businessType}
                              onChange={(e) => setBusinessType(e.target.value)}
                              className="w-full rounded-xl border border-[#0A0B0A]/14 focus:border-[#0A0B0A] focus:outline-none px-4 py-3 text-[14.5px] bg-[#F5F4EE]/45"
                            >
                              <option value="general">General / Services</option>
                              <option value="agency">Creative / Digital Agency</option>
                              <option value="wholesale">Wholesale / Distribution</option>
                              <option value="retail">Retail / Commerce</option>
                              <option value="property">Property / Rentals</option>
                            </select>
                          </div>
                        </div>
                      </div>
                    </div>
                  }
                  bottom={
                    <div className="space-y-4">
                      <div className="flex items-center justify-between text-[12.5px] text-[#5C615B]">
                        <span>Default policies seeded</span>
                        <span>Owner editable anytime</span>
                      </div>
                      <button
                        type="submit"
                        disabled={loading}
                        className="veyra-connect-btn w-full rounded-full bg-[#0A0B0A] text-[#F5F4EE] py-3.5 px-6 text-[14.5px] font-medium inline-flex items-center justify-center gap-2 disabled:opacity-50"
                      >
                        <span>
                          {loading ? 'Creating workspace...' : 'Continue to Treasury Wallet'}
                        </span>
                        <ArrowRight className="w-4 h-4 text-[#D7FF32]" />
                      </button>
                    </div>
                  }
                />
              </form>
            )}

            {step === 'wallet' && (
              <ReceiptCard
                top={
                  <div className="space-y-6">
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="text-[13px] text-[#5C615B]">Step 03 · Business Wallet</div>
                        <h2 className="mt-0.5 text-[24px] font-semibold tracking-[-0.03em]">
                          Provision dedicated treasury wallet
                        </h2>
                      </div>
                      <span className="px-3 py-1 rounded-full bg-[#F0EFEA] font-mono-tabular text-[12px] font-medium">
                        Celo
                      </span>
                    </div>

                    {error && (
                      <div className="rounded-xl border border-[#B42318]/30 bg-[#B42318]/[0.06] text-[#B42318] px-4 py-3 text-[13.5px]">
                        {error}
                      </div>
                    )}

                    <p className="text-[14.5px] text-[#5C615B]">
                      Creates a non-custodial Altana smart wallet strictly for{' '}
                      <strong className="text-[#0A0B0A]">{businessName}</strong> on Celo.
                    </p>

                    <div className="grid sm:grid-cols-2 gap-4 text-[13px]">
                      <div className="rounded-2xl border border-[#0A0B0A]/10 p-4 bg-[#F5F4EE]/55 space-y-1.5">
                        <Wallet className="w-4 h-4 text-[#0A0B0A]" />
                        <div className="font-semibold">Direct Settlement</div>
                        <p className="text-[#5C615B]">
                          Debtor cNGN and USD₮ payments settle straight into this wallet.
                        </p>
                      </div>
                      <div className="rounded-2xl border border-[#0A0B0A]/10 p-4 bg-[#F5F4EE]/55 space-y-1.5">
                        <KeyRound className="w-4 h-4 text-[#0A0B0A]" />
                        <div className="font-semibold">Zero Default Spending</div>
                        <p className="text-[#5C615B]">
                          Conversions stay off until you explicitly grant a scoped session.
                        </p>
                      </div>
                    </div>
                  </div>
                }
                bottom={
                  <button
                    type="button"
                    onClick={handleProvisionWallet}
                    disabled={loading}
                    className="veyra-connect-btn w-full rounded-full bg-[#0A0B0A] text-[#F5F4EE] py-3.5 px-6 text-[14.5px] font-medium inline-flex items-center justify-center gap-2 disabled:opacity-50"
                  >
                    <Lock className="w-4 h-4 text-[#D7FF32]" />
                    <span>
                      {loading
                        ? 'Provisioning Dedicated Celo Wallet...'
                        : 'Provision Dedicated Celo Wallet'}
                    </span>
                  </button>
                }
              />
            )}

            {step === 'ready' && (
              <ReceiptCard
                top={
                  <div className="space-y-5">
                    <div className="flex items-center justify-between gap-4">
                      <div>
                        <div className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-[#146C43]">
                          <CheckCircle2 className="w-4 h-4" />
                          Workspace Live on Celo
                        </div>
                        <h2 className="mt-1 text-[26px] font-semibold tracking-[-0.03em]">
                          {businessName} is ready.
                        </h2>
                      </div>
                      <VeyraMascot reaction="celebrate" size={88} />
                    </div>

                    <div className="rounded-2xl border border-[#0A0B0A]/10 bg-[#F5F4EE]/60 p-4 space-y-2.5">
                      <div className="text-[12px] text-[#5C615B]">
                        Dedicated Celo Treasury Wallet
                      </div>
                      <div className="font-mono-tabular text-[13px] break-all font-medium text-[#0A0B0A]">
                        {walletAddress}
                      </div>
                      {oneTimeKey && (
                        <div className="pt-3 border-t border-[#0A0B0A]/10">
                          <div className="text-[12px] font-semibold text-[#B42318]">
                            Save your one-time owner admin key (never stored on Veyra servers):
                          </div>
                          <div className="mt-1.5 rounded-lg font-mono-tabular text-[11.5px] break-all bg-white border border-[#0A0B0A]/14 p-2.5 select-all">
                            {oneTimeKey}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                }
                bottom={
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="text-[12px] text-[#5C615B]">Status</div>
                        <div className="text-[14.5px] font-semibold text-[#146C43]">
                          Operational
                        </div>
                      </div>
                      <ReceiptQrGraphic seed={walletAddress ?? 'VEYRA'} size={56} />
                    </div>
                    <Link
                      href="/dashboard"
                      className="veyra-connect-btn w-full rounded-full bg-[#0A0B0A] text-[#F5F4EE] py-3.5 px-6 text-[14.5px] font-medium inline-flex items-center justify-center gap-2"
                    >
                      <span>Enter Business Dashboard</span>
                      <ArrowUpRight className="w-4 h-4 text-[#D7FF32]" />
                    </Link>
                  </div>
                }
              />
            )}
          </div>
        </div>
      </main>
    </div>
  );
}

export default function ConnectPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#F5F4EE]" />}>
      <ConnectFlowInner />
    </Suspense>
  );
}
