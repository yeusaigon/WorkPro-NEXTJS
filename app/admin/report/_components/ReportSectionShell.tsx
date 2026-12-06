'use client';

import '../report.css';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { useRouter } from 'next/navigation';
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { getFirebaseAuth } from '@/lib/firebase';
import type { ReportSectionId } from './ReportCatalog';

const MONTH_STORAGE_KEY = 'aworkpro_report_sel_month';
const YEAR_STORAGE_KEY = 'aworkpro_report_sel_year';

export interface ReportShellContext {
  user: User | null;
  selMonth: number; // 0-11
  setSelMonth: (m: number) => void;
  selYear: number;
  setSelYear: (y: number) => void;
  showToast: (
    message: string,
    type?: 'success' | 'error' | 'warning' | 'info',
  ) => void;
}

export function useReportPeriodState() {
  const [selMonth, setSelMonthState] = useState<number>(() => {
    if (typeof window === 'undefined') return new Date().getMonth();
    try {
      const saved = sessionStorage.getItem(MONTH_STORAGE_KEY);
      if (saved !== null) {
        const parsed = Number(saved);
        if (Number.isInteger(parsed) && parsed >= 0 && parsed <= 11) {
          return parsed;
        }
      }
    } catch {
      // ignore storage errors
    }
    return new Date().getMonth();
  });

  const [selYear, setSelYearState] = useState<number>(() => {
    if (typeof window === 'undefined') return new Date().getFullYear();
    try {
      const saved = sessionStorage.getItem(YEAR_STORAGE_KEY);
      if (saved !== null) {
        const parsed = Number(saved);
        if (Number.isInteger(parsed) && parsed >= 2020 && parsed <= 2035) {
          return parsed;
        }
      }
    } catch {
      // ignore storage errors
    }
    return new Date().getFullYear();
  });

  const setSelMonth = useCallback((m: number) => {
    setSelMonthState(m);
    try {
      sessionStorage.setItem(MONTH_STORAGE_KEY, String(m));
    } catch {
      // ignore
    }
  }, []);

  const setSelYear = useCallback((y: number) => {
    setSelYearState(y);
    try {
      sessionStorage.setItem(YEAR_STORAGE_KEY, String(y));
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const urlParams = new URLSearchParams(window.location.search);
    const mParam = urlParams.get('m');
    const yParam = urlParams.get('y');
    const rafId = requestAnimationFrame(() => {
      if (mParam !== null && !Number.isNaN(Number(mParam))) {
        const m = Number(mParam) - 1;
        if (m >= 0 && m <= 11) setSelMonth(m);
      }
      if (yParam !== null && !Number.isNaN(Number(yParam))) {
        const y = Number(yParam);
        if (y >= 2020 && y <= 2035) setSelYear(y);
      }
    });
    return () => cancelAnimationFrame(rafId);
  }, [setSelMonth, setSelYear]);

  return { selMonth, setSelMonth, selYear, setSelYear };
}

interface ReportSectionShellProps {
  sectionId: ReportSectionId;
  children: (ctx: ReportShellContext) => ReactNode;
}

/** Shared wrapper for standalone report routes with Firebase auth guard and synced period state. */
export default function ReportSectionShell({
  children,
}: ReportSectionShellProps) {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const { selMonth, setSelMonth, selYear, setSelYear } = useReportPeriodState();

  const [toast, setToast] = useState<{
    message: string;
    type: 'success' | 'error' | 'warning' | 'info';
  } | null>(null);

  const showToast = useCallback(
    (
      message: string,
      type: 'success' | 'error' | 'warning' | 'info' = 'info',
    ) => {
      setToast({ message, type });
    },
    [],
  );

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => {
      setToast(null);
    }, 3800);
    return () => clearTimeout(timer);
  }, [toast]);

  const auth = useMemo(() => getFirebaseAuth(), []);
  useEffect(() => {
    return onAuthStateChanged(auth, (u) => {
      if (!u) {
        router.replace('/');
        return;
      }
      setUser(u);
    });
  }, [auth, router]);

  return (
    <div className="rp-root rp-root-static">
      {toast && (
        <div className={`rp-toast rp-toast-${toast.type}`}>
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
          >
            <polyline points="20 6 9 17 4 12" />
          </svg>
          <span>{toast.message}</span>
        </div>
      )}

      {children({
        user,
        selMonth,
        setSelMonth,
        selYear,
        setSelYear,
        showToast,
      })}
    </div>
  );
}
