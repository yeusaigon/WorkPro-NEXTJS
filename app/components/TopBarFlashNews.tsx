'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';

interface TopBarFlashNewsProps {
  isSignedIn?: boolean;
  accountName?: string | null;
  accountEmail?: string | null;
  isSuperAdmin?: boolean;
  onLogout?: () => void | Promise<void>;
}

const TOPBAR_EXTERNAL_LINKS = [
  {
    label: 'IUH',
    href: 'https://iuh.edu.vn/',
    title: 'Cổng thông tin Trường Đại học Công nghiệp TP.HCM',
  },
  {
    label: 'ICC',
    href: 'https://icc.iuh.edu.vn/web/',
    title: 'Website Trung tâm Thông tin - Truyền thông (ICC)',
  },
  {
    label: 'eOffice',
    href: 'https://gv.iuh.edu.vn/',
    title: 'Hệ thống điều hành tác nghiệp eOffice',
  },
];

export default function TopBarFlashNews({
  isSignedIn = false,
  accountName,
  accountEmail,
  isSuperAdmin = false,
  onLogout,
}: TopBarFlashNewsProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const closeTimerRef = useRef<number | null>(null);

  const clearCloseTimer = () => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [menuOpen]);

  const handleMouseEnter = () => {
    clearCloseTimer();
  };

  const handleMouseLeave = () => {
    clearCloseTimer();
    closeTimerRef.current = window.setTimeout(() => {
      setMenuOpen(false);
      closeTimerRef.current = null;
    }, 180);
  };

  const displayName = accountName?.trim() || 'Cán bộ ICC';

  return (
    <div
      className="iuh-topbar"
      role="region"
      aria-label="Liên kết hệ thống IUH"
    >
      <div className="iuh-topbar-inner">
        <nav className="iuh-topbar-links" aria-label="Liên kết nhanh IUH">
          {TOPBAR_EXTERNAL_LINKS.map((item, idx) => (
            <span key={item.href} className="iuh-topbar-link-item">
              {idx > 0 && (
                <span className="iuh-topbar-link-sep" aria-hidden="true">
                  ·
                </span>
              )}
              <a
                href={item.href}
                target="_blank"
                rel="noopener noreferrer"
                className="iuh-topbar-link"
                title={item.title}
              >
                {item.label}
              </a>
            </span>
          ))}
        </nav>

        {isSignedIn && (
          <div
            ref={wrapRef}
            className="iuh-topbar-icc-wrap"
            onMouseEnter={handleMouseEnter}
            onMouseLeave={handleMouseLeave}
          >
            <button
              type="button"
              className={`iuh-topbar-icc-trigger is-signed-in ${menuOpen ? 'is-open' : ''}`}
              aria-expanded={menuOpen}
              aria-haspopup="menu"
              title={`Đã đăng nhập: Chào, ${displayName}`}
              onClick={() => {
                clearCloseTimer();
                setMenuOpen((prev) => !prev);
              }}
            >
              <span className="iuh-topbar-dot" aria-label="Đã đăng nhập" />
              <span>Nghiệp vụ ICC</span>
              <svg
                width="11"
                height="11"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.3"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="iuh-topbar-icc-chevron"
                aria-hidden="true"
              >
                <polyline points="6 9 12 15 18 9" />
              </svg>
            </button>

            {menuOpen && (
              <div
                className="iuh-topbar-icc-menu"
                role="menu"
                aria-label="Menu Nghiệp vụ ICC"
              >
                <div className="iuh-topbar-icc-greeting">
                  <div className="iuh-topbar-icc-greeting-row">
                    <span className="iuh-topbar-icc-hello">Chào, {displayName}</span>
                    {isSuperAdmin && (
                      <span className="iuh-topbar-icc-badge">Super Admin</span>
                    )}
                  </div>
                  {accountEmail && (
                    <div className="iuh-topbar-icc-email">{accountEmail}</div>
                  )}
                </div>

                <div className="iuh-topbar-icc-section">
                  <Link
                    href="/admin/"
                    role="menuitem"
                    className="iuh-topbar-icc-item is-primary"
                    onClick={() => setMenuOpen(false)}
                  >
                    <span>Vào hệ thống</span>
                    <span className="iuh-topbar-icc-item-hint">/admin/</span>
                  </Link>
                  {isSuperAdmin && (
                    <Link
                      href="/system-admin/"
                      role="menuitem"
                      className="iuh-topbar-icc-item"
                      onClick={() => setMenuOpen(false)}
                    >
                      <span>Quản trị hệ thống</span>
                      <span className="iuh-topbar-icc-item-hint">Super Admin</span>
                    </Link>
                  )}
                </div>

                <div className="iuh-topbar-icc-divider" />

                <div className="iuh-topbar-icc-section">
                  <button
                    type="button"
                    role="menuitem"
                    className="iuh-topbar-icc-item is-danger"
                    onClick={() => {
                      setMenuOpen(false);
                      void onLogout?.();
                    }}
                  >
                    <span>Đăng xuất</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
