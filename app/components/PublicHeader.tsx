'use client';

import './public-shell.css';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import { getFirebaseAuth } from '@/lib/firebase';
import { isAuthorizedIccUser } from '@/lib/admin-auth-guard';
import TopBarFlashNews from './TopBarFlashNews';

type NavItem = {
  label: string;
  href: string;
  external?: boolean;
};

const PUBLIC_NAV_ITEMS: NavItem[] = [
  { label: 'Trang chủ', href: '/' },
  { label: 'Mặt bằng sự kiện', href: '/su-kien/' },
  { label: 'Màn hình LED', href: '/led-nha-h/' },
  { label: 'Nghiệp vụ ICC', href: '/nghiep-vu/' },
];

export default function PublicHeader() {
  const pathname = usePathname() || '/';
  const currentPath = pathname.replace(/\/+$/, '') || '/';
  const [mobileOpen, setMobileOpen] = useState(false);
  const [user, setUser] = useState<User | null>(null);

  useEffect(() => {
    const auth = getFirebaseAuth();
    return onAuthStateChanged(auth, (u) => {
      setUser(isAuthorizedIccUser(u) ? u : null);
    });
  }, []);

  const isNavActive = (item: NavItem) => {
    if (item.external) return false;
    const target = item.href.replace(/\/+$/, '') || '/';
    if (target === '/su-kien') {
      return currentPath === '/su-kien' || currentPath.startsWith('/su-kien/');
    }
    return currentPath === target;
  };

  const handleLogout = async () => {
    await signOut(getFirebaseAuth());
    setMobileOpen(false);
  };

  return (
    <header className="iuh-site-header">
      <TopBarFlashNews />
      <div className="iuh-site-header-inner">
        <Link href="/" className="iuh-logo-link" aria-label="Về trang chủ Trạm Truyền thông ICC">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/brand/logo-icc-web.png"
            alt="Trường Đại học Công nghiệp TP.HCM - Trung tâm Thông tin Truyền thông"
            className="iuh-logo-img"
          />
        </Link>

        <nav className="iuh-nav" aria-label="Điều hướng chính">
          {PUBLIC_NAV_ITEMS.map((item) =>
            item.external ? (
              <a
                key={item.href}
                href={item.href}
                target="_blank"
                rel="noopener noreferrer"
                className="iuh-nav-link"
              >
                <span>{item.label}</span>
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
                  <polyline points="15 3 21 3 21 9" />
                  <line x1="10" y1="14" x2="21" y2="3" />
                </svg>
              </a>
            ) : (
              <Link
                key={item.href}
                href={item.href}
                className={`iuh-nav-link ${isNavActive(item) ? 'active' : ''}`}
              >
                {item.label}
              </Link>
            )
          )}
        </nav>

        <div className="iuh-header-cta-group">
          {user && (
            <div className="iuh-staff-pill">
              <span className="iuh-staff-dot" aria-hidden="true" />
              <Link href="/admin/" className="iuh-staff-admin-link">
                Vào hệ thống
              </Link>
              <span style={{ color: '#cbd5e1' }}>|</span>
              <button type="button" onClick={handleLogout} className="iuh-staff-signout">
                Đăng xuất
              </button>
            </div>
          )}

          <button
            type="button"
            className="iuh-mobile-toggle"
            aria-label={mobileOpen ? 'Đóng menu điều hướng' : 'Mở menu điều hướng'}
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen((prev) => !prev)}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              {mobileOpen ? (
                <>
                  <line x1="18" y1="6" x2="6" y2="18" />
                  <line x1="6" y1="6" x2="18" y2="18" />
                </>
              ) : (
                <>
                  <line x1="3" y1="6" x2="21" y2="6" />
                  <line x1="3" y1="12" x2="21" y2="12" />
                  <line x1="3" y1="18" x2="21" y2="18" />
                </>
              )}
            </svg>
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="iuh-mobile-drawer">
          {PUBLIC_NAV_ITEMS.map((item) =>
            item.external ? (
              <a
                key={item.href}
                href={item.href}
                target="_blank"
                rel="noopener noreferrer"
                className="iuh-mobile-nav-link"
                onClick={() => setMobileOpen(false)}
              >
                <span>{item.label}</span>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
                  <polyline points="15 3 21 3 21 9" />
                  <line x1="10" y1="14" x2="21" y2="3" />
                </svg>
              </a>
            ) : (
              <Link
                key={item.href}
                href={item.href}
                className={`iuh-mobile-nav-link ${isNavActive(item) ? 'active' : ''}`}
                onClick={() => setMobileOpen(false)}
              >
                <span>{item.label}</span>
              </Link>
            )
          )}
        </div>
      )}
    </header>
  );
}
