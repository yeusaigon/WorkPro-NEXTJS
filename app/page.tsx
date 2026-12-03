'use client';

import './page.css';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import PublicHeader from '@/app/components/PublicHeader';
import PublicFooter from '@/app/components/PublicFooter';
import RevealSection from '@/app/components/RevealSection';
import { IuhRosetteIcon, IuhThreeArrowsSvg } from '@/app/components/IuhMotifs';
import { fetchLiveIccAlbums } from '@/lib/live-data-fetcher';
import { subscribePublicEventSlotsWithFallback } from '@/lib/event-booking-service';
import {
  ICC_EVENT_DRIVE_FOLDER_URL,
  STATUS_LABELS,
  formatDisplayDate,
  getLocationName,
  getTodayIso,
} from '@/lib/event-booking-constants';
import type { ICCPhotoAlbum } from '@/lib/photo-matcher';
import type { EventPublicSlotRecord } from '@/lib/event-booking-types';

const DEFAULT_LATEST_ALBUM: ICCPhotoAlbum = {
  id: 5892,
  title: 'Lễ Bế giảng và Trao bằng Tốt nghiệp IUH năm 2026 Khoa Quản trị kinh doanh',
  raw_title: '[01-12-2026] Lễ Bế giảng và Trao bằng Tốt nghiệp IUH năm 2026 Khoa Quản trị kinh doanh',
  date: '2026-12-01',
  display_date: '01/12/2026',
  category: 'Lễ Khai giảng & Tốt nghiệp',
  photo_link: 'https://photos.app.goo.gl/YsWdwyA5dLpVpegVA',
  web_link:
    'https://icc.iuh.edu.vn/web/01-12-2026-le-be-giang-va-trao-bang-tot-nghiep-iuh-nam-2026-khoa-quan-tri-kinh-doanh-buoi-sang/',
  thumbnail: 'https://icc.iuh.edu.vn/web/wp-content/uploads/2026/12/IMG_9572.jpg',
  photo_count: 771,
};

