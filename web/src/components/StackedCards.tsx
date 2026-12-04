'use client';

import React, { useState } from 'react';
import { ArrowLeft, ArrowRight, CheckCircle2, ShieldCheck } from 'lucide-react';
import { ReceiptQrGraphic } from './ReceiptCard';

interface StackStep {
  number: string;
  tag: string;
  title: string;
  summary: string;
  surface: 'light' | 'dark';
  assetLabel: string;
  receiptTopLabel: string;
  headline: string;
  subline: string;
  stubLeftLabel: string;
  stubLeftVal: string;
  stubMidLabel: string;
  stubMidVal: string;
  actionLabel: string;
  qrSeed: string;
}

const STACK_STEPS: StackStep[] = [
  {
    number: '01',
    tag: 'Capture',
    title: 'A receivable is recorded',
    summary:
      'Enter what a customer owes via WhatsApp, web chat, or spreadsheet upload. Veyra validates every figure and asks for missing details instead of guessing.',
    surface: 'light',
    assetLabel: 'cNGN',
    receiptTopLabel: 'Receivable slip',
    headline: 'NGN 850,000.00',
    subline: 'Brightline Stores · Equipment supplied',
    stubLeftLabel: 'Due date',
    stubLeftVal: 'Dec 10, 2026',
    stubMidLabel: 'Status',
    stubMidVal: 'Open',
    actionLabel: 'Ready for collection →',
    qrSeed: 'VEY-RECV-01',
  },
  {
    number: '02',
    tag: 'Outreach',
    title: 'A fixed payment link is sent',
    summary:
      'Within your approved hours and reminder limits, Veyra introduces itself politely on WhatsApp and shares a fixed-amount browser checkout link.',
    surface: 'dark',
    assetLabel: 'cNGN',
    receiptTopLabel: 'Pay link · WhatsApp',
    headline: 'Brightline Stores',
    subline: 'Fixed amount 850,000 cNGN · Expires in 72h',
    stubLeftLabel: 'Reminders',
    stubLeftVal: '1 of 5 max',
    stubMidLabel: 'Delivery',
    stubMidVal: 'Delivered',
    actionLabel: 'Open pay link →',
    qrSeed: 'VEY-LINK-02',
  },
  {
    number: '03',
    tag: 'Verification',
    title: 'Payment is verified on-chain',
    summary:
      'Screenshots and chat claims never count as settled cash. Veyra verifies the real Celo transfer directly on the network before updating the balance.',
    surface: 'light',
    assetLabel: 'cNGN',
    receiptTopLabel: 'Verified receipt',
    headline: '+850,000.00 cNGN',
    subline: 'Settled directly to business treasury',
    stubLeftLabel: 'Finality',
    stubLeftVal: 'Verified',
    stubMidLabel: 'Balance due',
    stubMidVal: '₦0.00',
    actionLabel: 'Verified on Celo ✓',
    qrSeed: 'VEY-PAID-03',
  },
  {
    number: '04',
    tag: 'Isolation',
    title: 'Funds land in your own wallet',
    summary:
      'Every business operates its own dedicated Celo treasury wallet. Funds are never pooled with other businesses, and you keep full control.',
    surface: 'dark',
    assetLabel: 'Treasury',
    receiptTopLabel: 'Business wallet',
    headline: 'Kano Industrial',
    subline: 'Dedicated Celo treasury · Non-custodial',
    stubLeftLabel: 'Isolation',
    stubLeftVal: '1 Business',
    stubMidLabel: 'Control',
    stubMidVal: 'Owner admin',
    actionLabel: 'Credited to treasury ✓',
    qrSeed: 'VEY-WALLET-04',
  },
  {
    number: '05',
    tag: 'Treasury FX',
    title: 'Authorised conversion settles',
    summary:
      'Under your approved treasury rules and spending caps, Veyra converts cNGN and USD₮ via Textile FX — leaving collected funds intact if a quote expires.',
    surface: 'light',
    assetLabel: 'USD₮',
    receiptTopLabel: 'FX settlement receipt',
    headline: '588.24 USD₮',
    subline: 'Converted from 850,000 cNGN under policy',
    stubLeftLabel: 'Venue fee',
    stubLeftVal: '0.02%',
    stubMidLabel: 'Settles',
    stubMidVal: 'Instant',
    actionLabel: 'Settlement verified →',
    qrSeed: 'VEY-FX-05',
  },
];

