'use client';

import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';

type ShowcaseTab = 'overview' | 'receivables' | 'treasury' | 'outlook';

const TABS: Array<{ id: ShowcaseTab; label: string }> = [
  { id: 'overview', label: 'Overview' },
  { id: 'receivables', label: 'Receivables' },
  { id: 'treasury', label: 'Treasury' },
  { id: 'outlook', label: 'Financial Outlook' },
];

export function ProductShowcase() {
  const [tab, setTab] = useState<ShowcaseTab>('overview');

  return (
    <div className="bg-white border border-[#0A0B0A]/14 shadow-[0_36px_80px_-36px_rgba(10,11,10,0.18)]">
      {/* Window chrome / top workspace bar matching actual dashboard nav language */}
      <div className="px-5 sm:px-7 py-4 border-b border-[#0A0B0A]/10 flex flex-wrap items-center justify-between gap-4 bg-[#F5F4EE]/60">
        <div className="flex items-center gap-3">
          <span className="text-[13px] font-semibold tracking-[-0.015em] text-[#0A0B0A]">
            Kano Industrial Supply
          </span>
          <span className="font-mono-tabular text-[11px] px-2 py-0.5 border border-[#0A0B0A]/14 bg-white text-[#5C615B]">
            NGN · Celo Mainnet
          </span>
          <span className="font-mono-tabular text-[11px] text-[#7B807A] hidden sm:inline">
            Illustrative Demo Workspace
          </span>
        </div>

        <div className="flex items-center gap-1 overflow-x-auto">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-3 py-1.5 text-[12.5px] font-medium transition-colors whitespace-nowrap ${
                tab === t.id
                  ? 'bg-[#0A0B0A] text-[#F5F4EE]'
                  : 'text-[#5C615B] hover:text-[#0A0B0A] hover:bg-[#0A0B0A]/[0.05]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* Stage content */}
      <div className="p-6 sm:p-8 min-h-[420px]">
        {tab === 'overview' && (
          <div className="space-y-8">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              <div className="border border-[#0A0B0A]/10 p-5 bg-[#F5F4EE]/45">
                <div className="text-[11px] font-mono-tabular uppercase tracking-[0.08em] text-[#5C615B]">
                  Verified Available Treasury
                </div>
                <div className="mt-2 font-mono-tabular text-[26px] font-semibold tracking-[-0.03em] text-[#0A0B0A]">
                  ₦4,820,000
                </div>
                <div className="mt-1.5 flex items-center gap-1.5 text-[12px] text-[#146C43] font-medium">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Verified on Celo · cNGN + USD₮
                </div>
              </div>

              <div className="border border-[#0A0B0A]/10 p-5">
                <div className="text-[11px] font-mono-tabular uppercase tracking-[0.08em] text-[#5C615B]">
                  Unpaid Receivables
                </div>
                <div className="mt-2 font-mono-tabular text-[26px] font-semibold tracking-[-0.03em] text-[#0A0B0A]">
                  ₦2,140,000
                </div>
                <div className="mt-1.5 text-[12px] text-[#5C615B]">
                  4 open · ₦850,000 overdue
                </div>
              </div>

              <div className="border border-[#0A0B0A]/10 p-5">
                <div className="text-[11px] font-mono-tabular uppercase tracking-[0.08em] text-[#5C615B]">
                  Promised Inflows (Not Cash)
                </div>
                <div className="mt-2 font-mono-tabular text-[26px] font-semibold tracking-[-0.03em] text-[#9A6700]">
                  ₦620,000
                </div>
                <div className="mt-1.5 flex items-center gap-1.5 text-[12px] text-[#9A6700]">
                  <Clock className="w-3.5 h-3.5" />
                  2 debtor commitments tracked separately
                </div>
              </div>

              <div className="border border-[#0A0B0A]/10 p-5">
                <div className="text-[11px] font-mono-tabular uppercase tracking-[0.08em] text-[#5C615B]">
                  Upcoming Obligations (30d)
                </div>
                <div className="mt-2 font-mono-tabular text-[26px] font-semibold tracking-[-0.03em] text-[#0A0B0A]">
                  ₦1,450,000
                </div>
                <div className="mt-1.5 text-[12px] text-[#5C615B]">
                  Supplier settlement & payroll
                </div>
              </div>
            </div>

            <div className="grid lg:grid-cols-12 gap-6">
              <div className="lg:col-span-7 border border-[#0A0B0A]/10 p-5">
                <div className="flex items-center justify-between mb-4">
                  <span className="text-[13px] font-semibold text-[#0A0B0A]">
                    Collection Priority Queue
                  </span>
                  <span className="font-mono-tabular text-[11px] text-[#5C615B]">
                    Deterministic rules · Owner overridable
                  </span>
                </div>
                <div className="divide-y divide-[#0A0B0A]/8 text-[13.5px]">
                  {[
                    {
                      name: 'Brightline Stores',
                      amount: '₦850,000',
                      signal: '6d overdue · Replied on WhatsApp',
                      tier: 'High',
                    },
                    {
                      name: 'Meridian Builders',
                      amount: '₦620,000',
                      signal: 'Partial payment verified · Balance due in 3d',
                      tier: 'Medium',
                    },
                    {
                      name: 'Apex Coldchain',
                      amount: '₦440,000',
                      signal: 'Disputed invoice · Automated reminders paused',
                      tier: 'Paused',
                    },
                  ].map((r) => (
                    <div key={r.name} className="py-3 flex items-center justify-between gap-4">
                      <div>
                        <div className="font-medium text-[#0A0B0A]">{r.name}</div>
                        <div className="text-[12px] text-[#5C615B] mt-0.5">{r.signal}</div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="font-mono-tabular font-semibold text-[#0A0B0A]">
                          {r.amount}
                        </div>
                        <div
                          className={`font-mono-tabular text-[11px] mt-0.5 ${
                            r.tier === 'Paused' ? 'text-[#B42318]' : 'text-[#5C615B]'
                          }`}
                        >
                          {r.tier}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="lg:col-span-5 bg-[#0A0B0A] text-[#F5F4EE] p-5 flex flex-col justify-between">
                <div>
                  <div className="font-mono-tabular text-[11px] uppercase tracking-[0.12em] text-[#D7FF32]">
                    Agent Briefing
                  </div>
                  <p className="mt-3 text-[14px] leading-relaxed text-[#F5F4EE]/85">
                    Verified treasury covers 100% of recorded 30-day obligations without relying on
                    uncollected promises. One disputed receivable (Apex Coldchain) is paused and
                    awaiting your review.
                  </p>
                </div>
                <div className="mt-6 pt-4 border-t border-[#F5F4EE]/12 flex items-center justify-between text-[12px] text-[#F5F4EE]/65">
                  <span>Policy v3 active · Scoped Altana session</span>
                  <span className="font-mono-tabular text-[#D7FF32]">ERC-8004 #10237</span>
                </div>
              </div>
            </div>
          </div>
        )}

        {tab === 'receivables' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div className="text-[14px] font-semibold text-[#0A0B0A]">
                Canonical Receivables Ledger (Demo)
              </div>
              <span className="font-mono-tabular text-[12px] text-[#5C615B]">
                Chat + CSV create identical validated records
              </span>
            </div>
            <div className="overflow-x-auto border border-[#0A0B0A]/10">
              <table className="w-full text-left border-collapse text-[13.5px]">
                <thead>
                  <tr className="border-b border-[#0A0B0A]/10 bg-[#F5F4EE]/60 text-[11px] font-mono-tabular uppercase tracking-[0.08em] text-[#5C615B]">
                    <th className="py-3 px-4">Debtor</th>
                    <th className="py-3 px-4">Original</th>
                    <th className="py-3 px-4">Outstanding</th>
                    <th className="py-3 px-4">Settlement</th>
                    <th className="py-3 px-4">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#0A0B0A]/8">
                  {[
                    ['Brightline Stores', '₦850,000.00', '₦850,000.00', 'cNGN', 'Overdue · Link active'],
                    ['Meridian Builders', '₦1,120,000.00', '₦620,000.00', 'cNGN', 'Partially paid (verified)'],
                    ['Kestrel Foods', '₦490,000.00', '₦0.00', 'cNGN', 'Paid · Verified on Celo'],
                    ['Apex Coldchain', '₦440,000.00', '₦440,000.00', 'cNGN', 'Disputed · Paused'],
                  ].map(([debtor, orig, out, asset, status]) => (
                    <tr key={debtor} className="hover:bg-[#F5F4EE]/40">
                      <td className="py-3.5 px-4 font-medium text-[#0A0B0A]">{debtor}</td>
                      <td className="py-3.5 px-4 font-mono-tabular text-[#5C615B]">{orig}</td>
                      <td className="py-3.5 px-4 font-mono-tabular font-semibold text-[#0A0B0A]">
                        {out}
                      </td>
                      <td className="py-3.5 px-4 font-mono-tabular text-[#0A0B0A]">{asset}</td>
                      <td className="py-3.5 px-4 text-[12.5px] text-[#5C615B]">{status}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab === 'treasury' && (
          <div className="grid md:grid-cols-2 gap-6">
            <div className="border border-[#0A0B0A]/12 p-6 space-y-5">
              <div className="flex items-center justify-between">
                <span className="text-[13px] font-semibold">Dedicated Altana Smart Wallet</span>
                <span className="font-mono-tabular text-[11px] text-[#146C43]">
                  Isolated · Non-Custodial
                </span>
              </div>
              <div className="font-mono-tabular text-[13px] bg-[#F5F4EE] px-3 py-2 border border-[#0A0B0A]/10 break-all">
                0x5AFFDeC852B5015d0714601c1aa71E35917cc844
              </div>
              <div className="grid grid-cols-2 gap-4 pt-2">
                <div className="border-t border-[#0A0B0A]/10 pt-3">
                  <div className="text-[11px] font-mono-tabular uppercase text-[#5C615B]">cNGN</div>
                  <div className="font-mono-tabular text-[22px] font-semibold mt-1">2,640,000</div>
                </div>
                <div className="border-t border-[#0A0B0A]/10 pt-3">
                  <div className="text-[11px] font-mono-tabular uppercase text-[#5C615B]">USD₮</div>
                  <div className="font-mono-tabular text-[22px] font-semibold mt-1">1,508.60</div>
                </div>
              </div>
            </div>

            <div className="bg-[#0A0B0A] text-[#F5F4EE] p-6 flex flex-col justify-between">
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-mono-tabular text-[11px] uppercase tracking-[0.12em] text-[#D7FF32]">
                    Textile FX v2 · Decoupled Conversion
                  </span>
                  <RefreshCw className="w-4 h-4 text-[#D7FF32]" />
                </div>
                <div className="font-mono-tabular text-[22px] font-semibold">
                  1,000,000 cNGN → 691.92 USD₮
                </div>
                <p className="text-[13px] text-[#F5F4EE]/70 leading-relaxed">
                  Executed only under owner-approved corridor policy and on-chain Altana session
                  spend caps. If a quote expires or liquidity shifts, collected funds remain intact
                  in the original asset.
                </p>
              </div>
              <div className="pt-4 mt-5 border-t border-[#F5F4EE]/12 flex items-center justify-between text-[12px]">
                <span className="inline-flex items-center gap-1.5 text-[#D7FF32]">
                  <ShieldCheck className="w-4 h-4" />
                  ERC-8021 attribution active
                </span>
                <span className="font-mono-tabular text-[#F5F4EE]/60">2 bps venue fee</span>
              </div>
            </div>
          </div>
        )}

        {tab === 'outlook' && (
          <div className="space-y-6">
            <div className="grid sm:grid-cols-3 gap-5">
              {[
                {
                  scenario: 'Conservative (30d)',
                  net: '₦4,312,000',
                  note: '70% on-time · 50% promised · 25% overdue · 0% disputed',
                },
                {
                  scenario: 'Expected (30d)',
                  net: '₦4,768,500',
                  note: '85% on-time · 70% promised · 45% overdue · 0% disputed',
                },
                {
                  scenario: 'Optimistic (30d)',
                  net: '₦5,184,000',
                  note: '95% on-time · 85% promised · 65% overdue · 0% disputed',
                },
              ].map((s, i) => (
                <div
                  key={s.scenario}
                  className={`border p-5 ${
                    i === 1 ? 'border-[#0A0B0A] bg-[#F5F4EE]/70' : 'border-[#0A0B0A]/12'
                  }`}
                >
                  <div className="text-[11px] font-mono-tabular uppercase tracking-[0.08em] text-[#5C615B]">
                    {s.scenario}
                  </div>
                  <div className="mt-2 font-mono-tabular text-[26px] font-semibold tracking-[-0.03em]">
                    {s.net}
                  </div>
                  <div className="mt-2 text-[12px] leading-relaxed text-[#5C615B]">{s.note}</div>
                </div>
              ))}
            </div>

            <div className="border border-[#9A6700]/30 bg-[#9A6700]/[0.05] px-4 py-3 flex items-start gap-3 text-[13px] text-[#0A0B0A]">
              <AlertTriangle className="w-4 h-4 text-[#9A6700] shrink-0 mt-0.5" />
              <span>
                <strong>Deterministic estimate, not guaranteed cash.</strong> Verified treasury
                balances are never commingled with unpaid receivables or debtor promises, and
                business liquidity remains strictly separate from owner personal funds.
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Bottom strip */}
      <div className="px-6 sm:px-8 py-3.5 border-t border-[#0A0B0A]/10 bg-[#F5F4EE]/40 flex flex-wrap items-center justify-between gap-3 text-[12px] text-[#5C615B]">
        <span>Built with the exact component system running the live Veyra dashboard.</span>
        <a
          href="/connect"
          className="inline-flex items-center gap-1 font-medium text-[#0A0B0A] hover:underline"
        >
          Open your live workspace <ArrowUpRight className="w-3.5 h-3.5" />
        </a>
      </div>
    </div>
  );
}
