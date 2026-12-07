'use client';

import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import Image from 'next/image';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { getFirebaseAuth } from '@/lib/firebase';
import {
  SUPER_ADMIN_GATE_PATH,
  isAuthorizedIccUser,
  isSuperAdminUser,
} from '@/lib/admin-auth-guard';
import {
  SYSTEM_MODULES,
  SYSTEM_NAV_GROUPS,
  type SystemIconKey,
} from './modules';
import '@/app/admin/sidebar.css';
import './system-admin.css';

export function SystemModuleIcon({ name }: { name: SystemIconKey }) {
  switch (name) {
    case 'overview':
      return (
        <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <rect x="3" y="3" width="7" height="7" rx="1.5" stroke="currentColor" strokeWidth="1.8" />
          <rect x="14" y="3" width="7" height="7" rx="1.5" stroke="currentColor" strokeWidth="1.8" />
          <rect x="3" y="14" width="7" height="7" rx="1.5" stroke="currentColor" strokeWidth="1.8" />
          <rect x="14" y="14" width="7" height="7" rx="1.5" stroke="currentColor" strokeWidth="1.8" />
        </svg>
      );
    case 'users':
      return (
        <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          <circle cx="9" cy="7" r="4" stroke="currentColor" strokeWidth="1.8" />
          <path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );
    case 'units':
      return (
        <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M3 21h18M5 21V7l7-4 7 4v14M9 9h2M13 9h2M9 13h2M13 13h2M9 17h6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'config':
      return (
        <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <circle cx="12" cy="12" r="3" stroke="currentColor" strokeWidth="1.8" />
          <path
            d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"
            stroke="currentColor"
            strokeWidth="1.5"
          />
        </svg>
      );
    case 'shield':
      return (
        <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'logs':
      return (
        <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
          <path d="M14 2v6h6M8 13h8M8 17h5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );
    case 'database':
      return (
        <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <ellipse cx="12" cy="5" rx="9" ry="3" stroke="currentColor" strokeWidth="1.8" />
          <path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3" stroke="currentColor" strokeWidth="1.8" />
          <path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5" stroke="currentColor" strokeWidth="1.8" />
        </svg>
      );
  }
}

export default function SystemAdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();

  const currentPath = useMemo(() => (pathname || '').replace(/\/+$/, '') || '/', [pathname]);

  const [authReady, setAuthReady] = useState(false);
  const [superAdminUser, setSuperAdminUser] = useState<User | null>(null);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  useEffect(() => {
    const rafId = requestAnimationFrame(() => {
      try {
        if (window.localStorage.getItem('icc_admin_sidebar_collapsed') === '1') {
          setSidebarCollapsed(true);
        }
      } catch {
        // Bỏ qua
      }
    });
    return () => cancelAnimationFrame(rafId);
  }, []);

  const toggleSidebarCollapsed = () => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem('icc_admin_sidebar_collapsed', next ? '1' : '0');
      } catch {
        // Bỏ qua
      }
      return next;
    });
  };
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>(() => {
    const initial: Record<string, boolean> = {};
    for (const g of SYSTEM_NAV_GROUPS) initial[g.title] = true;
    return initial;
  });

  useEffect(() => {
    const auth = getFirebaseAuth();
    return onAuthStateChanged(auth, async (currentUser) => {
      if (!currentUser || currentUser.isAnonymous) {
        setSuperAdminUser(null);
        setAuthReady(true);
        router.replace(SUPER_ADMIN_GATE_PATH);
        return;
      }

      if (!isSuperAdminUser(currentUser)) {
        setSuperAdminUser(null);
        setAuthReady(true);
        if (isAuthorizedIccUser(currentUser)) {
          router.replace('/admin/');
        } else {
          router.replace(SUPER_ADMIN_GATE_PATH);
        }
        return;
      }

      setSuperAdminUser(currentUser);
      setAuthReady(true);
    });
  }, [router]);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.body.style.overflow = mobileNavOpen ? 'hidden' : '';
    return () => {
      document.body.style.overflow = '';
    };
  }, [mobileNavOpen]);

  const isActive = useCallback(
    (href: string) => {
      const target = href.replace(/\/+$/, '') || '/';
      if (target === '/system-admin') return currentPath === target;
      return currentPath === target || currentPath.startsWith(`${target}/`);
    },
    [currentPath]
  );

  const pageTitle = useMemo(() => {
    const activeMod = SYSTEM_MODULES.find((m) => isActive(m.href));
    return activeMod?.label || 'Quản trị Hệ thống';
  }, [isActive]);

  const userLabel = useMemo(() => {
    if (!superAdminUser) return 'Super Admin';
    const displayName =
      superAdminUser.displayName?.trim() ||
      (superAdminUser.email ? superAdminUser.email.split('@')[0] : '');
    return displayName ? `Chào ${displayName}!` : 'Super Admin';
  }, [superAdminUser]);

  const handleToggleGroup = (title: string) => {
    setOpenGroups((prev) => ({ ...prev, [title]: !prev[title] }));
  };

  if (!authReady || !superAdminUser) {
    return (
      <div className="fixed inset-0 flex items-center justify-center bg-slate-50 z-50">
        <div className="flex flex-col items-center gap-4">
          <div className="w-12 h-12 border-4 border-cyan-600 border-t-transparent rounded-full animate-spin" />
          <p className="text-slate-600 font-medium">Đang xác thực quyền Quản trị Hệ thống...</p>
        </div>
      </div>
    );
  }

  return (
    <div className={`admin-shell sa-shell${sidebarCollapsed ? ' is-sidebar-collapsed' : ''}`}>
      <div
        className={`admin-mobile-overlay${mobileNavOpen ? ' open' : ''}`}
        onClick={() => setMobileNavOpen(false)}
        aria-hidden="true"
      />

      <aside className={`admin-sidebar${mobileNavOpen ? ' open' : ''}`} aria-label="Điều hướng quản trị hệ thống">
        <button
          type="button"
          className="admin-sidebar-rail-toggle"
          onClick={toggleSidebarCollapsed}
          aria-expanded={!sidebarCollapsed}
          aria-label={sidebarCollapsed ? 'Mở rộng thanh bên' : 'Thu gọn thanh bên'}
          title={sidebarCollapsed ? 'Mở rộng thanh bên' : 'Thu gọn thanh bên'}
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            {sidebarCollapsed ? (
              <polyline points="9 18 15 12 9 6" />
            ) : (
              <polyline points="15 18 9 12 15 6" />
            )}
          </svg>
        </button>
        <div className="admin-sidebar-inner">
          <div className="admin-sidebar-header">
            <Link href="/system-admin/" className="admin-sidebar-brand" title="Tổng quan System Admin">
              <span className="admin-sidebar-brand-mark">
                <Image src="/logo.svg" alt="" width={22} height={22} priority />
              </span>
              <span className="admin-sidebar-brand-copy">
                <span className="admin-sidebar-brand-title">System Admin</span>
              </span>
            </Link>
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
            {SYSTEM_NAV_GROUPS.map((group) => {
              const isOpen = openGroups[group.title] !== false;
              const hasActiveChild = group.items.some((item) => isActive(item.href));

              return (
                <div key={group.title} className={`admin-nav-group${isOpen ? ' open' : ' collapsed'}`}>
                  <button
                    type="button"
                    className="admin-nav-group-header"
                    onClick={() => handleToggleGroup(group.title)}
                    aria-expanded={isOpen}
                    title={`${isOpen ? 'Thu gọn' : 'Mở rộng'} nhóm ${group.title}`}
                  >
                    <span className="admin-nav-group-title">
                      {group.title}
                      {!isOpen && hasActiveChild && <span className="admin-nav-group-dot" />}
                    </span>
                    <svg
                      className="admin-nav-group-chevron"
                      viewBox="0 0 20 20"
                      fill="currentColor"
                      aria-hidden="true"
                    >
                      <path
                        fillRule="evenodd"
                        d="M5.23 7.21a.75.75 0 011.06.02L10 11.168l3.71-3.938a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z"
                        clipRule="evenodd"
                      />
                    </svg>
                  </button>

                  <div className={`admin-nav-group-items${isOpen ? ' expanded' : ' collapsed'}`}>
                    {group.items.map((item) => {
                      const active = isActive(item.href);
                      return (
                        <Link
                          key={item.href}
                          href={item.href}
                          className={`admin-nav-item${active ? ' active' : ''}`}
                          aria-current={active ? 'page' : undefined}
                          title={item.label}
                          onClick={() => setMobileNavOpen(false)}
                        >
                          <span className="admin-nav-item-icon">
                            <SystemModuleIcon name={item.icon} />
                          </span>
                          <span className="admin-nav-item-label">{item.label}</span>
                        </Link>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </nav>

          <div className="admin-sidebar-bottom">
            <div className="admin-sidebar-bottom-row">
              <span className="admin-brand-greeting" title={superAdminUser.email || undefined}>
                {userLabel}
              </span>
              <button
                type="button"
                className="admin-signout-icon"
                onClick={async () => {
                  await signOut(getFirebaseAuth());
                  window.location.href = SUPER_ADMIN_GATE_PATH;
                }}
                aria-label="Đăng xuất"
                title="Đăng xuất phiên Quản trị Hệ thống"
              >
                <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                  <path d="m16 17 5-5-5-5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                  <path d="M21 12H9" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                </svg>
              </button>
            </div>
            <Link
              href="/admin/dashboard/"
              className="admin-sidebar-superadmin-link"
              title="Chuyển sang bàn làm việc chuyên viên ICC"
            >
              <span className="admin-sidebar-superadmin-text">Khu vực Chuyên viên</span>
              <span aria-hidden="true">&rarr;</span>
            </Link>
            <span className="admin-sidebar-footer-copy">
              &copy; {new Date().getFullYear()} Trung tâm Thông tin - Truyền thông (ICC) &middot; IUH.
            </span>
          </div>
        </div>
      </aside>

      <div className="admin-workspace">
        <div className="admin-bell-bar">
          <div className="admin-topbar-actions">
            <Link href="/admin/dashboard/" className="admin-topbar-link">
              Khu vực Chuyên viên
            </Link>
            <Link href="/" className="admin-topbar-link">
              Trang chủ
            </Link>
          </div>
        </div>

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

          <Link href="/system-admin/" className="admin-mobile-brand" aria-label="Tổng quan System Admin">
            <span className="admin-mobile-brand-mark">
              <Image src="/logo.svg" alt="" width={20} height={20} priority />
            </span>
            <span className="admin-mobile-brand-copy">
              <span className="admin-mobile-brand-title">System Admin</span>
            </span>
          </Link>

          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            {pageTitle && <span className="admin-mobile-page-title">{pageTitle}</span>}
          </div>
        </header>

        <main className="admin-main">{children}</main>
      </div>
    </div>
  );
}
