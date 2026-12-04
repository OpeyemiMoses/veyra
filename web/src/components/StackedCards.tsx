'use client';

import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  FileSpreadsheet,
  MessageSquare,
  RefreshCw,
  ShieldCheck,
  Wallet,
} from 'lucide-react';

interface StackStep {
  number: string;
  tag: string;
  title: string;
  summary: string;
  surface: 'light' | 'dark';
  icon: React.ReactNode;
  preview: {
    label: string;
    primary: string;
    secondary: string;
    meta: Array<{ k: string; v: string }>;
    statusText: string;
  };
}

const STACK_STEPS: StackStep[] = [
  {
    number: '01',
    tag: 'Capture',
    title: 'A receivable is recorded',
    summary:
      'Enter an obligation via WhatsApp, web chat, or validated CSV import. Veyra asks for missing fields instead of inventing amounts or due dates.',
    surface: 'light',
    icon: <FileSpreadsheet className="w-4 h-4" />,
    preview: {
      label: 'Canonical Receivable · Demo Preview',
      primary: 'NGN 850,000.00',
      secondary: 'Brightline Stores · Equipment supplied',
      meta: [
        { k: 'Due Date', v: '2026-12-10' },
        { k: 'Settlement Asset', v: 'cNGN on Celo' },
        { k: 'Channel', v: 'WhatsApp' },
      ],
      statusText: 'Validated · Duplicate check passed',
    },
  },
  {
    number: '02',
    tag: 'Outreach',
    title: 'A fixed payment request is sent',
    summary:
      'Within owner-approved quiet hours and reminder caps, Veyra introduces itself transparently and sends a non-editable browser checkout link.',
    surface: 'dark',
    icon: <MessageSquare className="w-4 h-4" />,
    preview: {
      label: 'WhatsApp Business Cloud · Policy v1',
      primary: 'VEY-9F3K2A81',
      secondary: 'Fixed amount: 850,000.00 cNGN · Expires in 72h',
      meta: [
        { k: 'Consent', v: 'Granted' },
        { k: 'Reminders', v: '1 of 5 max' },
        { k: 'Dispute Status', v: 'Clear' },
      ],
      statusText: 'Delivered via Meta Cloud API · Policy allowed',
    },
  },
  {
    number: '03',
    tag: 'Verification',
    title: 'On-chain payment is verified',
    summary:
      'Screenshots and chat claims are never accepted as payment proof. Veyra inspects Celo Mainnet logs independently before crediting the receivable.',
    surface: 'light',
    icon: <CheckCircle2 className="w-4 h-4" />,
    preview: {
      label: 'Celo Mainnet RPC · Chain 42220',
      primary: '+850,000.00 cNGN',
      secondary: 'ERC-20 Transfer log matched to business treasury',
      meta: [
        { k: 'Confirmations', v: '4 blocks' },
        { k: 'Replay Guard', v: 'Unique (tx, logIndex)' },
        { k: 'Receivable Balance', v: 'NGN 0.00' },
      ],
      statusText: 'Independently verified on-chain',
    },
  },
  {
    number: '04',
    tag: 'Isolation',
    title: 'Funds arrive in the business treasury',
    summary:
      'Every business operates its own non-custodial Altana smart wallet on Celo. No pooled accounts, no commingled balances, owner retains full control.',
    surface: 'dark',
    icon: <Wallet className="w-4 h-4" />,
    preview: {
      label: 'Dedicated Altana Smart Account',
      primary: '0x5AFF...cc844',
      secondary: 'Verified on-chain balance separated from promises',
      meta: [
        { k: 'Wallet Isolation', v: '1 Business = 1 Wallet' },
        { k: 'Owner Authority', v: 'Admin Passkey / Key' },
        { k: 'Agent Identity', v: 'ERC-8004 #10237' },
      ],
      statusText: 'Credited once to append-only ledger',
    },
  },
  {
    number: '05',
    tag: 'Treasury FX',
    title: 'Authorised conversion runs under policy',
    summary:
      'Collection and conversion stay decoupled. Under an explicit treasury policy and scoped session key, Veyra settles cNGN ↔ USD₮ via Textile FX v2.',
    surface: 'light',
    icon: <RefreshCw className="w-4 h-4" />,
    preview: {
      label: 'Textile FX v2 RFQ · ERC-8021 Tagged',
      primary: '850,000 cNGN → 588.24 USD₮',
      secondary: 'Firm quote verified · 2 bps venue fee',
      meta: [
        { k: 'Session Cap', v: 'Enforced on-chain' },
        { k: 'Failure Safety', v: 'Original asset preserved' },
        { k: 'Revocation', v: '1 transaction' },
      ],
      statusText: 'Actual output verified on Celo',
    },
  },
];

