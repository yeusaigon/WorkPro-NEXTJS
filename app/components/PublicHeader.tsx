'use client';

import './public-shell.css';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import { getFirebaseAuth } from '@/lib/firebase';
import { isAuthorizedIccUser } from '@/lib/admin-auth-guard';
import TopBarFlashNews from './TopBarFlashNews';

type SubNavItem = {
  label: string;
  desc: string;
  href: string;
  tone?: 'gold' | 'blue' | 'teal' | 'amber' | 'navy';
};

type NavItem = {
  label: string;
  href: string;
  external?: boolean;
  children?: SubNavItem[];
};

const PUBLIC_NAV_ITEMS: NavItem[] = [
  { label: 'Trang chủ', href: '/' },
  {
    label: 'Mặt bằng sự kiện',
    href: '/su-kien/',
    children: [
      {
        label: 'Lịch mặt bằng',
        desc: 'Bảng 22 vị trí & danh sách sự kiện',
        href: '/su-kien/',
        tone: 'navy',
      },
      {
        label: 'Đăng ký mặt bằng',
        desc: 'Gửi phiếu giữ chỗ & hồ sơ trực tuyến',
        href: '/su-kien/dang-ky/',
        tone: 'gold',
      },
      {
        label: 'Tra cứu hồ sơ',
        desc: 'Kiểm tra tiến độ 4 bước theo mã hồ sơ',
        href: '/su-kien/?tab=lookup',
        tone: 'blue',
      },
      {
        label: 'Sơ đồ 22 vị trí',
        desc: 'Bản đồ phân khu các cơ sở & quy cách',
        href: '/su-kien/?tab=map',
        tone: 'teal',
      },
      {
        label: 'Quy định & Biểu mẫu',
        desc: 'Thời hạn 10 ngày, 3 bên & Kho Drive',
        href: '/su-kien/?tab=rules',
        tone: 'amber',
      },
    ],
  },
  {
    label: 'Màn hình LED',
    href: '/led-nha-h/',
    children: [
      {
        label: 'Quy chuẩn kỹ thuật LED',
        desc: 'Kích thước 3328 × 832 px tại Nhà H',
        href: '/led-nha-h/?tab=specs',
        tone: 'navy',
      },
      {
        label: 'Lịch trình chiếu Nhà H',
        desc: 'Theo dõi các khung giờ đã đăng ký',
        href: '/led-nha-h/?tab=schedule',
        tone: 'blue',
      },
      {
        label: 'Đăng ký Màn hình LED',
        desc: 'Nộp link file & đặt khung giờ chiếu',
        href: '/led-nha-h/?tab=register',
        tone: 'gold',
      },
    ],
  },
  { label: 'Nghiệp vụ ICC', href: '/nghiep-vu/' },
];

export default function PublicHeader() {
  const pathname = usePathname() || '/';
  const currentPath = pathname.replace(/\/+$/, '') || '/';
  const [mobileOpen, setMobileOpen] = useState(false);
  const [openDesktopGroup, setOpenDesktopGroup] = useState<string | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const navRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const auth = getFirebaseAuth();
    return onAuthStateChanged(auth, (u) => {
      setUser(isAuthorizedIccUser(u) ? u : null);
    });
  }, []);

  useEffect(() => {
    if (!openDesktopGroup) return;
    const onPointerDown = (e: MouseEvent) => {
      if (navRef.current && !navRef.current.contains(e.target as Node)) {
        setOpenDesktopGroup(null);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenDesktopGroup(null);
    };
    document.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [openDesktopGroup]);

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

        <nav ref={navRef} className="iuh-nav" aria-label="Điều hướng chính">
          {PUBLIC_NAV_ITEMS.map((item) => {
            const active = isNavActive(item);
            if (item.children && item.children.length > 0) {
              const isOpen = openDesktopGroup === item.href;
              return (
                <div
                  key={item.href}
                  className={`iuh-nav-group ${isOpen ? 'is-open' : ''}`}
                  onMouseEnter={() => setOpenDesktopGroup(item.href)}
                  onMouseLeave={() => setOpenDesktopGroup(null)}
                >
                  <div className={`iuh-nav-trigger-wrap ${active ? 'active' : ''}`}>
                    <Link
                      href={item.href}
                      className={`iuh-nav-link iuh-nav-group-link ${active ? 'active' : ''}`}
                      onClick={() => setOpenDesktopGroup(null)}
                    >
                      <span>{item.label}</span>
                    </Link>
                    <button
                      type="button"
                      className={`iuh-nav-chevron-btn ${active ? 'active' : ''}`}
                      aria-label={`Mở nhóm menu ${item.label}`}
                      aria-expanded={isOpen}
                      aria-haspopup="menu"
                      onClick={() =>
                        setOpenDesktopGroup((prev) => (prev === item.href ? null : item.href))
                      }
                    >
                      <svg
                        width="13"
                        height="13"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.3"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        <polyline points="6 9 12 15 18 9" />
                      </svg>
                    </button>
                  </div>

                  {isOpen && (
                    <div className="iuh-nav-dropdown-bridge">
                      <div className="iuh-nav-dropdown" role="menu" aria-label={`Danh mục ${item.label}`}>
                        {item.children.map((sub) => (
                          <Link
                            key={sub.href}
                            href={sub.href}
                            role="menuitem"
                            className={`iuh-nav-sublink tone-${sub.tone || 'navy'}`}
                            onClick={() => setOpenDesktopGroup(null)}
                          >
                            <span className="iuh-sublink-dot" aria-hidden="true" />
                            <span className="iuh-sublink-copy">
                              <span className="iuh-sublink-title">{sub.label}</span>
                              <span className="iuh-sublink-desc">{sub.desc}</span>
                            </span>
                          </Link>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            }

            return (
              <Link
                key={item.href}
                href={item.href}
                className={`iuh-nav-link ${active ? 'active' : ''}`}
              >
                {item.label}
              </Link>
            );
          })}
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
          {PUBLIC_NAV_ITEMS.map((item) => (
            <div key={item.href} className="iuh-mobile-group">
              <Link
                href={item.href}
                className={`iuh-mobile-nav-link ${isNavActive(item) ? 'active' : ''}`}
                onClick={() => setMobileOpen(false)}
              >
                <span>{item.label}</span>
              </Link>
              {item.children && item.children.length > 0 && (
                <div className="iuh-mobile-sublist">
                  {item.children.map((sub) => (
                    <Link
                      key={sub.href}
                      href={sub.href}
                      className={`iuh-mobile-sublink tone-${sub.tone || 'navy'}`}
                      onClick={() => setMobileOpen(false)}
                    >
                      <span className="iuh-sublink-dot" aria-hidden="true" />
                      <span>{sub.label}</span>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </header>
  );
}
