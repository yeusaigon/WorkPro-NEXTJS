'use client';

import { useEffect, useState } from 'react';
import { getTodayIso } from '@/lib/event-booking-constants';

/**
 * Returns `''` during SSR & initial client hydration so server/client HTML never mismatches
 * across day/timezone boundaries, then resolves to today's YYYY-MM-DD in Asia/Ho_Chi_Minh.
 */
export function useClientTodayIso(): string {
  const [todayIso, setTodayIso] = useState('');

  useEffect(() => {
    const rafId = requestAnimationFrame(() => {
      setTodayIso(getTodayIso());
    });
    return () => cancelAnimationFrame(rafId);
  }, []);

  return todayIso;
}