interface StackedCardsProps {
  onInteract?: (activeIndex: number) => void;
}

/**
 * Interactive layered 3D card deck:
 * Cards sit stacked with subtle rotational depth; advancing flips the front card away
 * and lifts the next workflow stage cleanly into focus.
 */
export function StackedCards({ onInteract }: StackedCardsProps) {
  const [activeIndex, setActiveIndex] = useState(0);

  const select = (nextIndex: number) => {
    const wrapped = (nextIndex + STACK_STEPS.length) % STACK_STEPS.length;
    setActiveIndex(wrapped);
    onInteract?.(wrapped);
  };

  const activeStep = STACK_STEPS[activeIndex]!;

  return (
    <div className="grid lg:grid-cols-12 gap-10 lg:gap-12 items-center">
      {/* Left: Step rail + narrative */}
      <div className="lg:col-span-5 space-y-6">
        <div className="space-y-1.5">
          {STACK_STEPS.map((step, idx) => {
            const isActive = idx === activeIndex;
            return (
              <button
                key={step.number}
                type="button"
                onClick={() => select(idx)}
                className={`w-full text-left px-4 py-3.5 border transition-all duration-300 flex items-start gap-4 ${
                  isActive
                    ? 'bg-[#0A0B0A] text-[#F5F4EE] border-[#0A0B0A]'
                    : 'bg-transparent text-[#5C615B] border-transparent hover:border-[#0A0B0A]/15 hover:bg-white/60'
                }`}
              >
                <span
                  className={`font-mono-tabular text-[12px] pt-0.5 ${
                    isActive ? 'text-[#D7FF32]' : 'text-[#7B807A]'
                  }`}
                >
                  {step.number}
                </span>
                <div className="min-w-0">
                  <div
                    className={`text-[15px] font-semibold tracking-[-0.015em] ${
                      isActive ? 'text-[#F5F4EE]' : 'text-[#0A0B0A]'
                    }`}
                  >
                    {step.title}
                  </div>
                  {isActive && (
                    <p className="mt-1.5 text-[13.5px] leading-relaxed text-[#F5F4EE]/75">
                      {step.summary}
                    </p>
                  )}
                </div>
              </button>
            );
          })}
        </div>

        <div className="flex items-center justify-between pt-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => select(activeIndex - 1)}
              aria-label="Previous stage"
              className="w-10 h-10 border border-[#0A0B0A]/18 bg-white hover:bg-[#0A0B0A] hover:text-[#F5F4EE] flex items-center justify-center transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => select(activeIndex + 1)}
              aria-label="Next stage"
              className="w-10 h-10 border border-[#0A0B0A] bg-[#0A0B0A] text-[#F5F4EE] hover:bg-[#D7FF32] hover:text-[#0A0B0A] flex items-center justify-center transition-colors"
            >
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
          <span className="font-mono-tabular text-[12px] text-[#5C615B]">
            Stage {activeStep.number} / 05 — Click stack to flip
          </span>
        </div>
      </div>

      {/* Right: Layered 3D Flipping Stack */}
      <div className="lg:col-span-7">
        <div
          className="veyra-stack-stage relative h-[410px] sm:h-[430px] w-full max-w-[580px] mx-auto cursor-pointer"
          onClick={() => select(activeIndex + 1)}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              select(activeIndex + 1);
            }
          }}
          aria-label="Flip stacked workflow card"
        >
          {STACK_STEPS.map((step, idx) => {
            // Distance forward in the deck (0 = front card, 1..3 = stacked behind, 4 = flipped past)
            const offset = (idx - activeIndex + STACK_STEPS.length) % STACK_STEPS.length;
            const isFront = offset === 0;
            const isFlippedOut = offset === STACK_STEPS.length - 1;

            let transform = '';
            let opacity = 1;
            let zIndex = STACK_STEPS.length - offset;

            if (isFront) {
              transform = 'translate3d(0px, 0px, 0px) rotateY(0deg) rotateZ(0deg) scale(1)';
              opacity = 1;
              zIndex = 30;
            } else if (offset === 1) {
              transform = 'translate3d(18px, 16px, -60px) rotateY(-4deg) rotateZ(1.6deg) scale(0.965)';
              opacity = 0.92;
              zIndex = 20;
            } else if (offset === 2) {
              transform = 'translate3d(34px, 30px, -120px) rotateY(-7deg) rotateZ(3deg) scale(0.93)';
              opacity = 0.72;
              zIndex = 10;
            } else if (isFlippedOut) {
              // Recently flipped card rotating smoothly out to the left
              transform = 'translate3d(-72px, -10px, -150px) rotateY(22deg) rotateZ(-5deg) scale(0.90)';
              opacity = 0;
              zIndex = 5;
            } else {
              transform = 'translate3d(46px, 42px, -180px) rotateY(-9deg) rotateZ(4deg) scale(0.90)';
              opacity = 0.35;
              zIndex = 6;
            }

            const isDark = step.surface === 'dark';

            return (
              <div
                key={step.number}
                className={`veyra-stack-card absolute inset-0 border p-7 sm:p-8 flex flex-col justify-between select-none ${
                  isDark
                    ? 'bg-[#0A0B0A] text-[#F5F4EE] border-[#F5F4EE]/16 shadow-[0_32px_64px_-24px_rgba(10,11,10,0.45)]'
                    : 'bg-white text-[#0A0B0A] border-[#0A0B0A]/14 shadow-[0_32px_64px_-28px_rgba(10,11,10,0.22)]'
                }`}
                style={{
                  transform,
                  opacity,
                  zIndex,
                  pointerEvents: isFront ? 'auto' : 'none',
                }}
              >
                {/* Top row */}
                <div className="flex items-center justify-between gap-4">
                  <div className="flex items-center gap-2.5">
                    <span
                      className={`inline-flex items-center justify-center w-8 h-8 ${
                        isDark ? 'bg-[#D7FF32] text-[#0A0B0A]' : 'bg-[#0A0B0A] text-[#D7FF32]'
                      }`}
                    >
                      {step.icon}
                    </span>
                    <span
                      className={`font-mono-tabular text-[11px] uppercase tracking-[0.12em] ${
                        isDark ? 'text-[#F5F4EE]/60' : 'text-[#5C615B]'
                      }`}
                    >
                      {step.number} · {step.tag}
                    </span>
                  </div>
                  <span
                    className={`font-mono-tabular text-[11px] px-2.5 py-1 border ${
                      isDark
                        ? 'border-[#F5F4EE]/15 text-[#F5F4EE]/75'
                        : 'border-[#0A0B0A]/12 text-[#5C615B]'
                    }`}
                  >
                    {step.preview.label}
                  </span>
                </div>

                {/* Main monetary / operational focal figure */}
                <div className="my-4">
                  <div
                    className={`font-mono-tabular text-[26px] sm:text-[32px] font-semibold tracking-[-0.03em] leading-tight ${
                      isDark ? 'text-[#D7FF32]' : 'text-[#0A0B0A]'
                    }`}
                  >
                    {step.preview.primary}
                  </div>
                  <div
                    className={`mt-1.5 text-[14px] ${
                      isDark ? 'text-[#F5F4EE]/72' : 'text-[#5C615B]'
                    }`}
                  >
                    {step.preview.secondary}
                  </div>
                </div>

                {/* Structured ledger-like metadata */}
                <div
                  className={`grid grid-cols-3 gap-3 pt-4 border-t ${
                    isDark ? 'border-[#F5F4EE]/12' : 'border-[#0A0B0A]/10'
                  }`}
                >
                  {step.preview.meta.map((m) => (
                    <div key={m.k}>
                      <div
                        className={`text-[11px] uppercase tracking-[0.06em] ${
                          isDark ? 'text-[#F5F4EE]/48' : 'text-[#7B807A]'
                        }`}
                      >
                        {m.k}
                      </div>
                      <div className="mt-1 font-mono-tabular text-[12.5px] font-medium truncate">
                        {m.v}
                      </div>
                    </div>
                  ))}
                </div>

                {/* Verification status footer */}
                <div
                  className={`mt-5 pt-3.5 border-t flex items-center justify-between text-[12px] ${
                    isDark ? 'border-[#F5F4EE]/12 text-[#F5F4EE]/80' : 'border-[#0A0B0A]/10 text-[#0A0B0A]'
                  }`}
                >
                  <span className="inline-flex items-center gap-2 font-medium">
                    <ShieldCheck
                      className={`w-4 h-4 ${isDark ? 'text-[#D7FF32]' : 'text-[#146C43]'}`}
                    />
                    {step.preview.statusText}
                  </span>
                  <span className={isDark ? 'text-[#F5F4EE]/45' : 'text-[#7B807A]'}>
                    Next →
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