export default function HomePage() {
  const [copiedLink, setCopiedLink] = useState(false);
  const [albums, setAlbums] = useState<ICCPhotoAlbum[]>([DEFAULT_LATEST_ALBUM]);
  const [totalAlbums, setTotalAlbums] = useState<number>(903);
  const [imgSrc, setImgSrc] = useState<string>(
    DEFAULT_LATEST_ALBUM.thumbnail || '/images/latest-event-cover.jpg'
  );
  const [publicSlots, setPublicSlots] = useState<EventPublicSlotRecord[]>([]);
  const [slotsLoading, setSlotsLoading] = useState(true);

  useEffect(() => {
    let mounted = true;
    fetchLiveIccAlbums()
      .then(({ albums: fetched, totalCount }) => {
        if (!mounted) return;
        if (totalCount > 0) setTotalAlbums(totalCount);
        if (fetched.length > 0) {
          setAlbums(fetched);
          const newest = fetched[0];
          setImgSrc(newest.thumbnail || newest.cover_image || '/images/latest-event-cover.jpg');
        }
      })
      .catch(() => undefined);
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    return subscribePublicEventSlotsWithFallback((items) => {
      setPublicSlots(items);
      setSlotsLoading(false);
    });
  }, []);

  const latestAlbum = albums[0] || DEFAULT_LATEST_ALBUM;
  const recentAlbums = useMemo(() => albums.slice(1, 5), [albums]);

  const upcomingEvents = useMemo(() => {
    const today = getTodayIso();
    return [...publicSlots]
      .filter(
        (rec) =>
          rec.date >= today &&
          rec.status !== 'rejected' &&
          rec.status !== 'cancelled'
      )
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(0, 4);
  }, [publicSlots]);

  const handleCopyLatest = () => {
    if (!latestAlbum.photo_link) return;
    navigator.clipboard.writeText(latestAlbum.photo_link);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  const sessionLabel = latestAlbum.web_link?.includes('buoi-chieu')
    ? 'Buổi chiều'
    : latestAlbum.web_link?.includes('buoi-sang')
    ? 'Buổi sáng'
    : 'icc.iuh.edu.vn';

  return (
    <div className="iuh-portal-root">
      <PublicHeader />

      {/* ─── 1. Hero Institutional Banner ─── */}
      <section className="iuh-hero">
        <div
          className="iuh-hero-bg"
          style={{ backgroundImage: "url('/brand/iuh-campus-pano.webp')" }}
          aria-hidden="true"
        />
        <div className="iuh-hero-scrim" aria-hidden="true" />
        <IuhThreeArrowsSvg className="iuh-hero-arrows" opacity={0.11} />

        <div className="iuh-hero-inner">
          <div className="iuh-hero-copy">
            <div className="iuh-hero-kicker">
              <span className="iuh-kicker-bar" aria-hidden="true" />
              <span>CHUYỂN ĐỔI SỐ TRUYỀN THÔNG &amp; SỰ KIỆN · ĐỊNH HƯỚNG 2027</span>
            </div>

            <h1 className="iuh-hero-title">
              Cổng Điều phối Sự kiện, Mặt bằng &amp; Tài nguyên Số ICC – IUH
            </h1>

            <p className="iuh-hero-desc">
              Nền tảng bổ trợ chính thức của Trung tâm Thông tin - Truyền thông (ICC) kết nối cùng{' '}
              <strong>icc.iuh.edu.vn</strong>: tra cứu lịch hội trường theo ngày, đăng ký tổ chức sự
              kiện doanh nghiệp theo QĐ 919/QĐ-ĐHCN và tiếp cận kho phóng sự ảnh Nhà trường.
            </p>

            <div className="iuh-hero-actions">
              <Link href="/su-kien/dang-ky/" className="iuh-btn-gold">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                  <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                  <polyline points="14 2 14 8 20 8" />
                  <line x1="12" y1="18" x2="12" y2="12" />
                  <line x1="9" y1="15" x2="15" y2="15" />
                </svg>
                <span>Đăng ký tổ chức sự kiện</span>
              </Link>

              <Link href="/su-kien/" className="iuh-btn-outline-light">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <rect x="3" y="4" width="18" height="18" rx="2" />
                  <line x1="16" y1="2" x2="16" y2="6" />
                  <line x1="8" y1="2" x2="8" y2="6" />
                  <line x1="3" y1="10" x2="21" y2="10" />
                </svg>
                <span>Xem lịch mặt bằng tháng</span>
              </Link>
            </div>
          </div>

          {/* Right Widget: Upcoming Public Event Schedule */}
          <aside className="iuh-hero-widget" aria-label="Lịch sự kiện doanh nghiệp sắp tới">
            <div className="iuh-widget-head">
              <div>
                <span className="iuh-widget-tag">QĐ 919/QĐ-ĐHCN</span>
                <h2 className="iuh-widget-title">Lịch mặt bằng sắp diễn ra</h2>
              </div>
              <Link href="/su-kien/" className="iuh-widget-more">
                Ma trận đầy đủ
              </Link>
            </div>

            <div className="iuh-widget-list">
              {slotsLoading ? (
                <>
                  <div className="wp-skeleton" style={{ height: 48 }} />
                  <div className="wp-skeleton" style={{ height: 48 }} />
                  <div className="wp-skeleton" style={{ height: 48 }} />
                </>
              ) : upcomingEvents.length === 0 ? (
                <div className="iuh-widget-empty">
                  Chưa có lịch mới từ hôm nay. Mời tra cứu toàn bộ ma trận theo tuần/tháng tại{' '}
                  <Link href="/su-kien/">Lịch mặt bằng</Link>.
                </div>
              ) : (
                upcomingEvents.map((ev) => {
                  const locText = ev.locationIds?.length
                    ? getLocationName(ev.locationIds[0])
                    : 'Khuôn viên IUH';
                  const isApproved = ev.status === 'approved';
                  return (
                    <Link
                      key={ev.id}
                      href={`/su-kien/?ref=${encodeURIComponent(ev.refCode)}`}
                      className="iuh-widget-item"
                    >
                      <div className="iuh-widget-date">
                        <span>{formatDisplayDate(ev.date).slice(0, 5)}</span>
                        <small>{formatDisplayDate(ev.date).slice(6)}</small>
                      </div>
                      <div className="iuh-widget-info">
                        <div className="iuh-widget-company">{ev.companyName}</div>
                        <div className="iuh-widget-sub">
                          {locText} · {ev.timeStart}–{ev.timeEnd}
                        </div>
                      </div>
                      <span
                        className={`iuh-widget-status ${
                          isApproved ? 'status-ok' : 'status-wait'
                        }`}
                      >
                        {STATUS_LABELS[ev.status]}
                      </span>
                    </Link>
                  );
                })
              )}
            </div>
          </aside>
        </div>
      </section>

      {/* ─── 2. Khối 4 Cổng Dịch vụ & Tài nguyên Công khai ─── */}
      <RevealSection delayMs={40}>
        <section className="iuh-services-section">
          <div className="iuh-section-container">
            <div className="iuh-section-head">
              <div className="iuh-section-heading-group">
                <IuhRosetteIcon size={22} />
                <h2 className="iuh-section-title">Cổng Dịch vụ &amp; Tài nguyên Trực tuyến</h2>
              </div>
              <a
                href="https://icc.iuh.edu.vn/web/"
                target="_blank"
                rel="noopener noreferrer"
                className="iuh-section-link"
              >
                Trang tin chính thức icc.iuh.edu.vn
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                  <path d="M5 12h14" />
                  <path d="m12 5 7 7-7 7" />
                </svg>
              </a>
            </div>

            <div className="iuh-service-grid">
              <Link href="/su-kien/dang-ky/" className="iuh-service-card">
                <div className="iuh-service-icon">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                    <path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z" />
                    <polyline points="14 2 14 8 20 8" />
                    <line x1="12" y1="18" x2="12" y2="12" />
                    <line x1="9" y1="15" x2="15" y2="15" />
                  </svg>
                </div>
                <span className="iuh-service-badge">Quy trình QĐ 919</span>
                <h3 className="iuh-service-title">Đăng ký Sự kiện Doanh nghiệp</h3>
                <p className="iuh-service-desc">
                  Tiếp nhận hồ sơ đặt bàn tư vấn, booth 3x3m, treo backdrop và hội trường theo quy
                  định Nhà trường.
                </p>
                <span className="iuh-service-action">Nộp hồ sơ trực tuyến</span>
              </Link>

              <Link href="/su-kien/" className="iuh-service-card">
                <div className="iuh-service-icon">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                    <rect x="3" y="4" width="18" height="18" rx="2" />
                    <line x1="16" y1="2" x2="16" y2="6" />
                    <line x1="8" y1="2" x2="8" y2="6" />
                    <line x1="3" y1="10" x2="21" y2="10" />
                    <line x1="9" y1="14" x2="9" y2="20" />
                    <line x1="15" y1="14" x2="15" y2="20" />
                  </svg>
                </div>
                <span className="iuh-service-badge">Cập nhật thời gian thực</span>
                <h3 className="iuh-service-title">Tra cứu Ma trận Lịch Mặt bằng</h3>
                <p className="iuh-service-desc">
                  Kiểm tra ngay tình trạng trống theo từng ngày và khu vực Nhà H, D, F, VHSV, A7, E4,
                  Nhà E và Backdrop.
                </p>
                <span className="iuh-service-action">Mở bảng lịch mặt bằng</span>
              </Link>

              <a
                href="https://icc.iuh.edu.vn/web/data/hinhanh/"
                target="_blank"
                rel="noopener noreferrer"
                className="iuh-service-card"
              >
                <div className="iuh-service-icon">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                    <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
                    <circle cx="12" cy="13" r="4" />
                  </svg>
                </div>
                <span className="iuh-service-badge">
                  {totalAlbums.toLocaleString('vi-VN')}+ album lưu trữ
                </span>
                <h3 className="iuh-service-title">Kho Ảnh Phóng sự Sự kiện IUH</h3>
                <p className="iuh-service-desc">
                  Thư viện hình ảnh chính thức các buổi lễ tốt nghiệp, hội thảo khoa học và hợp tác
                  doanh nghiệp tại Trường.
                </p>
                <span className="iuh-service-action">Truy cập thư viện ảnh</span>
              </a>

              <a
                href={ICC_EVENT_DRIVE_FOLDER_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="iuh-service-card"
              >
                <div className="iuh-service-icon">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                    <path d="M12 2L2 7l10 5 10-5-10-5z" />
                    <path d="M2 17l10 5 10-5" />
                    <path d="M2 12l10 5 10-5" />
                  </svg>
                </div>
                <span className="iuh-service-badge">QĐ 3186 &amp; QĐ 688</span>
                <h3 className="iuh-service-title">Hồ sơ Mẫu &amp; Nhận diện IUH</h3>
                <p className="iuh-service-desc">
                  Tải bộ biểu mẫu đăng ký phối hợp sự kiện (Google Drive) và quy chuẩn Sổ tay Thương
                  hiệu IUH 2025.
                </p>
                <span className="iuh-service-action">Mở kho biểu mẫu chuẩn</span>
              </a>
            </div>
          </div>
        </section>
      </RevealSection>

      {/* ─── 3. Khối Phóng sự Ảnh & Hoạt động Nổi bật (Nền Sáng Chuẩn Báo chí) ─── */}
      <RevealSection delayMs={90}>
        <section className="iuh-media-section">
          <div className="iuh-section-container">
            <div className="iuh-section-head">
              <div className="iuh-section-heading-group">
                <IuhRosetteIcon size={22} />
                <h2 className="iuh-section-title">Phóng sự Ảnh &amp; Hoạt động Mới nhất</h2>
              </div>
              <a
                href="https://icc.iuh.edu.vn/web/tin-tuc-hoat-dong/"
                target="_blank"
                rel="noopener noreferrer"
                className="iuh-section-link"
              >
                Xem chuyên mục tin tức ICC
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                  <path d="M5 12h14" />
                  <path d="m12 5 7 7-7 7" />
                </svg>
              </a>
            </div>

            <div className="iuh-media-grid">
              {/* Featured Album (16:9 Clean Light Editorial Card) */}
              <article className="iuh-featured-album">
                <div className="iuh-featured-thumb-wrap">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={imgSrc}
                    alt={latestAlbum.title}
                    className="iuh-featured-thumb"
                    loading="lazy"
                    decoding="async"
                    onError={() => {
                      if (latestAlbum.cover_image && imgSrc !== latestAlbum.cover_image) {
                        setImgSrc(latestAlbum.cover_image);
                      } else if (imgSrc !== '/images/latest-event-cover.jpg') {
                        setImgSrc('/images/latest-event-cover.jpg');
                      }
                    }}
                  />
                  <div className="iuh-featured-badges">
                    <span className="iuh-badge-navy">Mới nhất</span>
                    {latestAlbum.photo_count ? (
                      <span className="iuh-badge-light">
                        {latestAlbum.photo_count.toLocaleString('vi-VN')} ảnh
                      </span>
                    ) : null}
                  </div>
                </div>

                <div className="iuh-featured-body">
                  <div className="iuh-featured-meta">
                    <span className="iuh-cat-chip">
                      {latestAlbum.category || 'Hình ảnh sự kiện'}
                    </span>
                    <span className="iuh-meta-sep">·</span>
                    <span>{latestAlbum.display_date}</span>
                    <span className="iuh-meta-sep">·</span>
                    <span>{sessionLabel}</span>
                  </div>

                  <h3 className="iuh-featured-title">{latestAlbum.title}</h3>

                  <div className="iuh-featured-actions">
                    {latestAlbum.photo_link && (
                      <a
                        href={latestAlbum.photo_link}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="iuh-btn-navy"
                      >
                        Mở Album Google Photos
                      </a>
                    )}
                    {latestAlbum.web_link && (
                      <a
                        href={latestAlbum.web_link}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="iuh-btn-secondary"
                      >
                        Đọc bài trên ICC
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={handleCopyLatest}
                      className={`iuh-btn-secondary ${copiedLink ? 'is-copied' : ''}`}
                    >
                      {copiedLink ? 'Đã sao chép liên kết' : 'Sao chép link ảnh'}
                    </button>
                  </div>
                </div>
              </article>

              {/* Recent Feed Column */}
              <aside className="iuh-recent-feed">
                <div className="iuh-recent-head">
                  <h3>Cập nhật gần đây từ ICC</h3>
                  <span>Đồng bộ từ Cổng ICC</span>
                </div>

                <div className="iuh-recent-list">
                  {recentAlbums.length === 0 ? (
                    <div className="iuh-recent-fallback">
                      <p>
                        Truy cập trực tiếp Cổng Thông tin Trung tâm Thông tin - Truyền thông (ICC)
                        để xem toàn bộ danh sách bài viết và phóng sự ảnh theo từng năm học.
                      </p>
                      <a
                        href="https://icc.iuh.edu.vn/web/"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="iuh-btn-secondary"
                      >
                        Mở icc.iuh.edu.vn/web/
                      </a>
                    </div>
                  ) : (
                    recentAlbums.map((item) => (
                      <a
                        key={item.id}
                        href={item.web_link || item.photo_link || 'https://icc.iuh.edu.vn/web/'}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="iuh-recent-item"
                      >
                        <div className="iuh-recent-thumb-box">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={item.thumbnail || item.cover_image || '/images/latest-event-cover.jpg'}
                            alt={item.title}
                            loading="lazy"
                          />
                        </div>
                        <div className="iuh-recent-copy">
                          <div className="iuh-recent-meta">
                            <span>{item.display_date}</span>
                            {item.photo_count ? <span>{item.photo_count} ảnh</span> : null}
                          </div>
                          <h4 className="iuh-recent-title">{item.title}</h4>
                        </div>
                      </a>
                    ))
                  )}
                </div>

                <div className="iuh-recent-foot">
                  <Link href="/su-kien/dang-ky/" className="iuh-recent-cta">
                    <span>Cần truyền thông &amp; đặt mặt bằng sự kiện mới?</span>
                    <strong>Đăng ký ngay</strong>
                  </Link>
                </div>
              </aside>
            </div>
          </div>
        </section>
      </RevealSection>

      <PublicFooter />
    </div>
  );
}
