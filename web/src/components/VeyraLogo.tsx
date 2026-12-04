import React from 'react';

interface VeyraLogoProps {
  variant?: 'dark' | 'light';
  showWordmark?: boolean;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

/**
 * Exact Veyra brand mark faithfully matching the official uploaded logo:
 * - Acid-lime (#D6FF1C / #D7FF32) rounded squircle app tile
 * - Bold obsidian two-part ascending chevron/diamond mark inside
 * - Clean lowercase geometric wordmark `veyra`
 */
export function VeyraLogo({
  variant = 'dark',
  showWordmark = true,
  size = 'md',
  className = '',
}: VeyraLogoProps) {
  const iconPx = size === 'sm' ? 28 : size === 'lg' ? 44 : 34;
  const textSize =
    size === 'sm'
      ? 'text-[19px] tracking-[-0.04em]'
      : size === 'lg'
        ? 'text-[30px] tracking-[-0.045em]'
        : 'text-[23px] tracking-[-0.04em]';
  const wordColor = variant === 'light' ? 'text-[#F5F4EE]' : 'text-[#0A0B0A]';

  return (
    <span className={`inline-flex items-center gap-2.5 select-none ${className}`}>
      <svg
        width={iconPx}
        height={iconPx}
        viewBox="0 0 100 100"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        {/* Official acid-lime rounded squircle tile */}
        <rect width="100" height="100" rx="22" fill="#D7FF32" />
        {/* Left tilted obsidian diamond */}
        <path
          d="M35.5 41.5L22.5 58.2C21.6 59.4 21.6 61.1 22.5 62.3L38.2 83.2C39.2 84.5 41.2 84.5 42.1 83.1L52.3 67.2C53.0 66.1 53.0 64.6 52.2 63.5L39.6 41.6C38.6 40.0 36.6 40.0 35.5 41.5Z"
          fill="#080908"
        />
        {/* Right ascending triangular chevron wedge */}
        <path
          d="M49.4 20.6L39.8 34.4C39.0 35.5 39.0 37.0 39.7 38.2L57.9 66.1L52.8 73.7C51.7 75.3 52.8 77.5 54.8 77.5H83.5C85.5 77.5 86.7 75.3 85.6 73.6L53.4 20.7C52.4 19.1 50.4 19.1 49.4 20.6Z"
          fill="#080908"
        />
      </svg>
      {showWordmark && (
        <span className={`font-semibold leading-none ${textSize} ${wordColor}`}>
          veyra
        </span>
      )}
    </span>
  );
}
