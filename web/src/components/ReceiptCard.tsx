import React from 'react';

interface ReceiptCardProps {
  top: React.ReactNode;
  bottom: React.ReactNode;
  variant?: 'light' | 'dark';
  notchBgClass?: string;
  className?: string;
}

/**
 * Signature Veyra perforated receipt / ticket card:
 * - Crisp rounded corners with restrained 1px hairline border
 * - Clean white top body (or deep charcoal on dark variant)
 * - Perforated dashed tear-line with side ticket notches
 * - Subtle warm paper-tinted bottom stub for settlement metadata & actions
 */
export function ReceiptCard({
  top,
  bottom,
  variant = 'light',
  notchBgClass = 'bg-[#F5F4EE]',
  className = '',
}: ReceiptCardProps) {
  const isDark = variant === 'dark';

  return (
    <div
      className={`relative w-full max-w-full min-w-0 rounded-[24px] overflow-hidden border transition-all duration-300 ${
        isDark
          ? 'bg-[#111311] text-[#F5F4EE] border-[#F5F4EE]/14 shadow-[0_28px_60px_-28px_rgba(0,0,0,0.55)]'
          : 'bg-white text-[#0A0B0A] border-[#0A0B0A]/10 shadow-[0_26px_60px_-30px_rgba(10,11,10,0.16)]'
      } ${className}`}
    >
      {/* Top Paper Body */}
      <div className="p-5 sm:p-6 min-w-0">{top}</div>

      {/* Perforated Tear-Line + Side Semi-Circle Ticket Notches */}
      <div className="relative flex items-center">
        <span
          aria-hidden="true"
          className={`-ml-3 w-6 h-6 rounded-full border shrink-0 ${notchBgClass} ${
            isDark ? 'border-[#F5F4EE]/14' : 'border-[#0A0B0A]/10'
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
          className={`-mr-3 w-6 h-6 rounded-full border shrink-0 ${notchBgClass} ${
            isDark ? 'border-[#F5F4EE]/14' : 'border-[#0A0B0A]/10'
          }`}
        />
      </div>

      {/* Bottom Tinted Receipt Stub */}
      <div
        className={`p-5 sm:p-6 min-w-0 ${
          isDark ? 'bg-[#181B18]' : 'bg-[#F4F3EE]/85'
        }`}
      >
        {bottom}
      </div>
    </div>
  );
}

/**
 * Clean deterministic vector QR pattern graphic for receipt cards & checkout links
 * (encodes a crisp visual matrix derived deterministically from a reference string).
 */
export function ReceiptQrGraphic({ seed = 'VEYRA', size = 64 }: { seed?: string; size?: number }) {
  const cells = 11;
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }

  const isFinder = (r: number, c: number) => {
    const inTL = r < 3 && c < 3;
    const inTR = r < 3 && c >= cells - 3;
    const inBL = r >= cells - 3 && c < 3;
    return inTL || inTR || inBL;
  };

  const rects: Array<{ x: number; y: number }> = [];
  for (let r = 0; r < cells; r++) {
    for (let c = 0; c < cells; c++) {
      if (isFinder(r, c)) {
        const localR = r >= cells - 3 ? r - (cells - 3) : r;
        const localC = c >= cells - 3 ? c - (cells - 3) : c;
        const on = localR === 0 || localR === 2 || localC === 0 || localC === 2 || (localR === 1 && localC === 1);
        if (on) rects.push({ x: c, y: r });
      } else {
        const bit = ((hash >>> ((r * 7 + c * 13) % 24)) ^ (r * 31 + c * 17)) & 1;
        if (bit === 1) rects.push({ x: c, y: r });
      }
    }
  }

  return (
    <div
      className="bg-white p-1.5 rounded-lg border border-[#0A0B0A]/10 inline-flex shrink-0"
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      <svg viewBox={`0 0 ${cells} ${cells}`} className="w-full h-full">
        {rects.map((pt, i) => (
          <rect key={i} x={pt.x} y={pt.y} width={0.92} height={0.92} rx={0.14} fill="#0A0B0A" />
        ))}
      </svg>
    </div>
  );
}
