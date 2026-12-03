'use client';

import React, { useEffect, useRef, useState } from 'react';

interface RevealSectionProps {
  children: React.ReactNode;
  delayMs?: number;
  className?: string;
}

/**
 * Hiệu ứng hiển thị mượt mà khi cuộn tới khung nhìn (IntersectionObserver).
 * Không giữ transform sau khi hoàn tất để không ảnh hưởng tới position: sticky/fixed bên trong.
 */
export default function RevealSection({
  children,
  delayMs = 0,
  className = '',
}: RevealSectionProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    if (reduced || typeof IntersectionObserver === 'undefined') {
      const t = setTimeout(() => setVisible(true), 0);
      return () => clearTimeout(t);
    }

    const el = ref.current;
    if (!el) return;

    const reveal = () => {
      setVisible(true);
      observer.disconnect();
      window.removeEventListener('scroll', checkAboveOrVisible);
      clearTimeout(safetyTimer);
    };

    const checkAboveOrVisible = () => {
      const rect = el.getBoundingClientRect();
      if (rect.top <= window.innerHeight + 60) {
        reveal();
      }
    };

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          reveal();
        }
      },
      { threshold: 0.01, rootMargin: '60px 0px 60px 0px' }
    );

    observer.observe(el);
    window.addEventListener('scroll', checkAboveOrVisible, { passive: true });
    const safetyTimer = setTimeout(reveal, 650);
    const rafId = requestAnimationFrame(checkAboveOrVisible);

    return () => {
      cancelAnimationFrame(rafId);
      clearTimeout(safetyTimer);
      window.removeEventListener('scroll', checkAboveOrVisible);
      observer.disconnect();
    };
  }, []);

  return (
    <div
      ref={ref}
      className={`wp-reveal-init ${visible ? 'wp-reveal-visible' : ''} ${className}`.trim()}
      style={!visible && delayMs > 0 ? { transitionDelay: `${delayMs}ms` } : delayMs > 0 ? { transitionDelay: `${delayMs}ms` } : undefined}
    >
      {children}
    </div>
  );
}
