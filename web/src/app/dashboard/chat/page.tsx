'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, ArrowUpRight, RotateCcw, Send } from 'lucide-react';
import { Navbar } from '@/components/Navbar';
import { VeyraMascot, type MascotReaction } from '@/components/VeyraMascot';
import { ReceiptCard } from '@/components/ReceiptCard';
import { apiRequest, getStoredAuthToken, setStoredAuthToken } from '@/lib/api';

interface BusinessRow {
  id: string;
  name: string;
  operating_denomination: 'NGN' | 'USD';
  agent_paused: boolean;
  status: string;
  wallet_address?: string | null;
}

interface ChatMessage {
  role: 'owner' | 'veyra';
  text: string;
}

const CHAT_SUGGESTIONS = [
  {
    label: 'Check my live treasury balances',
    prompt: 'What are all our live treasury balances right now, including cNGN, USDT, and CELO?',
  },
  {
    label: 'Preview converting 5 dollars to naira',
    prompt: 'How much naira would we get if we convert 5 dollars right now?',
  },
];

export default function DashboardChatPage() {
  const router = useRouter();
  const [bootLoading, setBootLoading] = useState(true);
  const [businesses, setBusinesses] = useState<BusinessRow[]>([]);
  const [activeBusinessId, setActiveBusinessId] = useState<string>('');
  const [chatInput, setChatInput] = useState('');
  const [chatBusy, setChatBusy] = useState(false);
  const [chatLog, setChatLog] = useState<ChatMessage[]>([]);
  const [mascotReaction, setMascotReaction] = useState<MascotReaction>('idle');
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const activeBiz = businesses.find((b) => b.id === activeBusinessId) ?? null;

  async function loadChatHistory(bizId: string) {
    try {
      const res = await apiRequest<{
        messages: Array<{ role: 'user' | 'assistant'; content: string }>;
      }>(`/api/v1/businesses/${bizId}/agent/history?limit=60`);
      setChatLog(
        (res.messages ?? []).map((m) => ({
          role: m.role === 'user' ? 'owner' : 'veyra',
          text: m.content,
        })),
      );
    } catch {
      setChatLog([]);
    }
  }

  useEffect(() => {
    const token = getStoredAuthToken();
    if (!token) {
      router.replace('/connect');
      return;
    }

    apiRequest<{ businesses: BusinessRow[] }>('/api/v1/businesses')
      .then(async (res) => {
        if (res.businesses.length === 0) {
          router.replace('/connect?newBusiness=1');
          return;
        }
        setBusinesses(res.businesses);
        const firstId = res.businesses[0]!.id;
        setActiveBusinessId(firstId);
        await loadChatHistory(firstId);
      })
      .catch(() => {
        setStoredAuthToken(null);
        router.replace('/connect');
      })
      .finally(() => setBootLoading(false));
  }, [router]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatLog, chatBusy]);

  async function handleSwitchBusiness(nextId: string) {
    setActiveBusinessId(nextId);
    await apiRequest(`/api/v1/businesses/${nextId}/switch`, { method: 'POST' }).catch(() => {});
    await loadChatHistory(nextId);
  }

  async function handleClearChat() {
    if (!activeBusinessId) return;
    setChatLog([]);
    await apiRequest(`/api/v1/businesses/${activeBusinessId}/agent/history`, {
      method: 'DELETE',
    }).catch(() => {});
  }

  async function sendMessage(rawText: string) {
    const text = rawText.trim();
    if (!text || !activeBusinessId || chatBusy) return;
    setChatInput('');
    setChatLog((prev) => [...prev, { role: 'owner', text }]);
    setChatBusy(true);
    setMascotReaction('flutter');
    try {
      const res = await apiRequest<{ reply: string }>(
        `/api/v1/businesses/${activeBusinessId}/agent/chat`,
        {
          method: 'POST',
          body: { message: text },
        },
      );
      setChatLog((prev) => [...prev, { role: 'veyra', text: res.reply }]);
      setMascotReaction('celebrate');
      setTimeout(() => setMascotReaction('idle'), 1400);
    } catch (err) {
      setChatLog((prev) => [
        ...prev,
        {
          role: 'veyra',
          text: err instanceof Error ? err.message : 'Something went wrong while reaching Veyra.',
        },
      ]);
      setMascotReaction('idle');
    } finally {
      setChatBusy(false);
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    void sendMessage(chatInput);
  }

  if (bootLoading || !activeBiz) {
    return (
      <div className="min-h-screen bg-[#F5F4EE] flex items-center justify-center">
        <div className="text-center space-y-4">
          <VeyraMascot reaction="curious" size={88} className="mx-auto" />
          <div className="text-[13.5px] text-[#5C615B]">Opening Veyra chat...</div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen w-full overflow-x-clip bg-[#F5F4EE] text-[#0A0B0A] flex flex-col">
      <Navbar
        mode="dashboard"
        dashboard={{
          businesses,
          activeBusinessId,
          onSelectBusiness: handleSwitchBusiness,
          activeTab: 'chat',
          onSelectTab: (tab) => router.push(tab === 'overview' ? '/dashboard' : `/dashboard?tab=${tab}`),
          agentPaused: activeBiz.agent_paused,
          onTogglePause: () => {},
          onLogout: () => {
            setStoredAuthToken(null);
            router.push('/');
          },
        }}
      />

      <main className="flex-1 pt-28 pb-12 px-4 sm:px-6 md:px-10 max-w-[920px] w-full mx-auto flex flex-col gap-5 min-w-0">
        {/* Clean Top Breadcrumb Header */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <Link
              href="/dashboard"
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-[13px] font-medium bg-white border border-[#0A0B0A]/12 hover:border-[#0A0B0A] transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Overview
            </Link>
            <span className="text-[13px] text-[#5C615B] truncate">
              {activeBiz.name} · {activeBiz.operating_denomination}
            </span>
          </div>

          {chatLog.length > 0 && (
            <button
              type="button"
              onClick={handleClearChat}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-[12.5px] font-medium text-[#5C615B] hover:text-[#0A0B0A] bg-white border border-[#0A0B0A]/12 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              New chat
            </button>
          )}
        </div>

        {/* Dedicated Full-Page Perforated Chat Receipt */}
        <ReceiptCard
          className="flex-1 flex flex-col"
          top={
            <div className="flex flex-col min-h-[440px] sm:min-h-[500px]">
              {/* Top status line */}
              <div className="flex items-center justify-between gap-3 pb-4 border-b border-[#0A0B0A]/10">
                <div className="flex items-center gap-2.5">
                  <span className="text-[15.5px] font-semibold tracking-[-0.02em] text-[#0A0B0A]">
                    Veyra Assistant
                  </span>
                  <span className="text-[12.5px] text-[#5C615B] hidden sm:inline">
                    Receivables, payments & treasury
                  </span>
                </div>
                <span className="px-2.5 py-0.5 rounded-full bg-[#D7FF32] text-[#0A0B0A] text-[11px] font-semibold shrink-0">
                  Live
                </span>
              </div>

              {/* Empty State: Hummingbird + Two Clickable Suggestions */}
              {chatLog.length === 0 ? (
                <div className="flex-1 flex flex-col items-center justify-center text-center py-10 px-2 space-y-6">
                  <VeyraMascot reaction={mascotReaction} size={118} className="mx-auto" />

                  <div className="space-y-1.5 max-w-md">
                    <h1 className="text-[24px] sm:text-[28px] font-semibold tracking-[-0.03em] text-[#0A0B0A]">
                      How can I help {activeBiz.name}?
                    </h1>
                    <p className="text-[14px] text-[#5C615B] leading-relaxed">
                      Ask about your balances, log a new receivable in naira or dollars, send a
                      payment link, or convert between USD₮ and cNGN.
                    </p>
                  </div>

                  {/* Exactly Two Clickable Suggestions */}
                  <div className="grid sm:grid-cols-2 gap-3 w-full max-w-[580px] pt-1">
                    {CHAT_SUGGESTIONS.map((item) => (
                      <button
                        key={item.label}
                        type="button"
                        disabled={chatBusy}
                        onMouseEnter={() => setMascotReaction('curious')}
                        onMouseLeave={() => setMascotReaction('idle')}
                        onClick={() => void sendMessage(item.prompt)}
                        className="group text-left rounded-2xl border border-[#0A0B0A]/12 bg-[#F5F4EE]/65 hover:bg-[#0A0B0A] hover:text-[#F5F4EE] hover:border-[#0A0B0A] px-4 py-3.5 transition-all duration-200 flex items-center justify-between gap-3"
                      >
                        <span className="text-[13.5px] font-medium leading-snug">{item.label}</span>
                        <ArrowUpRight className="w-4 h-4 shrink-0 text-[#5C615B] group-hover:text-[#D7FF32] transition-colors" />
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="flex-1 py-5 space-y-4 overflow-y-auto max-h-[54vh] pr-1">
                  {chatLog.map((m, i) => (
                    <div
                      key={i}
                      className={`flex ${m.role === 'owner' ? 'justify-end' : 'justify-start'}`}
                    >
                      <div
                        className={`max-w-[85%] sm:max-w-[78%] rounded-2xl px-4 py-3 text-[14px] leading-relaxed whitespace-pre-wrap break-words ${
                          m.role === 'owner'
                            ? 'bg-[#0A0B0A] text-[#F5F4EE]'
                            : 'bg-[#F5F4EE] text-[#0A0B0A] border border-[#0A0B0A]/10'
                        }`}
                      >
                        {m.role === 'veyra' && (
                          <div className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#146C43] mb-1">
                            Veyra
                          </div>
                        )}
                        {m.text.replace(/\*\*/g, '')}
                      </div>
                    </div>
                  ))}

                  {chatBusy && (
                    <div className="flex justify-start">
                      <div className="rounded-2xl px-4 py-3 bg-[#F5F4EE] border border-[#0A0B0A]/10 text-[13.5px] text-[#5C615B] inline-flex items-center gap-2.5">
                        <VeyraMascot reaction="flutter" size={26} />
                        <span>Checking your workspace...</span>
                      </div>
                    </div>
                  )}
                  <div ref={bottomRef} />
                </div>
              )}
            </div>
          }
          bottom={
            <form onSubmit={handleSubmit} className="flex items-center gap-2.5 min-w-0">
              <input
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder="Tell Veyra what you need in plain language..."
                className="min-w-0 flex-1 rounded-full bg-white border border-[#0A0B0A]/16 focus:border-[#0A0B0A] focus:outline-none px-5 py-3 text-[14px] text-[#0A0B0A]"
              />
              <button
                type="submit"
                disabled={chatBusy || !chatInput.trim()}
                className="veyra-connect-btn shrink-0 rounded-full bg-[#0A0B0A] text-[#F5F4EE] px-5 sm:px-6 py-3 text-[13.5px] font-medium inline-flex items-center gap-2 disabled:opacity-45"
              >
                <Send className="w-3.5 h-3.5 text-[#D7FF32]" />
                <span>{chatBusy ? 'Sending' : 'Send'}</span>
              </button>
            </form>
          }
        />
      </main>
    </div>
  );
}
