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

/**
 * Bulletproof scroll-reveal wrapper:
 * - Triggers as soon as any pixel nears the viewport (threshold 0.01 + generous bottom rootMargin)
 * - Immediately reveals elements already above/inside the viewport on mount
 * - Includes a scroll + timeout failsafe so NO section can ever remain invisible/blank
 */
export function Reveal({
  children,
  variant = 'rise',
  delayMs = 0,
  durationMs = 680,
  className = '',
}: RevealProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    const checkInView = () => {
      const rect = el.getBoundingClientRect();
      if (rect.top <= window.innerHeight + 120) {
        setVisible(true);
        return true;
      }
      return false;
    };

    if (checkInView()) return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting || entry.boundingClientRect.top <= window.innerHeight + 120) {
            setVisible(true);
            observer.disconnect();
            break;
          }
        }
      },
      { threshold: 0.01, rootMargin: '120px 0px 120px 0px' },
    );

    observer.observe(el);

    const onScroll = () => {
      if (checkInView()) {
        observer.disconnect();
        window.removeEventListener('scroll', onScroll);
      }
    };
    window.addEventListener('scroll', onScroll, { passive: true });

    // Safety fallback for tall elements or browsers with suspended observers
    const fallbackTimer = setTimeout(() => {
      if (el.getBoundingClientRect().top <= window.innerHeight * 1.4) {
        setVisible(true);
      }
    }, 900);

    return () => {
      clearTimeout(fallbackTimer);
      observer.disconnect();
      window.removeEventListener('scroll', onScroll);
    };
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
