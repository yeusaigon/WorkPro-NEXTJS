'use client';

import './public-shell.css';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import { getFirebaseAuth } from '@/lib/firebase';
import { isAuthorizedIccUser } from '@/lib/admin-auth-guard';
import { ICC_EVENT_DRIVE_FOLDER_URL } from '@/lib/event-booking-constants';
import TopBarFlashNews from './TopBarFlashNews';

type MegaItem = {
  label: string;
  desc: string;
  href: string;
  external?: boolean;
  tone?: 'gold' | 'blue' | 'teal' | 'amber' | 'navy';
};

type MegaGroup = {
  id: string;
  label: string;
  href: string;
  align: 'left' | 'right';
  primaryColTitle: string;
  primaryItems: MegaItem[];
  secondaryColTitle: string;
  secondaryItems: MegaItem[];
  featuredCta?: {
    label: string;
    desc: string;
    href: string;
  };
};

export default function PublicHeader() {
  const pathname = usePathname() || '/';
  const currentPath = pathname.replace(/\/+$/, '') || '/';
  const [mobileOpen, setMobileOpen] = useState(false);
  const [openDesktopGroup, setOpenDesktopGroup] = useState<string | null>(null);
  const [expandedMobileGroup, setExpandedMobileGroup] = useState<string | null>(() => {
    if (currentPath.startsWith('/led-nha-h')) return 'led';
    if (currentPath.startsWith('/nghiep-vu')) return 'nghiep-vu';
    return 'su-kien';
  });
  const [user, setUser] = useState<User | null>(null);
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
    return () => {
      if (openTimerRef.current !== null) window.clearTimeout(openTimerRef.current);
      if (closeTimerRef.current !== null) window.clearTimeout(closeTimerRef.current);
    };
  }, []);

  const handleGroupMouseEnter = (groupId: string) => {
    clearHoverTimers();
    // Nếu đang có menu mở sẵn thì chuyển mượt sang nhóm mới, chưa mở thì trễ nhẹ 160ms tránh bật bất ngờ khi lướt chuột ngang
    if (openDesktopGroup !== null) {
      setOpenDesktopGroup(groupId);
      return;
    }
    openTimerRef.current = window.setTimeout(() => {
      setOpenDesktopGroup(groupId);
      openTimerRef.current = null;
    }, 160);
  };

  const handleGroupMouseLeave = () => {
    clearHoverTimers();
    closeTimerRef.current = window.setTimeout(() => {
      setOpenDesktopGroup(null);
      closeTimerRef.current = null;
    }, 160);
  };

  const handleGroupClickToggle = (groupId: string) => {
    clearHoverTimers();
    setOpenDesktopGroup((prev) => (prev === groupId ? null : groupId));
  };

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

  const staffEntryHref = user ? '/admin/' : '/gate-icc/';

  const megaGroups: MegaGroup[] = [
    {
      id: 'su-kien',
      label: 'Mặt bằng sự kiện',
      href: '/su-kien/',
      align: 'left',
      primaryColTitle: 'Tra cứu & Quy chuẩn (22 vị trí)',
      primaryItems: [
        {
          label: 'Lịch mặt bằng tổng hợp',
          desc: 'Bảng 12 vị trí Bàn/Booth & 10 vị trí Backdrop',
          href: '/su-kien/',
          tone: 'navy',
        },
        {
          label: 'Sơ đồ phân khu IUH & NV.Dung',
          desc: 'Bản đồ tương tác toàn hệ thống cơ sở',
          href: '/su-kien/?tab=map',
          tone: 'teal',
        },
        {
          label: 'Tra cứu tiến độ hồ sơ',
          desc: 'Theo dõi 4 bước xử lý theo mã hoặc tên đơn vị',
          href: '/su-kien/?tab=lookup',
          tone: 'blue',
        },
        {
          label: 'Quy định & Biểu mẫu',
          desc: 'Mốc nộp 10 ngày làm việc & phối hợp 3 bên',
          href: '/su-kien/?tab=rules',
          tone: 'amber',
        },
      ],
      secondaryColTitle: 'Thao tác nhanh',
      featuredCta: {
        label: '+ Đăng ký mặt bằng sự kiện',
        desc: 'Chọn vị trí, kiểm tra trùng lịch & nộp hồ sơ trực tuyến',
        href: '/su-kien/dang-ky/',
      },
      secondaryItems: [
        {
          label: 'Kho Hồ sơ mẫu (Google Drive)',
          desc: 'Tải mẫu thư ngỏ, cam kết an toàn & biên bản',
          href: ICC_EVENT_DRIVE_FOLDER_URL,
          external: true,
          tone: 'amber',
        },
        {
          label: 'Lịch sắp diễn ra trên Trang chủ',
          desc: 'Xem nhanh danh sách sự kiện mặt bằng mới nhất',
          href: '/#lich-mat-bang',
          tone: 'navy',
        },
      ],
    },
    {
      id: 'led',
      label: 'Màn hình LED',
      href: '/led-nha-h/',
      align: 'left',
      primaryColTitle: 'Khai thác Màn hình LED Nhà H',
      primaryItems: [
        {
          label: 'Quy chuẩn file 3328 × 832 px',
          desc: 'Hướng dẫn tách 2 vùng & kiểm tra ảnh/video trực tiếp',
          href: '/led-nha-h/?tab=specs',
          tone: 'navy',
        },
        {
          label: 'Lịch trình chiếu Phòng Truyền thống',
          desc: 'Tra cứu khung giờ đã duyệt để tránh trùng lịch',
          href: '/led-nha-h/?tab=schedule',
          tone: 'blue',
        },
      ],
      secondaryColTitle: 'Đăng ký phát sóng',
      featuredCta: {
        label: '+ Đăng ký Màn hình LED',
        desc: 'Gửi link Drive nội dung 3328 × 832 px cho Phòng Truyền thống',
        href: '/led-nha-h/?tab=register',
      },
      secondaryItems: [
        {
          label: 'Lịch Sự kiện hôm nay',
          desc: 'Xem hoạt động đang diễn ra trong ngày tại IUH',
          href: '/#su-kien-hom-nay',
          tone: 'teal',
        },
      ],
    },
    {
      id: 'media',
      label: 'Tin tức & Hình ảnh',
      href: '/#khai-thac-hinh-anh',
      align: 'right',
      primaryColTitle: 'Truy cập nhanh khu vực Trang chủ',
      primaryItems: [
        {
          label: 'Khai thác hình ảnh mới nhất',
          desc: 'Trình chiếu phóng sự ảnh & sao chép liên kết nhanh',
          href: '/#khai-thac-hinh-anh',
          tone: 'navy',
        },
        {
          label: 'Sự kiện hôm nay',
          desc: 'Bảng lịch công tác & hoạt động trong ngày tại Trường',
          href: '/#su-kien-hom-nay',
          tone: 'teal',
        },
        {
          label: 'Lịch mặt bằng sắp diễn ra',
          desc: 'Danh sách đăng ký mặt bằng nổi bật gần nhất',
          href: '/#lich-mat-bang',
          tone: 'blue',
        },
      ],
      secondaryColTitle: 'Cổng Thông tin & Tư liệu ICC',
      secondaryItems: [
        {
          label: 'Kho Ảnh sự kiện ICC',
          desc: 'Truy cập toàn bộ hơn 900 album sự kiện IUH',
          href: 'https://icc.iuh.edu.vn/web/data/hinhanh/',
          external: true,
          tone: 'blue',
        },
        {
          label: 'Trang Tin tức ICC',
          desc: 'Cổng bài viết & phóng sự chính thức của Trung tâm',
          href: 'https://icc.iuh.edu.vn/web/',
          external: true,
          tone: 'navy',
        },
        {
          label: 'Hệ thống Nhận diện Thương hiệu',
          desc: 'Logo chuẩn IUH, bảng màu và quy chuẩn thiết kế',
          href: 'https://icc.iuh.edu.vn/web/he-thong-nhan-dien-thuong-hieu/',
          external: true,
          tone: 'gold',
        },
      ],
    },
    {
      id: 'nghiep-vu',
      label: 'Nghiệp vụ ICC',
      href: '/nghiep-vu/',
      align: 'right',
      primaryColTitle: 'Cổng Điều hành Nội bộ',
      featuredCta: {
        label: user ? 'Mở Bảng điều khiển (/admin/)' : 'Đăng nhập Cổng Nghiệp vụ',
        desc: user
          ? 'Truy cập ngay không gian làm việc nội bộ ICC WorkFlow'
          : 'Dành cho cán bộ, chuyên viên ICC xác thực hovaten@iuh.edu.vn',
        href: staffEntryHref,
      },
      primaryItems: [
        {
          label: 'Giới thiệu 10 phân hệ ICC',
          desc: 'Tổng quan quy trình số hóa công tác Trung tâm',
          href: '/nghiep-vu/',
          tone: 'navy',
        },
        {
          label: 'Cổng Quản trị viên (Allowlist)',
          desc: 'Đăng nhập Google Allowlist dành riêng quản trị hệ thống',
          href: '/gate-icc-admin/',
          tone: 'amber',
        },
      ],
      secondaryColTitle: user ? 'Phân hệ làm việc nhanh' : 'Các phân hệ điều hành',
      secondaryItems: [
        {
          label: 'Điều phối Sự kiện Doanh nghiệp',
          desc: 'Thẩm định hồ sơ, check 3 bên & hậu kiểm',
          href: user ? '/admin/business/' : staffEntryHref,
          tone: 'blue',
        },
        {
          label: 'Kiểm duyệt Màn hình LED Nhà H',
          desc: 'Duyệt file 3328 × 832 px & khóa khung giờ',
          href: user ? '/admin/led/' : staffEntryHref,
          tone: 'teal',
        },
        {
          label: 'Nhiếp ảnh & Báo cáo tháng',
          desc: 'Đồng bộ lịch tác nghiệp, tin bài & xuất Word',
          href: user ? '/admin/schedule/' : staffEntryHref,
          tone: 'navy',
        },
      ],
    },
  ];

  const isGroupActive = (group: MegaGroup) => {
    if (group.id === 'su-kien') {
      return currentPath === '/su-kien' || currentPath.startsWith('/su-kien/');
    }
    if (group.id === 'led') {
      return currentPath === '/led-nha-h' || currentPath.startsWith('/led-nha-h/');
    }
    if (group.id === 'nghiep-vu') {
      return (
        currentPath === '/nghiep-vu' ||
        currentPath.startsWith('/gate-icc') ||
        currentPath.startsWith('/admin')
      );
    }
    return false;
  };

  const handleLogout = async () => {
    await signOut(getFirebaseAuth());
    setMobileOpen(false);
  };

  const renderLinkItem = (item: MegaItem, onDone?: () => void) => {
    const content = (
      <>
        <span className="iuh-sublink-dot" aria-hidden="true" />
        <span className="iuh-sublink-copy">
          <span className="iuh-sublink-title">
            <span>{item.label}</span>
            {item.external && (
              <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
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

    if (item.external) {
      return (
        <a
          key={`${item.href}_${item.label}`}
          href={item.href}
          target="_blank"
          rel="noopener noreferrer"
          role="menuitem"
          className={`iuh-nav-sublink tone-${item.tone || 'navy'}`}
          onClick={onDone}
        >
          {content}
        </a>
      );
    }

    return (
      <Link
        key={`${item.href}_${item.label}`}
        href={item.href}
        role="menuitem"
        className={`iuh-nav-sublink tone-${item.tone || 'navy'}`}
        onClick={onDone}
      >
        {content}
      </Link>
    );
  };

  return (
    <header className="iuh-site-header">
      <TopBarFlashNews />
      <div className="iuh-site-header-inner">
        <Link href="/" className="iuh-logo-link" aria-label="Về trang chủ Trạm Truyền thông ICC" title="Về Trang chủ">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/brand/logo-icc-web.png"
            alt="Trường Đại học Công nghiệp TP.HCM - Trung tâm Thông tin Truyền thông"
            className="iuh-logo-img"
          />
        </Link>

        <nav ref={navRef} className="iuh-nav" aria-label="Điều hướng chính">
          {megaGroups.map((group) => {
            const active = isGroupActive(group);
            const isOpen = openDesktopGroup === group.id;
            return (
              <div
                key={group.id}
                className={`iuh-nav-group ${isOpen ? 'is-open' : ''}`}
                onMouseEnter={() => handleGroupMouseEnter(group.id)}
                onMouseLeave={handleGroupMouseLeave}
              >
                <button
                  type="button"
                  className={`iuh-nav-link iuh-nav-trigger ${active ? 'active' : ''} ${isOpen ? 'is-open' : ''}`}
                  aria-expanded={isOpen}
                  aria-haspopup="menu"
                  onClick={() => handleGroupClickToggle(group.id)}
                >
                  <span>{group.label}</span>
                  <svg
                    width="13"
                    height="13"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.3"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="iuh-nav-chevron-icon"
                    aria-hidden="true"
                  >
                    <polyline points="6 9 12 15 18 9" />
                  </svg>
                </button>

                <div
                  className={`iuh-mega-bridge align-${group.align} ${isOpen ? 'is-open' : ''}`}
                  aria-hidden={!isOpen}
                >
                  <div
                    className="iuh-mega-menu"
                    role="menu"
                    aria-label={`Mega menu ${group.label}`}
                  >
                    <div className="iuh-mega-col">
                      <div className="iuh-mega-col-title">{group.primaryColTitle}</div>
                      {group.featuredCta && group.id === 'nghiep-vu' && (
                        <Link
                          href={group.featuredCta.href}
                          role="menuitem"
                          className="iuh-mega-featured"
                          onClick={() => setOpenDesktopGroup(null)}
                        >
                          <span className="iuh-mega-featured-title">{group.featuredCta.label}</span>
                          <span className="iuh-mega-featured-desc">{group.featuredCta.desc}</span>
                        </Link>
                      )}
                      <div className="iuh-mega-list">
                        {group.primaryItems.map((item) =>
                          renderLinkItem(item, () => setOpenDesktopGroup(null))
                        )}
                      </div>
                    </div>

                    <div className="iuh-mega-col iuh-mega-col-secondary">
                      <div className="iuh-mega-col-title">{group.secondaryColTitle}</div>
                      {group.featuredCta && group.id !== 'nghiep-vu' && (
                        <Link
                          href={group.featuredCta.href}
                          role="menuitem"
                          className="iuh-mega-featured"
                          onClick={() => setOpenDesktopGroup(null)}
                        >
                          <span className="iuh-mega-featured-title">{group.featuredCta.label}</span>
                          <span className="iuh-mega-featured-desc">{group.featuredCta.desc}</span>
                        </Link>
                      )}
                      <div className="iuh-mega-list">
                        {group.secondaryItems.map((item) =>
                          renderLinkItem(item, () => setOpenDesktopGroup(null))
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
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

      <div className={`iuh-mobile-drawer-wrap ${mobileOpen ? 'is-open' : ''}`} aria-hidden={!mobileOpen}>
        <div className="iuh-mobile-drawer-inner">
          <div className="iuh-mobile-drawer">
            {megaGroups.map((group) => {
              const isExpanded = expandedMobileGroup === group.id;
              const active = isGroupActive(group);
              const allItems: MegaItem[] = [
                ...(group.featuredCta
                  ? [{ label: group.featuredCta.label, desc: group.featuredCta.desc, href: group.featuredCta.href, tone: 'gold' as const }]
                  : []),
                ...group.primaryItems,
                ...group.secondaryItems,
              ];
              return (
                <div key={group.id} className="iuh-mobile-group">
                  <button
                    type="button"
                    className={`iuh-mobile-nav-link iuh-mobile-acc-btn ${active ? 'active' : ''}`}
                    aria-expanded={isExpanded}
                    onClick={() =>
                      setExpandedMobileGroup((prev) => (prev === group.id ? null : group.id))
                    }
                  >
                    <span>{group.label}</span>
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
                        {allItems.map((sub) =>
                          sub.external ? (
                            <a
                              key={`${sub.href}_${sub.label}`}
                              href={sub.href}
                              target="_blank"
                              rel="noopener noreferrer"
                              className={`iuh-mobile-sublink tone-${sub.tone || 'navy'}`}
                              onClick={() => setMobileOpen(false)}
                            >
                              <span className="iuh-sublink-dot" aria-hidden="true" />
                              <span>{sub.label}</span>
                            </a>
                          ) : (
                            <Link
                              key={`${sub.href}_${sub.label}`}
                              href={sub.href}
                              className={`iuh-mobile-sublink tone-${sub.tone || 'navy'}`}
                              onClick={() => setMobileOpen(false)}
                            >
                              <span className="iuh-sublink-dot" aria-hidden="true" />
                              <span>{sub.label}</span>
                            </Link>
                          )
                        )}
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
  );
}
