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
  Wallet,
} from 'lucide-react';
import { Navbar } from '@/components/Navbar';
import { VeyraLogo } from '@/components/VeyraLogo';
import { VeyraMascot, type MascotReaction } from '@/components/VeyraMascot';
import { Reveal } from '@/components/Reveal';
import { StackedCards } from '@/components/StackedCards';
import { ProductShowcase } from '@/components/ProductShowcase';
import { ReceiptCard, ReceiptQrGraphic } from '@/components/ReceiptCard';
import { Footer } from '@/components/Footer';

interface TextileLiveQuote {
  sellAmount: string;
  buyAmount: string;
  feeAmount: string;
  availableSellAmount: string;
}

export default function LandingPage() {
  const [mascotReaction, setMascotReaction] = useState<MascotReaction>('idle');
  const [liveQuote, setLiveQuote] = useState<TextileLiveQuote | null>(null);
  const [fxAmountUsdt, setFxAmountUsdt] = useState('100');

  // Live real Textile FX v2 indicative preview (USD₮ -> cNGN on Celo)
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
    }, 260);
    return () => clearTimeout(timer);
  }, [fxAmountUsdt]);

  return (
    <div className="min-h-screen w-full overflow-x-clip bg-[#F5F4EE] text-[#0A0B0A]">
      <Navbar
        mode="landing"
        onConnectHover={(hovering) => setMascotReaction(hovering ? 'flutter' : 'idle')}
      />

      <main>
        {/* ================================================================
            SECTION 1: HERO — Editorial Headline + Hummingbird Perched on "T"
            ================================================================ */}
        <section className="relative pt-28 sm:pt-32 md:pt-36 pb-20 md:pb-28 px-6 md:px-10 max-w-[1380px] mx-auto">
          {/* Upper subtle floating Veyra mark */}
          <div className="flex items-center justify-between mb-16 sm:mb-20">
            <div className="animate-veyra-float inline-flex items-center gap-3">
              <VeyraLogo size="sm" showWordmark={false} />
              <span className="text-[12.5px] font-medium tracking-[0.04em] uppercase text-[#5C615B]">
                Intelligent Revenue & Treasury Operations
              </span>
            </div>
            <div className="hidden md:flex items-center gap-2 text-[12.5px] text-[#5C615B]">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#146C43]" />
              <span>Live on Celo · cNGN & USD₮</span>
            </div>
          </div>

          {/* Editorial Headline with Pixar-Quality Hummingbird Perched Pixel-Exact on the "T" */}
          <div className="relative max-w-[1140px] pt-10 sm:pt-14 md:pt-16">
            <h1 className="text-[44px] sm:text-[66px] md:text-[84px] lg:text-[98px] font-semibold tracking-[-0.045em] leading-[1.0] text-[#0A0B0A]">
              <span className="block">
                <span className="relative inline-block">
                  {/* Feet sit at y=80.5% of PNG; em positioning locks feet directly onto T's crossbar at every screen size */}
                  <span
                    className="absolute z-20 pointer-events-none"
                    style={{
                      bottom: '0.625em',
                      left: '-0.31em',
                    }}
                    aria-hidden="true"
                  >
                    <VeyraMascot reaction={mascotReaction} size="1.22em" />
                  </span>
                  T
                </span>
                urn money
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
                fixed-amount Celo payments directly into your dedicated treasury wallet, verifies
                every settlement on-chain, and converts funds only under your authority.
              </p>
            </div>

            <div className="md:col-span-6 flex flex-wrap items-center md:justify-end gap-4">
              <Link
                href="/connect"
                onMouseEnter={() => setMascotReaction('flutter')}
                onMouseLeave={() => setMascotReaction('idle')}
                className="veyra-connect-btn group inline-flex items-center gap-3 bg-[#0A0B0A] text-[#F5F4EE] px-7 py-4 text-[15px] font-medium rounded-full"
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
                className="inline-flex items-center gap-2 px-6 py-4 text-[15px] font-medium text-[#0A0B0A] border border-[#0A0B0A]/18 bg-white hover:border-[#0A0B0A] transition-colors rounded-full"
              >
                <span>See how it works</span>
                <ArrowRight className="w-4 h-4" />
              </a>
            </div>
          </div>

          {/* Hero Perforated Receipt + Live Owner Chat Composition */}
          <Reveal variant="scale" delayMs={80} className="mt-16 md:mt-20">
            <div
              onMouseEnter={() => setMascotReaction('curious')}
              onMouseLeave={() => setMascotReaction('idle')}
              className="grid lg:grid-cols-12 gap-6 items-stretch"
            >
              {/* Left 7 cols: Signature Perforated Treasury & Receivables Receipt */}
              <div className="lg:col-span-7 min-w-0">
                <ReceiptCard
                  className="h-full"
                  top={
                    <div className="space-y-6">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <span className="text-[13.5px] font-medium text-[#5C615B]">
                          Business Liquidity Receipt · Demo Preview
                        </span>
                        <span className="px-3 py-1 rounded-full bg-[#F0EFEA] font-mono-tabular text-[12px] font-medium text-[#0A0B0A] shrink-0">
                          cNGN · USD₮
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-5 pt-2">
                        <div className="min-w-0">
                          <div className="text-[12.5px] text-[#5C615B]">Verified Treasury</div>
                          <div className="mt-1.5 font-mono-tabular text-[21px] xl:text-[24px] leading-tight font-semibold tracking-[-0.03em] break-words">
                            ₦4,820,000
                          </div>
                          <div className="mt-1 text-[12px] text-[#146C43] font-medium">
                            Settled on-chain
                          </div>
                        </div>
                        <div className="min-w-0">
                          <div className="text-[12.5px] text-[#5C615B]">Unpaid Receivables</div>
                          <div className="mt-1.5 font-mono-tabular text-[21px] xl:text-[24px] leading-tight font-semibold tracking-[-0.03em] break-words">
                            ₦2,140,000
                          </div>
                          <div className="mt-1 text-[12px] text-[#5C615B]">Tracked separately</div>
                        </div>
                        <div className="min-w-0">
                          <div className="text-[12.5px] text-[#5C615B]">Promised Inflows</div>
                          <div className="mt-1.5 font-mono-tabular text-[21px] xl:text-[24px] leading-tight font-semibold tracking-[-0.03em] text-[#9A6700] break-words">
                            ₦620,000
                          </div>
                          <div className="mt-1 text-[12px] text-[#9A6700]">Not counted as cash</div>
                        </div>
                      </div>
                    </div>
                  }
                  bottom={
                    <div className="flex flex-wrap items-center justify-between gap-4">
                      <div className="flex flex-wrap items-center gap-6">
                        <div>
                          <div className="text-[12px] text-[#5C615B]">Treasury Custody</div>
                          <div className="mt-0.5 text-[14.5px] font-semibold text-[#0A0B0A]">
                            1 Business = 1 Wallet
                          </div>
                        </div>
                        <div>
                          <div className="text-[12px] text-[#5C615B]">Settlement</div>
                          <div className="mt-0.5 font-mono-tabular text-[14.5px] font-semibold text-[#0A0B0A]">
                            Direct on Celo
                          </div>
                        </div>
                      </div>

                      <Link
                        href="/connect"
                        className="inline-flex items-center gap-2 bg-[#0A0B0A] text-[#F5F4EE] hover:bg-[#1a1c1a] px-5 py-2.5 rounded-full text-[13px] font-medium transition-colors"
                      >
                        <span>Open workspace</span>
                        <ArrowRight className="w-3.5 h-3.5 text-[#D7FF32]" />
                      </Link>
                    </div>
                  }
                />
              </div>

              {/* Right 5 cols: Perforated Dark WhatsApp Operator Card */}
              <div className="lg:col-span-5 min-w-0">
                <ReceiptCard
                  variant="dark"
                  className="h-full"
                  top={
                    <div className="space-y-4">
                      <div className="flex items-center justify-between">
                        <span className="text-[13px] text-[#D7FF32] font-medium">
                          WhatsApp Operator
                        </span>
                        <MessageSquare className="w-4 h-4 text-[#D7FF32]" />
                      </div>
                      <div className="space-y-3 text-[13.5px]">
                        <div className="rounded-2xl bg-[#1C1F1C] border border-[#F5F4EE]/10 px-4 py-3 text-[#F5F4EE]/90">
                          “Add a receivable for Brightline Stores. They owe NGN 850,000 due Dec 10,
                          WhatsApp +234 809 123 4567, settle in cNGN.”
                        </div>
                        <div className="rounded-2xl bg-[#D7FF32] text-[#0A0B0A] px-4 py-3 font-medium">
                          Recorded NGN 850,000.00 for Brightline Stores. Fixed pay link VEY-9F3K2A81
                          is ready — should I send it now?
                        </div>
                      </div>
                    </div>
                  }
                  bottom={
                    <div className="flex items-center justify-between text-[12.5px] text-[#F5F4EE]/70">
                      <span>Two-way WhatsApp Business</span>
                      <span className="text-[#D7FF32] font-medium">Owner rules active</span>
                    </div>
                  }
                />
              </div>
            </div>
          </Reveal>
        </section>

        {/* ================================================================
            SECTION 2: THE PROBLEM — Paper Revenue vs. Usable Liquidity
            ================================================================ */}
        <section className="py-24 md:py-32 px-6 md:px-10 max-w-[1380px] mx-auto border-t border-[#0A0B0A]/10">
          <div className="grid lg:grid-cols-12 gap-12 items-start">
            <Reveal variant="rise" className="lg:col-span-5">
              <div className="font-mono-tabular text-[11.5px] uppercase tracking-[0.14em] text-[#5C615B] mb-4">
                01 / The Problem
              </div>
              <h2 className="text-[36px] sm:text-[48px] font-semibold tracking-[-0.035em] leading-[1.06]">
                Most businesses don’t have a sales problem. They have a{' '}
                <span className="font-serif-editorial italic font-normal">collection gap.</span>
              </h2>
            </Reveal>

            <div className="lg:col-span-7 space-y-8">
              <Reveal variant="rise" delayMs={60}>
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
                    num: '01',
                    title: 'Promises ≠ Cash',
                    body: 'Verbal commitments and pending transfers get mixed into cash balances, causing surprise shortfalls.',
                    stub: 'Separated by default',
                  },
                  {
                    num: '02',
                    title: 'Manual Chasing',
                    body: 'Founders spend evenings following up on overdue balances without consistent escalation rules.',
                    stub: 'Automated within rules',
                  },
                  {
                    num: '03',
                    title: 'Unverified Proof',
                    body: 'Screenshots and transfer claims create reconciliation errors and duplicate accounting entries.',
                    stub: 'On-chain proof only',
                  },
                ].map((item, idx) => (
                  <Reveal key={item.title} variant="rise" delayMs={90 + idx * 70}>
                    <ReceiptCard
                      className="veyra-surface-hover h-full"
                      top={
                        <div>
                          <div className="font-mono-tabular text-[11.5px] text-[#7B807A] mb-3">
                            {item.num}
                          </div>
                          <h3 className="text-[16.5px] font-semibold tracking-[-0.02em] text-[#0A0B0A]">
                            {item.title}
                          </h3>
                          <p className="mt-2.5 text-[13.5px] leading-relaxed text-[#5C615B]">
                            {item.body}
                          </p>
                        </div>
                      }
                      bottom={
                        <div className="text-[12px] font-medium text-[#0A0B0A]">{item.stub}</div>
                      }
                    />
                  </Reveal>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* ================================================================
            SECTION 3: THE VEYRA APPROACH — Deep Ink Architectural Chapter
            (Guaranteed immediate visibility — never blank!)
            ================================================================ */}
        <section className="bg-[#0A0B0A] text-[#F5F4EE] py-24 md:py-32 px-6 md:px-10">
          <div className="max-w-[1380px] mx-auto">
            <div>
              <div className="font-mono-tabular text-[11.5px] uppercase tracking-[0.14em] text-[#D7FF32] mb-5">
                02 / The Veyra Approach
              </div>
              <h2 className="text-[36px] sm:text-[54px] md:text-[64px] font-semibold tracking-[-0.04em] leading-[1.03] max-w-[960px]">
                Not an invoicing app. Not a reminder bot.{' '}
                <span className="text-[#F5F4EE]/55">
                  One connected financial operating loop.
                </span>
              </h2>
            </div>

            <div className="mt-16 grid sm:grid-cols-2 lg:grid-cols-4 gap-5 pt-10 border-t border-[#F5F4EE]/12">
              {[
                {
                  step: '01',
                  heading: 'Exact financial math',
                  text: 'Veyra uses language to understand your instructions, while strict financial rules own every balance, limit, and forecast.',
                },
                {
                  step: '02',
                  heading: 'On-chain proof only',
                  text: 'Only an independently confirmed Celo transaction can mark a receivable paid — never a screenshot or chat claim.',
                },
                {
                  step: '03',
                  heading: 'Decoupled treasury FX',
                  text: 'A received collection stays paid even if a later conversion quote expires. Funds are never stranded.',
                },
                {
                  step: '04',
                  heading: 'Owner holds authority',
                  text: 'Every business owns its own dedicated Celo treasury wallet. Pause or revoke agent access in one step.',
                },
              ].map((col) => (
                <ReceiptCard
                  key={col.step}
                  variant="dark"
                  notchBgClass="bg-[#0A0B0A]"
                  top={
                    <div>
                      <div className="font-mono-tabular text-[12px] text-[#D7FF32] mb-4">
                        {col.step}
                      </div>
                      <h3 className="text-[18px] font-semibold tracking-[-0.02em] text-[#F5F4EE]">
                        {col.heading}
                      </h3>
                      <p className="mt-3 text-[14px] leading-relaxed text-[#F5F4EE]/70">
                        {col.text}
                      </p>
                    </div>
                  }
                  bottom={
                    <div className="text-[12px] font-mono-tabular text-[#D7FF32]/90">
                      Verified workflow
                    </div>
                  }
                />
              ))}
            </div>
          </div>
        </section>

        {/* ================================================================
            SECTION 4: HOW IT WORKS — Interactive Layered Stacked Receipts
            ================================================================ */}
        <section
          id="how-it-works"
          className="py-24 md:py-32 px-6 md:px-10 max-w-[1380px] mx-auto"
        >
          <Reveal variant="rise" className="mb-14">
            <div className="font-mono-tabular text-[11.5px] uppercase tracking-[0.14em] text-[#5C615B] mb-4">
              03 / How It Works
            </div>
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
              <h2 className="text-[36px] sm:text-[50px] font-semibold tracking-[-0.038em] leading-[1.04] max-w-[700px]">
                Five verifiable receipts from{' '}
                <span className="font-serif-editorial italic font-normal">invoice to liquidity.</span>
              </h2>
              <p className="text-[15px] text-[#5C615B] max-w-sm">
                Click through the stacked receipt deck below. Every stage produces an auditable,
                owner-visible record.
              </p>
            </div>
          </Reveal>

          <Reveal variant="scale" delayMs={80}>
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
          <Reveal variant="rise" className="mb-12">
            <div className="font-mono-tabular text-[11.5px] uppercase tracking-[0.14em] text-[#5C615B] mb-4">
              04 / Product Showcase
            </div>
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
              <h2 className="text-[36px] sm:text-[50px] font-semibold tracking-[-0.038em] leading-[1.05] max-w-[720px]">
                One calm command centre across receivables, treasury, and outlook.
              </h2>
              <p className="text-[15px] text-[#5C615B] max-w-md">
                Explore the interactive views below. Every number uses aligned tabular figures and
                clearly separates verified cash from unpaid promises.
              </p>
            </div>
          </Reveal>

          <Reveal variant="scale" delayMs={70}>
            <ProductShowcase />
          </Reveal>
        </section>

        {/* ================================================================
            SECTION 6: CONVERSATIONAL EXPERIENCE — Natural Language & Receipt Draft
            (ZERO raw JSON on screen!)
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
                Message Veyra in plain language to log receivables, check overdue balances, or issue
                payment links. If a due date or contact detail is missing, Veyra asks you clearly
                instead of inventing numbers.
              </p>
              <ul className="space-y-3 pt-2 text-[14.5px] text-[#0A0B0A]">
                {[
                  'Two-way WhatsApp owner chat plus automated debtor follow-up',
                  'Bulk CSV import with preview, validation, and duplicate flagging',
                  'Every instruction respects your active business permissions',
                ].map((line) => (
                  <li key={line} className="flex items-start gap-2.5">
                    <Check className="w-4 h-4 text-[#146C43] shrink-0 mt-1" />
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
            </Reveal>

            <Reveal variant="slide-left" delayMs={80} className="lg:col-span-7">
              <div className="relative">
                {/* Small reusable mascot peeking curiously above the receipt card */}
                <div className="hidden sm:block absolute -top-14 right-8 z-20">
                  <VeyraMascot reaction="curious" size={78} flipHorizontal />
                </div>

                <ReceiptCard
                  top={
                    <div className="space-y-4">
                      <div className="flex items-center justify-between">
                        <span className="text-[13px] font-medium text-[#5C615B]">
                          WhatsApp → Receivable Draft
                        </span>
                        <span className="px-3 py-1 rounded-full bg-[#F0EFEA] font-mono-tabular text-[12px] font-medium">
                          cNGN
                        </span>
                      </div>

                      <div className="rounded-2xl bg-[#F5F4EE] border border-[#0A0B0A]/8 p-4 text-[14px] text-[#0A0B0A]">
                        “Add an invoice for Delta Distributors — ₦420,000 for March restock.”
                      </div>
                      <div className="rounded-2xl bg-[#0A0B0A] text-[#F5F4EE] p-4 text-[14px]">
                        I have Delta Distributors for{' '}
                        <span className="font-mono-tabular text-[#D7FF32]">NGN 420,000.00</span>.
                        Before I save it, please share the <strong>due date</strong> and their{' '}
                        <strong>WhatsApp contact</strong> — I never invent missing details.
                      </div>
                    </div>
                  }
                  bottom={
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-[13px]">
                      <div className="min-w-0">
                        <div className="text-[#5C615B] text-[12px]">Debtor</div>
                        <div className="mt-0.5 font-semibold truncate">Delta Distributors</div>
                      </div>
                      <div className="min-w-0">
                        <div className="text-[#5C615B] text-[12px]">Amount</div>
                        <div className="mt-0.5 font-mono-tabular font-semibold break-words">₦420,000.00</div>
                      </div>
                      <div className="min-w-0">
                        <div className="text-[#5C615B] text-[12px]">Draft Status</div>
                        <div className="mt-0.5 font-medium text-[#9A6700]">Awaiting due date</div>
                      </div>
                    </div>
                  }
                />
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
          <Reveal variant="rise" className="mb-14">
            <div className="font-mono-tabular text-[11.5px] uppercase tracking-[0.14em] text-[#5C615B] mb-4">
              06 / Bounded Autonomous Collections
            </div>
            <h2 className="text-[34px] sm:text-[48px] font-semibold tracking-[-0.035em] leading-[1.06] max-w-[780px]">
              Routine follow-up runs within policy. Exceptions stop and escalate.
            </h2>
          </Reveal>

          <div className="grid md:grid-cols-2 gap-6">
            <Reveal variant="rise" delayMs={50}>
              <ReceiptCard
                className="veyra-surface-hover h-full"
                top={
                  <div>
                    <div className="text-[12.5px] font-medium text-[#146C43] mb-3">
                      Autonomous Within Owner Policy
                    </div>
                    <h3 className="text-[22px] font-semibold tracking-[-0.025em]">
                      What Veyra handles for you
                    </h3>
                    <ul className="mt-5 space-y-3 text-[14.5px] text-[#5C615B]">
                      {[
                        'Ranks collection priorities from days overdue, engagement, and missed promises',
                        'Sends polite, transparent WhatsApp reminders inside your quiet hours and limits',
                        'Generates fixed-amount, expiring browser payment links tied to one receivable',
                        'Logs within-policy extensions or instalments separately as promises',
                      ].map((item) => (
                        <li key={item} className="flex items-start gap-3">
                          <CheckCircle2 className="w-4 h-4 text-[#146C43] shrink-0 mt-1" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                }
                bottom={
                  <div className="flex items-center justify-between text-[12.5px] text-[#5C615B]">
                    <span>Quiet hours & reminder caps enforced</span>
                    <span className="font-medium text-[#146C43]">Active</span>
                  </div>
                }
              />
            </Reveal>

            <Reveal variant="rise" delayMs={120}>
              <ReceiptCard
                variant="dark"
                className="veyra-surface-hover h-full"
                top={
                  <div>
                    <div className="text-[12.5px] font-medium text-[#D7FF32] mb-3">
                      Hard-Blocked & Escalated to Owner
                    </div>
                    <h3 className="text-[22px] font-semibold tracking-[-0.025em]">
                      Where Veyra always stops
                    </h3>
                    <ul className="mt-5 space-y-3 text-[14.5px] text-[#F5F4EE]/75">
                      {[
                        'Disputed invoices immediately pause all automated follow-up and alert you',
                        'Debtor opt-out requests stop future reminders permanently',
                        'Discounts, debt forgiveness, or extensions beyond limits require your approval',
                        '“I already paid” claims or screenshots never mark a balance paid without on-chain proof',
                      ].map((item) => (
                        <li key={item} className="flex items-start gap-3">
                          <PauseCircle className="w-4 h-4 text-[#D7FF32] shrink-0 mt-1" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                }
                bottom={
                  <div className="flex items-center justify-between text-[12.5px] text-[#F5F4EE]/65">
                    <span>Owner approval required for exceptions</span>
                    <span className="font-medium text-[#D7FF32]">Fail-closed</span>
                  </div>
                }
              />
            </Reveal>
          </div>
        </section>

        {/* ================================================================
            SECTION 8: PAYMENTS & SETTLEMENT — Perforated Pay Link Receipt
            ================================================================ */}
        <section className="py-24 md:py-32 px-6 md:px-10 max-w-[1380px] mx-auto border-t border-[#0A0B0A]/10">
          <div className="grid lg:grid-cols-12 gap-12 items-center">
            {/* Signature Perforated Pay Link Receipt (matching reference design language!) */}
            <Reveal variant="scale" className="lg:col-span-6 order-2 lg:order-1">
              <div className="max-w-[460px] mx-auto">
                <ReceiptCard
                  top={
                    <div className="space-y-5">
                      <div className="flex items-center justify-between">
                        <span className="text-[14px] text-[#5C615B]">Pay link</span>
                        <span className="px-3.5 py-1 rounded-full bg-[#F0EFEA] font-mono-tabular text-[12.5px] font-medium text-[#0A0B0A]">
                          cNGN
                        </span>
                      </div>

                      <div>
                        <div className="text-[13px] text-[#7B807A]">To</div>
                        <div className="mt-1 text-[28px] sm:text-[32px] font-semibold tracking-[-0.03em] text-[#0A0B0A] leading-tight">
                          Kano Industrial
                        </div>
                        <p className="mt-2 text-[14px] text-[#5C615B]">
                          Fixed balance of{' '}
                          <span className="font-mono-tabular font-semibold text-[#0A0B0A]">
                            850,000.00 cNGN
                          </span>{' '}
                          · Ref VEY-9F3K2A81
                        </p>
                      </div>
                    </div>
                  }
                  bottom={
                    <div className="space-y-6">
                      <div className="flex items-center justify-between gap-4">
                        <div className="flex items-center gap-8">
                          <div>
                            <div className="text-[12.5px] text-[#5C615B]">Network</div>
                            <div className="mt-1 font-mono-tabular text-[16px] font-semibold">
                              Celo
                            </div>
                          </div>
                          <div>
                            <div className="text-[12.5px] text-[#5C615B]">Settles</div>
                            <div className="mt-1 font-mono-tabular text-[16px] font-semibold">
                              &lt; 5s
                            </div>
                          </div>
                        </div>
                        <ReceiptQrGraphic seed="VEY-9F3K2A81" size={68} />
                      </div>

                      <Link
                        href="/connect"
                        className="veyra-connect-btn w-full rounded-full bg-[#0A0B0A] text-[#F5F4EE] py-3.5 px-6 text-[14.5px] font-medium inline-flex items-center justify-center gap-2"
                      >
                        <span>Pay with Veyra</span>
                        <ArrowRight className="w-4 h-4 text-[#D7FF32]" />
                      </Link>
                    </div>
                  }
                />
              </div>
            </Reveal>

            <Reveal variant="rise" delayMs={70} className="lg:col-span-6 order-1 lg:order-2 space-y-6">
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
                address. Funds land straight in your dedicated treasury — never an intermediary
                pool.
              </p>
              <div className="grid sm:grid-cols-2 gap-4 pt-2 text-[13.5px]">
                <div className="border-l-2 border-[#D7FF32] pl-4">
                  <div className="font-semibold text-[#0A0B0A]">Verified once, never twice</div>
                  <p className="text-[#5C615B] mt-1">
                    Each on-chain settlement is independently confirmed and credited exactly once to
                    your ledger.
                  </p>
                </div>
                <div className="border-l-2 border-[#0A0B0A] pl-4">
                  <div className="font-semibold text-[#0A0B0A]">Partial & overpayment safe</div>
                  <p className="text-[#5C615B] mt-1">
                    Partial payments lower the remaining balance cleanly; overpayments or late
                    transfers flag clearly for owner review.
                  </p>
                </div>
              </div>
            </Reveal>
          </div>
        </section>

        {/* ================================================================
            SECTION 9: TREASURY MANAGEMENT — Live Textile FX Receipt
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
                <span className="font-serif-editorial italic font-normal">Textile FX</span> on
                Celo.
              </h2>
              <p className="text-[16px] leading-[1.65] text-[#5C615B]">
                Once incoming cNGN or USD₮ settles and reconciles, Veyra can execute instant
                stablecoin conversions strictly within your approved currency pairs, fee limits, and
                spending caps. Collection and conversion stay completely independent.
              </p>
              <div className="flex flex-wrap gap-6 pt-2 text-[13.5px] text-[#0A0B0A] font-medium">
                <span>• 0.02% Celo venue fee</span>
                <span>• Live institutional liquidity</span>
                <span>• Output verified on-chain</span>
              </div>
            </Reveal>

            {/* LIVE Real Textile FX v2 Perforated Receipt Calculator */}
            <Reveal variant="scale" delayMs={80} className="lg:col-span-6">
              <div className="max-w-[500px] mx-auto">
                <ReceiptCard
                  variant="dark"
                  top={
                    <div className="space-y-5">
                      <div className="flex items-center justify-between">
                        <span className="text-[13px] text-[#D7FF32] font-medium">
                          Live FX Quote · Textile FX
                        </span>
                        <RefreshCw className="w-4 h-4 text-[#D7FF32]" />
                      </div>

                      <div>
                        <label
                          htmlFor="live-fx-input"
                          className="block text-[12px] text-[#F5F4EE]/60 mb-2"
                        >
                          Amount to convert (USD₮ on Celo)
                        </label>
                        <input
                          id="live-fx-input"
                          type="number"
                          min={1}
                          max={25000}
                          value={fxAmountUsdt}
                          onChange={(e) => setFxAmountUsdt(e.target.value)}
                          className="w-full rounded-xl bg-[#1A1D1A] border border-[#F5F4EE]/16 focus:border-[#D7FF32] focus:outline-none px-4 py-3 font-mono-tabular text-[22px] text-[#F5F4EE]"
                        />
                      </div>

                      <div>
                        <div className="text-[12px] text-[#F5F4EE]/55">
                          Live indicative output (cNGN)
                        </div>
                        <div className="mt-1 font-mono-tabular text-[24px] sm:text-[30px] leading-tight font-semibold text-[#D7FF32] break-words">
                          {liveQuote
                            ? `${(Number(liveQuote.buyAmount) / 1e6).toLocaleString(undefined, {
                                minimumFractionDigits: 2,
                                maximumFractionDigits: 2,
                              })} cNGN`
                            : 'Fetching live quote...'}
                        </div>
                      </div>
                    </div>
                  }
                  bottom={
                    <div className="grid grid-cols-3 gap-3 text-[13px]">
                      <div className="min-w-0">
                        <div className="text-[12px] text-[#F5F4EE]/55">Venue fee</div>
                        <div className="mt-0.5 font-mono-tabular font-semibold truncate">
                          {liveQuote ? `${(Number(liveQuote.feeAmount) / 1e6).toFixed(4)} USD₮` : '0.02%'}
                        </div>
                      </div>
                      <div className="min-w-0">
                        <div className="text-[12px] text-[#F5F4EE]/55">Available depth</div>
                        <div className="mt-0.5 font-mono-tabular font-semibold truncate">
                          {liveQuote
                            ? `${(Number(liveQuote.availableSellAmount) / 1e6).toLocaleString(
                                undefined,
                                { maximumFractionDigits: 0 },
                              )} USD₮`
                            : 'Live Celo'}
                        </div>
                      </div>
                      <div className="text-right min-w-0">
                        <div className="text-[12px] text-[#F5F4EE]/55">Quote expiry</div>
                        <div className="mt-0.5 font-mono-tabular font-semibold text-[#D7FF32]">
                          ~60s firm
                        </div>
                      </div>
                    </div>
                  }
                />
              </div>
            </Reveal>
          </div>
        </section>

        {/* ================================================================
            SECTION 10: FINANCIAL INTELLIGENCE — Cash-Flow Clarity
            ================================================================ */}
        <section className="py-24 md:py-32 px-6 md:px-10 max-w-[1380px] mx-auto border-t border-[#0A0B0A]/10">
          <div className="grid lg:grid-cols-12 gap-12 items-start">
            <Reveal variant="rise" className="lg:col-span-5">
              <div className="font-mono-tabular text-[11.5px] uppercase tracking-[0.14em] text-[#5C615B] mb-4">
                09 / Financial Intelligence
              </div>
              <h2 className="text-[34px] sm:text-[46px] font-semibold tracking-[-0.035em] leading-[1.06]">
                Every dollar classified by certainty. Never double-counted.
              </h2>
              <p className="mt-5 text-[16px] leading-[1.65] text-[#5C615B]">
                Veyra prepares clear 7-, 30-, and 90-day cash-flow briefings across Conservative,
                Expected, and Optimistic scenarios — with plain-English assumptions and honest
                caveats when history is still building.
              </p>
            </Reveal>

            <div className="lg:col-span-7 grid sm:grid-cols-2 gap-5">
              {[
                {
                  tier: 'Authoritative',
                  title: 'Verified Treasury',
                  desc: 'Live settled balances inside your dedicated business wallet, reconciled against your ledger.',
                },
                {
                  tier: 'Contractual',
                  title: 'Unpaid Receivables',
                  desc: 'Open and overdue invoices reduced automatically the moment an on-chain payment clears.',
                },
                {
                  tier: 'Commitment',
                  title: 'Promised Inflows',
                  desc: 'Debtor extensions and instalment dates tracked separately so liquidity is never overstated.',
                },
                {
                  tier: 'Outflows',
                  title: 'Recorded Obligations',
                  desc: 'Upcoming supplier payments, payroll, and planned owner draws measured against real runway.',
                },
              ].map((box, idx) => (
                <Reveal key={box.title} variant="rise" delayMs={idx * 70}>
                  <ReceiptCard
                    className="veyra-surface-hover h-full"
                    top={
                      <div>
                        <div className="text-[12px] text-[#7B807A]">{box.tier}</div>
                        <h3 className="mt-1.5 text-[17px] font-semibold tracking-[-0.02em]">
                          {box.title}
                        </h3>
                        <p className="mt-2 text-[13.5px] leading-relaxed text-[#5C615B]">
                          {box.desc}
                        </p>
                      </div>
                    }
                    bottom={
                      <div className="text-[12px] font-medium text-[#0A0B0A]">
                        Separated on dashboard
                      </div>
                    }
                  />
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
          <Reveal variant="rise" className="mb-14">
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
                body: 'Every workspace gets its own isolated Altana smart wallet on Celo. Zero pooled funds across businesses.',
                footer: 'Non-custodial',
              },
              {
                icon: <KeyRound className="w-5 h-5" />,
                title: 'Scoped Permissions',
                body: 'Collection authority never implies spending authority. Treasury actions obey on-chain caps and expiry.',
                footer: 'Separated roles',
              },
              {
                icon: <Shield className="w-5 h-5" />,
                title: 'Verified Identity #10237',
                body: 'Veyra carries a live, verifiable on-chain agent identity registered on Celo Mainnet.',
                href: 'https://celoscan.io/tx/0x8a230f3b8afe9351e561e1005bae439857df95618da6e4c1f4d4e3a2b3b266a1',
                footer: 'View on CeloScan',
              },
              {
                icon: <Lock className="w-5 h-5" />,
                title: 'Instant Pause & Revoke',
                body: 'Pause collection or treasury activity in one click, or revoke agent access on-chain in a single transaction.',
                footer: 'Owner control',
              },
            ].map((card, idx) => (
              <Reveal key={card.title} variant="rise" delayMs={idx * 70}>
                <ReceiptCard
                  className="veyra-surface-hover h-full"
                  top={
                    <div>
                      <div className="w-10 h-10 rounded-xl bg-[#0A0B0A] text-[#D7FF32] flex items-center justify-center mb-5">
                        {card.icon}
                      </div>
                      <h3 className="text-[17px] font-semibold tracking-[-0.02em] text-[#0A0B0A]">
                        {card.title}
                      </h3>
                      <p className="mt-2.5 text-[13.5px] leading-relaxed text-[#5C615B]">
                        {card.body}
                      </p>
                    </div>
                  }
                  bottom={
                    card.href ? (
                      <a
                        href={card.href}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-[#0A0B0A] hover:underline"
                      >
                        {card.footer} <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    ) : (
                      <span className="text-[12.5px] font-medium text-[#5C615B]">{card.footer}</span>
                    )
                  }
                />
              </Reveal>
            ))}
          </div>
        </section>

        {/* ================================================================
            SECTION 12: FINAL EDITORIAL CTA
            ================================================================ */}
        <section className="py-24 md:py-28 px-6 md:px-10 max-w-[1380px] mx-auto">
          <Reveal variant="scale">
            <div className="rounded-[28px] bg-[#0A0B0A] text-[#F5F4EE] p-10 sm:p-16 md:p-20 flex flex-col lg:flex-row lg:items-end justify-between gap-10 relative overflow-hidden">
              <div className="max-w-[680px]">
                <div className="font-mono-tabular text-[11.5px] uppercase tracking-[0.14em] text-[#D7FF32] mb-5">
                  Money Earned. Money Recovered. Money Working.
                </div>
                <h2 className="text-[36px] sm:text-[54px] font-semibold tracking-[-0.04em] leading-[1.02]">
                  Bring revenue discipline to your business in three minutes.
                </h2>
                <p className="mt-5 text-[16px] leading-relaxed text-[#F5F4EE]/70 max-w-xl">
                  Create your isolated workspace, provision your dedicated Celo treasury wallet, and
                  link WhatsApp so Veyra can start recovering receivables under your rules.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-4 shrink-0">
                <Link
                  href="/connect"
                  className="veyra-connect-btn group inline-flex items-center gap-3 bg-[#D7FF32] text-[#0A0B0A] hover:bg-[#C8F21D] px-7 py-4 text-[15px] font-semibold rounded-full"
                >
                  <span>Connect now</span>
                  <ArrowUpRight className="w-5 h-5 transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                </Link>
                <Link
                  href="/dashboard"
                  className="inline-flex items-center gap-2 px-6 py-4 text-[15px] font-medium text-[#F5F4EE] border border-[#F5F4EE]/22 hover:border-[#F5F4EE] transition-colors rounded-full"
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
