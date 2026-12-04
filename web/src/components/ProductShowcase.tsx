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
import { ReceiptCard } from './ReceiptCard';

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
    <div className="rounded-[24px] overflow-hidden bg-white border border-[#0A0B0A]/12 shadow-[0_36px_80px_-36px_rgba(10,11,10,0.16)]">
      {/* Top workspace bar matching actual dashboard nav language */}
      <div className="px-5 sm:px-7 py-4 border-b border-[#0A0B0A]/10 flex flex-wrap items-center justify-between gap-4 bg-[#F5F4EE]/60">
        <div className="flex items-center gap-3">
          <span className="text-[13.5px] font-semibold tracking-[-0.015em] text-[#0A0B0A]">
            Kano Industrial Supply
          </span>
          <span className="font-mono-tabular text-[11px] px-2.5 py-0.5 rounded-full border border-[#0A0B0A]/12 bg-white text-[#5C615B]">
            NGN · Celo
          </span>
          <span className="text-[12px] text-[#7B807A] hidden sm:inline">
            Illustrative Demo Workspace
          </span>
        </div>

        <div className="flex items-center gap-1 overflow-x-auto">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-3.5 py-1.5 rounded-full text-[12.5px] font-medium transition-colors whitespace-nowrap ${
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
              <div className="min-w-0 rounded-2xl border border-[#0A0B0A]/10 p-5 bg-[#F5F4EE]/55">
                <div className="text-[12px] text-[#5C615B]">Verified Available Treasury</div>
                <div className="mt-2 font-mono-tabular text-[21px] xl:text-[24px] font-semibold tracking-[-0.03em] text-[#0A0B0A] break-words leading-tight">
                  ₦4,820,000
                </div>
                <div className="mt-1.5 flex items-center gap-1.5 text-[12px] text-[#146C43] font-medium">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span>Verified on Celo · cNGN + USD₮</span>
                </div>
              </div>

              <div className="min-w-0 rounded-2xl border border-[#0A0B0A]/10 p-5">
                <div className="text-[12px] text-[#5C615B]">Unpaid Receivables</div>
                <div className="mt-2 font-mono-tabular text-[21px] xl:text-[24px] font-semibold tracking-[-0.03em] text-[#0A0B0A] break-words leading-tight">
                  ₦2,140,000
                </div>
                <div className="mt-1.5 text-[12px] text-[#5C615B]">
                  4 open · ₦850,000 overdue
                </div>
              </div>

              <div className="min-w-0 rounded-2xl border border-[#0A0B0A]/10 p-5">
                <div className="text-[12px] text-[#5C615B]">Promised Inflows (Not Cash)</div>
                <div className="mt-2 font-mono-tabular text-[21px] xl:text-[24px] font-semibold tracking-[-0.03em] text-[#9A6700] break-words leading-tight">
                  ₦620,000
                </div>
                <div className="mt-1.5 flex items-center gap-1.5 text-[12px] text-[#9A6700]">
                  <Clock className="w-3.5 h-3.5 shrink-0" />
                  <span>2 commitments tracked separately</span>
                </div>
              </div>

              <div className="min-w-0 rounded-2xl border border-[#0A0B0A]/10 p-5">
                <div className="text-[12px] text-[#5C615B]">Upcoming Obligations (30d)</div>
                <div className="mt-2 font-mono-tabular text-[21px] xl:text-[24px] font-semibold tracking-[-0.03em] text-[#0A0B0A] break-words leading-tight">
                  ₦1,450,000
                </div>
                <div className="mt-1.5 text-[12px] text-[#5C615B]">
                  Supplier settlement & payroll
                </div>
              </div>
            </div>

            <div className="grid lg:grid-cols-12 gap-6">
              <div className="lg:col-span-7 rounded-2xl border border-[#0A0B0A]/10 p-5">
                <div className="flex items-center justify-between mb-4">
                  <span className="text-[13.5px] font-semibold text-[#0A0B0A]">
                    Collection Priority Queue
                  </span>
                  <span className="text-[12px] text-[#5C615B]">
                    Explainable ranking · Owner overridable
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
                          className={`text-[11.5px] mt-0.5 ${
                            r.tier === 'Paused' ? 'text-[#B42318] font-medium' : 'text-[#5C615B]'
                          }`}
                        >
                          {r.tier}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="lg:col-span-5">
                <ReceiptCard
                  variant="dark"
                  notchBgClass="bg-white"
                  top={
                    <div className="space-y-2">
                      <div className="text-[12px] text-[#D7FF32] font-medium">Owner Briefing</div>
                      <p className="text-[14px] leading-relaxed text-[#F5F4EE]/85">
                        Verified treasury covers 100% of recorded 30-day obligations without
                        relying on uncollected promises. One disputed invoice (Apex Coldchain) is
                        paused for your review.
                      </p>
                    </div>
                  }
                  bottom={
                    <div className="flex items-center justify-between text-[12px] text-[#F5F4EE]/70">
                      <span>Owner policy active</span>
                      <span className="font-mono-tabular text-[#D7FF32]">Verified Agent #10237</span>
                    </div>
                  }
                />
              </div>
            </div>
          </div>
        )}

        {tab === 'receivables' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div className="text-[14.5px] font-semibold text-[#0A0B0A]">
                Business Receivables (Demo)
              </div>
              <span className="text-[12.5px] text-[#5C615B]">
                WhatsApp chat and CSV upload share one unified ledger
              </span>
            </div>
            <div className="overflow-x-auto rounded-2xl border border-[#0A0B0A]/10">
              <table className="w-full text-left border-collapse text-[13.5px]">
                <thead>
                  <tr className="border-b border-[#0A0B0A]/10 bg-[#F5F4EE]/60 text-[12px] text-[#5C615B]">
                    <th className="py-3 px-4 font-medium">Debtor</th>
                    <th className="py-3 px-4 font-medium">Original</th>
                    <th className="py-3 px-4 font-medium">Outstanding</th>
                    <th className="py-3 px-4 font-medium">Asset</th>
                    <th className="py-3 px-4 font-medium">Status</th>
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
            <ReceiptCard
              notchBgClass="bg-white"
              top={
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="text-[13px] text-[#5C615B]">Dedicated Business Wallet</span>
                    <span className="px-2.5 py-0.5 rounded-full bg-[#146C43]/10 text-[#146C43] text-[11.5px] font-medium">
                      Isolated
                    </span>
                  </div>
                  <div className="font-mono-tabular text-[13px] bg-[#F5F4EE] px-3 py-2 rounded-lg break-all">
                    0x5AFFDeC852B5015d0714601c1aa71E35917cc844
                  </div>
                </div>
              }
              bottom={
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="min-w-0">
                    <div className="text-[12px] text-[#5C615B]">Verified cNGN</div>
                    <div className="font-mono-tabular text-[19px] sm:text-[21px] font-semibold mt-0.5 break-words">
                      2,640,000
                    </div>
                  </div>
                  <div className="min-w-0">
                    <div className="text-[12px] text-[#5C615B]">Verified USD₮</div>
                    <div className="font-mono-tabular text-[19px] sm:text-[21px] font-semibold mt-0.5 break-words">
                      1,508.60
                    </div>
                  </div>
                </div>
              }
            />

            <ReceiptCard
              variant="dark"
              notchBgClass="bg-white"
              top={
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[12.5px] text-[#D7FF32] font-medium">
                      Textile FX · Authorised Swap
                    </span>
                    <RefreshCw className="w-4 h-4 text-[#D7FF32]" />
                  </div>
                  <div className="font-mono-tabular text-[18px] sm:text-[21px] font-semibold break-words leading-snug">
                    1,000,000 cNGN → 691.92 USD₮
                  </div>
                  <p className="text-[13px] text-[#F5F4EE]/70 leading-relaxed">
                    Runs only under owner-approved limits. If a quote expires, collected funds stay
                    intact in the original asset.
                  </p>
                </div>
              }
              bottom={
                <div className="flex items-center justify-between text-[12px]">
                  <span className="inline-flex items-center gap-1.5 text-[#D7FF32]">
                    <ShieldCheck className="w-4 h-4" />
                    Verified settlement
                  </span>
                  <span className="font-mono-tabular text-[#F5F4EE]/65">0.02% venue fee</span>
                </div>
              }
            />
          </div>
        )}

        {tab === 'outlook' && (
          <div className="space-y-6">
            <div className="grid sm:grid-cols-3 gap-5">
              {[
                {
                  scenario: 'Conservative (30d)',
                  net: '₦4,312,000',
                  note: 'Cautious recovery assumptions; disputes excluded.',
                },
                {
                  scenario: 'Expected (30d)',
                  net: '₦4,768,500',
                  note: 'Central estimate based on due dates and commitments.',
                },
                {
                  scenario: 'Optimistic (30d)',
                  net: '₦5,184,000',
                  note: 'Stronger on-time recovery; disputes still excluded.',
                },
              ].map((s, i) => (
                <div
                  key={s.scenario}
                  className={`min-w-0 rounded-2xl border p-5 ${
                    i === 1 ? 'border-[#0A0B0A] bg-[#F5F4EE]/70' : 'border-[#0A0B0A]/12'
                  }`}
                >
                  <div className="text-[12px] text-[#5C615B]">{s.scenario}</div>
                  <div className="mt-2 font-mono-tabular text-[21px] xl:text-[24px] font-semibold tracking-[-0.03em] break-words leading-tight">
                    {s.net}
                  </div>
                  <div className="mt-2 text-[12.5px] leading-relaxed text-[#5C615B]">{s.note}</div>
                </div>
              ))}
            </div>

            <div className="rounded-xl border border-[#9A6700]/30 bg-[#9A6700]/[0.05] px-4 py-3 flex items-start gap-3 text-[13px] text-[#0A0B0A]">
              <AlertTriangle className="w-4 h-4 text-[#9A6700] shrink-0 mt-0.5" />
              <span>
                <strong>Transparent estimate, not guaranteed cash.</strong> Verified treasury
                balances are never mixed with unpaid receivables or debtor promises.
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Bottom strip */}
      <div className="px-6 sm:px-8 py-3.5 border-t border-[#0A0B0A]/10 bg-[#F5F4EE]/45 flex flex-wrap items-center justify-between gap-3 text-[12.5px] text-[#5C615B]">
        <span>Built with the exact same interface system as your live workspace.</span>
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
