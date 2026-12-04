'use client';

import React from 'react';

export type MascotReaction = 'idle' | 'curious' | 'flutter' | 'celebrate';

interface VeyraMascotProps {
  reaction?: MascotReaction;
  size?: number | string;
  className?: string;
  alt?: string;
  flipHorizontal?: boolean;
}

/**
 * Reusable Pixar-quality 3D Hummingbird mascot with true transparent alpha cutout.
 * Supports pixel numbers OR `em` strings (for pixel-exact typographic perching on headline letters).
 */
export function VeyraMascot({
  reaction = 'idle',
  size = 132,
  className = '',
  alt = 'Veyra hummingbird mascot',
  flipHorizontal = false,
}: VeyraMascotProps) {
  const isFlutter = reaction === 'flutter' || reaction === 'celebrate';
  const isCurious = reaction === 'curious';

  const motionClass = isFlutter
    ? 'mascot-state-flutter'
    : isCurious
      ? 'mascot-state-curious'
      : 'mascot-state-idle';

  const widthVal = typeof size === 'number' ? `${size}px` : size;
  const heightVal = typeof size === 'number' ? `${Math.round(size * 0.865)}px` : `calc(${size} * 0.865)`;

  return (
    <div
      className={`relative select-none pointer-events-none ${motionClass} ${className}`}
      style={{
        width: widthVal,
        height: heightVal,
        transform: flipHorizontal ? 'scaleX(-1)' : undefined,
      }}
    >
      {/* Subtle wingbeat motion arc strictly during flutter/celebrate */}
      <svg
        viewBox="0 0 120 90"
        fill="none"
        aria-hidden="true"
        className={`absolute -top-3 -left-3 w-[115%] h-[115%] transition-opacity duration-300 ${
          isFlutter ? 'opacity-100' : 'opacity-0'
        }`}
      >
        <path
          d="M28 52 C14 30, 18 14, 38 18"
          stroke="#D7FF32"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeDasharray="4 5"
        />
        <path
          d="M20 56 C8 38, 12 22, 30 24"
          stroke="#0A0B0A"
          strokeOpacity="0.32"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
      </svg>

      {/* Perched idle state (flat-footed at y=80.5% of image height) */}
      <img
        src="/mascot/hummingbird-perched.png"
        alt={alt}
        className={`absolute inset-0 w-full h-full object-contain drop-shadow-[0_6px_10px_rgba(10,11,10,0.14)] transition-all duration-300 ${
          isFlutter
            ? 'opacity-0 scale-105'
            : isCurious
              ? 'opacity-100 -rotate-3 scale-[1.04]'
              : 'opacity-100 rotate-0 scale-100'
        }`}
      />

      {/* Lifted tucked-feet flutter / celebration state */}
      <img
        src="/mascot/hummingbird-idle.png"
        alt=""
        className={`absolute inset-0 w-full h-full object-contain drop-shadow-[0_14px_18px_rgba(10,11,10,0.18)] transition-all duration-300 ${
          isFlutter ? 'opacity-100 -translate-y-1.5 -rotate-2 scale-105' : 'opacity-0'
        }`}
      />
    </div>
  );
}
