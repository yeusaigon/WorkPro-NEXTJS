'use client';

import './page.css';
import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import { getFirebaseAuth } from '@/lib/firebase';

export default function HomePage() {
  const [user, setUser] = useState<any>(null);
  const [year] = useState(new Date().getFullYear());
  const [copiedLink, setCopiedLink] = useState(false);

  useEffect(() => {
    const auth = getFirebaseAuth();
    const unsubscribe = onAuthStateChanged(auth, (u) => {
      setUser(u);
    });
    return () => unsubscribe();
  }, []);

  const handleLogout = () => signOut(getFirebaseAuth());

  const handleCopySample = () => {
    navigator.clipboard.writeText('https://photos.app.goo.gl/gRLn8NLKwVZ3KmAT8');
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  return (
    <div className="landing-root">
      {/* ─── 1. Header Trạm Truyền thông ICC (Chuẩn https://icc.appsviet.com/) ─── */}
      <header className="oneui-header">
        <div className="oneui-header-inner">
          <Link href="/" className="oneui-brand-link" aria-label="Về trang chủ ICC WorkFlow">
            <Image
              src="/assets/logo-icc-white.png"
              alt="ICC – Đại học Công nghiệp TP.HCM"
              width={340}
              height={48}
              priority
              className="brand-logo-img"
            />
          </Link>

          <nav className="oneui-nav-links" aria-label="Menu điều hướng chính">
            <Link href="/" className="oneui-nav-item active">
              Trang chủ
            </Link>
            <Link href="/admin/schedule/" className="oneui-nav-item">
              Lịch trực
            </Link>
            <Link href="/admin/report/" className="oneui-nav-item">
              Báo cáo
            </Link>
            <Link href="/admin/ctv/" className="oneui-nav-item">
              Cộng tác viên
            </Link>
            <Link href="/admin/news/" className="oneui-nav-item">
              Tin tức
            </Link>
          </nav>

          <div className="oneui-header-actions">
            {user ? (
              <div className="oneui-user-pill">
                <span className="sync-dot" />
                <span className="oneui-user-name">{user.displayName || 'Chuyên viên ICC'}</span>
                <span className="oneui-user-sep" />
                <button
                  type="button"
                  onClick={handleLogout}
                  className="oneui-logout-btn"
                  title="Đăng xuất"
                >
                  Đăng xuất
                </button>
              </div>
            ) : (
              <Link href="/login/" className="oneui-login-btn">
                Đăng nhập
              </Link>
            )}
          </div>
        </div>
      </header>

      {/* ─── 2. Tiêu đề hệ thống ─── */}
      <section className="hero-section">
        <div className="hero-glow-back" />
        <div className="hero-grid-pattern" />

        <div className="hero-container">
          <div className="hero-badge">
            <span className="hero-badge-dot" />
            <span>Trung tâm Thông tin - Truyền thông (ICC) • Trường Đại học Công nghiệp TP.HCM</span>
          </div>

          <h1 className="hero-headline">
            Trạm Tác nghiệp & Quản trị ICC WorkFlow
          </h1>

          <p className="hero-description">
            Hệ thống quản lý lịch tác nghiệp nhiếp ảnh, kho 894+ album sự kiện, chấm công cộng tác viên và tổng hợp báo cáo công tác tháng chuyên viên.
          </p>
        </div>
      </section>

      {/* ─── 3. Bảng Lối tắt tác nghiệp ─── */}
      <section className="dock-section">
        <div className="dock-container">
          <div className="dock-header">
            <h2 className="dock-title">Phân hệ tác nghiệp</h2>
            <p className="dock-sub">Chọn phân hệ chuyên trách để bắt đầu công việc</p>
          </div>

          <div className="island-dock">
            <Link href="/admin/schedule/" className="dock-item">
              <div className="dock-icon schedule">
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
                  <line x1="16" y1="2" x2="16" y2="6" />
                  <line x1="8" y1="2" x2="8" y2="6" />
                  <line x1="3" y1="10" x2="21" y2="10" />
                </svg>
              </div>
              <span className="dock-label">Lịch Nhiếp ảnh</span>
              <span className="dock-hint">894 album sự kiện</span>
            </Link>

            <Link href="/admin/report/" className="dock-item">
              <div className="dock-icon report">
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z" />
                  <polyline points="14 2 14 8 20 8" />
                  <line x1="16" y1="13" x2="8" y2="13" />
                  <line x1="16" y1="17" x2="8" y2="17" />
                  <line x1="10" y1="9" x2="8" y2="9" />
                </svg>
              </div>
              <span className="dock-label">Báo cáo tháng</span>
              <span className="dock-hint">Xuất file Word .docx</span>
            </Link>

            <Link href="/admin/ctv/" className="dock-item">
              <div className="dock-icon ctv">
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
                  <circle cx="9" cy="7" r="4" />
                  <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
                  <path d="M16 3.13a4 4 0 0 1 0 7.75" />
                </svg>
              </div>
              <span className="dock-label">Cộng tác viên</span>
              <span className="dock-hint">Bảng chấm công</span>
            </Link>

            <Link href="/admin/news/" className="dock-item">
              <div className="dock-icon news">
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M4 22h16a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2H8a2 2 0 0 0-2 2v16a2 2 0 0 1-2 2Zm0 0a2 2 0 0 1-2-2v-9c0-1.1.9-2 2-2h2" />
                  <path d="M18 14h-8" />
                  <path d="M15 18h-5" />
                  <path d="M10 6h8v4h-8V6Z" />
                </svg>
              </div>
              <span className="dock-label">Tin tức IUH</span>
              <span className="dock-hint">Cào tin iuh.edu.vn</span>
            </Link>

            <Link href="/admin/video/" className="dock-item">
              <div className="dock-icon video">
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <polygon points="23 7 16 12 23 17 23 7" />
                  <rect x="1" y="5" width="15" height="14" rx="2" ry="2" />
                </svg>
              </div>
              <span className="dock-label">Sản xuất Video</span>
              <span className="dock-hint">Kịch bản & tiến độ</span>
            </Link>

            <Link href="/admin/union/" className="dock-item">
              <div className="dock-icon union">
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
                </svg>
              </div>
              <span className="dock-label">Tổ Công đoàn</span>
              <span className="dock-hint">Đoàn phí & hoạt động</span>
            </Link>
          </div>
        </div>
      </section>

      {/* ─── 4. Tiện ích thực tế: Album ảnh sự kiện gần nhất (Spotlight Media Card) ─── */}
      <section className="live-feed-section">
        <div className="live-feed-container">
          <div className="live-feed-header">
            <span className="live-feed-badge">Kho Tư liệu Nhiếp ảnh Sự kiện</span>
            <h3 className="live-feed-title">Album ảnh sự kiện gần nhất</h3>
          </div>

          <div className="spotlight-media-card">
            {/* Hình ảnh đại diện sự kiện */}
            <div className="spotlight-image-wrap">
              <img
                src="/images/latest-event-cover.jpg"
                alt="Lễ Bế giảng Viện TCKT"
                className="spotlight-cover-img"
              />
              <div className="spotlight-overlay" />
              <div className="spotlight-floating-badges">
                <span className="spotlight-count-pill">
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/>
                    <circle cx="12" cy="13" r="4"/>
                  </svg>
                  1,088 ảnh
                </span>
                <span className="spotlight-live-pill">
                  <span className="spotlight-live-dot" />
                  Mới nhất
                </span>
              </div>
            </div>

            {/* Chi tiết & Lối tắt tác nghiệp nhanh */}
            <div className="spotlight-content">
              <div className="spotlight-category-strip">
                <span className="spotlight-cat-tag">Lễ Khai giảng & Tốt nghiệp</span>
                <span className="spotlight-session-tag">Buổi sáng • 07:30</span>
              </div>

              <h4 className="spotlight-event-title">
                Lễ Bế giảng và Trao bằng Tốt nghiệp IUH năm 2026 Viện Tài chính Kế toán
              </h4>

              <div className="spotlight-meta-row">
                <span className="spotlight-meta-item">
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <rect x="3" y="4" width="18" height="18" rx="2" ry="2"/>
                    <line x1="16" y1="2" x2="16" y2="6"/>
                    <line x1="8" y1="2" x2="8" y2="6"/>
                    <line x1="3" y1="10" x2="21" y2="10"/>
                  </svg>
                  27/11/2026
                </span>
                <span className="spotlight-meta-dot">•</span>
                <span className="spotlight-meta-item">
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/>
                    <circle cx="12" cy="10" r="3"/>
                  </svg>
                  Hội trường E4
                </span>
              </div>

              <div className="spotlight-actions">
                <a
                  href="https://photos.app.goo.gl/gRLn8NLKwVZ3KmAT8"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="spotlight-btn-photos"
                >
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
                    <polyline points="15 3 21 3 21 9" />
                    <line x1="10" y1="14" x2="21" y2="3" />
                  </svg>
                  Google Photos
                </a>

                <a
                  href="https://icc.iuh.edu.vn/web/27-11-2026-le-be-giang-va-trao-bang-tot-nghiep-iuh-nam-2026-vien-tai-chinh-ke-toan-buoi-sang/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="spotlight-btn-web"
                >
                  Bài viết ICC
                </a>

                <button
                  type="button"
                  onClick={handleCopySample}
                  className={`spotlight-btn-copy ${copiedLink ? 'copied' : ''}`}
                >
                  {copiedLink ? (
                    <>
                      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                        <polyline points="20 6 9 17 4 12" />
                      </svg>
                      Đã sao chép!
                    </>
                  ) : (
                    <>
                      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <rect x="9" y="9" width="13" height="13" rx="2" ry="2"/>
                        <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>
                      </svg>
                      Sao chép link
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ─── 5. Chân trang Chuẩn Trạm Truyền thông ICC (Mô phỏng đồ họa từ icc.iuh.edu.vn) ─── */}
      <footer className="iuh-footer">
        {/* Lớp hoa văn Vector nền mô phỏng dải sóng đồ họa nhận diện ICC */}
        <div className="iuh-footer-vector-bg" aria-hidden="true">
          <svg viewBox="0 0 1440 280" fill="none" preserveAspectRatio="none" className="iuh-footer-svg-wave">
            <path
              d="M0 160C240 80 480 220 720 140C960 60 1200 200 1440 120V280H0V160Z"
              fill="url(#footer-wave-grad)"
              opacity="0.05"
            />
            <path
              d="M0 200C300 120 600 260 900 180C1200 100 1350 220 1440 160V280H0V200Z"
              fill="url(#footer-wave-grad-2)"
              opacity="0.04"
            />
            <defs>
              <linearGradient id="footer-wave-grad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#fcb625" />
                <stop offset="100%" stopColor="#8ed8f8" />
              </linearGradient>
              <linearGradient id="footer-wave-grad-2" x1="100%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#8ed8f8" />
                <stop offset="100%" stopColor="#ffffff" />
              </linearGradient>
            </defs>
          </svg>
        </div>

        <div className="iuh-footer-inner">
          <div className="iuh-footer-grid">
            {/* Cột 1: Thông tin cơ quan */}
            <div className="iuh-footer-col col-main">
              <div className="iuh-footer-brand">
                <h3 className="iuh-school-title">ĐẠI HỌC CÔNG NGHIỆP TP. HỒ CHÍ MINH</h3>
                <p className="iuh-center-subtitle">TRUNG TÂM THÔNG TIN - TRUYỀN THÔNG (ICC)</p>
              </div>
              <div className="iuh-contact-list">
                <div className="iuh-contact-item">
                  <div className="icon-wrap">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
                    </svg>
                  </div>
                  <div className="text-wrap">
                    <span>Tầng 4, Tòa nhà T, Số 12 Nguyễn Văn Bảo, Phường Hạnh Thông, Quận Gò Vấp, TP. Hồ Chí Minh</span>
                  </div>
                </div>
                <div className="iuh-contact-item">
                  <div className="icon-wrap">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" />
                    </svg>
                  </div>
                  <div className="text-wrap">
                    <span>Điện thoại: (028) 38940 390 · Nội bộ: 829 &amp; 111</span>
                  </div>
                </div>
                <div className="iuh-contact-item">
                  <div className="icon-wrap">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                    </svg>
                  </div>
                  <div className="text-wrap">
                    <span>Email: <a href="mailto:dhcn@iuh.edu.vn">dhcn@iuh.edu.vn</a> · <a href="mailto:icc@iuh.edu.vn">icc@iuh.edu.vn</a></span>
                  </div>
                </div>
              </div>
            </div>

            {/* Cột 2: Hệ thống truyền thông */}
            <div className="iuh-footer-col col-links">
              <h4 className="iuh-col-title">HỆ THỐNG TRUYỀN THÔNG</h4>
              <ul className="iuh-links-list">
                <li><a href="https://iuh.edu.vn" target="_blank" rel="noopener noreferrer">Cổng thông tin IUH (iuh.edu.vn) ↗</a></li>
                <li><a href="https://icc.iuh.edu.vn/web/" target="_blank" rel="noopener noreferrer">Cổng tin tức &amp; Hoạt động ICC ↗</a></li>
                <li><a href="https://eoffice.iuh.edu.vn" target="_blank" rel="noopener noreferrer">Hệ thống E-Office IUH ↗</a></li>
                <li><a href="https://sv.iuh.edu.vn" target="_blank" rel="noopener noreferrer">Cổng thông tin Sinh viên ↗</a></li>
              </ul>
            </div>

            {/* Cột 3: Đồ họa Vector Kết nối Truyền thông (Mô phỏng đồ họa từ site ICC) */}
            <div className="iuh-footer-col col-media-hub">
              <h4 className="iuh-col-title">KẾT NỐI TRUYỀN THÔNG</h4>
              <div className="icc-vector-card">
                <div className="icc-vector-head">
                  <div className="icc-vector-icon">
                    <svg viewBox="0 0 36 36" fill="none" xmlns="http://www.w3.org/2000/svg">
                      <rect width="36" height="36" rx="8" fill="rgba(252, 182, 37, 0.12)" stroke="#fcb625" strokeWidth="1.2" />
                      <circle cx="18" cy="18" r="7" stroke="#fcb625" strokeWidth="1.6" />
                      <circle cx="18" cy="18" r="3" fill="#fcb625" />
                      <path d="M12 9.5L14.5 7H21.5L24 9.5" stroke="#fcb625" strokeWidth="1.4" strokeLinecap="round" />
                      <path d="M26.5 13.5V14" stroke="#8ed8f8" strokeWidth="2" strokeLinecap="round" />
                      <path d="M9 27C11.5 24.5 14.5 23.5 18 23.5C21.5 23.5 24.5 24.5 27 27" stroke="#8ed8f8" strokeWidth="1.2" strokeLinecap="round" strokeDasharray="2 2" />
                    </svg>
                  </div>
                  <div>
                    <div className="icc-vector-title">TRUYỀN THÔNG SỐ ICC</div>
                    <div className="icc-vector-sub">Cổng kết nối nội dung số đa nền tảng</div>
                  </div>
                </div>

                <div className="icc-social-channels">
                  <a
                    href="https://www.facebook.com/iccenter.iuh"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="icc-social-item fb"
                  >
                    <svg viewBox="0 0 24 24" fill="currentColor" width="17" height="17">
                      <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z"/>
                    </svg>
                    <div className="icc-social-meta">
                      <span className="channel-name">Fanpage ICC IUH</span>
                      <span className="channel-tag">facebook.com/iccenter.iuh</span>
                    </div>
                    <span className="channel-arrow">↗</span>
                  </a>

                  <a
                    href="https://icc.iuh.edu.vn/web/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="icc-social-item portal"
                  >
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="17" height="17">
                      <circle cx="12" cy="12" r="10" />
                      <line x1="2" y1="12" x2="22" y2="12" />
                      <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
                    </svg>
                    <div className="icc-social-meta">
                      <span className="channel-name">Trang tin tức ICC</span>
                      <span className="channel-tag">icc.iuh.edu.vn</span>
                    </div>
                    <span className="channel-arrow">↗</span>
                  </a>
                </div>
              </div>
            </div>
          </div>

          {/* Dải chân trang */}
          <div className="iuh-bottom-bar">
            <div className="iuh-stats-summary">
              <span className="stat-label-footer">Hệ thống thông tin phục vụ nội bộ ICC</span>
            </div>
            <div className="iuh-copyright-text">
              Bản quyền &copy; {year} Phan Minh Trí. Phát triển bởi{' '}
              <a href="https://www.appsviet.com/" target="_blank" rel="noopener noreferrer">
                AppsViet Projects
              </a>.
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
