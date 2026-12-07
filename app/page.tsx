'use client';

import './page.css';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import PublicHeader from '@/app/components/PublicHeader';
import PublicFooter from '@/app/components/PublicFooter';
import RevealSection from '@/app/components/RevealSection';
import { IuhRosetteIcon, IuhThreeArrowsSvg } from '@/app/components/IuhMotifs';
import { useAppNotify } from '@/app/components/AppNotificationProvider';
import {
  fetchLatestPhotoSnapshot,
  fetchLiveIccAlbums,
  fetchTodayPhotographyEvents,
  type PublicTodayPhotoEvent,
} from '@/lib/live-data-fetcher';
import { subscribePublicEventSlotsWithFallback } from '@/lib/event-booking-service';
import {
  STATUS_LABELS,
  formatDisplayDate,
  getLocationName,
  getTodayIso,
  isPubliclyVisibleSlot,
} from '@/lib/event-booking-constants';
import { useClientTodayIso } from '@/app/hooks/useClientTodayIso';
import {
  DEFAULT_SITE_PORTAL_CONFIG,
  subscribeSitePortalConfig,
  type SitePortalConfig,
} from '@/lib/site-config-service';
import type { ICCPhotoAlbum } from '@/lib/photo-matcher';
import type { EventPublicSlotRecord } from '@/lib/event-booking-types';

const DEFAULT_LATEST_ALBUM: ICCPhotoAlbum = {
  id: 5898,
  title: 'Làm việc với Tổng Công ty Công nghiệp Sài Gòn',
  raw_title: '[02-12-2026] Làm việc với Tổng Công ty Công nghiệp Sài Gòn',
  date: '2026-12-02',
  display_date: '02/12/2026',
  category: 'Sự kiện & Hoạt động chung',
  photo_link: 'https://photos.app.goo.gl/jRJiJFWFSYRNEjTe7',
  web_link: 'https://icc.iuh.edu.vn/web/5898-2/',
  thumbnail: 'https://icc.iuh.edu.vn/web/wp-content/uploads/2026/12/ICC_1672.jpg',
  photo_count: 41,
};

function AlbumImage({
  album,
  className,
  eager = false,
}: {
  album: ICCPhotoAlbum;
  className?: string;
  eager?: boolean;
}) {
  const candidates = useMemo(() => {
    const list = [album.thumbnail, album.cover_image, '/images/latest-event-cover.jpg'].filter(
      (u): u is string => Boolean(u)
    );
    return Array.from(new Set(list));
  }, [album.thumbnail, album.cover_image]);

  const [fallbackIdx, setFallbackIdx] = useState(0);
  const src =
    candidates[Math.min(fallbackIdx, candidates.length - 1)] || '/images/latest-event-cover.jpg';

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={album.title}
      className={className}
      loading={eager ? 'eager' : 'lazy'}
      decoding="async"
      onError={() => {
        if (fallbackIdx < candidates.length - 1) {
          setFallbackIdx((prev) => prev + 1);
        }
      }}
    />
  );
}

