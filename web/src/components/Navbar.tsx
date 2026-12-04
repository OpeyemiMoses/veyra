'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowUpRight, LogOut, Menu, X } from 'lucide-react';
import { VeyraLogo } from './VeyraLogo';

export interface DashboardNavContext {
  businesses: Array<{ id: string; name: string; operating_denomination: string; agent_paused?: boolean }>;
  activeBusinessId: string;
  onSelectBusiness: (id: string) => void;
  activeTab: string;
  onSelectTab: (tab: string) => void;
  agentPaused: boolean;
  onTogglePause: () => void;
  onLogout: () => void;
}

interface NavbarProps {
  mode: 'landing' | 'dashboard' | 'onboarding';
  dashboard?: DashboardNavContext;
  onConnectHover?: (hovering: boolean) => void;
}

const LANDING_LINKS = [
  { label: 'How it works', href: '#how-it-works' },
  { label: 'Product', href: '#product-showcase' },
  { label: 'Treasury', href: '#treasury' },
  { label: 'Control', href: '#trust-control' },
];

const DASHBOARD_TABS = [
  { id: 'overview', label: 'Overview' },
  { id: 'receivables', label: 'Receivables' },
  { id: 'collections', label: 'Collections' },
  { id: 'treasury', label: 'Treasury' },
  { id: 'outlook', label: 'Outlook' },
  { id: 'activity', label: 'Activity' },
  { id: 'settings', label: 'Settings' },
];

/**
 * Signature Veyra Sticky Morphing Navigation:
 * - Initially spans full width cleanly across the top of the viewport.
 * - On scroll, smoothly transforms into a compact centered floating pill container.
 * - Identical interaction language on both public Landing Page and Authenticated Dashboard (NO desktop sidebar).
 */
