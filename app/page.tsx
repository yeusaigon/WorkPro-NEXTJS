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
      {/* ─── 1. Island Floating Navigation ─── */}
      <div className="island-nav-wrapper">
        <header className="island-nav">
          <div className="island-brand">
            <Image
              src="/iuh-logo.svg"
              alt="IUH"
              width={160}
              height={50}
              priority
              className="island-logo"
            />
            <span className="island-divider" />
            <div className="island-brand-text">
              <span className="island-app-title">WorkPro</span>
              <span className="island-unit-badge">ICC IUH</span>
            </div>
          </div>

          <nav className="island-links">
            <a href="#bento" className="island-link">Khám phá tính năng</a>
            <a href="#dock" className="island-link">Lối tắt tác nghiệp</a>
            <a href="#metrics" className="island-link">Năng lực hệ thống</a>
          </nav>

          <div className="island-actions">
            {user ? (
              <div className="island-user-pill">
                <img
                  src={user.photoURL || undefined}
                  alt=""
                  className="island-avatar"
                  referrerPolicy="no-referrer"
                />
                <span className="island-user-name">{user.displayName || 'Chuyên viên'}</span>
                <Link href="/admin/dashboard/" className="island-btn-workspace">
                  Khu vực làm việc
                </Link>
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
                <Link href="/login/" className="island-btn-ghost">
                  Đăng nhập
                </Link>
                <Link href="/login/" className="island-btn-primary">
                  Vào hệ thống
                </Link>
              </div>
            )}
          </div>
        </header>
      </div>

      {/* ─── 2. Hero Section ─── */}
      <section className="hero-section">
        <div className="hero-glow-back" />
        <div className="hero-grid-pattern" />

        <div className="hero-container">
          <div className="hero-badge">
            <span className="hero-badge-dot" />
            <span>Hệ điều hành Tác nghiệp & Báo cáo • Trung tâm Thông tin - Truyền thông ICC</span>
          </div>

          <h1 className="hero-headline">
            Điều hành thông minh.<br />
            <span className="hero-headline-accent">Báo cáo chuẩn xác trong tích tắc.</span>
          </h1>

          <p className="hero-description">
            Nền tảng số hóa hợp nhất dành riêng cho đội ngũ Trung tâm Thông tin - Truyền thông (ICC), Trường Đại học Công nghiệp TP.HCM. Tự động hóa lịch tác nghiệp nhiếp ảnh, kết nối kho 894+ album sự kiện và xuất file báo cáo chuẩn văn bản hành chính.
          </p>

          <div className="hero-cta-group">
            <Link href={user ? '/admin/dashboard/' : '/login/'} className="btn-hero-primary">
              <span>{user ? 'Truy cập Bảng điều hành' : 'Bắt đầu sử dụng ngay'}</span>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M5 12h14" />
                <path d="m12 5 7 7-7 7" />
              </svg>
            </Link>

            <a href="#bento" className="btn-hero-secondary">
              <span>Xem mô phỏng tính năng</span>
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="m6 9 6 6 6-6" />
              </svg>
            </a>
          </div>

          {/* Quick Metrics Bar under Hero */}
          <div className="hero-stats-strip">
            <div className="hero-stat-item">
              <span className="hero-stat-val">894+</span>
              <span className="hero-stat-desc">Album ảnh sự kiện đã lưu trữ</span>
            </div>
            <span className="hero-stat-sep" />
            <div className="hero-stat-item">
              <span className="hero-stat-val">100%</span>
              <span className="hero-stat-desc">Khớp nối đúng buổi sáng/chiều & đơn vị</span>
            </div>
            <span className="hero-stat-sep" />
            <div className="hero-stat-item">
              <span className="hero-stat-val">1-Click</span>
              <span className="hero-stat-desc">Xuất file Word chuẩn mẫu chuyên viên ICC</span>
            </div>
            <span className="hero-stat-sep" />
            <div className="hero-stat-item">
              <span className="hero-stat-val">24/7</span>
              <span className="hero-stat-desc">Đồng bộ tự động từ cổng ICC Web</span>
            </div>
          </div>
        </div>
      </section>

      {/* ─── 3. Bento Grid Showcase ─── */}
      <section id="bento" className="bento-section">
        <div className="bento-header">
          <div className="section-eyebrow">Năng lực thực tế</div>
          <h2 className="section-title">Giao diện điều hành thế hệ mới</h2>
          <p className="section-subtitle">
            Mọi nghiệp vụ của chuyên viên được trực quan hóa, tinh gọn và tối ưu hóa cho tốc độ xử lý nhanh nhất.
          </p>
        </div>

        <div className="bento-grid">
          {/* Card 1: Báo cáo công tác tháng tự động (Span 7 cols) */}
          <div className="bento-card bento-card-large">
            <div className="bento-card-meta">
              <span className="bento-card-tag">Báo cáo hành chính chuẩn mực</span>
              <h3 className="bento-card-title">Bộ máy Báo cáo tháng tự động 1-Click</h3>
              <p className="bento-card-desc">
                Tự động quét Google Sheet cả tháng, gom dải ngày tác nghiệp thông minh và xuất trực tiếp file Word (.docx) đúng theo thể thức văn bản nội bộ ICC.
              </p>
            </div>

            {/* Document Mockup Widget */}
            <div className="mockup-document">
              <div className="mockup-doc-header">
                <div className="mockup-doc-col-left">
                  <div className="mockup-doc-unit">TRƯỜNG ĐH CÔNG NGHIỆP TP.HCM</div>
                  <div className="mockup-doc-center">TRUNG TÂM THÔNG TIN - TRUYỀN THÔNG</div>
                  <div className="mockup-doc-num">Số:      /BC-TTTT-TT</div>
                </div>
                <div className="mockup-doc-col-right">
                  <div className="mockup-doc-country">CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</div>
                  <div className="mockup-doc-motto">Độc lập - Tự do - Hạnh phúc</div>
                  <div className="mockup-doc-date">TP. Hồ Chí Minh, ngày 02 tháng 12 năm 2026</div>
                </div>
              </div>

              <div className="mockup-doc-heading">
                BÁO CÁO CÔNG TÁC THÁNG 11 NĂM 2026
              </div>

              <div className="mockup-doc-content">
                <div className="mockup-doc-p">
                  <b>I. KẾT QUẢ THỰC HIỆN CÔNG TÁC:</b>
                </div>
                <div className="mockup-doc-p-indent">
                  - <b>Chụp hình tháng 11/2026:</b> Lễ Bế giảng và Trao bằng Tốt nghiệp Viện Tài chính Kế toán (27/11); Lễ bàn giao xe ô tô An Sương (26/11); Lễ Bế giảng Khoa CNTT (25/11); Lễ Bế giảng Khoa Công nghệ Hóa học (23/11)...
                </div>
              </div>

              <div className="mockup-doc-footer-action">
                <span className="mockup-pill-ready">Đã định dạng chuẩn font Times New Roman 13pt</span>
                <Link href="/admin/report/" className="mockup-btn-word">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                    <polyline points="7 10 12 15 17 10" />
                    <line x1="12" y1="15" x2="12" y2="3" />
                  </svg>
                  Tải file Word (.docx) chuẩn mẫu
                </Link>
              </div>
            </div>
          </div>

          {/* Card 2: Kho ảnh sự kiện & Ghép nối Google Photos (Span 5 cols) */}
          <div className="bento-card bento-card-medium">
            <div className="bento-card-meta">
              <span className="bento-card-tag">Team Nhiếp ảnh & Media</span>
              <h3 className="bento-card-title">Kho 894+ Album & Ghép nối thông minh</h3>
              <p className="bento-card-desc">
                Nhận diện chính xác 100% link Google Photos và bài viết web theo ngày, đơn vị và ca tác nghiệp sáng/chiều.
              </p>
            </div>

            {/* Photo Card Mockup */}
            <div className="mockup-photo-card">
              <div className="mockup-photo-top-bar">
                <span className="mockup-photo-tag">Kho ảnh ICC</span>
                <span className="mockup-photo-status">Chính xác 100%</span>
                <span className="mockup-photo-count">1,088 ảnh</span>
              </div>

              <div className="mockup-photo-title">
                Lễ Bế giảng và Trao bằng Tốt nghiệp IUH năm 2026 Viện Tài chính Kế toán (Buổi sáng)
              </div>

              <div className="mockup-photo-date">
                Ngày: 27/11/2026 • Địa điểm: Hội trường E4 • Ca: 07:30
              </div>

              <div className="mockup-photo-actions">
                <a
                  href="https://photos.app.goo.gl/gRLn8NLKwVZ3KmAT8"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mockup-btn-photo-link"
                >
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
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
                  className="mockup-btn-web-link"
                >
                  Bài viết ICC
                </a>

                <button
                  type="button"
                  onClick={handleCopySample}
                  className="mockup-btn-copy"
                >
                  {copiedLink ? 'Đã copy!' : 'Copy link'}
                </button>
              </div>

              <div className="mockup-photo-sync-indicator">
                <span className="mockup-live-dot" />
                <span>Tự động cập nhật từ icc.iuh.edu.vn sau 1 - 2 ngày đăng bài</span>
              </div>
            </div>
          </div>

          {/* Card 3: Lịch công tác đa ca & CTV (Span 4 cols) */}
          <div className="bento-card bento-card-small">
            <div className="bento-card-meta">
              <span className="bento-card-tag">Điều phối Tác nghiệp</span>
              <h3 className="bento-card-title">Lịch tuần & Phân ca thông minh</h3>
              <p className="bento-card-desc">
                Tự động cuộn đến ngày hiện tại, phân biệt rõ ràng ca trực sáng/chiều và đội ngũ CTV hỗ trợ.
              </p>
            </div>

            <div className="mockup-agenda-box">
              <div className="mockup-agenda-item today">
                <div className="mockup-agenda-time">07:30 - Sáng</div>
                <div className="mockup-agenda-info">
                  <div className="mockup-agenda-event-name">Lễ Bế giảng Viện TCKT</div>
                  <div className="mockup-agenda-staff">Tác nghiệp: Phan Minh Trí, Hà Hữu Tài</div>
                </div>
                <span className="mockup-today-pill">Hôm nay</span>
              </div>

              <div className="mockup-agenda-item">
                <div className="mockup-agenda-time">13:30 - Chiều</div>
                <div className="mockup-agenda-info">
                  <div className="mockup-agenda-event-name">Hội thảo Quốc tế Khoa CNTT</div>
                  <div className="mockup-agenda-staff">CTV Media: 3 nhân sự</div>
                </div>
              </div>
            </div>
          </div>

          {/* Card 4: Sản xuất Video & Kịch bản Media (Span 4 cols) */}
          <div className="bento-card bento-card-small">
            <div className="bento-card-meta">
              <span className="bento-card-tag">Truyền thông & Media</span>
              <h3 className="bento-card-title">Sản xuất Video & Phóng sự</h3>
              <p className="bento-card-desc">
                Quản lý quy trình sản xuất tin truyền hình, phóng sự hoạt động và kịch bản video clip của trường.
              </p>
            </div>

            <div className="mockup-pipeline-box">
              <div className="mockup-pipe-step done">
                <span className="pipe-dot" />
                <span className="pipe-label">Lên kịch bản phóng sự</span>
                <span className="pipe-status">100%</span>
              </div>
              <div className="mockup-pipe-step done">
                <span className="pipe-dot" />
                <span className="pipe-label">Ghi hình tác nghiệp thực tế</span>
                <span className="pipe-status">100%</span>
              </div>
              <div className="mockup-pipe-step in-progress">
                <span className="pipe-dot" />
                <span className="pipe-label">Dựng hậu kỳ & Xuất bản 4K</span>
                <span className="pipe-status">Đang dựng</span>
              </div>
            </div>
          </div>

          {/* Card 5: Tổ Công đoàn & Tin tức IUH (Span 4 cols) */}
          <div className="bento-card bento-card-small">
            <div className="bento-card-meta">
              <span className="bento-card-tag">Đoàn thể & Thông tin</span>
              <h3 className="bento-card-title">Tổ Công đoàn & Cổng tin IUH</h3>
              <p className="bento-card-desc">
                Theo dõi hoạt động phong trào, thu nộp công đoàn phí và tự động cào tin tức mới nhất từ cổng iuh.edu.vn.
              </p>
            </div>

            <div className="mockup-union-box">
              <div className="mockup-union-metric">
                <div className="union-metric-number">100%</div>
                <div className="union-metric-text">Đoàn viên đóng công đoàn phí tháng này</div>
              </div>
              <div className="mockup-union-news-pill">
                <span className="news-badge">Tin mới IUH</span>
                <span className="news-text">Khai mạc Hội nghị Khoa học Trẻ lần thứ IX...</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ─── 4. Quick Launch Island Dock ─── */}
      <section id="dock" className="dock-section">
        <div className="dock-container">
          <div className="dock-header">
            <span className="dock-badge">Bảng điều hướng nhanh</span>
            <h2 className="dock-title">Lối tắt tác nghiệp 1 chạm cho Chuyên viên</h2>
            <p className="dock-sub">Bấm trực tiếp vào phân hệ để vào việc ngay lập tức</p>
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
              <span className="dock-hint">894 album</span>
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
              <span className="dock-hint">Xuất .docx</span>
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
              <span className="dock-hint">Chấm công</span>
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
              <span className="dock-hint">Cào tự động</span>
            </Link>

            <Link href="/admin/video/" className="dock-item">
              <div className="dock-icon video">
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <polygon points="23 7 16 12 23 17 23 7" />
                  <rect x="1" y="5" width="15" height="14" rx="2" ry="2" />
                </svg>
              </div>
              <span className="dock-label">Sản xuất Video</span>
              <span className="dock-hint">Tiến độ phim</span>
            </Link>

            <Link href="/admin/union/" className="dock-item">
              <div className="dock-icon union">
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
                </svg>
              </div>
              <span className="dock-label">Tổ Công đoàn</span>
              <span className="dock-hint">Đoàn phí</span>
            </Link>
          </div>
        </div>
      </section>

      {/* ─── 5. System Standards Strip ─── */}
      <section id="metrics" className="standards-section">
        <div className="standards-inner">
          <div className="standard-item">
            <div className="standard-icon">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
              </svg>
            </div>
            <div>
              <div className="standard-title">Chuẩn hóa Hành chính IUH</div>
              <div className="standard-desc">Đúng thể thức văn bản hành chính Việt Nam (Nghị định 30/2020/NĐ-CP)</div>
            </div>
          </div>

          <div className="standard-divider" />

          <div className="standard-item">
            <div className="standard-icon">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="10" />
                <polyline points="12 6 12 12 16 14" />
              </svg>
            </div>
            <div>
              <div className="standard-title">Tiết kiệm 95% thời gian lập báo cáo</div>
              <div className="standard-desc">Từ 2 giờ tổng hợp thủ công xuống còn 1 cú nhấp chuột</div>
            </div>
          </div>

          <div className="standard-divider" />

          <div className="standard-item">
            <div className="standard-icon">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M21 2l-2 2m-7.61 7.61a5.5 5.5 0 1 1-7.778 7.778 5.5 5.5 0 0 1 7.777-7.777zm0 0L15.5 7.5m0 0l3 3L22 7l-3-3m-3.5 3.5L19 4" />
              </svg>
            </div>
            <div>
              <div className="standard-title">Mã hóa & Xác thực Firebase</div>
              <div className="standard-desc">Bảo mật đa tầng bằng tài khoản Google Workspace chính thức</div>
            </div>
          </div>
        </div>
      </section>

      {/* ─── 6. Modern Footer ─── */}
      <footer className="footer-section">
        <div className="footer-inner">
          <div className="footer-brand">
            <Image
              src="/iuh-logo.svg"
              alt="IUH"
              width={110}
              height={36}
              className="footer-logo"
            />
            <span className="footer-divider" />
            <div className="footer-brand-title">
              Trung tâm Thông tin - Truyền thông (ICC)
            </div>
          </div>

          <p className="footer-copyright">
            Bản quyền &copy; {year} Phan Minh Trí (Sonic) • Trường Đại học Công nghiệp TP. Hồ Chí Minh (IUH).
          </p>

          <p className="footer-sub">
            Phát triển bởi{' '}
            <a href="https://www.appsviet.com/" target="_blank" rel="noopener noreferrer">
              AppsViet Projects
            </a>{' '}
            • Nền tảng số hóa quản trị & điều hành công tác thông tin truyền thông đại học.
          </p>
        </div>
      </footer>
    </div>
  );
}
