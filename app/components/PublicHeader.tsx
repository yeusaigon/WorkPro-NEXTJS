'use client';

import './public-shell.css';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import { getFirebaseAuth } from '@/lib/firebase';
import { isAuthorizedIccUser, isSuperAdminUser } from '@/lib/admin-auth-guard';
import {
  DEFAULT_SITE_PORTAL_CONFIG,
  subscribeSitePortalConfig,
  type SitePortalConfig,
} from '@/lib/site-config-service';
import TopBarFlashNews from './TopBarFlashNews';

type IconKey =
  | 'calendar'
  | 'tv'
  | 'briefcase'
  | 'map'
  | 'search'
  | 'file'
  | 'plus'
  | 'clock'
  | 'list'
  | 'shield'
  | 'camera'
  | 'logout';

type MegaItem = {
  label: string;
  desc: string;
  href: string;
  icon: IconKey;
  external?: boolean;
  accent?: boolean;
  danger?: boolean;
  onAction?: () => void;
};

type MegaGroup = {
  id: string;
  label: string;
  icon: IconKey;
  directHref?: string;
  badgeDot?: boolean;
  primaryColTitle: string;
  primaryItems: MegaItem[];
  secondaryColTitle: string;
  secondaryItems: MegaItem[];
};

function NavIcon({ name, size = 16 }: { name: IconKey; size?: number }) {
  const common = {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.9,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true as const,
  };

  switch (name) {
    case 'calendar':
      return (
        <svg {...common}>
          <rect x="3" y="4" width="18" height="18" rx="2" />
          <line x1="16" y1="2" x2="16" y2="6" />
          <line x1="8" y1="2" x2="8" y2="6" />
          <line x1="3" y1="10" x2="21" y2="10" />
        </svg>
      );
    case 'tv':
      return (
        <svg {...common}>
          <rect x="2" y="4" width="20" height="13" rx="2" />
          <path d="M8 21h8M12 17v4" />
        </svg>
      );
    case 'briefcase':
      return (
        <svg {...common}>
          <rect x="2" y="7" width="20" height="14" rx="2" />
          <path d="M16 7V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v2" />
        </svg>
      );
    case 'map':
      return (
        <svg {...common}>
          <polygon points="1 6 1 22 8 18 16 22 23 18 23 2 16 6 8 2 1 6" />
          <line x1="8" y1="2" x2="8" y2="18" />
          <line x1="16" y1="6" x2="16" y2="22" />
        </svg>
      );
    case 'search':
      return (
        <svg {...common}>
          <circle cx="11" cy="11" r="7" />
          <line x1="21" y1="21" x2="16.65" y2="16.65" />
        </svg>
      );
    case 'file':
      return (
        <svg {...common}>
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
          <polyline points="14 2 14 8 20 8" />
        </svg>
      );
    case 'plus':
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="9" />
          <line x1="12" y1="8" x2="12" y2="16" />
          <line x1="8" y1="12" x2="16" y2="12" />
        </svg>
      );
    case 'clock':
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="9" />
          <polyline points="12 7 12 12 15.5 14" />
        </svg>
      );
    case 'list':
      return (
        <svg {...common}>
          <line x1="8" y1="6" x2="21" y2="6" />
          <line x1="8" y1="12" x2="21" y2="12" />
          <line x1="8" y1="18" x2="21" y2="18" />
          <line x1="3" y1="6" x2="3.01" y2="6" />
          <line x1="3" y1="12" x2="3.01" y2="12" />
          <line x1="3" y1="18" x2="3.01" y2="18" />
        </svg>
      );
    case 'shield':
      return (
        <svg {...common}>
          <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
        </svg>
      );
    case 'camera':
      return (
        <svg {...common}>
          <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
          <circle cx="12" cy="13" r="4" />
        </svg>
      );
    case 'logout':
      return (
        <svg {...common}>
          <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
          <polyline points="16 17 21 12 16 7" />
          <line x1="21" y1="12" x2="9" y2="12" />
        </svg>
      );
  }
}

