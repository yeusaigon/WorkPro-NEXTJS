'use client';

import './public-shell.css';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import { getFirebaseAuth } from '@/lib/firebase';
import { isAuthorizedIccUser } from '@/lib/admin-auth-guard';

type NavItem = {
  label: string;
  href: string;
  external?: boolean;
};

const PUBLIC_NAV_ITEMS: NavItem[] = [
  { label: 'Trang chủ', href: '/' },
  { label: 'Lịch mặt bằng', href: '/su-kien/' },
  { label: 'Đăng ký sự kiện', href: '/su-kien/dang-ky/' },
  {
    label: 'Bộ nhận diện IUH',
    href: 'https://icc.iuh.edu.vn/web/he-thong-nhan-dien-thuong-hieu/',
    external: true,
  },
];

export default function PublicHeader() {
  const pathname = usePathname() || '/';
  const currentPath = pathname.replace(/\/+$/, '') || '/';
  const [mobileOpen, setMobileOpen] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [dateLabel, setDateLabel] = useState('');

  useEffect(() => {
    const rafId = requestAnimationFrame(() => {
      const formatted = new Intl.DateTimeFormat('vi-VN', {
        weekday: 'long',
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
      }).format(new Date());
      setDateLabel(formatted.charAt(0).toUpperCase() + formatted.slice(1));
    });

    const auth = getFirebaseAuth();
    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(isAuthorizedIccUser(u) ? u : null);
    });

    return () => {
      cancelAnimationFrame(rafId);
      unsub();
    };
  }, []);

  const isNavActive = (item: NavItem) => {
    if (item.external) return false;
    const target = item.href.replace(/\/+$/, '') || '/';
    return currentPath === target;
  };

  const handleLogout = async () => {
    await signOut(getFirebaseAuth());
    setMobileOpen(false);
  };

  return (
    <>
      <div className="iuh-top-utility">
        <div className="iuh-top-utility-inner">
          <div className="iuh-utility-left">
            <span className="iuh-utility-gold-dot" aria-hidden="true" />
            <span>TRƯỜNG ĐẠI HỌC CÔNG NGHIỆP TP. HỒ CHÍ MINH · TRUNG TÂM THÔNG TIN - TRUYỀN THÔNG</span>
          </div>
          <div className="iuh-utility-right">
            {dateLabel && (
              <span className="iuh-utility-item">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <rect x="3" y="4" width="18" height="18" rx="2" />
                  <line x1="16" y1="2" x2="16" y2="6" />
                  <line x1="8" y1="2" x2="8" y2="6" />
                  <line x1="3" y1="10" x2="21" y2="10" />
                </svg>
                {dateLabel}
              </span>
            )}
            <a href="tel:02838940390" className="iuh-utility-item" style={{ color: '#e2e8f0' }}>
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92z" />
              </svg>
              0283.8940.390
            </a>
            <a
              href="https://icc.iuh.edu.vn/web/"
              target="_blank"
              rel="noopener noreferrer"
              className="iuh-utility-link"
            >
              Cổng tin tức icc.iuh.edu.vn
            </a>
          </div>
        </div>
      </div>

      <header className="iuh-site-header">
        <div className="iuh-site-header-inner">
          <Link href="/" className="iuh-logo-link" aria-label="Về trang chủ Cổng ICC IUH">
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

            {currentPath === '/su-kien/dang-ky' ? (
              <Link href="/su-kien/" className="iuh-cta-btn">
                Xem lịch mặt bằng
              </Link>
            ) : (
              <Link href="/su-kien/dang-ky/" className="iuh-cta-btn">
                Đặt lịch Sự kiện
              </Link>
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
    </>
  );
}
