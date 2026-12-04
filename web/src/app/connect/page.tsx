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
    <div className="min-h-screen bg-[#F5F4EE] text-[#0A0B0A]">
      <Navbar mode="onboarding" />

      <main className="pt-28 md:pt-36 pb-20 px-6 md:px-10 max-w-[1180px] mx-auto">
        <div className="grid lg:grid-cols-12 gap-12 items-start">
          {/* Left editorial authority column */}
          <div className="lg:col-span-5 space-y-8">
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
                { id: 'wallet', num: '03', label: 'Dedicated Altana Celo treasury wallet' },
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

            {/* Authority guarantee box */}
            <div className="bg-[#0A0B0A] text-[#F5F4EE] p-6 space-y-3">
              <div className="flex items-center gap-2 font-mono-tabular text-[11px] uppercase tracking-[0.12em] text-[#D7FF32]">
                <ShieldCheck className="w-4 h-4" />
                Owner Authority Guarantee
              </div>
              <p className="text-[13.5px] leading-relaxed text-[#F5F4EE]/75">
                Veyra never pools business funds and never enables arbitrary outgoing transfers by
                default. Collection and treasury conversion permissions remain separated and
                revocable in one transaction.
              </p>
            </div>
          </div>

          {/* Right interactive card */}
          <div className="lg:col-span-7">
            <div className="bg-white border border-[#0A0B0A]/14 p-7 sm:p-10 shadow-[0_32px_72px_-36px_rgba(10,11,10,0.2)]">
              {error && (
                <div className="mb-6 border border-[#B42318]/30 bg-[#B42318]/[0.06] text-[#B42318] px-4 py-3 text-[13.5px]">
                  {error}
                </div>
              )}

              {step === 'auth' && (
                <div>
                  <div className="flex items-center justify-between border-b border-[#0A0B0A]/10 pb-5 mb-7">
                    <div>
                      <h2 className="text-[22px] font-semibold tracking-[-0.025em]">
                        {authMode === 'register' ? 'Create owner account' : 'Sign in to Veyra'}
                      </h2>
                      <p className="text-[13.5px] text-[#5C615B] mt-1">
                        {authMode === 'register'
                          ? 'Manage one or more isolated businesses from one login.'
                          : 'Return to your live workspaces and Celo treasury.'}
                      </p>
                    </div>
                    <div className="flex border border-[#0A0B0A]/14">
                      <button
                        type="button"
                        onClick={() => setAuthMode('register')}
                        className={`px-3 py-1.5 text-[12.5px] font-medium ${
                          authMode === 'register'
                            ? 'bg-[#0A0B0A] text-[#F5F4EE]'
                            : 'text-[#5C615B]'
                        }`}
                      >
                        Register
                      </button>
                      <button
                        type="button"
                        onClick={() => setAuthMode('login')}
                        className={`px-3 py-1.5 text-[12.5px] font-medium ${
                          authMode === 'login' ? 'bg-[#0A0B0A] text-[#F5F4EE]' : 'text-[#5C615B]'
                        }`}
                      >
                        Sign in
                      </button>
                    </div>
                  </div>

                  <form onSubmit={handleAuthSubmit} className="space-y-5">
                    {authMode === 'register' && (
                      <div>
                        <label className="block text-[12.5px] font-medium text-[#0A0B0A] mb-1.5">
                          Full name
                        </label>
                        <input
                          type="text"
                          required
                          value={displayName}
                          onChange={(e) => setDisplayName(e.target.value)}
                          placeholder="e.g. Opeyemi Moses"
                          className="w-full border border-[#0A0B0A]/18 focus:border-[#0A0B0A] focus:outline-none px-4 py-3 text-[14.5px] bg-[#F5F4EE]/35"
                        />
                      </div>
                    )}

                    <div>
                      <label className="block text-[12.5px] font-medium text-[#0A0B0A] mb-1.5">
                        Work email
                      </label>
                      <input
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="you@company.com"
                        className="w-full border border-[#0A0B0A]/18 focus:border-[#0A0B0A] focus:outline-none px-4 py-3 text-[14.5px] bg-[#F5F4EE]/35"
                      />
                    </div>

                    <div>
                      <label className="block text-[12.5px] font-medium text-[#0A0B0A] mb-1.5">
                        Password
                      </label>
                      <input
                        type="password"
                        required
                        minLength={8}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="At least 8 characters"
                        className="w-full border border-[#0A0B0A]/18 focus:border-[#0A0B0A] focus:outline-none px-4 py-3 text-[14.5px] bg-[#F5F4EE]/35"
                      />
                    </div>

                    {authMode === 'register' && (
                      <div>
                        <label className="block text-[12.5px] font-medium text-[#0A0B0A] mb-1.5">
                          Owner WhatsApp number{' '}
                          <span className="text-[#7B807A] font-normal">
                            (optional — enables direct WhatsApp bot control)
                          </span>
                        </label>
                        <input
                          type="tel"
                          value={whatsappPhone}
                          onChange={(e) => setWhatsappPhone(e.target.value)}
                          placeholder="+2348167367340"
                          className="w-full border border-[#0A0B0A]/18 focus:border-[#0A0B0A] focus:outline-none px-4 py-3 text-[14.5px] font-mono-tabular bg-[#F5F4EE]/35"
                        />
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={loading}
                      className="veyra-connect-btn w-full bg-[#0A0B0A] text-[#F5F4EE] py-3.5 px-6 text-[14.5px] font-medium inline-flex items-center justify-center gap-2 disabled:opacity-50"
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
                  </form>
                </div>
              )}

              {step === 'business' && (
                <div>
                  <div className="border-b border-[#0A0B0A]/10 pb-5 mb-7">
                    <h2 className="text-[22px] font-semibold tracking-[-0.025em]">
                      Create your business workspace
                    </h2>
                    <p className="text-[13.5px] text-[#5C615B] mt-1">
                      Default collection, arrangement, and conservative treasury policies will be
                      seeded for this business.
                    </p>
                  </div>

                  <form onSubmit={handleBusinessSubmit} className="space-y-5">
                    <div>
                      <label className="block text-[12.5px] font-medium text-[#0A0B0A] mb-1.5">
                        Business name
                      </label>
                      <input
                        type="text"
                        required
                        value={businessName}
                        onChange={(e) => setBusinessName(e.target.value)}
                        placeholder="e.g. Brightline Industrial Supply"
                        className="w-full border border-[#0A0B0A]/18 focus:border-[#0A0B0A] focus:outline-none px-4 py-3 text-[14.5px] bg-[#F5F4EE]/35"
                      />
                    </div>

                    <div className="grid sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-[12.5px] font-medium text-[#0A0B0A] mb-1.5">
                          Operating denomination
                        </label>
                        <select
                          value={denomination}
                          onChange={(e) => setDenomination(e.target.value as 'NGN' | 'USD')}
                          className="w-full border border-[#0A0B0A]/18 focus:border-[#0A0B0A] focus:outline-none px-4 py-3 text-[14.5px] bg-[#F5F4EE]/35"
                        >
                          <option value="NGN">NGN (settles in cNGN on Celo)</option>
                          <option value="USD">USD (settles in USD₮ on Celo)</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[12.5px] font-medium text-[#0A0B0A] mb-1.5">
                          Business segment
                        </label>
                        <select
                          value={businessType}
                          onChange={(e) => setBusinessType(e.target.value)}
                          className="w-full border border-[#0A0B0A]/18 focus:border-[#0A0B0A] focus:outline-none px-4 py-3 text-[14.5px] bg-[#F5F4EE]/35"
                        >
                          <option value="general">General / Services</option>
                          <option value="agency">Creative / Digital Agency</option>
                          <option value="wholesale">Wholesale / Distribution</option>
                          <option value="retail">Retail / Commerce</option>
                          <option value="property">Property / Rentals</option>
                        </select>
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={loading}
                      className="veyra-connect-btn w-full bg-[#0A0B0A] text-[#F5F4EE] py-3.5 px-6 text-[14.5px] font-medium inline-flex items-center justify-center gap-2 disabled:opacity-50"
                    >
                      <span>{loading ? 'Creating workspace...' : 'Continue to Treasury Wallet'}</span>
                      <ArrowRight className="w-4 h-4 text-[#D7FF32]" />
                    </button>
                  </form>
                </div>
              )}

              {step === 'wallet' && (
                <div className="space-y-6">
                  <div className="border-b border-[#0A0B0A]/10 pb-5">
                    <h2 className="text-[22px] font-semibold tracking-[-0.025em]">
                      Provision dedicated Altana treasury wallet
                    </h2>
                    <p className="text-[13.5px] text-[#5C615B] mt-1">
                      Creates a non-custodial Altana smart account strictly for{' '}
                      <strong className="text-[#0A0B0A]">{businessName}</strong> on Celo Mainnet
                      (Chain 42220).
                    </p>
                  </div>

                  <div className="grid sm:grid-cols-2 gap-4 text-[13px]">
                    <div className="border border-[#0A0B0A]/12 p-4 bg-[#F5F4EE]/45 space-y-1.5">
                      <Wallet className="w-4 h-4 text-[#0A0B0A]" />
                      <div className="font-semibold">Direct Settlement</div>
                      <p className="text-[#5C615B]">
                        Debtor cNGN and USD₮ payments settle directly into this address — never a
                        platform wallet.
                      </p>
                    </div>
                    <div className="border border-[#0A0B0A]/12 p-4 bg-[#F5F4EE]/45 space-y-1.5">
                      <KeyRound className="w-4 h-4 text-[#0A0B0A]" />
                      <div className="font-semibold">Zero Default Spending</div>
                      <p className="text-[#5C615B]">
                        Treasury conversion starts disabled until you explicitly grant a scoped
                        Altana session key.
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={handleProvisionWallet}
                    disabled={loading}
                    className="veyra-connect-btn w-full bg-[#0A0B0A] text-[#F5F4EE] py-4 px-6 text-[15px] font-medium inline-flex items-center justify-center gap-2 disabled:opacity-50"
                  >
                    <Lock className="w-4 h-4 text-[#D7FF32]" />
                    <span>
                      {loading
                        ? 'Provisioning Altana Smart Wallet on Celo...'
                        : 'Provision Dedicated Celo Wallet'}
                    </span>
                  </button>
                </div>
              )}

              {step === 'ready' && (
                <div className="space-y-6">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="inline-flex items-center gap-2 text-[12px] font-mono-tabular uppercase tracking-[0.1em] text-[#146C43]">
                        <CheckCircle2 className="w-4 h-4" />
                        Workspace Operational on Celo Mainnet
                      </div>
                      <h2 className="mt-2 text-[26px] font-semibold tracking-[-0.03em]">
                        {businessName} is ready.
                      </h2>
                    </div>
                    <VeyraMascot reaction="celebrate" size={92} />
                  </div>

                  <div className="border border-[#0A0B0A]/14 bg-[#F5F4EE]/60 p-5 space-y-3">
                    <div className="text-[11px] font-mono-tabular uppercase tracking-[0.1em] text-[#5C615B]">
                      Dedicated Altana Smart Wallet (Celo 42220)
                    </div>
                    <div className="font-mono-tabular text-[13.5px] break-all font-medium text-[#0A0B0A]">
                      {walletAddress}
                    </div>
                    {oneTimeKey && (
                      <div className="pt-3 border-t border-[#0A0B0A]/10">
                        <div className="text-[11.5px] font-semibold text-[#B42318]">
                          Save your one-time owner admin key now (never stored on Veyra servers):
                        </div>
                        <div className="mt-1.5 font-mono-tabular text-[11.5px] break-all bg-white border border-[#0A0B0A]/14 p-2.5 select-all">
                          {oneTimeKey}
                        </div>
                      </div>
                    )}
                  </div>

                  <Link
                    href="/dashboard"
                    className="veyra-connect-btn w-full bg-[#0A0B0A] text-[#F5F4EE] py-4 px-6 text-[15px] font-medium inline-flex items-center justify-center gap-2"
                  >
                    <span>Enter Business Dashboard</span>
                    <ArrowUpRight className="w-4 h-4 text-[#D7FF32]" />
                  </Link>
                </div>
              )}
            </div>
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
