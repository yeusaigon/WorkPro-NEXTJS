'use client';

import './page.css';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import PublicHeader from '@/app/components/PublicHeader';
import PublicFooter from '@/app/components/PublicFooter';
import RevealSection from '@/app/components/RevealSection';
import { IuhRosetteIcon, IuhThreeArrowsSvg } from '@/app/components/IuhMotifs';
import {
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
import { subscribeLedPublicSlots, type LedPublicSlotRecord } from '@/lib/led-booking-service';
import { LED_STATUS_LABELS } from '@/lib/led-booking-constants';
import { useClientTodayIso } from '@/app/hooks/useClientTodayIso';
import {
  DEFAULT_SITE_PORTAL_CONFIG,
  subscribeSitePortalConfig,
  type SitePortalConfig,
} from '@/lib/site-config-service';
import type { EventPublicSlotRecord } from '@/lib/event-booking-types';

const LEGACY_PHOTO_HERO_DESC =
  'Tra cứu lịch mặt bằng sự kiện, khai thác Màn hình LED và cập nhật phóng sự ảnh hoạt động tại IUH.';

export default function HomePage() {
  const router = useRouter();
  const todayIso = useClientTodayIso();
  const [portalConfig, setPortalConfig] = useState<SitePortalConfig>(DEFAULT_SITE_PORTAL_CONFIG);
  const [lookupInput, setLookupInput] = useState('');
  const [scheduleTab, setScheduleTab] = useState<'events' | 'led'>('events');

  // Lịch mặt bằng sự kiện (Firestore)
  const [publicSlots, setPublicSlots] = useState<EventPublicSlotRecord[]>([]);
  const [slotsLoading, setSlotsLoading] = useState(true);

  // Lịch phát sóng Màn hình LED Nhà H (Firestore)
  const [ledSlots, setLedSlots] = useState<LedPublicSlotRecord[]>([]);
  const [ledLoading, setLedLoading] = useState(true);

  // Sự kiện & lịch công tác hôm nay (Google Sheet)
  const [todayPhotoEvents, setTodayPhotoEvents] = useState<PublicTodayPhotoEvent[]>([]);
  const [todayPhotoLoading, setTodayPhotoLoading] = useState(true);
  const [todayWeekName, setTodayWeekName] = useState('');
  const [lastSyncedAt, setLastSyncedAt] = useState('');
  const [todayHeadingDate, setTodayHeadingDate] = useState('');

  const syncAllLiveFeeds = useCallback((forceRefresh = false) => {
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

    syncAllLiveFeeds(true);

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
      cancelAnimationFrame(rafId);
      clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [syncAllLiveFeeds]);

  useEffect(() => {
    return subscribeSitePortalConfig(setPortalConfig);
  }, []);

  useEffect(() => {
    const minDate = getTodayIso();
    const unsubEvents = subscribePublicEventSlotsWithFallback(
      (items) => {
        setPublicSlots(items);
        setSlotsLoading(false);
      },
      { minDate, maxItems: 60 }
    );
    const unsubLed = subscribeLedPublicSlots(
      (items) => {
        setLedSlots(items);
        setLedLoading(false);
      },
      () => {
        setLedLoading(false);
      },
      { minDate, maxItems: 30 }
    );
    return () => {
      unsubEvents();
      unsubLed();
    };
  }, []);

  const homeCfg = portalConfig.home;
  const heroDescription =
    !homeCfg.heroDesc || homeCfg.heroDesc.trim() === LEGACY_PHOTO_HERO_DESC
      ? DEFAULT_SITE_PORTAL_CONFIG.home.heroDesc
      : homeCfg.heroDesc;

  const upcomingLimit = homeCfg.homeUpcomingSpacesLimit || 5;

  const upcomingEvents = useMemo(() => {
    if (!todayIso) return [];
    return [...publicSlots]
      .filter((rec) => rec.date >= todayIso && isPubliclyVisibleSlot(rec))
      .sort((a, b) => a.date.localeCompare(b.date) || a.timeStart.localeCompare(b.timeStart))
      .slice(0, upcomingLimit);
  }, [publicSlots, todayIso, upcomingLimit]);

  const upcomingLedSlots = useMemo(() => {
    if (!todayIso) return [];
    return [...ledSlots]
      .filter((rec) => rec.date >= todayIso && rec.status !== 'rejected' && rec.status !== 'cancelled')
      .sort((a, b) => a.date.localeCompare(b.date) || a.timeStart.localeCompare(b.timeStart))
      .slice(0, upcomingLimit);
  }, [ledSlots, todayIso, upcomingLimit]);

  const handleQuickLookupSubmit = (e: FormEvent) => {
    e.preventDefault();
    const q = lookupInput.trim();
    if (!q) {
      router.push('/su-kien/?tab=lookup');
      return;
    }
    router.push(`/su-kien/?ref=${encodeURIComponent(q)}`);
  };

  const showDualColumns = homeCfg.showTodaySection && homeCfg.showSpacesSection;

  return (
    <div className="iuh-portal-root">
      <PublicHeader />

      {/* ─── 1. Hero Banner 2 Cột (Trạm Truyền thông ICC) ─── */}
      <section className="iuh-hero">
        <div
          className="iuh-hero-bg"
          style={{ backgroundImage: `url('${homeCfg.heroBgUrl || '/brand/iuh-campus-pano.webp'}')` }}
          aria-hidden="true"
        />
        <div className="iuh-hero-scrim" aria-hidden="true" />
        <div className="iuh-hero-sheen" aria-hidden="true" />
        <IuhThreeArrowsSvg className="iuh-hero-arrows" opacity={0.16} />

        <div className="iuh-hero-inner">
          <div className="iuh-hero-grid">
            <div className="iuh-hero-copy">
              <div className="iuh-hero-brand-bar" aria-hidden="true" />
              <h1 className="iuh-hero-title">{homeCfg.heroTitle}</h1>
              <p className="iuh-hero-desc">{heroDescription}</p>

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

            <aside className="iuh-hero-quickcard" aria-label="Tra cứu hồ sơ và lối tắt dịch vụ">
              <div className="iuh-quickcard-head">
                <h2 className="iuh-quickcard-title">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                    <circle cx="11" cy="11" r="7" />
                    <line x1="21" y1="21" x2="16.65" y2="16.65" />
                  </svg>
                  <span>Tra cứu hồ sơ &amp; Lối tắt nhanh</span>
                </h2>
              </div>
              <p className="iuh-quickcard-hint">
                Nhập SĐT người đăng ký, Mã hồ sơ (SK-...) hoặc tên đơn vị để xem tiến độ xử lý.
              </p>

              <form className="iuh-lookup-form" onSubmit={handleQuickLookupSubmit}>
                <input
                  type="search"
                  className="iuh-lookup-input"
                  value={lookupInput}
                  onChange={(e) => setLookupInput(e.target.value)}
                  placeholder="VD: 0901234567 hoặc SK-..."
                  aria-label="Nhập số điện thoại hoặc mã hồ sơ cần tra cứu"
                />
                <button type="submit" className="iuh-lookup-submit">
                  Tra cứu
                </button>
              </form>

              <div className="iuh-hero-shortcuts">
                <Link href="/su-kien/" className="iuh-shortcut-pill">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                    <rect x="3" y="4" width="18" height="18" rx="2" />
                    <line x1="16" y1="2" x2="16" y2="6" />
                    <line x1="8" y1="2" x2="8" y2="6" />
                    <line x1="3" y1="10" x2="21" y2="10" />
                  </svg>
                  <span>Lịch 22 vị trí</span>
                </Link>
                <Link href="/su-kien/?tab=map" className="iuh-shortcut-pill">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                    <polygon points="1 6 1 22 8 18 16 22 23 18 23 2 16 6 8 2 1 6" />
                    <line x1="8" y1="2" x2="8" y2="18" />
                    <line x1="16" y1="6" x2="16" y2="22" />
                  </svg>
                  <span>Sơ đồ mặt bằng</span>
                </Link>
                <Link href="/led-nha-h/?tab=schedule" className="iuh-shortcut-pill">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                    <rect x="2" y="4" width="20" height="13" rx="2" />
                    <path d="M8 21h8M12 17v4" />
                  </svg>
                  <span>Lịch phát LED Nhà H</span>
                </Link>
                <Link href="/su-kien/?tab=rules" className="iuh-shortcut-pill">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                    <polyline points="14 2 14 8 20 8" />
                  </svg>
                  <span>Quy định &amp; Biểu mẫu</span>
                </Link>
              </div>
            </aside>
          </div>
        </div>
      </section>

      {/* ─── 2. Cổng Dịch vụ Trực tuyến (3 Thẻ ngang cân đối) ─── */}
      <RevealSection delayMs={35}>
        <section id="dich-vu-truc-tuyen" className="iuh-services-section" aria-labelledby="services-heading">
          <div className="iuh-section-container">
            <div className="iuh-section-head">
              <div className="iuh-section-heading-group">
                <IuhRosetteIcon size={22} />
                <h2 id="services-heading" className="iuh-section-title">
                  Dịch vụ trực tuyến tại ICC
                </h2>
              </div>
            </div>

            <div className="iuh-services-grid">
              <article className="iuh-service-card">
                <div className="iuh-service-head">
                  <span className="iuh-service-icon" aria-hidden="true">
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <rect x="3" y="4" width="18" height="18" rx="2" />
                      <line x1="16" y1="2" x2="16" y2="6" />
                      <line x1="8" y1="2" x2="8" y2="6" />
                      <line x1="3" y1="10" x2="21" y2="10" />
                    </svg>
                  </span>
                  <span className="iuh-service-tag">22 vị trí khuôn viên</span>
                </div>
                <h3 className="iuh-service-title">Mặt bằng sự kiện IUH</h3>
                <p className="iuh-service-desc">
                  Kiểm tra ngày trống theo tháng/tuần cho Khoa, Viện, Giảng viên và Doanh nghiệp; nộp hồ sơ giữ chỗ có kiểm tra trùng lịch tự động.
                </p>
                <div className="iuh-service-actions">
                  <Link href="/su-kien/dang-ky/" className="iuh-service-btn-primary">
                    Đăng ký mặt bằng
                  </Link>
                  <Link href="/su-kien/" className="iuh-service-btn-ghost">
                    Xem lịch &amp; sơ đồ
                  </Link>
                </div>
              </article>

              <article className="iuh-service-card is-accent">
                <div className="iuh-service-head">
                  <span className="iuh-service-icon" aria-hidden="true">
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <rect x="2" y="4" width="20" height="13" rx="2" />
                      <path d="M8 21h8M12 17v4" />
                    </svg>
                  </span>
                  <span className="iuh-service-tag">Chuẩn 3328 × 832 px</span>
                </div>
                <h3 className="iuh-service-title">Màn hình LED Nhà H</h3>
                <p className="iuh-service-desc">
                  Kiểm tra kích thước ảnh/video trình chiếu đạt chuẩn ngay trên trình duyệt, xem khung giờ đã đặt và gửi yêu cầu phát sóng trực tuyến.
                </p>
                <div className="iuh-service-actions">
                  <Link href="/led-nha-h/dang-ky/" className="iuh-service-btn-primary">
                    Đăng ký phát LED
                  </Link>
                  <Link href="/led-nha-h/" className="iuh-service-btn-ghost">
                    Quy chuẩn &amp; Lịch
                  </Link>
                </div>
              </article>

              <article className="iuh-service-card">
                <div className="iuh-service-head">
                  <span className="iuh-service-icon" aria-hidden="true">
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                      <polyline points="14 2 14 8 20 8" />
                      <line x1="9" y1="15" x2="15" y2="15" />
                    </svg>
                  </span>
                  <span className="iuh-service-tag">Theo dõi 4 bước</span>
                </div>
                <h3 className="iuh-service-title">Tra cứu hồ sơ &amp; Biểu mẫu</h3>
                <p className="iuh-service-desc">
                  Theo dõi trạng thái phê duyệt theo SĐT hoặc mã hồ sơ; tải bộ biên bản phối hợp 3 bên (KTX – Dịch vụ – ICC) và cam kết an toàn.
                </p>
                <div className="iuh-service-actions">
                  <Link href="/su-kien/?tab=lookup" className="iuh-service-btn-primary">
                    Tra cứu hồ sơ
                  </Link>
                  <Link href="/su-kien/?tab=rules" className="iuh-service-btn-ghost">
                    Quy định &amp; Biểu mẫu
                  </Link>
                </div>
              </article>
            </div>
          </div>
        </section>
      </RevealSection>

      {/* ─── 3. Lịch trực tuyến 2 cột song song (Kiểu A) ─── */}
      {(homeCfg.showTodaySection || homeCfg.showSpacesSection) && (
        <RevealSection delayMs={60}>
          <section id="lich-truc-tuyen" className="iuh-schedule-hub-section" aria-label="Bảng lịch hoạt động và giữ chỗ trực tuyến">
            <div className="iuh-section-container">
              <div className={`iuh-schedule-hub-grid ${showDualColumns ? '' : 'is-single'}`}>
                {homeCfg.showTodaySection && (
                  <article id="su-kien-hom-nay" className="iuh-schedule-panel" aria-labelledby="today-photo-heading">
                    <div className="iuh-panel-head">
                      <div className="iuh-panel-title-group">
                        <IuhRosetteIcon size={19} />
                        <h2 id="today-photo-heading" className="iuh-panel-title">
                          Sự kiện hôm nay
                        </h2>
                      </div>
                      {todayHeadingDate && (
                        <span className="iuh-today-date-chip">{todayHeadingDate}</span>
                      )}
                    </div>

                    <div className="iuh-panel-body">
                      {todayPhotoLoading ? (
                        <div className="iuh-today-skeleton">
                          <div className="wp-skeleton" style={{ height: 46 }} />
                          <div className="wp-skeleton" style={{ height: 46 }} />
                          <div className="wp-skeleton" style={{ height: 46 }} />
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
                              <div className="iuh-today-main">
                                <div className="iuh-today-title">{ev.title}</div>
                                <div className="iuh-today-location">
                                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                                    <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
                                    <circle cx="12" cy="10" r="3" />
                                  </svg>
                                  <span>{ev.location}</span>
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {(todayWeekName || lastSyncedAt) && (
                      <div className="iuh-panel-foot">
                        <span className="iuh-sync-meta">{todayWeekName || 'Lịch công tác tuần'}</span>
                        {lastSyncedAt && (
                          <span className="iuh-sync-meta">Cập nhật lúc {lastSyncedAt}</span>
                        )}
                      </div>
                    )}
                  </article>
                )}

                {homeCfg.showSpacesSection && (
                  <article id="lich-mat-bang" className="iuh-schedule-panel" aria-labelledby="upcoming-spaces-heading">
                    <div className="iuh-panel-head">
                      <div className="iuh-panel-title-group">
                        <IuhRosetteIcon size={19} />
                        <h2 id="upcoming-spaces-heading" className="iuh-panel-title">
                          Lịch giữ chỗ sắp tới
                        </h2>
                      </div>

                      <div className="iuh-panel-tabs" role="tablist" aria-label="Chuyển loại lịch giữ chỗ">
                        <button
                          type="button"
                          role="tab"
                          aria-selected={scheduleTab === 'events'}
                          className={`iuh-panel-tab ${scheduleTab === 'events' ? 'is-active' : ''}`}
                          onClick={() => setScheduleTab('events')}
                        >
                          Mặt bằng ({upcomingEvents.length})
                        </button>
                        <button
                          type="button"
                          role="tab"
                          aria-selected={scheduleTab === 'led'}
                          className={`iuh-panel-tab ${scheduleTab === 'led' ? 'is-active' : ''}`}
                          onClick={() => setScheduleTab('led')}
                        >
                          LED Nhà H ({upcomingLedSlots.length})
                        </button>
                      </div>
                    </div>

                    <div className="iuh-panel-body">
                      {scheduleTab === 'events' ? (
                        slotsLoading ? (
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
                                  <span className={`iuh-venue-status ${isApproved ? 'status-ok' : 'status-wait'}`}>
                                    {STATUS_LABELS[ev.status]}
                                  </span>
                                </Link>
                              );
                            })}
                          </div>
                        )
                      ) : ledLoading ? (
                        <div className="iuh-today-skeleton">
                          <div className="wp-skeleton" style={{ height: 48 }} />
                          <div className="wp-skeleton" style={{ height: 48 }} />
                        </div>
                      ) : upcomingLedSlots.length === 0 ? (
                        <div className="iuh-today-empty">
                          Chưa có lịch phát Màn hình LED Nhà H sắp tới. Đơn vị có thể{' '}
                          <Link href="/led-nha-h/dang-ky/" style={{ color: '#21409a', fontWeight: 600, textDecoration: 'underline' }}>
                            đăng ký phát sóng ngay
                          </Link>
                          .
                        </div>
                      ) : (
                        <div className="iuh-today-list">
                          {upcomingLedSlots.map((led) => {
                            const isApproved = led.status === 'approved';
                            return (
                              <Link key={led.id} href="/led-nha-h/?tab=schedule" className="iuh-venue-row">
                                <div className="iuh-today-time">{formatDisplayDate(led.date)}</div>
                                <div className="iuh-venue-main">
                                  <div className="iuh-today-title">{led.unitName}</div>
                                  <div className="iuh-venue-meta">
                                    {led.programTitle} · {led.timeStart}–{led.timeEnd}
                                  </div>
                                </div>
                                <span className={`iuh-venue-status ${isApproved ? 'status-ok' : 'status-wait'}`}>
                                  {LED_STATUS_LABELS[led.status]}
                                </span>
                              </Link>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    <div className="iuh-panel-foot">
                      <span className="iuh-sync-meta">
                        {scheduleTab === 'events' ? 'Đồng bộ trực tiếp từ hệ thống ICC' : 'Màn hình LED sảnh Nhà H'}
                      </span>
                      <Link
                        href={scheduleTab === 'events' ? '/su-kien/' : '/led-nha-h/?tab=schedule'}
                        className="iuh-section-pill-link"
                      >
                        <span>{scheduleTab === 'events' ? 'Xem toàn bộ lịch mặt bằng' : 'Xem lịch phát LED Nhà H'}</span>
                        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                          <path d="M5 12h14" />
                          <path d="m12 5 7 7-7 7" />
                        </svg>
                      </Link>
                    </div>
                  </article>
                )}
              </div>
            </div>
          </section>
        </RevealSection>
      )}

      <PublicFooter />
    </div>
  );
}