export function Navbar({ mode, dashboard, onConnectHover }: NavbarProps) {
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 36);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <header
      className={`fixed top-0 inset-x-0 z-50 transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
        scrolled ? 'px-4 pt-3.5' : 'px-0 pt-0'
      }`}
    >
      <nav
        aria-label="Primary navigation"
        className={`mx-auto flex items-center justify-between gap-2 transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          scrolled
            ? `${
                mode === 'dashboard' ? 'max-w-[960px]' : 'max-w-[820px]'
              } rounded-full bg-[#F5F4EE]/92 backdrop-blur-md border border-[#0A0B0A]/12 shadow-[0_14px_38px_-18px_rgba(10,11,10,0.22)] px-4 md:px-5 h-14`
            : 'max-w-[1380px] rounded-none bg-[#F5F4EE]/88 backdrop-blur-sm border-b border-[#0A0B0A]/10 px-4 sm:px-6 md:px-10 h-20'
        }`}
      >
        {/* Left: Official Veyra Logo */}
        <div className="flex items-center min-w-0">
          <Link
            href={mode === 'dashboard' ? '/dashboard' : '/'}
            className="focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0A0B0A] rounded-lg"
          >
            <VeyraLogo size={scrolled ? 'sm' : 'md'} />
          </Link>
        </div>

        {/* Center Links */}
        {mode === 'landing' && (
          <div className="hidden md:flex items-center gap-7">
            {LANDING_LINKS.map((item) => (
              <a
                key={item.href}
                href={item.href}
                className="text-[13.5px] font-medium text-[#5C615B] hover:text-[#0A0B0A] transition-colors tracking-[-0.01em]"
              >
                {item.label}
              </a>
            ))}
          </div>
        )}

        {mode === 'dashboard' && dashboard && (
          <div className="hidden lg:flex items-center gap-0.5 shrink-0">
            {DASHBOARD_TABS.map((tab) => {
              const active = dashboard.activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => dashboard.onSelectTab(tab.id)}
                  className={`px-2.5 xl:px-3 py-1.5 text-[12.5px] xl:text-[13px] font-medium transition-colors rounded-full whitespace-nowrap ${
                    active
                      ? 'bg-[#0A0B0A] text-[#F5F4EE]'
                      : 'text-[#5C615B] hover:text-[#0A0B0A] hover:bg-[#0A0B0A]/[0.05]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        )}

        {/* Right Primary Action */}
        <div className="flex items-center gap-2 shrink-0">
          {mode === 'landing' && (
            <>
              <Link
                href="/dashboard"
                className="hidden sm:inline-flex text-[13.5px] font-medium text-[#5C615B] hover:text-[#0A0B0A] px-2.5 py-1.5 transition-colors"
              >
                Dashboard
              </Link>
              <Link
                href="/connect"
                onMouseEnter={() => onConnectHover?.(true)}
                onMouseLeave={() => onConnectHover?.(false)}
                className={`veyra-connect-btn group inline-flex items-center gap-2 bg-[#0A0B0A] text-[#F5F4EE] hover:bg-[#171917] font-medium tracking-[-0.01em] ${
                  scrolled
                    ? 'rounded-full px-4 py-2 text-[13px]'
                    : 'rounded-[8px] px-5 py-2.5 text-[13.5px]'
                }`}
              >
                <span>Connect</span>
                <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-[#D7FF32] text-[#0A0B0A] transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5">
                  <ArrowUpRight className="w-3.5 h-3.5 stroke-[2.4]" />
                </span>
              </Link>
            </>
          )}

          {mode === 'onboarding' && (
            <Link
              href="/"
              className="text-[13.5px] font-medium text-[#5C615B] hover:text-[#0A0B0A] transition-colors"
            >
              Back to Veyra
            </Link>
          )}

          {mode === 'dashboard' && dashboard && (
            <div className="hidden md:flex items-center">
              <button
                type="button"
                onClick={dashboard.onLogout}
                title="Sign out"
                aria-label="Sign out"
                className="p-2 text-[#5C615B] hover:text-[#0A0B0A] hover:bg-[#0A0B0A]/[0.06] rounded-full transition-colors"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Mobile Hamburger */}
          {mode !== 'onboarding' && (
            <button
              type="button"
              onClick={() => setMobileOpen((v) => !v)}
              aria-label="Toggle menu"
              className="lg:hidden p-2 text-[#0A0B0A] hover:bg-[#0A0B0A]/[0.06] rounded-md transition-colors"
            >
              {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          )}
        </div>
      </nav>

      {/* Responsive Mobile Drawer */}
      {mobileOpen && (
        <div className="lg:hidden mx-auto max-w-[820px] mt-2 px-4">
          <div className="bg-white border border-[#0A0B0A]/14 rounded-xl shadow-[0_24px_48px_-18px_rgba(10,11,10,0.22)] p-4 space-y-2">
            {mode === 'landing' && (
              <>
                {LANDING_LINKS.map((item) => (
                  <a
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    className="block px-3 py-2.5 text-[15px] font-medium text-[#0A0B0A] hover:bg-[#F5F4EE] rounded-lg"
                  >
                    {item.label}
                  </a>
                ))}
                <Link
                  href="/dashboard"
                  onClick={() => setMobileOpen(false)}
                  className="block px-3 py-2.5 text-[15px] font-medium text-[#5C615B] hover:bg-[#F5F4EE] rounded-lg"
                >
                  Dashboard
                </Link>
              </>
            )}

            {mode === 'dashboard' && dashboard && (
              <>
                {DASHBOARD_TABS.map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      dashboard.onSelectTab(tab.id);
                      setMobileOpen(false);
                    }}
                    className={`w-full text-left px-3 py-2.5 text-[14px] font-medium rounded-lg ${
                      dashboard.activeTab === tab.id
                        ? 'bg-[#0A0B0A] text-[#F5F4EE]'
                        : 'text-[#0A0B0A] hover:bg-[#F5F4EE]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
                <div className="pt-2 border-t border-[#0A0B0A]/10 flex items-center justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      dashboard.onLogout();
                      setMobileOpen(false);
                    }}
                    className="text-[13px] font-medium text-[#B42318] px-3 py-2"
                  >
                    Sign out
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