interface StackedCardsProps {
  onInteract?: (activeIndex: number) => void;
}

/**
 * Interactive 5-card layered 3D stack of perforated financial receipts.
 * Click the stack or step controls to smoothly flip through each stage.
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
                className={`w-full text-left px-4 py-3.5 rounded-xl border transition-all duration-300 flex items-start gap-4 ${
                  isActive
                    ? 'bg-[#0A0B0A] text-[#F5F4EE] border-[#0A0B0A]'
                    : 'bg-transparent text-[#5C615B] border-transparent hover:border-[#0A0B0A]/14 hover:bg-white/70'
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
              aria-label="Previous receipt"
              className="w-10 h-10 rounded-full border border-[#0A0B0A]/18 bg-white hover:bg-[#0A0B0A] hover:text-[#F5F4EE] flex items-center justify-center transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => select(activeIndex + 1)}
              aria-label="Next receipt"
              className="w-10 h-10 rounded-full border border-[#0A0B0A] bg-[#0A0B0A] text-[#F5F4EE] hover:bg-[#D7FF32] hover:text-[#0A0B0A] flex items-center justify-center transition-colors"
            >
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
          <span className="font-mono-tabular text-[12px] text-[#5C615B]">
            Receipt {activeStep.number} / 05 — Click card to flip
          </span>
        </div>
      </div>

      {/* Right: Layered 3D Flipping Stack of Perforated Receipts */}
      <div className="lg:col-span-7 min-w-0 overflow-hidden px-2 sm:px-6 py-8 -my-8">
        <div
          className="veyra-stack-stage relative h-[430px] sm:h-[445px] w-full max-w-[460px] mx-auto cursor-pointer"
          onClick={() => select(activeIndex + 1)}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              select(activeIndex + 1);
            }
          }}
          aria-label="Flip stacked receipt card"
        >
          {STACK_STEPS.map((step, idx) => {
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
              transform = 'translate3d(12px, 12px, -60px) rotateY(-4deg) rotateZ(1.6deg) scale(0.96)';
              opacity = 0.92;
              zIndex = 20;
            } else if (offset === 2) {
              transform = 'translate3d(22px, 22px, -120px) rotateY(-6deg) rotateZ(2.8deg) scale(0.92)';
              opacity = 0.72;
              zIndex = 10;
            } else if (isFlippedOut) {
              transform = 'translate3d(-36px, -8px, -150px) rotateY(18deg) rotateZ(-4deg) scale(0.89)';
              opacity = 0;
              zIndex = 5;
            } else {
              transform = 'translate3d(30px, 30px, -180px) rotateY(-8deg) rotateZ(3.6deg) scale(0.89)';
              opacity = 0.35;
              zIndex = 6;
            }

            const isDark = step.surface === 'dark';

            return (
              <div
                key={step.number}
                className={`veyra-stack-card absolute inset-0 rounded-[24px] overflow-hidden border flex flex-col justify-between select-none ${
                  isDark
                    ? 'bg-[#111311] text-[#F5F4EE] border-[#F5F4EE]/16 shadow-[0_32px_64px_-24px_rgba(10,11,10,0.45)]'
                    : 'bg-white text-[#0A0B0A] border-[#0A0B0A]/12 shadow-[0_32px_64px_-28px_rgba(10,11,10,0.2)]'
                }`}
                style={{
                  transform,
                  opacity,
                  zIndex,
                  pointerEvents: isFront ? 'auto' : 'none',
                }}
              >
                {/* Top crisp white / obsidian receipt half */}
                <div className="p-5 sm:p-7 flex-1 flex flex-col justify-between min-w-0">
                  <div className="flex items-center justify-between gap-3">
                    <span
                      className={`text-[13.5px] font-medium ${
                        isDark ? 'text-[#F5F4EE]/60' : 'text-[#5C615B]'
                      }`}
                    >
                      {step.receiptTopLabel}
                    </span>
                    <span
                      className={`px-3 py-1 rounded-full font-mono-tabular text-[12px] font-medium ${
                        isDark
                          ? 'bg-[#D7FF32] text-[#0A0B0A]'
                          : 'bg-[#F0EFEA] text-[#0A0B0A]'
                      }`}
                    >
                      {step.assetLabel}
                    </span>
                  </div>

                  <div className="my-5">
                    <div
                      className={`text-[12.5px] mb-1 ${
                        isDark ? 'text-[#F5F4EE]/50' : 'text-[#7B807A]'
                      }`}
                    >
                      Stage {step.number} · {step.tag}
                    </div>
                    <div
                      className={`font-mono-tabular text-[22px] sm:text-[28px] font-semibold tracking-[-0.03em] leading-tight break-words ${
                        isDark ? 'text-[#F5F4EE]' : 'text-[#0A0B0A]'
                      }`}
                    >
                      {step.headline}
                    </div>
                    <div
                      className={`mt-2 text-[14px] ${
                        isDark ? 'text-[#F5F4EE]/68' : 'text-[#5C615B]'
                      }`}
                    >
                      {step.subline}
                    </div>
                  </div>
                </div>

                {/* Signature Perforated Tear-Line with Side Notches */}
                <div className="relative flex items-center">
                  <span
                    aria-hidden="true"
                    className={`-ml-3 w-6 h-6 rounded-full bg-[#F5F4EE] border shrink-0 ${
                      isDark ? 'border-[#F5F4EE]/16' : 'border-[#0A0B0A]/12'
                    }`}
                  />
                  <div
                    aria-hidden="true"
                    className={`flex-1 border-t-2 border-dashed mx-1 ${
                      isDark ? 'border-[#F5F4EE]/16' : 'border-[#0A0B0A]/12'
                    }`}
                  />
                  <span
                    aria-hidden="true"
                    className={`-mr-3 w-6 h-6 rounded-full bg-[#F5F4EE] border shrink-0 ${
                      isDark ? 'border-[#F5F4EE]/16' : 'border-[#0A0B0A]/12'
                    }`}
                  />
                </div>

                {/* Bottom tinted receipt stub */}
                <div
                  className={`p-5 sm:p-7 space-y-5 min-w-0 ${
                    isDark ? 'bg-[#181B18]' : 'bg-[#F4F3EE]/85'
                  }`}
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-5 sm:gap-7 min-w-0">
                      <div>
                        <div
                          className={`text-[12px] ${
                            isDark ? 'text-[#F5F4EE]/55' : 'text-[#5C615B]'
                          }`}
                        >
                          {step.stubLeftLabel}
                        </div>
                        <div className="mt-1 font-mono-tabular text-[15px] font-semibold">
                          {step.stubLeftVal}
                        </div>
                      </div>
                      <div>
                        <div
                          className={`text-[12px] ${
                            isDark ? 'text-[#F5F4EE]/55' : 'text-[#5C615B]'
                          }`}
                        >
                          {step.stubMidLabel}
                        </div>
                        <div className="mt-1 font-mono-tabular text-[15px] font-semibold">
                          {step.stubMidVal}
                        </div>
                      </div>
                    </div>

                    <ReceiptQrGraphic seed={step.qrSeed} size={58} />
                  </div>

                  <div
                    className={`w-full rounded-full py-3 px-5 text-center text-[13.5px] font-medium flex items-center justify-center gap-2 ${
                      isDark
                        ? 'bg-[#D7FF32] text-[#0A0B0A]'
                        : 'bg-[#0A0B0A] text-[#F5F4EE]'
                    }`}
                  >
                    {step.number === '03' || step.number === '04' ? (
                      <CheckCircle2 className="w-4 h-4" />
                    ) : (
                      <ShieldCheck className="w-4 h-4" />
                    )}
                    <span>{step.actionLabel}</span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
