"use client";

import { onAuthStateChanged, signOut } from 'firebase/auth';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import Image from 'next/image';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { getFirebaseAuth, getFirebaseDb } from '@/lib/firebase';
import './sidebar.css';

/* ─── Types ─── */

type NavItem = {
  href: string;
  label: string;
  icon: () => React.JSX.Element;
  badgeKey?: string;
};

type NavGroup = {
  title: string;
  items: NavItem[];
};

/* ─── Data ─── */

const navGroups: NavGroup[] = [
  {
    title: 'Điều hướng',
    items: [
      { href: '/', label: 'Về trang chủ', icon: HomeIcon },
      { href: '/admin/', label: 'Tổng quan', icon: DashboardIcon, badgeKey: 'doing' },
    ],
  },
  {
    title: 'Công việc',
    items: [
      { href: '/admin/journal/', label: 'Nhật ký', icon: JournalIcon, badgeKey: 'completed' },
      { href: '/admin/templates/', label: 'Định kỳ', icon: RepeatIcon, badgeKey: 'templates' },
    ],
  },
  {
    title: 'Phân tích',
    items: [
      { href: '/admin/report/', label: 'Báo cáo tháng', icon: ReportIcon },
    ],
  },
  {
    title: 'Hệ thống',
    items: [
      { href: '/admin/settings/', label: 'Cài đặt', icon: SettingsIcon },
    ],
  },
];

const navItems: NavItem[] = navGroups.flatMap((g) => g.items);

/* ─── Icons ─── */

function HomeIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M12 4l-8 7h3v8h4v-5h2v5h4v-8h3l-8-7Z" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
    </svg>
  );
}

function DashboardIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M4 5.5A1.5 1.5 0 0 1 5.5 4h4A1.5 1.5 0 0 1 11 5.5v4A1.5 1.5 0 0 1 9.5 11h-4A1.5 1.5 0 0 1 4 9.5v-4Z" stroke="currentColor" strokeWidth="1.7" />
      <path d="M13 5.5A1.5 1.5 0 0 1 14.5 4h4A1.5 1.5 0 0 1 20 5.5v4A1.5 1.5 0 0 1 18.5 11h-4A1.5 1.5 0 0 1 13 9.5v-4Z" stroke="currentColor" strokeWidth="1.7" />
      <path d="M4 14.5A1.5 1.5 0 0 1 5.5 13h4A1.5 1.5 0 0 1 11 14.5v4A1.5 1.5 0 0 1 9.5 20h-4A1.5 1.5 0 0 1 4 18.5v-4Z" stroke="currentColor" strokeWidth="1.7" />
      <path d="M13 14.5A1.5 1.5 0 0 1 14.5 13h4A1.5 1.5 0 0 1 20 14.5v4A1.5 1.5 0 0 1 18.5 20h-4A1.5 1.5 0 0 1 13 18.5v-4Z" stroke="currentColor" strokeWidth="1.7" />
    </svg>
  );
}

function JournalIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M7 4.5h10a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-10a2 2 0 0 1 2-2Z" stroke="currentColor" strokeWidth="1.8" />
      <path d="M8.5 8h7M8.5 12h7M8.5 16h4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

function RepeatIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M7 7h10l-2-2" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M17 17H7l2 2" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M17 7a5 5 0 0 1 0 10" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M7 17a5 5 0 0 1 0-10" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

function SettingsIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M12 8.25A3.75 3.75 0 1 0 12 15.75A3.75 3.75 0 1 0 12 8.25Z" stroke="currentColor" strokeWidth="1.8" />
      <path d="M19 12a7.1 7.1 0 0 0-.06-.96l1.57-1.23-1.6-2.77-1.9.64a7 7 0 0 0-1.67-.96l-.3-1.98h-3.2l-.3 1.98a7 7 0 0 0-1.67.96l-1.9-.64-1.6 2.77 1.57 1.23A7.1 7.1 0 0 0 5 12c0 .33.02.65.06.96L3.5 14.19l1.6 2.77 1.9-.64c.5.38 1.06.69 1.67.96l.3 1.98h3.2l.3-1.98c.61-.27 1.17-.58 1.67-.96l1.9.64 1.6-2.77-1.57-1.23c.04-.31.06-.63.06-.96Z" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" />
    </svg>
  );
}

function ReportIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M7 4.75h7l4 4v10.5A1.75 1.75 0 0 1 16.25 21h-9.5A1.75 1.75 0 0 1 5 19.25V6.5A1.75 1.75 0 0 1 6.75 4.75Z" stroke="currentColor" strokeWidth="1.8" />
      <path d="M14 4.75V9h4.25" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
      <path d="M8.5 13h7M8.5 16h5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

