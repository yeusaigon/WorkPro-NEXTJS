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
      {/* ─── 1. Thanh điều hướng nổi dạng Đảo (Chỉ hiển thị nhận diện & Trạng thái tài khoản) ─── */}
      <div className="island-nav-wrapper">
        <header className="island-nav">
          <div className="island-brand">
            <Image
              src="/iuh-logo.svg"
              alt="IUH"
              width={150}
              height={46}
              priority
              className="island-logo"
            />
            <span className="island-divider" />
            <div className="island-brand-text">
              <span className="island-app-title">ICC WorkFlow</span>
              <span className="island-unit-badge">IUH</span>
            </div>
          </div>

          <div className="island-actions">
            {user ? (
              <div className="island-user-pill">
                <img
                  src={user.photoURL || undefined}
                  alt=""
                  className="island-avatar"
                  referrerPolicy="no-referrer"
                />
                <span className="island-user-name">{user.displayName || 'Chuyên viên ICC'}</span>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="island-logout-btn"
                  title="Đăng xuất"
                >
                  <svg width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a2 2 0 01-2 2H6a2 2 0 01-2-2V7a2 2 0 012-2h5a2 2 0 012 2v1" />
                  </svg>
                </button>
              </div>
            ) : (
              <div className="island-guest-actions">
                <Link href="/login/" className="island-btn-primary">
                  Đăng nhập
                </Link>
              </div>
            )}
          </div>
        </header>
      </div>

      {/* ─── 2. Tiêu đề hệ thống (Gọn gàng, không nút bấm trùng lặp với Dock) ─── */}
      <section className="hero-section">
        <div className="hero-glow-back" />
        <div className="hero-grid-pattern" />

        <div className="hero-container">
          <div className="hero-badge">
            <span className="hero-badge-dot" />
            <span>Trung tâm Thông tin - Truyền thông • Trường Đại học Công nghiệp TP.HCM</span>
          </div>

          <h1 className="hero-headline">
            Cổng Tác nghiệp & Quản trị ICC WorkFlow
          </h1>

          <p className="hero-description">
            Hệ thống quản lý lịch tác nghiệp nhiếp ảnh, kho 894+ album sự kiện, chấm công cộng tác viên và tổng hợp báo cáo công tác tháng chuyên viên.
          </p>
        </div>
      </section>

      {/* ─── 3. Bảng Lối tắt tác nghiệp (6 phân hệ duy nhất, không trùng lặp) ─── */}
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
            <span className="live-feed-badge">Kho ảnh ICC • Cập nhật tự động</span>
            <h3 className="live-feed-title">Album ảnh sự kiện gần nhất</h3>
            <p className="live-feed-desc">
              Trích xuất trực tiếp link Google Photos và bài viết web để gửi nhanh cho các đơn vị, Khoa/Viện.
            </p>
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

      {/* ─── 5. Chân trang Tinh gọn ─── */}
      <footer className="footer-section">
        <p className="footer-text">
          Bản quyền &copy; {year} Phan Minh Trí. Phát triển bởi{' '}
          <a href="https://www.appsviet.com/" target="_blank" rel="noopener noreferrer">
            AppsViet Projects
          </a>.
        </p>
      </footer>
    </div>
  );
}