export default function HomePage() {
  const [copiedLink, setCopiedLink] = useState(false);
  const todayIso = useClientTodayIso();
  const [portalConfig, setPortalConfig] = useState<SitePortalConfig>(DEFAULT_SITE_PORTAL_CONFIG);
  const [albums, setAlbums] = useState<ICCPhotoAlbum[]>([DEFAULT_LATEST_ALBUM]);
  const [albumsLoading, setAlbumsLoading] = useState(true);
  const [totalAlbums, setTotalAlbums] = useState<number>(904);
  const [activeSlideIdx, setActiveSlideIdx] = useState(0);
  const [sliderPaused, setSliderPaused] = useState(false);

  // Lịch mặt bằng doanh nghiệp (Firestore)
  const [publicSlots, setPublicSlots] = useState<EventPublicSlotRecord[]>([]);
  const [slotsLoading, setSlotsLoading] = useState(true);

  // Sự kiện & lịch công tác hôm nay (Google Sheet)
  const [todayPhotoEvents, setTodayPhotoEvents] = useState<PublicTodayPhotoEvent[]>([]);
  const [todayPhotoLoading, setTodayPhotoLoading] = useState(true);
  const [todayWeekName, setTodayWeekName] = useState('');
  const [lastSyncedAt, setLastSyncedAt] = useState('');
  const [todayHeadingDate, setTodayHeadingDate] = useState('');

  const syncAllLiveFeeds = useCallback((forceRefresh = false) => {
    fetchLiveIccAlbums({ forceRefresh, latestOnly: true })
      .then(({ albums: fetched, totalCount }) => {
        if (totalCount > 0) setTotalAlbums(totalCount);
        if (fetched.length > 0) {
          setAlbums(fetched);
        }
      })
      .catch(() => undefined)
      .finally(() => {
        setAlbumsLoading(false);
      });

    fetchTodayPhotographyEvents({ forceRefresh })
      .then((res) => {
        setTodayPhotoEvents(res.events);
        setTodayWeekName(res.weekName);
        setLastSyncedAt(res.syncedAt);
      })
      .catch(() => undefined)
      .finally(() => {
        setTodayPhotoLoading(false);
      });
  }, []);

  useEffect(() => {
    let mounted = true;
    const rafId = requestAnimationFrame(() => {
      const formatted = new Intl.DateTimeFormat('vi-VN', {
        timeZone: 'Asia/Ho_Chi_Minh',
        weekday: 'long',
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
      }).format(new Date());
      setTodayHeadingDate(formatted.charAt(0).toUpperCase() + formatted.slice(1));
    });

    fetchLatestPhotoSnapshot()
      .then((snap) => {
        if (!mounted || snap.items.length === 0) return;
        setAlbums(snap.items);
        setTotalAlbums(snap.totalCount || snap.items.length);
        setAlbumsLoading(false);
      })
      .catch(() => undefined);

    syncAllLiveFeeds(true);

    // Tự động đồng bộ liên tục mỗi 3 phút và ngay khi quay lại tab
    const intervalId = setInterval(() => {
      syncAllLiveFeeds(true);
    }, 180_000);

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        syncAllLiveFeeds(true);
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      mounted = false;
      cancelAnimationFrame(rafId);
      clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [syncAllLiveFeeds]);

  useEffect(() => {
    return subscribeSitePortalConfig(setPortalConfig);
  }, []);

  useEffect(() => {
    return subscribePublicEventSlotsWithFallback(
      (items) => {
        setPublicSlots(items);
        setSlotsLoading(false);
      },
      { minDate: getTodayIso(), maxItems: 60 }
    );
  }, []);

  const homeCfg = portalConfig.home;

  const slideAlbums = useMemo(
    () =>
      albums.length > 0
        ? albums.slice(0, homeCfg.homePhotoSlideCount || 5)
        : [DEFAULT_LATEST_ALBUM],
    [albums, homeCfg.homePhotoSlideCount]
  );
  const safeSlideIdx = slideAlbums.length > 0 ? activeSlideIdx % slideAlbums.length : 0;
  const activeAlbum = slideAlbums[safeSlideIdx] || DEFAULT_LATEST_ALBUM;

  useEffect(() => {
    if (sliderPaused || slideAlbums.length <= 1) return;
    const timer = setInterval(() => {
      setCopiedLink(false);
      setActiveSlideIdx((prev) => (prev + 1) % slideAlbums.length);
    }, homeCfg.homePhotoSlideMs || 5000);
    return () => clearInterval(timer);
  }, [sliderPaused, slideAlbums.length, homeCfg.homePhotoSlideMs]);

  const handleSelectSlide = (idx: number) => {
    if (slideAlbums.length === 0) return;
    setCopiedLink(false);
    setActiveSlideIdx(((idx % slideAlbums.length) + slideAlbums.length) % slideAlbums.length);
  };

  const upcomingEvents = useMemo(() => {
    if (!todayIso) return [];
    return [...publicSlots]
      .filter((rec) => rec.date >= todayIso && isPubliclyVisibleSlot(rec))
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(0, homeCfg.homeUpcomingSpacesLimit || 5);
  }, [publicSlots, todayIso, homeCfg.homeUpcomingSpacesLimit]);

  const appNotify = useAppNotify();

  const handleCopyActiveAlbum = async () => {
    if (!activeAlbum.photo_link) return;
    try {
      await navigator.clipboard.writeText(activeAlbum.photo_link);
      setCopiedLink(true);
      appNotify.toast.success('Đã sao chép liên kết Album Google Photos.');
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      appNotify.toast.info(`Liên kết Album: ${activeAlbum.photo_link}`);
    }
  };

  const sessionLabel = activeAlbum.web_link?.includes('buoi-chieu')
    ? 'Buổi chiều'
    : activeAlbum.web_link?.includes('buoi-sang')
    ? 'Buổi sáng'
    : 'icc.iuh.edu.vn';

  const showSideFeed = albumsLoading || slideAlbums.length > 1;

  return (
    <div className="iuh-portal-root">
      <PublicHeader />

      {/* ─── 1. Hero Banner (Trạm Truyền thông ICC) ─── */}
      <section className="iuh-hero">
        <div
          className="iuh-hero-bg"
          style={{ backgroundImage: `url('${homeCfg.heroBgUrl || '/brand/iuh-campus-pano.webp'}')` }}
          aria-hidden="true"
        />
        <div className="iuh-hero-scrim" aria-hidden="true" />
        <div className="iuh-hero-sheen" aria-hidden="true" />
        <IuhThreeArrowsSvg className="iuh-hero-arrows" opacity={0.18} />

        <div className="iuh-hero-inner">
          <div className="iuh-hero-copy">
            <div className="iuh-hero-brand-bar" aria-hidden="true" />
            <h1 className="iuh-hero-title">{homeCfg.heroTitle}</h1>

            <p className="iuh-hero-desc">{homeCfg.heroDesc}</p>

            <div className="iuh-hero-actions">
              <Link href={homeCfg.heroPrimaryBtnHref || '/su-kien/dang-ky/'} className="iuh-btn-gold">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                  <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                  <polyline points="14 2 14 8 20 8" />
                  <line x1="12" y1="18" x2="12" y2="12" />
                  <line x1="9" y1="15" x2="15" y2="15" />
                </svg>
                <span>{homeCfg.heroPrimaryBtnLabel}</span>
              </Link>

              <Link href={homeCfg.heroSecondaryBtnHref || '/led-nha-h/dang-ky/'} className="iuh-btn-outline-light">
                <span>{homeCfg.heroSecondaryBtnLabel}</span>
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* ─── 2. Khai thác hình ảnh (Đồng bộ icc.iuh.edu.vn/web/data/hinhanh/) ─── */}
      {homeCfg.showPhotosSection && (
      <RevealSection delayMs={40}>
        <section id="khai-thac-hinh-anh" className="iuh-media-section" aria-labelledby="recent-activities-heading">
          <div className="iuh-section-container">
            <div className="iuh-section-head">
              <div className="iuh-section-heading-group">
                <IuhRosetteIcon size={22} />
                <h2 id="recent-activities-heading" className="iuh-section-title">
                  Khai thác hình ảnh
                </h2>
              </div>
            </div>

            <div
              className={`iuh-media-grid ${showSideFeed ? '' : 'is-single'}`}
              onMouseEnter={() => setSliderPaused(true)}
              onMouseLeave={() => setSliderPaused(false)}
              onFocusCapture={() => setSliderPaused(true)}
              onBlurCapture={() => setSliderPaused(false)}
            >
              <article className="iuh-featured-album" aria-roledescription="carousel" aria-label="Trình chiếu hoạt động nổi bật">
                <div className="iuh-featured-thumb-wrap">
                  <AlbumImage
                    key={activeAlbum.id}
                    album={activeAlbum}
                    className="iuh-featured-thumb is-entering"
                    eager
                  />
                  <div className="iuh-featured-badges">
                    <span className="iuh-badge-navy">
                      {safeSlideIdx === 0 ? 'Mới nhất' : `Hoạt động ${safeSlideIdx + 1}/${slideAlbums.length}`}
                    </span>
                    {activeAlbum.photo_count ? (
                      <span className="iuh-badge-light">
                        {activeAlbum.photo_count.toLocaleString('vi-VN')} ảnh
                      </span>
                    ) : null}
                  </div>

                  {slideAlbums.length > 1 && (
                    <>
                      <button
                        type="button"
                        className="iuh-slide-nav-btn is-prev"
                        aria-label="Hoạt động trước"
                        onClick={() => handleSelectSlide(safeSlideIdx - 1)}
                      >
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <polyline points="15 18 9 12 15 6" />
                        </svg>
                      </button>

                      <button
                        type="button"
                        className="iuh-slide-nav-btn is-next"
                        aria-label="Hoạt động tiếp theo"
                        onClick={() => handleSelectSlide(safeSlideIdx + 1)}
                      >
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <polyline points="9 18 15 12 9 6" />
                        </svg>
                      </button>

                      <div className="iuh-slide-dots" role="tablist" aria-label="Chọn hoạt động trình chiếu">
                        {slideAlbums.map((slide, idx) => (
                          <button
                            key={slide.id}
                            type="button"
                            role="tab"
                            aria-selected={idx === safeSlideIdx}
                            aria-label={`Xem hoạt động ${idx + 1}: ${slide.title}`}
                            className={`iuh-slide-dot ${idx === safeSlideIdx ? 'is-active' : ''}`}
                            onClick={() => handleSelectSlide(idx)}
                          />
                        ))}
                      </div>
                    </>
                  )}
                </div>

                <div key={`body-${activeAlbum.id}`} className="iuh-featured-body is-entering">
                  <div className="iuh-featured-meta">
                    <span className="iuh-cat-chip">
                      {activeAlbum.category || 'Hình ảnh sự kiện'}
                    </span>
                    <span className="iuh-meta-sep">·</span>
                    <span>{activeAlbum.display_date}</span>
                    <span className="iuh-meta-sep">·</span>
                    <span>{sessionLabel}</span>
                  </div>

                  <h3 className="iuh-featured-title">{activeAlbum.title}</h3>

                  <div className="iuh-featured-actions">
                    {activeAlbum.photo_link && (
                      <a
                        href={activeAlbum.photo_link}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="iuh-btn-navy"
                      >
                        Mở Album Google Photos
                      </a>
                    )}
                    {activeAlbum.web_link && (
                      <a
                        href={activeAlbum.web_link}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="iuh-btn-secondary"
                      >
                        Xem bài viết trên ICC
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={handleCopyActiveAlbum}
                      className={`iuh-btn-secondary ${copiedLink ? 'is-copied' : ''}`}
                    >
                      {copiedLink ? 'Đã sao chép liên kết' : 'Sao chép liên kết ảnh'}
                    </button>
                  </div>
                </div>
              </article>

              {showSideFeed && (
                <aside className="iuh-recent-feed">
                  <div className="iuh-recent-head">
                    <h3>Hoạt động gần đây</h3>
                    {slideAlbums.length > 1 && (
                      <span>
                        Slide {safeSlideIdx + 1}/{slideAlbums.length}
                      </span>
                    )}
                  </div>

                  <div className="iuh-recent-list">
                    {albumsLoading ? (
                      <>
                        <div className="wp-skeleton" style={{ height: 70 }} />
                        <div className="wp-skeleton" style={{ height: 70 }} />
                        <div className="wp-skeleton" style={{ height: 70 }} />
                        <div className="wp-skeleton" style={{ height: 70 }} />
                        <div className="wp-skeleton" style={{ height: 70 }} />
                      </>
                    ) : (
                      slideAlbums.map((item, idx) => (
                        <div
                          key={item.id}
                          className={`iuh-recent-item ${idx === safeSlideIdx ? 'is-active' : ''}`}
                        >
                          <button
                            type="button"
                            className="iuh-recent-select-btn"
                            onClick={() => handleSelectSlide(idx)}
                          >
                            <div className="iuh-recent-thumb-box">
                              <AlbumImage key={item.id} album={item} />
                            </div>
                            <div className="iuh-recent-copy">
                              <div className="iuh-recent-meta">
                                <span>{item.display_date}</span>
                                {item.photo_count ? <span>{item.photo_count} ảnh</span> : null}
                              </div>
                              <h4 className="iuh-recent-title">{item.title}</h4>
                            </div>
                          </button>

                          <a
                            href={item.web_link || item.photo_link || 'https://icc.iuh.edu.vn/web/'}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="iuh-recent-ext-link"
                            aria-label={`Mở bài viết ${item.title}`}
                            title="Mở chi tiết"
                          >
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                              <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
                              <polyline points="15 3 21 3 21 9" />
                              <line x1="10" y1="14" x2="21" y2="3" />
                            </svg>
                          </a>
                        </div>
                      ))
                    )}
                  </div>
                </aside>
              )}
            </div>

            <div className="iuh-section-footer">
              <div className="iuh-section-actions">
                <a
                  href={homeCfg.photoArchiveUrl || 'https://icc.iuh.edu.vn/web/data/hinhanh/'}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="iuh-section-pill-link"
                >
                  <span>Truy cập Kho ảnh sự kiện ({totalAlbums.toLocaleString('vi-VN')} album)</span>
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                    <path d="M5 12h14" />
                    <path d="m12 5 7 7-7 7" />
                  </svg>
                </a>
              </div>
            </div>
          </div>
        </section>
      </RevealSection>
      )}

      {/* ─── 3. Sự kiện hôm nay (Đồng bộ Google Sheet) ─── */}
      {homeCfg.showTodaySection && (
      <RevealSection delayMs={70}>
        <section id="su-kien-hom-nay" className="iuh-today-photo-section" aria-labelledby="today-photo-heading">
          <div className="iuh-section-container">
            <div className="iuh-section-head">
              <div className="iuh-section-heading-group">
                <IuhRosetteIcon size={22} />
                <h2 id="today-photo-heading" className="iuh-section-title">
                  Sự kiện hôm nay
                </h2>
                {todayHeadingDate && (
                  <span className="iuh-today-date-chip">{todayHeadingDate}</span>
                )}
              </div>
            </div>

            <div className="iuh-today-card">
              {todayPhotoLoading ? (
                <div className="iuh-today-skeleton">
                  <div className="wp-skeleton" style={{ height: 42 }} />
                  <div className="wp-skeleton" style={{ height: 42 }} />
                </div>
              ) : todayPhotoEvents.length === 0 ? (
                <div className="iuh-today-empty">
                  Hôm nay chưa ghi nhận sự kiện hoặc hoạt động trên bảng lịch công tác trực tuyến.
                </div>
              ) : (
                <div className="iuh-today-list">
                  {todayPhotoEvents.map((ev) => (
                    <div key={ev.id} className="iuh-today-row">
                      <div className="iuh-today-time">{ev.timeLabel}</div>
                      <div className="iuh-today-title">{ev.title}</div>
                      <div className="iuh-today-location">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                          <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
                          <circle cx="12" cy="10" r="3" />
                        </svg>
                        <span>{ev.location}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {(todayWeekName || lastSyncedAt) && (
              <div className="iuh-section-footer">
                <div className="iuh-section-meta">
                  {todayWeekName && <span className="iuh-sync-meta">{todayWeekName}</span>}
                  {lastSyncedAt && (
                    <span className="iuh-sync-meta">Cập nhật lúc {lastSyncedAt}</span>
                  )}
                </div>
              </div>
            )}
          </div>
        </section>
      </RevealSection>
      )}

      {/* ─── 4. Lịch mặt bằng (Đưa vào khu vực Body công khai) ─── */}
      {homeCfg.showSpacesSection && (
      <RevealSection delayMs={90}>
        <section
          id="lich-mat-bang"
          className="iuh-upcoming-spaces-section"
          aria-labelledby="upcoming-spaces-heading"
        >
          <div className="iuh-section-container">
            <div className="iuh-section-head">
              <div className="iuh-section-heading-group">
                <IuhRosetteIcon size={22} />
                <h2 id="upcoming-spaces-heading" className="iuh-section-title">
                  Lịch mặt bằng
                </h2>
              </div>
            </div>

            <div className="iuh-today-card">
              {slotsLoading ? (
                <div className="iuh-today-skeleton">
                  <div className="wp-skeleton" style={{ height: 48 }} />
                  <div className="wp-skeleton" style={{ height: 48 }} />
                  <div className="wp-skeleton" style={{ height: 48 }} />
                </div>
              ) : upcomingEvents.length === 0 ? (
                <div className="iuh-today-empty">
                  Chưa ghi nhận lịch giữ chỗ mặt bằng mới từ hôm nay. Mời xem toàn bộ lịch trống tại{' '}
                  <Link href="/su-kien/" style={{ color: '#21409a', fontWeight: 600, textDecoration: 'underline' }}>
                    Mặt bằng sự kiện
                  </Link>
                  .
                </div>
              ) : (
                <div className="iuh-today-list">
                  {upcomingEvents.map((ev) => {
                    const locText = ev.locationIds?.length
                      ? getLocationName(ev.locationIds[0])
                      : 'Khuôn viên IUH';
                    const extraLoc =
                      ev.locationIds && ev.locationIds.length > 1
                        ? ` (+${ev.locationIds.length - 1} vị trí)`
                        : '';
                    const isApproved = ev.status === 'approved';
                    return (
                      <Link
                        key={ev.id}
                        href={`/su-kien/?ref=${encodeURIComponent(ev.refCode)}`}
                        className="iuh-venue-row"
                      >
                        <div className="iuh-today-time">{formatDisplayDate(ev.date)}</div>
                        <div className="iuh-venue-main">
                          <div className="iuh-today-title">{ev.companyName}</div>
                          <div className="iuh-venue-meta">
                            {locText}
                            {extraLoc} · {ev.timeStart}–{ev.timeEnd}
                          </div>
                        </div>
                        <span
                          className={`iuh-venue-status ${
                            isApproved ? 'status-ok' : 'status-wait'
                          }`}
                        >
                          {STATUS_LABELS[ev.status]}
                        </span>
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="iuh-section-footer">
              <div className="iuh-section-actions">
                <Link href="/su-kien/" className="iuh-section-pill-link">
                  <span>Xem toàn bộ lịch mặt bằng</span>
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                    <path d="M5 12h14" />
                    <path d="m12 5 7 7-7 7" />
                  </svg>
                </Link>
              </div>
            </div>
          </div>
        </section>
      </RevealSection>
      )}

      <PublicFooter />
    </div>
  );
}