/* ─── Bottom Nav Items (Mobile) ─── */

const bottomNavItems = [
  { href: '/admin/', label: 'Tổng quan', icon: DashboardIcon, badgeKey: 'doing' },
  { href: '/admin/journal/', label: 'Nhật ký', icon: JournalIcon, badgeKey: 'completed' },
  { href: '/admin/templates/', label: 'Định kỳ', icon: RepeatIcon, badgeKey: 'templates' },
  { href: '/admin/report/', label: 'Báo cáo', icon: ReportIcon },
  { href: '/admin/settings/', label: 'Cài đặt', icon: SettingsIcon },
];

/* ─── Component ─── */

export default function AdminLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const pathname = usePathname();
  const router = useRouter();
  const currentPath = pathname.replace(/\/+$/, '') || '/';
  const [userLabel, setUserLabel] = useState('Đang tải...');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  /* ─── Auth guard ─── */

  const [authReady, setAuthReady] = useState(false);
  const [isAuthenticated, setIsAuthenticated] = useState(false);

  useEffect(() => {
    const auth = getFirebaseAuth();
    let handled = false;

    const offAuth = onAuthStateChanged(auth, (user) => {
      if (handled) return;
      handled = true;

      if (user) {
        setIsAuthenticated(true);
        setAuthReady(true);
      } else {
        setIsAuthenticated(false);
        setAuthReady(true);
        router.replace('/login/');
      }
    });

    return () => {
      offAuth();
    };
  }, [router]);

  /* ─── Badge counts from Firestore ─── */

  const [badgeCounts, setBadgeCounts] = useState<Record<string, number>>({});

  useEffect(() => {
    if (!isAuthenticated) return;
    const auth = getFirebaseAuth();
    let unsubDoing: (() => void) | undefined;
    let unsubCompleted: (() => void) | undefined;
    let unsubTemplates: (() => void) | undefined;

    const offAuth = onAuthStateChanged(auth, (user) => {
      unsubDoing?.();
      unsubCompleted?.();
      unsubTemplates?.();

      if (!user) return;
      const db = getFirebaseDb();
      const tasksCol = collection(db, 'users', user.uid, 'tasks');

      // Doing count
      const qDoing = query(tasksCol, where('status', '==', 'doing'));
      unsubDoing = onSnapshot(qDoing, (snap) => {
        setBadgeCounts((prev) => ({ ...prev, doing: snap.size }));
      });

      // Completed count (today + past)
      const qCompleted = query(tasksCol, where('status', '==', 'completed'));
      unsubCompleted = onSnapshot(qCompleted, (snap) => {
        setBadgeCounts((prev) => ({ ...prev, completed: snap.size }));
      });

      // Templates count (recurring templates)
      const qTemplates = query(tasksCol, where('isRecurring', '==', true));
      unsubTemplates = onSnapshot(qTemplates, (snap) => {
        const activeCount = snap.docs.filter((d) => !d.data().deletedAt).length;
        setBadgeCounts((prev) => ({ ...prev, templates: activeCount }));
      });
    });

    return () => {
      unsubDoing?.();
      unsubCompleted?.();
      unsubTemplates?.();
      offAuth();
    };
  }, [isAuthenticated]);

  /* ─── Page title ─── */

  const pageTitle = useMemo(() => {
    const item = navItems.find((n) => {
      const target = n.href.replace(/\/+$/, '') || '/';
      if (target === '/admin') return currentPath === target;
      return currentPath === target || currentPath.startsWith(`${target}/`);
    });
    return item?.label || '';
  }, [currentPath]);

  /* ─── User label ─── */

  useEffect(() => {
    if (!isAuthenticated) return;
    const auth = getFirebaseAuth();
    return onAuthStateChanged(auth, (user) => {
      setUserLabel(user?.displayName ? `Chào ${user.displayName}!` : 'Chào bạn!');
    });
  }, [isAuthenticated]);

  /* ─── Mobile nav ─── */

  useEffect(() => {
    setMobileNavOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.body.style.overflow = mobileNavOpen ? 'hidden' : '';
    return () => {
      document.body.style.overflow = '';
    };
  }, [mobileNavOpen]);

  /* ─── Active check ─── */

  const isActive = useCallback(
    (href: string) => {
      const target = href.replace(/\/+$/, '') || '/';
      if (target === '/admin') return currentPath === target;
      return currentPath === target || currentPath.startsWith(`${target}/`);
    },
    [currentPath],
  );

  /* ─── Auth loading screen ─── */

  if (!authReady || !isAuthenticated) {
    return (
      <div className="fixed inset-0 flex items-center justify-center bg-slate-50 z-50">
        <div className="flex flex-col items-center gap-4">
          <div className="w-12 h-12 border-4 border-cyan-600 border-t-transparent rounded-full animate-spin" />
          <p className="text-slate-600 font-medium">Đang xác thực...</p>
        </div>
      </div>
    );
  }

  /* ─── Render ─── */

  return (
    <div className="admin-shell">
      <div
        className={`admin-mobile-overlay${mobileNavOpen ? ' open' : ''}`}
        onClick={() => setMobileNavOpen(false)}
        aria-hidden="true"
      />

      <aside className={`admin-sidebar${mobileNavOpen ? ' open' : ''}`} aria-label="Điều hướng admin">
        <div className="admin-sidebar-inner">
          {/* Mobile drawer header with brand and close button */}
          <div className="admin-mobile-drawer-head">
            <div className="admin-mobile-drawer-brand">
              <span className="admin-mobile-brand-mark">
                <Image src="/logo.svg" alt="" width={20} height={20} priority />
              </span>
              <span className="admin-mobile-drawer-title">aWorkPro</span>
            </div>
            <button
              type="button"
              className="admin-mobile-close-button"
              aria-label="Đóng menu"
              onClick={() => setMobileNavOpen(false)}
            >
              <span />
              <span />
            </button>
          </div>

          <nav className="admin-nav">
            {navGroups.map((group) => (
              <div key={group.title} className="admin-nav-group">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active = isActive(item.href);
                  const badgeCount = item.badgeKey ? badgeCounts[item.badgeKey] : undefined;
                  const showBadge = badgeCount !== undefined && badgeCount > 0;

                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      className={`admin-nav-item${active ? ' active' : ''}`}
                      aria-current={active ? 'page' : undefined}
                      onClick={() => setMobileNavOpen(false)}
                    >
                      <span className="admin-nav-item-icon">
                        <Icon />
                      </span>
                      <span className="admin-nav-item-label">{item.label}</span>
                      {showBadge && (
                        <span className="admin-nav-badge">{badgeCount}</span>
                      )}
                    </Link>
                  );
                })}
              </div>
            ))}
          </nav>

          {/* Bottom block: user + logout + copyright */}
          <div className="admin-sidebar-bottom">
            <div className="admin-sidebar-bottom-row">
              <span className="admin-brand-greeting">{userLabel}</span>
              <button
                type="button"
                className="admin-signout-icon"
                onClick={async () => {
                  await signOut(getFirebaseAuth());
                  window.location.href = '/login/';
                }}
                aria-label="Đăng xuất"
                title="Đăng xuất"
              >
                <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                  <path d="m16 17 5-5-5-5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                  <path d="M21 12H9" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                </svg>
              </button>
            </div>
            <span className="admin-sidebar-footer-copy">
              &copy; {new Date().getFullYear()} Phan Minh Trí.
            </span>
          </div>
        </div>
      </aside>

      <div className="admin-workspace">
        <header className="admin-mobile-topbar">
          <button
            type="button"
            className="admin-mobile-menu-button"
            aria-label={mobileNavOpen ? 'Đóng menu' : 'Mở menu'}
            aria-expanded={mobileNavOpen}
            onClick={() => setMobileNavOpen((value) => !value)}
          >
            <span />
            <span />
            <span />
          </button>

          <Link href="/" className="admin-mobile-brand" aria-label="Về trang chủ">
            <span className="admin-mobile-brand-mark">
              <Image src="/logo.svg" alt="" width={20} height={20} priority />
            </span>
            <span className="admin-mobile-brand-copy">
              <span className="admin-mobile-brand-title">aWorkPro</span>
            </span>
          </Link>

          {pageTitle && (
            <span className="admin-mobile-page-title">{pageTitle}</span>
          )}
        </header>

        <main className="admin-main">{children}</main>

        {/* Bottom Navigation Bar (Mobile only) */}
        <nav className="admin-bottom-nav" aria-label="Thanh điều hướng di động">
          {bottomNavItems.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.href);
            const badgeCount = item.badgeKey ? badgeCounts[item.badgeKey] : undefined;
            const showBadge = badgeCount !== undefined && badgeCount > 0;

            return (
              <Link
                key={item.href}
                href={item.href}
                className={`admin-bottom-nav-item${active ? ' active' : ''}`}
                aria-current={active ? 'page' : undefined}
              >
                <span className="admin-bottom-nav-icon">
                  <Icon />
                  {showBadge && (
                    <span className="admin-bottom-nav-badge">
                      {badgeCount > 99 ? '99+' : badgeCount}
                    </span>
                  )}
                </span>
                <span className="admin-bottom-nav-label">{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </div>
    </div>
  );
}