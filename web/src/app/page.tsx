'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  CheckCircle2,
  ExternalLink,
  KeyRound,
  Lock,
  MessageSquare,
  PauseCircle,
  RefreshCw,
  Shield,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import { Navbar } from '@/components/Navbar';
import { VeyraLogo } from '@/components/VeyraLogo';
import { VeyraMascot, type MascotReaction } from '@/components/VeyraMascot';
import { Reveal } from '@/components/Reveal';
import { StackedCards } from '@/components/StackedCards';
import { ProductShowcase } from '@/components/ProductShowcase';
import { Footer } from '@/components/Footer';
import { apiRequest } from '@/lib/api';

interface LiveIntegrationSnapshot {
  celo?: { chainId: number; blockNumber: string };
  textileFx?: { status: string; venue?: string };
  altana?: { chainId: number; feeCurrencies: Array<{ symbol: string }> };
}

interface TextileLiveQuote {
  sellAmount: string;
  buyAmount: string;
  feeAmount: string;
  availableSellAmount: string;
}

export default function LandingPage() {
  const [mascotReaction, setMascotReaction] = useState<MascotReaction>('idle');
  const [liveSnapshot, setLiveSnapshot] = useState<LiveIntegrationSnapshot | null>(null);
  const [liveQuote, setLiveQuote] = useState<TextileLiveQuote | null>(null);
  const [fxAmountUsdt, setFxAmountUsdt] = useState('100');

  // Fetch REAL live Celo + Altana + Textile FX status from our deployed backend (zero mocks!)
  useEffect(() => {
    let mounted = true;
    apiRequest<LiveIntegrationSnapshot>('/api/v1/health/live-integrations', { token: null })
      .then((res) => {
        if (mounted) setLiveSnapshot(res);
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);

  // Live real Textile FX v2 indicative preview (USD₮ -> cNGN on Celo 42220)
  useEffect(() => {
    const parsed = Number(fxAmountUsdt);
    if (!Number.isFinite(parsed) || parsed < 1 || parsed > 25000) return;
    const rawUnits = BigInt(Math.round(parsed * 1_000_000)).toString();
    const timer = setTimeout(() => {
      fetch('https://api.textilecredit.com/v2/rfq/preview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chainId: 42220,
          sellToken: '0x48065fbBE25f71C9282ddf5e1cD6D6A887483D5e',
          buyToken: '0xF6829D7393dAe24509eb1E52eE8e572e2E271a4f',
          sellAmount: rawUnits,
        }),
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (d?.data?.buyAmount) {
            setLiveQuote(d.data as TextileLiveQuote);
          }
        })
        .catch(() => {});
    }, 280);
    return () => clearTimeout(timer);
  }, [fxAmountUsdt]);

  return (
    <div className="min-h-screen bg-[#F5F4EE] text-[#0A0B0A]">
      <Navbar
        mode="landing"
        onConnectHover={(hovering) => setMascotReaction(hovering ? 'flutter' : 'idle')}
      />

      <main>
        {/* ================================================================
            SECTION 1: HERO — Editorial Centrepiece + Perched 3D Hummingbird
            ================================================================ */}
        <section className="relative pt-32 sm:pt-36 md:pt-44 pb-20 md:pb-28 px-6 md:px-10 max-w-[1380px] mx-auto">
          {/* Upper subtle floating Veyra mark */}
          <div className="flex items-center justify-between mb-12 md:mb-16">
            <div className="animate-veyra-float inline-flex items-center gap-3">
              <VeyraLogo size="sm" showWordmark={false} />
              <span className="font-mono-tabular text-[12px] uppercase tracking-[0.14em] text-[#5C615B]">
                Revenue & Treasury Operator · Celo Mainnet
              </span>
            </div>
            {liveSnapshot?.celo && (
              <div className="hidden md:flex items-center gap-2 font-mono-tabular text-[12px] text-[#5C615B]">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#146C43]" />
                <span>
                  Celo Block #{Number(liveSnapshot.celo.blockNumber).toLocaleString()} · ERC-8004
                  #10237
                </span>
              </div>
            )}
          </div>

          {/* Editorial Headline with Pixar-Quality Hummingbird Perched Directly on Line 1 */}
          <div className="relative max-w-[1140px] pt-14 sm:pt-20 md:pt-24">
            <h1 className="text-[42px] sm:text-[64px] md:text-[84px] lg:text-[98px] font-semibold tracking-[-0.045em] leading-[1.0] text-[#0A0B0A]">
              <span className="block">
                Turn{' '}
                <span className="relative inline-block">
                  {/* Pixar-quality 3D hummingbird perched directly atop "money" in open sky */}
                  <span
                    className="absolute -top-[70px] sm:-top-[92px] md:-top-[110px] lg:-top-[120px] right-0 sm:right-2 z-20"
                    aria-hidden="true"
                  >
                    <VeyraMascot
                      reaction={mascotReaction}
                      size={92}
                      className="sm:scale-125 md:scale-[1.4] origin-bottom"
                    />
                  </span>
                  money
                </span>
              </span>
              <span className="block">
                owed into{' '}
                <span className="font-serif-editorial italic font-normal text-[#0A0B0A]">
                  verified
                </span>
              </span>
              <span className="block">
                business{' '}
                <span className="relative inline-block">
                  <span className="relative z-10">treasury.</span>
                  <span
                    aria-hidden="true"
                    className="absolute left-0 right-0 bottom-1.5 sm:bottom-2.5 md:bottom-3.5 h-3 sm:h-4 md:h-5 bg-[#D7FF32] -z-0"
                  />
                </span>
              </span>
            </h1>
          </div>

          {/* Subcopy + Signature Connect CTA */}
          <div className="mt-10 md:mt-14 grid md:grid-cols-12 gap-8 items-end">
            <div className="md:col-span-6">
              <p className="text-[17px] sm:text-[19px] leading-[1.55] text-[#5C615B] max-w-[540px]">
                Tell Veyra who owes your business money. It follows up within your rules, collects
                fixed-amount Celo payments directly into your dedicated Altana wallet, verifies
                every settlement on-chain, and converts assets only under your authority.
              </p>
            </div>

            <div className="md:col-span-6 flex flex-wrap items-center md:justify-end gap-4">
              <Link
                href="/connect"
                onMouseEnter={() => setMascotReaction('flutter')}
                onMouseLeave={() => setMascotReaction('idle')}
                className="veyra-connect-btn group inline-flex items-center gap-3 bg-[#0A0B0A] text-[#F5F4EE] px-7 py-4 text-[15px] font-medium rounded-[10px]"
              >
                <span>Connect your business</span>
                <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-[#D7FF32] text-[#0A0B0A] transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5">
                  <ArrowUpRight className="w-4 h-4 stroke-[2.4]" />
                </span>
              </Link>

              <a
                href="#how-it-works"
                onMouseEnter={() => setMascotReaction('curious')}
                onMouseLeave={() => setMascotReaction('idle')}
                className="inline-flex items-center gap-2 px-6 py-4 text-[15px] font-medium text-[#0A0B0A] border border-[#0A0B0A]/18 bg-white hover:border-[#0A0B0A] transition-colors rounded-[10px]"
              >
                <span>See how it works</span>
                <ArrowRight className="w-4 h-4" />
              </a>
            </div>
          </div>

          {/* Layered Hero Product Composition */}
          <Reveal variant="scale" delayMs={120} className="mt-16 md:mt-20">
            <div
              onMouseEnter={() => setMascotReaction('curious')}
              onMouseLeave={() => setMascotReaction('idle')}
              className="grid lg:grid-cols-12 border border-[#0A0B0A]/14 bg-white shadow-[0_40px_90px_-42px_rgba(10,11,10,0.22)]"
            >
              {/* Left 7 cols: Live operational summary */}
              <div className="lg:col-span-7 p-7 sm:p-10 border-b lg:border-b-0 lg:border-r border-[#0A0B0A]/10 flex flex-col justify-between">
                <div className="flex items-center justify-between gap-4">
                  <span className="font-mono-tabular text-[11px] uppercase tracking-[0.12em] text-[#5C615B]">
                    Connected Financial Workflow · Live Architecture
                  </span>
                  <span className="font-mono-tabular text-[11px] text-[#146C43] font-medium">
                    Zero Pooled Funds
                  </span>
                </div>

                <div className="my-8 grid sm:grid-cols-3 gap-6">
                  <div>
                    <div className="text-[12px] text-[#5C615B]">Verified Treasury</div>
                    <div className="mt-1.5 font-mono-tabular text-[26px] font-semibold tracking-[-0.03em]">
                      ₦4,820,000
                    </div>
                    <div className="mt-1 text-[11.5px] text-[#146C43]">On-chain authoritative</div>
                  </div>
                  <div>
                    <div className="text-[12px] text-[#5C615B]">Unpaid Receivables</div>
                    <div className="mt-1.5 font-mono-tabular text-[26px] font-semibold tracking-[-0.03em]">
                      ₦2,140,000
                    </div>
                    <div className="mt-1 text-[11.5px] text-[#5C615B]">Tracked separately</div>
                  </div>
                  <div>
                    <div className="text-[12px] text-[#5C615B]">Promised Inflows</div>
                    <div className="mt-1.5 font-mono-tabular text-[26px] font-semibold tracking-[-0.03em] text-[#9A6700]">
                      ₦620,000
                    </div>
                    <div className="mt-1 text-[11.5px] text-[#9A6700]">Never counted as cash</div>
                  </div>
                </div>

                <div className="pt-5 border-t border-[#0A0B0A]/10 flex flex-wrap items-center justify-between gap-3 text-[12.5px] text-[#5C615B]">
                  <span>Illustrative workspace figures · Live Celo rails underneath</span>
                  <span className="font-mono-tabular text-[#0A0B0A]">
                    cNGN · USD₮ · Textile FX v2
                  </span>
                </div>
              </div>

              {/* Right 5 cols: Dark live owner chat snippet */}
              <div className="lg:col-span-5 bg-[#0A0B0A] text-[#F5F4EE] p-7 sm:p-10 flex flex-col justify-between">
                <div className="flex items-center justify-between">
                  <span className="font-mono-tabular text-[11px] uppercase tracking-[0.12em] text-[#D7FF32]">
                    WhatsApp Owner Operator
                  </span>
                  <MessageSquare className="w-4 h-4 text-[#D7FF32]" />
                </div>

                <div className="my-6 space-y-3.5 text-[13.5px]">
                  <div className="bg-[#181A18] border border-[#F5F4EE]/10 px-4 py-3 text-[#F5F4EE]/90">
                    “Add a receivable for Brightline Stores. They owe NGN 850,000 due Dec 10,
                    WhatsApp +234 809 123 4567, settle in cNGN.”
                  </div>
                  <div className="bg-[#D7FF32] text-[#0A0B0A] px-4 py-3 font-medium">
                    Recorded NGN 850,000.00 for Brightline Stores (cNGN on Celo). Fixed checkout
                    link VEY-9F3K2A81 is ready — want me to send it within policy?
                  </div>
                </div>

                <div className="pt-4 border-t border-[#F5F4EE]/12 flex items-center justify-between text-[12px] text-[#F5F4EE]/60">
                  <span>Groq tool calling + deterministic policy engine</span>
                  <span className="font-mono-tabular text-[#D7FF32]">Live</span>
                </div>
              </div>
            </div>
          </Reveal>
        </section>

        {/* ================================================================
            SECTION 2: THE PROBLEM — Paper Revenue vs. Usable Liquidity
            ================================================================ */}
        <section className="py-24 md:py-32 px-6 md:px-10 max-w-[1380px] mx-auto border-t border-[#0A0B0A]/10">
          <div className="grid lg:grid-cols-12 gap-12 items-start">
            <Reveal variant="clip" className="lg:col-span-5">
              <div className="font-mono-tabular text-[11.5px] uppercase tracking-[0.14em] text-[#5C615B] mb-4">
                01 / The Problem
              </div>
              <h2 className="text-[36px] sm:text-[48px] font-semibold tracking-[-0.035em] leading-[1.06]">
                Most businesses don’t have a sales problem. They have a{' '}
                <span className="font-serif-editorial italic font-normal">collection gap.</span>
              </h2>
            </Reveal>

            <div className="lg:col-span-7 space-y-8">
              <Reveal variant="rise" delayMs={80}>
                <p className="text-[17px] leading-[1.65] text-[#5C615B]">
                  Invoices live in spreadsheets, follow-ups live in forgotten chat threads, and
                  debtor screenshots masquerade as settled funds. Between money earned and money
                  actually verified in the treasury, businesses lose weeks of liquidity and hours of
                  owner attention.
                </p>
              </Reveal>

              <div className="grid sm:grid-cols-3 gap-5 pt-2">
                {[
                  {
                    title: 'Promises ≠ Cash',
                    body: 'Verbal commitments and pending transfers get mixed into mental cash balances, causing surprise shortfalls.',
                  },
                  {
                    title: 'Manual Chasing',
                    body: 'Founders spend evenings following up on overdue balances without consistent escalation rules.',
                  },
                  {
                    title: 'Unverified Proof',
                    body: 'Screenshots and transfer claims create reconciliation errors and duplicate accounting entries.',
                  },
                ].map((item, idx) => (
                  <Reveal key={item.title} variant="rise" delayMs={120 + idx * 90}>
                    <div className="veyra-surface-hover bg-white border border-[#0A0B0A]/10 p-6 h-full">
                      <div className="font-mono-tabular text-[11px] text-[#7B807A] mb-3">
                        0{idx + 1}
                      </div>
                      <h3 className="text-[16px] font-semibold tracking-[-0.02em] text-[#0A0B0A]">
                        {item.title}
                      </h3>
                      <p className="mt-2.5 text-[13.5px] leading-relaxed text-[#5C615B]">
                        {item.body}
                      </p>
                    </div>
                  </Reveal>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* ================================================================
            SECTION 3: THE VEYRA APPROACH — Deep Ink Architectural Chapter
            ================================================================ */}
        <section className="bg-[#0A0B0A] text-[#F5F4EE] py-24 md:py-32 px-6 md:px-10">
          <div className="max-w-[1380px] mx-auto">
            <Reveal variant="clip">
              <div className="font-mono-tabular text-[11.5px] uppercase tracking-[0.14em] text-[#D7FF32] mb-5">
                02 / The Veyra Approach
              </div>
              <h2 className="text-[36px] sm:text-[54px] md:text-[64px] font-semibold tracking-[-0.04em] leading-[1.03] max-w-[960px]">
                Not an invoicing app. Not a reminder bot.{' '}
                <span className="text-[#F5F4EE]/55">
                  One connected financial operating loop.
                </span>
              </h2>
            </Reveal>

            <div className="mt-16 grid md:grid-cols-4 border-t border-[#F5F4EE]/12">
              {[
                {
                  step: '01',
                  heading: 'Deterministic math',
                  text: 'LLMs understand language and draft messages. Application logic owns every balance, limit, reconciliation, and forecast.',
                },
                {
                  step: '02',
                  heading: 'On-chain authority',
                  text: 'Only independently verified Celo transaction receipts and ERC-20 Transfer logs can mark a receivable paid.',
                },
                {
                  step: '03',
                  heading: 'Decoupled treasury FX',
                  text: 'A received collection stays paid even if a later conversion quote expires. Funds are never stranded.',
                },
                {
                  step: '04',
                  heading: 'Fail-closed authority',
                  text: 'Every business owns its own Altana smart wallet. Revoke an agent session in one transaction at any time.',
                },
              ].map((col, idx) => (
                <Reveal key={col.step} variant="rise" delayMs={idx * 90}>
                  <div className="pt-8 pb-4 md:pr-8 md:border-r last:border-r-0 border-[#F5F4EE]/12 h-full">
                    <div className="font-mono-tabular text-[12px] text-[#D7FF32] mb-4">
                      {col.step}
                    </div>
                    <h3 className="text-[18px] font-semibold tracking-[-0.02em] text-[#F5F4EE]">
                      {col.heading}
                    </h3>
                    <p className="mt-3 text-[14px] leading-relaxed text-[#F5F4EE]/68">
                      {col.text}
                    </p>
                  </div>
                </Reveal>
              ))}
            </div>
          </div>
        </section>

        {/* ================================================================
            SECTION 4: HOW IT WORKS — Interactive Layered Stacked Cards
            ================================================================ */}
        <section
          id="how-it-works"
          className="py-24 md:py-32 px-6 md:px-10 max-w-[1380px] mx-auto"
        >
          <Reveal variant="clip" className="mb-14">
            <div className="font-mono-tabular text-[11.5px] uppercase tracking-[0.14em] text-[#5C615B] mb-4">
              03 / How It Works
            </div>
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
              <h2 className="text-[36px] sm:text-[50px] font-semibold tracking-[-0.038em] leading-[1.04] max-w-[700px]">
                Five verifiable stages from{' '}
                <span className="font-serif-editorial italic font-normal">invoice to liquidity.</span>
              </h2>
              <p className="text-[15px] text-[#5C615B] max-w-sm">
                Step through the stacked workflow deck below. Every stage leaves an immutable,
                owner-visible audit trail.
              </p>
            </div>
          </Reveal>

          <Reveal variant="scale" delayMs={100}>
            <StackedCards
              onInteract={() => {
                setMascotReaction('curious');
                setTimeout(() => setMascotReaction('idle'), 900);
              }}
            />
          </Reveal>
        </section>

        {/* ================================================================
            SECTION 5: PRODUCT SHOWCASE — Real Interface System
            ================================================================ */}
        <section
          id="product-showcase"
          className="py-24 md:py-32 px-6 md:px-10 max-w-[1380px] mx-auto border-t border-[#0A0B0A]/10"
        >
          <Reveal variant="clip" className="mb-12">
            <div className="font-mono-tabular text-[11.5px] uppercase tracking-[0.14em] text-[#5C615B] mb-4">
              04 / Product Showcase
            </div>
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
              <h2 className="text-[36px] sm:text-[50px] font-semibold tracking-[-0.038em] leading-[1.05] max-w-[720px]">
                One calm command centre across receivables, treasury, and outlook.
              </h2>
              <p className="text-[15px] text-[#5C615B] max-w-md">
                Explore the interactive views below. Every number uses tabular precision and
                explicitly separates verified funds from unpaid promises.
              </p>
            </div>
          </Reveal>

          <Reveal variant="scale" delayMs={90}>
            <ProductShowcase />
          </Reveal>
        </section>

        {/* ================================================================
            SECTION 6: CONVERSATIONAL EXPERIENCE — Natural Language & WhatsApp
            ================================================================ */}
        <section className="py-24 md:py-32 px-6 md:px-10 max-w-[1380px] mx-auto border-t border-[#0A0B0A]/10">
          <div className="grid lg:grid-cols-12 gap-12 items-center">
            <Reveal variant="rise" className="lg:col-span-5 space-y-6">
              <div className="font-mono-tabular text-[11.5px] uppercase tracking-[0.14em] text-[#5C615B]">
                05 / Conversational Interface
              </div>
              <h2 className="text-[34px] sm:text-[46px] font-semibold tracking-[-0.035em] leading-[1.06]">
                Run revenue ops directly from WhatsApp or chat.
              </h2>
              <p className="text-[16px] leading-[1.65] text-[#5C615B]">
                Natural language is an interface, never an authority bypass. When you message Veyra
                to record a receivable, it parses a structured draft, validates currency decimals,
                checks for duplicates, and asks for any missing required field instead of guessing.
              </p>
              <ul className="space-y-3 pt-2 text-[14.5px] text-[#0A0B0A]">
                {[
                  'Two-way WhatsApp Business Cloud API owner chat + debtor reply routing',
                  'Bulk CSV import with preview, validation, and duplicate flagging',
                  'Server-validated narrow tools — the LLM can never mutate balances directly',
                ].map((line) => (
                  <li key={line} className="flex items-start gap-2.5">
                    <Check className="w-4 h-4 text-[#146C43] shrink-0 mt-1" />
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
            </Reveal>

            <Reveal variant="slide-left" delayMs={100} className="lg:col-span-7">
              <div className="relative bg-white border border-[#0A0B0A]/14 p-6 sm:p-8 shadow-[0_28px_64px_-32px_rgba(10,11,10,0.18)]">
                {/* Small reusable mascot peeking curiously above the structured chat */}
                <div className="hidden sm:block absolute -top-14 right-8">
                  <VeyraMascot reaction="curious" size={82} flipHorizontal />
                </div>

                <div className="flex items-center justify-between pb-4 border-b border-[#0A0B0A]/10">
                  <span className="text-[13px] font-semibold">
                    Owner → Veyra Agent (Structured Extraction)
                  </span>
                  <span className="font-mono-tabular text-[11px] text-[#5C615B]">
                    Groq Tool Loop
                  </span>
                </div>

                <div className="mt-5 space-y-4">
                  <div className="bg-[#F5F4EE] border border-[#0A0B0A]/10 p-4 text-[14px] text-[#0A0B0A]">
                    “Add an invoice for Delta Distributors — ₦420,000 for March restock.”
                  </div>
                  <div className="bg-[#0A0B0A] text-[#F5F4EE] p-4 text-[14px]">
                    I have Delta Distributors for <span className="font-mono-tabular text-[#D7FF32]">NGN 420,000.00</span> (cNGN on Celo). Before I save it, please share the <strong>due date</strong> and their <strong>WhatsApp contact</strong> — I never invent missing details.
                  </div>
                  <div className="border border-[#0A0B0A]/12 p-4 font-mono-tabular text-[12px] bg-[#F5F4EE]/50 text-[#0A0B0A] overflow-x-auto">
                    {`{ "debtorName": "Delta Distributors", "amountMinor": 42000000, "denomination": "NGN", "preferredSettlementAsset": "cNGN", "status": "awaiting_required_fields" }`}
                  </div>
                </div>
              </div>
            </Reveal>
          </div>
        </section>

        {/* ================================================================
            SECTION 7: COLLECTIONS — Bounded Autonomy & Escalation
            ================================================================ */}
        <section
          id="collections"
          className="py-24 md:py-32 px-6 md:px-10 max-w-[1380px] mx-auto border-t border-[#0A0B0A]/10"
        >
          <Reveal variant="clip" className="mb-14">
            <div className="font-mono-tabular text-[11.5px] uppercase tracking-[0.14em] text-[#5C615B] mb-4">
              06 / Bounded Autonomous Collections
            </div>
            <h2 className="text-[34px] sm:text-[48px] font-semibold tracking-[-0.035em] leading-[1.06] max-w-[780px]">
              Routine follow-up runs within policy. Exceptions stop and escalate.
            </h2>
          </Reveal>

          <div className="grid md:grid-cols-2 gap-6">
            <Reveal variant="rise" delayMs={60}>
              <div className="veyra-surface-hover bg-white border border-[#0A0B0A]/14 p-8 h-full">
                <div className="font-mono-tabular text-[11.5px] uppercase tracking-[0.12em] text-[#146C43] mb-4">
                  Autonomous Within Owner Policy
                </div>
                <h3 className="text-[22px] font-semibold tracking-[-0.025em]">
                  What Veyra handles for you
                </h3>
                <ul className="mt-6 space-y-3.5 text-[14.5px] text-[#5C615B]">
                  {[
                    'Calculates explainable collection priorities from days overdue, engagement, and missed promises',
                    'Sends respectful, transparent WhatsApp reminders inside configured quiet hours and frequency caps',
                    'Generates fixed-amount, expiring Celo payment links tied to one receivable at a time',
                    'Records within-policy due-date extensions or instalments and tracks them separately as promises',
                  ].map((item) => (
                    <li key={item} className="flex items-start gap-3">
                      <CheckCircle2 className="w-4 h-4 text-[#146C43] shrink-0 mt-1" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </Reveal>

            <Reveal variant="rise" delayMs={140}>
              <div className="veyra-surface-hover bg-[#0A0B0A] text-[#F5F4EE] border border-[#0A0B0A] p-8 h-full">
                <div className="font-mono-tabular text-[11.5px] uppercase tracking-[0.12em] text-[#D7FF32] mb-4">
                  Hard-Blocked & Escalated to Owner
                </div>
                <h3 className="text-[22px] font-semibold tracking-[-0.025em]">
                  Where Veyra always stops
                </h3>
                <ul className="mt-6 space-y-3.5 text-[14.5px] text-[#F5F4EE]/75">
                  {[
                    'Disputed invoices immediately pause all automated follow-up and notify the business owner',
                    'Opt-out requests stop future outreach deterministically — never overridden by an LLM',
                    'Discounts, debt forgiveness, or extensions beyond policy require explicit owner approval',
                    'Claims of “I already paid” or chat screenshots never mark a receivable paid without on-chain proof',
                  ].map((item) => (
                    <li key={item} className="flex items-start gap-3">
                      <PauseCircle className="w-4 h-4 text-[#D7FF32] shrink-0 mt-1" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </Reveal>
          </div>
        </section>

        {/* ================================================================
            SECTION 8: PAYMENTS & SETTLEMENT — Browser Checkout on Celo
            ================================================================ */}
        <section className="py-24 md:py-32 px-6 md:px-10 max-w-[1380px] mx-auto border-t border-[#0A0B0A]/10">
          <div className="grid lg:grid-cols-12 gap-12 items-center">
            {/* Hosted Checkout Composition */}
            <Reveal variant="scale" className="lg:col-span-6 order-2 lg:order-1">
              <div className="bg-white border border-[#0A0B0A]/15 p-7 sm:p-8 shadow-[0_32px_70px_-34px_rgba(10,11,10,0.2)]">
                <div className="flex items-center justify-between pb-5 border-b border-[#0A0B0A]/10">
                  <VeyraLogo size="sm" />
                  <span className="font-mono-tabular text-[11px] uppercase tracking-[0.1em] text-[#5C615B]">
                    Hosted Celo Checkout
                  </span>
                </div>

                <div className="py-6 space-y-4">
                  <div>
                    <div className="text-[12px] text-[#5C615B]">Paying</div>
                    <div className="text-[18px] font-semibold text-[#0A0B0A]">
                      Kano Industrial Supply · INV-2048
                    </div>
                  </div>
                  <div className="bg-[#F5F4EE] border border-[#0A0B0A]/10 p-4 flex items-baseline justify-between">
                    <div>
                      <div className="text-[11px] font-mono-tabular uppercase text-[#5C615B]">
                        Fixed Amount Due
                      </div>
                      <div className="font-mono-tabular text-[28px] font-semibold tracking-[-0.03em] mt-0.5">
                        850,000.00 cNGN
                      </div>
                    </div>
                    <span className="font-mono-tabular text-[11.5px] text-[#5C615B]">
                      Celo · 42220
                    </span>
                  </div>

                  <div className="space-y-2 text-[12.5px] text-[#5C615B]">
                    <div className="flex justify-between">
                      <span>Recipient Treasury</span>
                      <span className="font-mono-tabular text-[#0A0B0A]">0x5AFF...cc844</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Verification</span>
                      <span className="text-[#146C43] font-medium">
                        Independent Celo RPC Receipt
                      </span>
                    </div>
                  </div>
                </div>

                <div className="pt-4 border-t border-[#0A0B0A]/10 flex items-center justify-between">
                  <span className="text-[12px] text-[#5C615B]">No app install required for payer</span>
                  <span className="bg-[#0A0B0A] text-[#D7FF32] px-4 py-2 text-[12.5px] font-medium">
                    Connect Wallet & Pay
                  </span>
                </div>
              </div>
            </Reveal>

            <Reveal variant="rise" delayMs={80} className="lg:col-span-6 order-1 lg:order-2 space-y-6">
              <div className="font-mono-tabular text-[11.5px] uppercase tracking-[0.14em] text-[#5C615B]">
                07 / Payments & Settlement
              </div>
              <h2 className="text-[34px] sm:text-[46px] font-semibold tracking-[-0.035em] leading-[1.06]">
                Fixed-amount checkout directly to your business wallet.
              </h2>
              <p className="text-[16px] leading-[1.65] text-[#5C615B]">
                Debtors open a clean browser link showing the exact receivable reference, accepted
                Celo stablecoin (<span className="font-mono-tabular text-[#0A0B0A]">cNGN</span> or{' '}
                <span className="font-mono-tabular text-[#0A0B0A]">USD₮</span>), and destination
                address. Funds land straight in your dedicated treasury — never an intermediary pool.
              </p>
              <div className="grid sm:grid-cols-2 gap-4 pt-2 text-[13.5px]">
                <div className="border-l-2 border-[#D7FF32] pl-4">
                  <div className="font-semibold text-[#0A0B0A]">Replay-proof reconciliation</div>
                  <p className="text-[#5C615B] mt-1">
                    Every chain Transfer log is uniquely indexed by (chain, txHash, logIndex) so no
                    transaction can ever be credited twice.
                  </p>
                </div>
                <div className="border-l-2 border-[#0A0B0A] pl-4">
                  <div className="font-semibold text-[#0A0B0A]">Partial & overpayment safe</div>
                  <p className="text-[#5C615B] mt-1">
                    Partial payments lower the outstanding balance cleanly; overpayments or expired
                    links route into an explicit exception queue.
                  </p>
                </div>
              </div>
            </Reveal>
          </div>
        </section>

        {/* ================================================================
            SECTION 9: TREASURY MANAGEMENT — Live Real Textile FX v2 Widget
            ================================================================ */}
        <section
          id="treasury"
          className="py-24 md:py-32 px-6 md:px-10 max-w-[1380px] mx-auto border-t border-[#0A0B0A]/10"
        >
          <div className="grid lg:grid-cols-12 gap-12 items-center">
            <Reveal variant="rise" className="lg:col-span-6 space-y-6">
              <div className="font-mono-tabular text-[11.5px] uppercase tracking-[0.14em] text-[#5C615B]">
                08 / Treasury Management
              </div>
              <h2 className="text-[34px] sm:text-[46px] font-semibold tracking-[-0.035em] leading-[1.06]">
                Convert recovered liquidity via{' '}
                <span className="font-serif-editorial italic font-normal">Textile FX v2</span> on
                Celo.
              </h2>
              <p className="text-[16px] leading-[1.65] text-[#5C615B]">
                Once incoming cNGN or USD₮ settles and reconciles, Veyra can execute institutional
                RFQ conversions strictly within your approved pairs, fee caps, and Altana session
                spend limits. Collection and conversion stay completely independent.
              </p>
              <div className="flex flex-wrap gap-6 pt-2 text-[13px] font-mono-tabular text-[#0A0B0A]">
                <span>• 2 bps Celo venue fee</span>
                <span>• ERC-8021 swap attribution</span>
                <span>• Actual output verified on-chain</span>
              </div>
            </Reveal>

            {/* LIVE Real Textile FX v2 Preview Calculator */}
            <Reveal variant="scale" delayMs={100} className="lg:col-span-6">
              <div className="bg-[#0A0B0A] text-[#F5F4EE] p-7 sm:p-9 border border-[#0A0B0A]">
                <div className="flex items-center justify-between pb-5 border-b border-[#F5F4EE]/12">
                  <div>
                    <div className="font-mono-tabular text-[11px] uppercase tracking-[0.12em] text-[#D7FF32]">
                      Live Market Quote · Textile FX v2
                    </div>
                    <div className="text-[13px] text-[#F5F4EE]/65 mt-0.5">
                      Real-time Celo Mainnet (42220) RFQ preview — not mocked
                    </div>
                  </div>
                  <RefreshCw className="w-4 h-4 text-[#D7FF32]" />
                </div>

                <div className="py-6 space-y-5">
                  <div>
                    <label
                      htmlFor="live-fx-input"
                      className="block text-[11.5px] font-mono-tabular uppercase tracking-[0.08em] text-[#F5F4EE]/60 mb-2"
                    >
                      Sell Amount (USD₮ on Celo)
                    </label>
                    <input
                      id="live-fx-input"
                      type="number"
                      min={1}
                      max={25000}
                      value={fxAmountUsdt}
                      onChange={(e) => setFxAmountUsdt(e.target.value)}
                      className="w-full bg-[#151715] border border-[#F5F4EE]/18 focus:border-[#D7FF32] focus:outline-none px-4 py-3.5 font-mono-tabular text-[22px] text-[#F5F4EE]"
                    />
                  </div>

                  <div className="bg-[#151715] border border-[#F5F4EE]/12 p-4">
                    <div className="text-[11px] font-mono-tabular uppercase tracking-[0.08em] text-[#F5F4EE]/55">
                      Live Indicative Output (cNGN on Celo)
                    </div>
                    <div className="mt-1.5 font-mono-tabular text-[28px] font-semibold text-[#D7FF32]">
                      {liveQuote
                        ? `${(Number(liveQuote.buyAmount) / 1e6).toLocaleString(undefined, {
                            minimumFractionDigits: 2,
                            maximumFractionDigits: 2,
                          })} cNGN`
                        : 'Fetching live Celo RFQ...'}
                    </div>
                    {liveQuote && (
                      <div className="mt-2 flex flex-wrap justify-between gap-2 text-[12px] font-mono-tabular text-[#F5F4EE]/60">
                        <span>
                          Venue fee: {(Number(liveQuote.feeAmount) / 1e6).toFixed(4)} USD₮
                        </span>
                        <span>
                          Live corridor depth:{' '}
                          {(Number(liveQuote.availableSellAmount) / 1e6).toLocaleString(undefined, {
                            maximumFractionDigits: 0,
                          })}{' '}
                          USD₮
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                <div className="pt-4 border-t border-[#F5F4EE]/12 text-[12px] text-[#F5F4EE]/60">
                  Firm quotes expire automatically (~60s) and are rejected by Veyra’s policy engine
                  if stale.
                </div>
              </div>
            </Reveal>
          </div>
        </section>

        {/* ================================================================
            SECTION 10: FINANCIAL INTELLIGENCE — Cash-Flow Clarity
            ================================================================ */}
        <section className="py-24 md:py-32 px-6 md:px-10 max-w-[1380px] mx-auto border-t border-[#0A0B0A]/10">
          <div className="grid lg:grid-cols-12 gap-12 items-start">
            <Reveal variant="clip" className="lg:col-span-5">
              <div className="font-mono-tabular text-[11.5px] uppercase tracking-[0.14em] text-[#5C615B] mb-4">
                09 / Financial Intelligence
              </div>
              <h2 className="text-[34px] sm:text-[46px] font-semibold tracking-[-0.035em] leading-[1.06]">
                Every dollar classified by certainty. Never double-counted.
              </h2>
              <p className="mt-5 text-[16px] leading-[1.65] text-[#5C615B]">
                Veyra generates deterministic 7-, 30-, and 90-day cash-flow briefings across
                Conservative, Expected, and Optimistic scenarios — with explicit assumptions and
                clear caveats when historical data is still growing.
              </p>
            </Reveal>

            <div className="lg:col-span-7 grid sm:grid-cols-2 gap-4">
              {[
                {
                  tier: 'Authoritative',
                  title: 'Verified Treasury',
                  desc: 'Live Celo RPC balances in your dedicated Altana wallet, reconciled against the internal append-only ledger.',
                },
                {
                  tier: 'Contractual',
                  title: 'Unpaid Receivables',
                  desc: 'Open and overdue obligations automatically reduced the moment an on-chain payment clears — zero double counting.',
                },
                {
                  tier: 'Commitment',
                  title: 'Promised Inflows',
                  desc: 'Debtor extensions and instalment dates tracked separately from settled cash so liquidity is never overstated.',
                },
                {
                  tier: 'Outflows',
                  title: 'Recorded Obligations',
                  desc: 'Upcoming supplier payments, payroll, and planned owner draws assessed against verified runway.',
                },
              ].map((box, idx) => (
                <Reveal key={box.title} variant="rise" delayMs={idx * 80}>
                  <div className="veyra-surface-hover bg-white border border-[#0A0B0A]/12 p-6 h-full">
                    <div className="font-mono-tabular text-[11px] uppercase tracking-[0.1em] text-[#7B807A]">
                      {box.tier}
                    </div>
                    <h3 className="mt-2 text-[17px] font-semibold tracking-[-0.02em]">
                      {box.title}
                    </h3>
                    <p className="mt-2 text-[13.5px] leading-relaxed text-[#5C615B]">{box.desc}</p>
                  </div>
                </Reveal>
              ))}
            </div>
          </div>
        </section>

        {/* ================================================================
            SECTION 11: TRUST & CONTROL — Owner Authority & Verifiable Identity
            ================================================================ */}
        <section
          id="trust-control"
          className="py-24 md:py-32 px-6 md:px-10 max-w-[1380px] mx-auto border-t border-[#0A0B0A]/10"
        >
          <Reveal variant="clip" className="mb-14">
            <div className="font-mono-tabular text-[11.5px] uppercase tracking-[0.14em] text-[#5C615B] mb-4">
              10 / Trust & Control
            </div>
            <h2 className="text-[36px] sm:text-[50px] font-semibold tracking-[-0.038em] leading-[1.05] max-w-[820px]">
              The business owner holds the keys.{' '}
              <span className="font-serif-editorial italic font-normal">Always.</span>
            </h2>
          </Reveal>

          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-5">
            {[
              {
                icon: <Wallet className="w-5 h-5" />,
                title: '1 Business = 1 Wallet',
                body: 'Every workspace provisions its own isolated Altana smart account on Celo. Zero commingled funds across tenants.',
              },
              {
                icon: <KeyRound className="w-5 h-5" />,
                title: 'Scoped Session Keys',
                body: 'Collection authority never implies spending authority. Treasury sessions enforce contract allowlists, spend caps, and expiry on-chain.',
              },
              {
                icon: <Shield className="w-5 h-5" />,
                title: 'ERC-8004 Identity #10237',
                body: 'Veyra carries a live, verifiable on-chain agent identity registered on Celo Mainnet’s canonical ERC-8004 registry.',
                href: 'https://celoscan.io/tx/0x8a230f3b8afe9351e561e1005bae439857df95618da6e4c1f4d4e3a2b3b266a1',
              },
              {
                icon: <Lock className="w-5 h-5" />,
                title: 'Instant Pause & Revoke',
                body: 'Pause collection or treasury actions in one click, or revoke an Altana session key globally on-chain in a single transaction.',
              },
            ].map((card, idx) => (
              <Reveal key={card.title} variant="rise" delayMs={idx * 80}>
                <div className="veyra-surface-hover bg-white border border-[#0A0B0A]/12 p-7 h-full flex flex-col justify-between">
                  <div>
                    <div className="w-10 h-10 bg-[#0A0B0A] text-[#D7FF32] flex items-center justify-center mb-5">
                      {card.icon}
                    </div>
                    <h3 className="text-[17px] font-semibold tracking-[-0.02em] text-[#0A0B0A]">
                      {card.title}
                    </h3>
                    <p className="mt-2.5 text-[13.5px] leading-relaxed text-[#5C615B]">
                      {card.body}
                    </p>
                  </div>
                  {card.href && (
                    <a
                      href={card.href}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-5 inline-flex items-center gap-1.5 font-mono-tabular text-[12px] font-medium text-[#0A0B0A] hover:underline"
                    >
                      Verify on CeloScan <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}
                </div>
              </Reveal>
            ))}
          </div>
        </section>

        {/* ================================================================
            SECTION 12: FINAL EDITORIAL CTA
            ================================================================ */}
        <section className="py-24 md:py-28 px-6 md:px-10 max-w-[1380px] mx-auto">
          <Reveal variant="scale">
            <div className="bg-[#0A0B0A] text-[#F5F4EE] p-10 sm:p-16 md:p-20 flex flex-col lg:flex-row lg:items-end justify-between gap-10 relative overflow-hidden">
              <div className="max-w-[680px]">
                <div className="font-mono-tabular text-[11.5px] uppercase tracking-[0.14em] text-[#D7FF32] mb-5">
                  Money Earned. Money Recovered. Money Working.
                </div>
                <h2 className="text-[36px] sm:text-[54px] font-semibold tracking-[-0.04em] leading-[1.02]">
                  Bring revenue discipline to your business in three minutes.
                </h2>
                <p className="mt-5 text-[16px] leading-relaxed text-[#F5F4EE]/70 max-w-xl">
                  Create your isolated workspace, provision your dedicated Altana wallet on Celo,
                  and link WhatsApp so Veyra can start recovering receivables under your rules.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-4 shrink-0">
                <Link
                  href="/connect"
                  className="veyra-connect-btn group inline-flex items-center gap-3 bg-[#D7FF32] text-[#0A0B0A] hover:bg-[#C8F21D] px-7 py-4 text-[15px] font-semibold rounded-[10px]"
                >
                  <span>Connect now</span>
                  <ArrowUpRight className="w-5 h-5 transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                </Link>
                <Link
                  href="/dashboard"
                  className="inline-flex items-center gap-2 px-6 py-4 text-[15px] font-medium text-[#F5F4EE] border border-[#F5F4EE]/22 hover:border-[#F5F4EE] transition-colors rounded-[10px]"
                >
                  Open Dashboard
                </Link>
              </div>
            </div>
          </Reveal>
        </section>
      </main>

      <Footer />
    </div>
  );
}
