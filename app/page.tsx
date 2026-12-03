'use client';

import './page.css';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import PublicHeader from '@/app/components/PublicHeader';
import PublicFooter from '@/app/components/PublicFooter';
import RevealSection from '@/app/components/RevealSection';
import { IuhRosetteIcon, IuhThreeArrowsSvg } from '@/app/components/IuhMotifs';
import { fetchLiveIccAlbums, fetchLiveJsonData } from '@/lib/live-data-fetcher';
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

function RecentAlbumThumb({ album }: { album: ICCPhotoAlbum }) {
  const [src, setSrc] = useState(
    album.thumbnail || album.cover_image || '/images/latest-event-cover.jpg'
  );

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={album.title}
      loading="lazy"
      onError={() => {
        if (album.cover_image && src !== album.cover_image) {
          setSrc(album.cover_image);
        } else if (src !== '/images/latest-event-cover.jpg') {
          setSrc('/images/latest-event-cover.jpg');
        }
      }}
    />
  );
}

export default function HomePage() {
  const [copiedLink, setCopiedLink] = useState(false);
  const [albums, setAlbums] = useState<ICCPhotoAlbum[]>([DEFAULT_LATEST_ALBUM]);
  const [albumsLoading, setAlbumsLoading] = useState(true);
  const [totalAlbums, setTotalAlbums] = useState<number>(903);
  const [imgSrc, setImgSrc] = useState<string>(
    DEFAULT_LATEST_ALBUM.thumbnail || '/images/latest-event-cover.jpg'
  );
  const [publicSlots, setPublicSlots] = useState<EventPublicSlotRecord[]>([]);
  const [slotsLoading, setSlotsLoading] = useState(true);

  useEffect(() => {
    let mounted = true;

    // Nạp ngay snapshot nội bộ để tránh khung trống, sau đó cập nhật ngầm từ Cổng ICC
    fetchLiveJsonData<ICCPhotoAlbum>('icc_photos.json')
      .then((localAlbums) => {
        if (!mounted || localAlbums.length === 0) return;
        setAlbums(localAlbums);
        setTotalAlbums(localAlbums.length);
        const first = localAlbums[0];
        setImgSrc(first.thumbnail || first.cover_image || '/images/latest-event-cover.jpg');
        setAlbumsLoading(false);
      })
      .catch(() => undefined);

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
      .catch(() => undefined)
      .finally(() => {
        if (mounted) setAlbumsLoading(false);
      });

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

  const showSideFeed = albumsLoading || recentAlbums.length > 0;

  return (
    <div className="iuh-portal-root">
      <PublicHeader />

      {/* ─── 1. Hero & Lịch Mặt bằng Sắp tới ─── */}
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
            <h1 className="iuh-hero-title">Trạm Truyền thông ICC</h1>

            <p className="iuh-hero-desc">
              Tra cứu lịch mặt bằng sự kiện (QĐ 919) và thư viện phóng sự ảnh Trường Đại học Công nghiệp TP.HCM.
            </p>

            <div className="iuh-hero-actions">
              <Link href="/su-kien/dang-ky/" className="iuh-btn-gold">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                  <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                  <polyline points="14 2 14 8 20 8" />
                  <line x1="12" y1="18" x2="12" y2="12" />
                  <line x1="9" y1="15" x2="15" y2="15" />
                </svg>
                <span>Đăng ký sự kiện</span>
              </Link>

              <a
                href={ICC_EVENT_DRIVE_FOLDER_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="iuh-btn-outline-light"
              >
                <span>Kho Biểu mẫu (Drive)</span>
              </a>
            </div>
          </div>

          <aside className="iuh-hero-widget" aria-label="Lịch mặt bằng sắp diễn ra">
            <div className="iuh-widget-head">
              <h2 className="iuh-widget-title">Lịch mặt bằng sắp diễn ra</h2>
              <Link href="/su-kien/" className="iuh-widget-more">
                Xem tất cả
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
                  Chưa có lịch mới từ hôm nay. Mời tra cứu toàn bộ tại{' '}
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

      {/* ─── 2. Phóng sự Ảnh & Hoạt động Mới nhất ─── */}
      <RevealSection delayMs={60}>
        <section className="iuh-media-section">
          <div className="iuh-section-container">
            <div className="iuh-section-head">
              <div className="iuh-section-heading-group">
                <IuhRosetteIcon size={22} />
                <h2 className="iuh-section-title">Phóng sự Ảnh &amp; Hoạt động Mới nhất</h2>
              </div>

              <div className="iuh-section-actions">
                <a
                  href="https://icc.iuh.edu.vn/web/data/hinhanh/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="iuh-section-pill-link"
                >
                  Kho ảnh ({totalAlbums.toLocaleString('vi-VN')}+ album)
                </a>
                <a
                  href="https://icc.iuh.edu.vn/web/tin-tuc-hoat-dong/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="iuh-section-link"
                >
                  Tin tức ICC
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                    <path d="M5 12h14" />
                    <path d="m12 5 7 7-7 7" />
                  </svg>
                </a>
              </div>
            </div>

            <div className={`iuh-media-grid ${showSideFeed ? '' : 'is-single'}`}>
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

              {showSideFeed && (
                <aside className="iuh-recent-feed">
                  <div className="iuh-recent-head">
                    <h3>Hoạt động gần đây</h3>
                  </div>

                  <div className="iuh-recent-list">
                    {albumsLoading ? (
                      <>
                        <div className="wp-skeleton" style={{ height: 68 }} />
                        <div className="wp-skeleton" style={{ height: 68 }} />
                        <div className="wp-skeleton" style={{ height: 68 }} />
                        <div className="wp-skeleton" style={{ height: 68 }} />
                      </>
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
                            <RecentAlbumThumb album={item} />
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
                </aside>
              )}
            </div>
          </div>
        </section>
      </RevealSection>

      <PublicFooter />
    </div>
  );
}
