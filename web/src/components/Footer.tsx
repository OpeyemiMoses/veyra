import React from 'react';
import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import { VeyraLogo } from './VeyraLogo';

export function Footer() {
  return (
    <footer className="bg-[#F5F4EE] border-t border-[#0A0B0A]/12 pt-20 pb-6 overflow-hidden">
      <div className="max-w-[1380px] mx-auto px-6 md:px-10">
        {/* Top grid: brand + navigation columns + direct CTA */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-12 pb-16 border-b border-[#0A0B0A]/10">
          <div className="md:col-span-4 space-y-5">
            <VeyraLogo size="md" />
            <p className="text-[14.5px] leading-relaxed text-[#5C615B] max-w-sm">
              Intelligent revenue recovery and treasury operations for businesses. Built on Celo
              with per-business Altana smart accounts, Textile FX v2 settlement, and verifiable
              ERC-8004 agent identity.
            </p>
            <div className="pt-1">
              <Link
                href="/connect"
                className="veyra-connect-btn inline-flex items-center gap-2 bg-[#0A0B0A] text-[#F5F4EE] px-5 py-2.5 text-[13.5px] font-medium rounded-[8px]"
              >
                <span>Connect your business</span>
                <ArrowUpRight className="w-4 h-4 text-[#D7FF32]" />
              </Link>
            </div>
          </div>

          <div className="md:col-span-2 space-y-3">
            <div className="text-[11px] font-mono-tabular uppercase tracking-[0.12em] text-[#7B807A]">
              Product
            </div>
            <ul className="space-y-2.5 text-[14px] text-[#0A0B0A]">
              <li>
                <a href="#how-it-works" className="hover:text-[#5C615B] transition-colors">
                  How it works
                </a>
              </li>
              <li>
                <a href="#product-showcase" className="hover:text-[#5C615B] transition-colors">
                  Product showcase
                </a>
              </li>
              <li>
                <a href="#collections" className="hover:text-[#5C615B] transition-colors">
                  Collections
                </a>
              </li>
              <li>
                <a href="#treasury" className="hover:text-[#5C615B] transition-colors">
                  Treasury FX
                </a>
              </li>
              <li>
                <Link href="/dashboard" className="hover:text-[#5C615B] transition-colors">
                  Dashboard
                </Link>
              </li>
            </ul>
          </div>

          <div className="md:col-span-2 space-y-3">
            <div className="text-[11px] font-mono-tabular uppercase tracking-[0.12em] text-[#7B807A]">
              Infrastructure
            </div>
            <ul className="space-y-2.5 text-[14px] text-[#0A0B0A]">
              <li>
                <a
                  href="https://celoscan.io/address/0x8004A169FB4a3325136EB29fA0ceB6D2e539a432"
                  target="_blank"
                  rel="noreferrer"
                  className="hover:text-[#5C615B] transition-colors"
                >
                  ERC-8004 #10237
                </a>
              </li>
              <li>
                <a
                  href="https://docs.altana.network"
                  target="_blank"
                  rel="noreferrer"
                  className="hover:text-[#5C615B] transition-colors"
                >
                  Altana Wallets
                </a>
              </li>
              <li>
                <a
                  href="https://textilecredit.com"
                  target="_blank"
                  rel="noreferrer"
                  className="hover:text-[#5C615B] transition-colors"
                >
                  Textile FX v2
                </a>
              </li>
              <li>
                <a
                  href="https://github.com/OpeyemiMoses/veyra"
                  target="_blank"
                  rel="noreferrer"
                  className="hover:text-[#5C615B] transition-colors"
                >
                  GitHub Repository
                </a>
              </li>
            </ul>
          </div>

          <div className="md:col-span-2 space-y-3">
            <div className="text-[11px] font-mono-tabular uppercase tracking-[0.12em] text-[#7B807A]">
              Legal & Trust
            </div>
            <ul className="space-y-2.5 text-[14px] text-[#0A0B0A]">
              <li>
                <a href="#trust-control" className="hover:text-[#5C615B] transition-colors">
                  Owner Authority
                </a>
              </li>
              <li>
                <a href="#trust-control" className="hover:text-[#5C615B] transition-colors">
                  Security Architecture
                </a>
              </li>
              <li>
                <a href="#trust-control" className="hover:text-[#5C615B] transition-colors">
                  Data Isolation
                </a>
              </li>
              <li>
                <a href="mailto:hello@veyra.app" className="hover:text-[#5C615B] transition-colors">
                  Contact
                </a>
              </li>
            </ul>
          </div>

          <div className="md:col-span-2 space-y-3">
            <div className="text-[11px] font-mono-tabular uppercase tracking-[0.12em] text-[#7B807A]">
              Network
            </div>
            <ul className="space-y-2.5 text-[14px] text-[#0A0B0A]">
              <li>
                <span className="font-mono-tabular text-[13px] text-[#5C615B]">
                  Celo Mainnet · 42220
                </span>
              </li>
              <li>
                <span className="font-mono-tabular text-[13px] text-[#5C615B]">
                  Assets · cNGN & USD₮
                </span>
              </li>
              <li>
                <a
                  href="https://github.com/OpeyemiMoses/veyra"
                  target="_blank"
                  rel="noreferrer"
                  className="hover:text-[#5C615B] transition-colors"
                >
                  X / GitHub
                </a>
              </li>
            </ul>
          </div>
        </div>

        {/* Sub-footer copyright bar */}
        <div className="py-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-[12.5px] text-[#5C615B]">
          <span>© {new Date().getFullYear()} Veyra. Money earned. Money recovered. Money working.</span>
          <span className="font-mono-tabular text-[12px]">
            Non-custodial business treasury · Deterministic financial state
          </span>
        </div>
      </div>

      {/* Signature Oversized Full-Width Black Outline Stroke-Only VEYRA Wordmark */}
      <div className="max-w-[1440px] mx-auto px-3 sm:px-6 pt-4">
        <div
          aria-hidden="true"
          className="veyra-outline-wordmark w-full text-center font-bold uppercase leading-[0.82] tracking-[-0.045em] text-[22vw] xl:text-[295px]"
        >
          VEYRA
        </div>
      </div>
    </footer>
  );
}