export default function PublicHeader() {
  const pathname = usePathname() || '/';
  const currentPath = pathname.replace(/\/+$/, '') || '/';
  const [mobileOpen, setMobileOpen] = useState(false);
  const [openDesktopGroup, setOpenDesktopGroup] = useState<string | null>(null);
  const [renderedGroupId, setRenderedGroupId] = useState<string>('su-kien');
  const [expandedMobileGroup, setExpandedMobileGroup] = useState<string | null>(() => {
    if (currentPath.startsWith('/led-nha-h')) return 'led';
    if (currentPath.startsWith('/chup-hinh')) return 'chup-hinh';
    if (currentPath.startsWith('/gate-icc') || currentPath.startsWith('/admin')) return 'nghiep-vu';
    return 'su-kien';
  });
  const [user, setUser] = useState<User | null>(null);
  const [portalConfig, setPortalConfig] = useState<SitePortalConfig>(DEFAULT_SITE_PORTAL_CONFIG);
  const navRef = useRef<HTMLElement>(null);
  const openTimerRef = useRef<number | null>(null);
  const closeTimerRef = useRef<number | null>(null);

  const clearHoverTimers = () => {
    if (openTimerRef.current !== null) {
      window.clearTimeout(openTimerRef.current);
      openTimerRef.current = null;
    }
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  };

  useEffect(() => {
    const auth = getFirebaseAuth();
    return onAuthStateChanged(auth, (u) => {
      setUser(isAuthorizedIccUser(u) ? u : null);
    });
  }, []);

  useEffect(() => {
    return subscribeSitePortalConfig(setPortalConfig);
  }, []);

  useEffect(() => {
    return () => {
      if (openTimerRef.current !== null) window.clearTimeout(openTimerRef.current);
      if (closeTimerRef.current !== null) window.clearTimeout(closeTimerRef.current);
    };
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

  const showGroup = (groupId: string) => {
    setRenderedGroupId(groupId);
    setOpenDesktopGroup(groupId);
  };

  const handleGroupMouseEnter = (groupId: string) => {
    clearHoverTimers();
    if (openDesktopGroup !== null) {
      showGroup(groupId);
      return;
    }
    openTimerRef.current = window.setTimeout(() => {
      showGroup(groupId);
      openTimerRef.current = null;
    }, 160);
  };

  const handleGroupMouseLeave = () => {
    clearHoverTimers();
    closeTimerRef.current = window.setTimeout(() => {
      setOpenDesktopGroup(null);
      closeTimerRef.current = null;
    }, 170);
  };

  const handleGroupClickToggle = (groupId: string) => {
    clearHoverTimers();
    if (openDesktopGroup === groupId) {
      setOpenDesktopGroup(null);
    } else {
      showGroup(groupId);
    }
  };

  const staffName = user
    ? user.displayName?.trim() || user.email?.split('@')[0] || 'Cán bộ ICC'
    : null;
  const isSuperAdmin = isSuperAdminUser(user);

  const handleLogout = async () => {
    setOpenDesktopGroup(null);
    setMobileOpen(false);
    await signOut(getFirebaseAuth());
  };

  const rawMegaGroups: MegaGroup[] = [
    {
      id: 'su-kien',
      label: 'Mặt bằng sự kiện',
      icon: 'calendar',
      primaryColTitle: 'Tra cứu',
      primaryItems: [
        {
          label: 'Lịch mặt bằng',
          desc: 'Xem lịch 22 vị trí',
          href: '/su-kien/',
          icon: 'calendar',
        },
        {
          label: 'Sơ đồ vị trí',
          desc: 'Bản đồ các khu vực',
          href: '/su-kien/?tab=map',
          icon: 'map',
        },
        {
          label: 'Tra cứu hồ sơ',
          desc: 'Theo SĐT người đăng ký',
          href: '/su-kien/?tab=lookup',
          icon: 'search',
        },
      ],
      secondaryColTitle: 'Thực hiện',
      secondaryItems: [
        {
          label: 'Đăng ký mặt bằng',
          desc: 'Gửi hồ sơ trực tuyến',
          href: '/su-kien/dang-ky/',
          icon: 'plus',
          accent: true,
        },
        {
          label: 'Quy định & Biểu mẫu',
          desc: 'Hướng dẫn và tài liệu',
          href: '/su-kien/?tab=rules',
          icon: 'file',
        },
      ],
    },
    {
      id: 'led',
      label: 'Màn hình LED',
      icon: 'tv',
      primaryColTitle: 'Thông tin',
      primaryItems: [
        {
          label: 'Quy chuẩn kỹ thuật',
          desc: 'File 3328 × 832 px',
          href: '/led-nha-h/?tab=specs',
          icon: 'file',
        },
        {
          label: 'Lịch trình chiếu',
          desc: 'Theo dõi ngày phát LED',
          href: '/led-nha-h/?tab=schedule',
          icon: 'clock',
        },
      ],
      secondaryColTitle: 'Thực hiện',
      secondaryItems: [
        {
          label: 'Đăng ký Màn hình LED',
          desc: 'Chọn ngày & gửi file 3328×832',
          href: '/led-nha-h/dang-ky/',
          icon: 'plus',
          accent: true,
        },
      ],
    },
    {
      id: 'chup-hinh',
      label: 'Chụp hình sự kiện',
      icon: 'camera',
      primaryColTitle: 'Thông tin',
      primaryItems: [
        {
          label: 'Quy định phối hợp',
          desc: 'Đăng ký qua web trước tối thiểu 7 ngày',
          href: '/chup-hinh/?tab=guide',
          icon: 'file',
        },
        {
          label: 'Lịch chụp & Tra cứu',
          desc: 'Xem lịch chụp và nhận Album ảnh',
          href: '/chup-hinh/?tab=schedule',
          icon: 'clock',
        },
      ],
      secondaryColTitle: 'Thực hiện',
      secondaryItems: [
        {
          label: 'Đăng ký chụp hình',
          desc: 'Gửi lịch sự kiện trực tuyến (0 giấy tờ)',
          href: '/chup-hinh/dang-ky/',
          icon: 'plus',
          accent: true,
        },
      ],
    },
    {
      id: 'nghiep-vu',
      label: 'Nghiệp vụ ICC',
      icon: 'briefcase',
      directHref: user ? undefined : '/gate-icc/',
      badgeDot: Boolean(user),
      primaryColTitle: 'Điều hành',
      primaryItems: user
        ? [
            {
              label: 'Vào hệ thống',
              desc: 'Mở bảng điều khiển /admin/',
              href: '/admin/',
              icon: 'briefcase',
              accent: true,
            },
            ...(isSuperAdmin
              ? [
                  {
                    label: 'Quản trị hệ thống',
                    desc: 'Phân hệ Super Admin',
                    href: '/system-admin/',
                    icon: 'shield' as const,
                  },
                ]
              : []),
            {
              label: 'Đăng xuất',
              desc: staffName ? `Thoát tài khoản ${staffName}` : 'Kết thúc phiên làm việc',
              href: '#logout',
              icon: 'logout',
              danger: true,
              onAction: handleLogout,
            },
          ]
        : [],
      secondaryColTitle: 'Phân hệ',
      secondaryItems: user
        ? [
            {
              label: 'Sự kiện doanh nghiệp',
              desc: 'Quản lý hồ sơ',
              href: '/admin/business/',
              icon: 'calendar',
            },
            {
              label: 'Màn hình LED',
              desc: 'Duyệt lịch chiếu',
              href: '/admin/led/',
              icon: 'tv',
            },
            {
              label: 'Đặt lịch chụp hình',
              desc: 'Duyệt & trả link Album',
              href: '/admin/photo-booking/',
              icon: 'camera',
            },
            {
              label: 'Nhiếp ảnh & Báo cáo',
              desc: 'Lịch tác nghiệp',
              href: '/admin/schedule/',
              icon: 'camera',
            },
          ]
        : [],
    },
  ];

  const megaGroups = rawMegaGroups.filter((g) => {
    if (g.id === 'su-kien' && !portalConfig.general.enableEventMenu) return false;
    if (g.id === 'led' && !portalConfig.general.enableLedMenu) return false;
    if (g.id === 'chup-hinh' && portalConfig.general.enablePhotoMenu === false) return false;
    return true;
  });

  const isGroupActive = (groupId: string) => {
    if (groupId === 'su-kien') {
      return currentPath === '/su-kien' || currentPath.startsWith('/su-kien/');
    }
    if (groupId === 'led') {
      return currentPath === '/led-nha-h' || currentPath.startsWith('/led-nha-h/');
    }
    if (groupId === 'chup-hinh') {
      return currentPath === '/chup-hinh' || currentPath.startsWith('/chup-hinh/');
    }
    if (groupId === 'nghiep-vu') {
      return (
        currentPath.startsWith('/gate-icc') ||
        currentPath.startsWith('/admin') ||
        currentPath.startsWith('/system-admin')
      );
    }
    return false;
  };

  const activeMegaGroup =
    megaGroups.find((g) => g.id === renderedGroupId) || megaGroups[0];
  const isAnyMegaOpen = openDesktopGroup !== null;

  const renderMegaItem = (item: MegaItem) => {
    const inner = (
      <>
        <span className={`iuh-sublink-icon ${item.accent ? 'is-accent' : ''}`}>
          <NavIcon name={item.icon} size={16} />
        </span>
        <span className="iuh-sublink-copy">
          <span className="iuh-sublink-title">
            <span>{item.label}</span>
            {item.external && (
              <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" aria-hidden="true">
                <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
                <polyline points="15 3 21 3 21 9" />
                <line x1="10" y1="14" x2="21" y2="3" />
              </svg>
            )}
          </span>
          <span className="iuh-sublink-desc">{item.desc}</span>
        </span>
      </>
    );

    const cls = `iuh-nav-sublink ${item.accent ? 'is-accent' : ''} ${item.danger ? 'is-danger' : ''}`;
    const closeMenu = () => setOpenDesktopGroup(null);

    if (item.onAction) {
      return (
        <button
          key={item.label}
          type="button"
          role="menuitem"
          className={cls}
          onClick={() => {
            closeMenu();
            item.onAction?.();
          }}
        >
          {inner}
        </button>
      );
    }

    if (item.external) {
      return (
        <a
          key={`${item.href}_${item.label}`}
          href={item.href}
          target="_blank"
          rel="noopener noreferrer"
          role="menuitem"
          className={cls}
          onClick={closeMenu}
        >
          {inner}
        </a>
      );
    }

    return (
      <Link
        key={`${item.href}_${item.label}`}
        href={item.href}
        role="menuitem"
        className={cls}
        onClick={closeMenu}
      >
        {inner}
      </Link>
    );
  };

  const notice = portalConfig.general;
  const noticeStyles =
    notice.portalNoticeLevel === 'danger'
      ? { bg: '#fef2f2', border: '#fecaca', text: '#991b1b' }
      : notice.portalNoticeLevel === 'warn'
        ? { bg: '#fffbeb', border: '#fde68a', text: '#92400e' }
        : { bg: '#eff6ff', border: '#bfdbfe', text: '#1e3a8a' };

  return (
    <>
      <TopBarFlashNews
        accountName={staffName}
        accountEmail={user?.email || null}
        isSuperAdmin={isSuperAdmin}
      />
      {notice.portalNoticeEnabled && notice.portalNoticeText.trim() && (
        <div
          role="status"
          style={{
            background: noticeStyles.bg,
            borderBottom: `1px solid ${noticeStyles.border}`,
            color: noticeStyles.text,
            fontSize: 13,
            fontWeight: 600,
            padding: '8px 16px',
            textAlign: 'center',
          }}
        >
          <span>{notice.portalNoticeText}</span>
          {notice.portalNoticeLink && (
            <Link
              href={notice.portalNoticeLink}
              style={{
                marginLeft: 10,
                textDecoration: 'underline',
                fontWeight: 700,
                color: 'inherit',
              }}
            >
              {notice.portalNoticeLinkLabel || 'Xem chi tiết'} &rarr;
            </Link>
          )}
        </div>
      )}
      <header className="iuh-site-header">
        <div className="iuh-site-header-inner">
        <Link href="/" className="iuh-logo-link" aria-label="Về trang chủ Trạm Truyền thông ICC" title="Về Trang chủ">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/brand/logo-icc-web.png"
            alt="Trường Đại học Công nghiệp TP.HCM - Trung tâm Thông tin Truyền thông"
            className="iuh-logo-img"
          />
        </Link>

        {/* Thanh nav + Khung Mega Menu cố định 1 vị trí duy nhất bên phải */}
        <nav
          ref={navRef}
          className="iuh-nav"
          aria-label="Điều hướng chính"
          onMouseLeave={handleGroupMouseLeave}
        >
          {megaGroups.map((group) => {
            const active = isGroupActive(group.id);
            if (group.directHref) {
              return (
                <Link
                  key={group.id}
                  href={group.directHref}
                  className={`iuh-nav-trigger ${active ? 'active' : ''}`}
                  onMouseEnter={() => {
                    clearHoverTimers();
                    setOpenDesktopGroup(null);
                  }}
                  onClick={() => setOpenDesktopGroup(null)}
                >
                  <span className="iuh-nav-trigger-icon">
                    <NavIcon name={group.icon} size={15} />
                  </span>
                  <span>{group.label}</span>
                </Link>
              );
            }
            const isOpen = openDesktopGroup === group.id;
            return (
              <button
                key={group.id}
                type="button"
                className={`iuh-nav-trigger ${active ? 'active' : ''} ${isOpen ? 'is-open' : ''} ${group.badgeDot ? 'is-signed-in' : ''}`}
                aria-expanded={isOpen}
                aria-haspopup="menu"
                title={
                  group.badgeDot && staffName
                    ? `Đã đăng nhập: ${staffName}`
                    : undefined
                }
                onMouseEnter={() => handleGroupMouseEnter(group.id)}
                onClick={() => handleGroupClickToggle(group.id)}
              >
                <span className="iuh-nav-trigger-icon">
                  <NavIcon name={group.icon} size={15} />
                </span>
                <span>{group.label}</span>
                {group.badgeDot && (
                  <span
                    className="iuh-staff-dot"
                    aria-label="Đã đăng nhập"
                  />
                )}
                <svg
                  width="12"
                  height="12"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="iuh-nav-chevron-icon"
                  aria-hidden="true"
                >
                  <polyline points="6 9 12 15 18 9" />
                </svg>
              </button>
            );
          })}

          <div
            className={`iuh-mega-bridge ${isAnyMegaOpen ? 'is-open' : ''}`}
            aria-hidden={!isAnyMegaOpen}
            onMouseEnter={clearHoverTimers}
          >
            <div
              className="iuh-mega-menu"
              role="menu"
              aria-label={`Mega menu ${activeMegaGroup.label}`}
            >
              <div className="iuh-mega-col">
                <div className="iuh-mega-col-title">{activeMegaGroup.primaryColTitle}</div>
                <div className="iuh-mega-list">
                  {activeMegaGroup.primaryItems.map(renderMegaItem)}
                </div>
              </div>

              <div className="iuh-mega-col iuh-mega-col-secondary">
                <div className="iuh-mega-col-title">{activeMegaGroup.secondaryColTitle}</div>
                <div className="iuh-mega-list">
                  {activeMegaGroup.secondaryItems.map(renderMegaItem)}
                </div>
              </div>
            </div>
          </div>
        </nav>

        <div className="iuh-header-cta-group">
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

      <div className={`iuh-mobile-drawer-wrap ${mobileOpen ? 'is-open' : ''}`} aria-hidden={!mobileOpen}>
        <div className="iuh-mobile-drawer-inner">
          <div className="iuh-mobile-drawer">
            {megaGroups.map((group) => {
              const active = isGroupActive(group.id);
              if (group.directHref) {
                return (
                  <div key={group.id} className="iuh-mobile-group">
                    <Link
                      href={group.directHref}
                      className={`iuh-mobile-acc-btn ${active ? 'active' : ''}`}
                      onClick={() => setMobileOpen(false)}
                    >
                      <span className="iuh-mobile-acc-lead">
                        <NavIcon name={group.icon} size={16} />
                        <span>{group.label}</span>
                      </span>
                    </Link>
                  </div>
                );
              }
              const isExpanded = expandedMobileGroup === group.id;
              const allItems = [...group.primaryItems, ...group.secondaryItems];
              return (
                <div key={group.id} className="iuh-mobile-group">
                  <button
                    type="button"
                    className={`iuh-mobile-acc-btn ${active ? 'active' : ''}`}
                    aria-expanded={isExpanded}
                    onClick={() =>
                      setExpandedMobileGroup((prev) => (prev === group.id ? null : group.id))
                    }
                  >
                    <span className="iuh-mobile-acc-lead">
                      <NavIcon name={group.icon} size={16} />
                      <span>{group.label}</span>
                      {group.badgeDot && (
                        <span className="iuh-staff-dot" aria-label="Đã đăng nhập" />
                      )}
                    </span>
                    <svg
                      width="15"
                      height="15"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.2"
                      className={`iuh-mobile-acc-chevron ${isExpanded ? 'is-open' : ''}`}
                      aria-hidden="true"
                    >
                      <polyline points="6 9 12 15 18 9" />
                    </svg>
                  </button>
                  <div className={`iuh-mobile-acc-panel ${isExpanded ? 'is-open' : ''}`} aria-hidden={!isExpanded}>
                    <div className="iuh-mobile-acc-inner">
                      <div className="iuh-mobile-sublist">
                        {allItems.map((sub) => {
                          const subContent = (
                            <>
                              <span className={`iuh-sublink-icon ${sub.accent ? 'is-accent' : ''}`}>
                                <NavIcon name={sub.icon} size={15} />
                              </span>
                              <span>{sub.label}</span>
                            </>
                          );
                          if (sub.onAction) {
                            return (
                              <button
                                key={sub.label}
                                type="button"
                                className={`iuh-mobile-sublink ${sub.danger ? 'is-danger' : ''}`}
                                onClick={sub.onAction}
                              >
                                {subContent}
                              </button>
                            );
                          }
                          return sub.external ? (
                            <a
                              key={`${sub.href}_${sub.label}`}
                              href={sub.href}
                              target="_blank"
                              rel="noopener noreferrer"
                              className={`iuh-mobile-sublink ${sub.accent ? 'is-accent' : ''}`}
                              onClick={() => setMobileOpen(false)}
                            >
                              {subContent}
                            </a>
                          ) : (
                            <Link
                              key={`${sub.href}_${sub.label}`}
                              href={sub.href}
                              className={`iuh-mobile-sublink ${sub.accent ? 'is-accent' : ''}`}
                              onClick={() => setMobileOpen(false)}
                            >
                              {subContent}
                            </Link>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
      </header>
    </>
  );
}
