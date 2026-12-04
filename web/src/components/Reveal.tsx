'use client';

import React, { useEffect, useRef, useState } from 'react';

type RevealVariant = 'rise' | 'clip' | 'scale' | 'slide-left';

interface RevealProps {
  children: React.ReactNode;
  variant?: RevealVariant;
  delayMs?: number;
  durationMs?: number;
  className?: string;
}

export function Reveal({
  children,
  variant = 'rise',
  delayMs = 0,
  durationMs = 760,
  className = '',
}: RevealProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setVisible(true);
            observer.unobserve(el);
          }
        }
      },
      { threshold: 0.12, rootMargin: '0px 0px -40px 0px' },
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const variantClass =
    variant === 'clip'
      ? 'reveal-clip'
      : variant === 'scale'
        ? 'reveal-scale'
        : variant === 'slide-left'
          ? 'reveal-slide-left'
          : 'reveal-rise';

  return (
    <div
      ref={ref}
      className={`reveal-base ${variantClass} ${visible ? 'is-visible' : ''} ${className}`}
      style={{
        transitionDelay: `${delayMs}ms`,
        transitionDuration: `${durationMs}ms`,
      }}
    >
      {children}
    </div>
  );
}
