'use client';

import '../su-kien/su-kien.css';
import '../led-nha-h/led-nha-h.css';
import Link from 'next/link';
import { FormEvent, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import PublicHeader from '@/app/components/PublicHeader';
import PublicFooter from '@/app/components/PublicFooter';
import { useAppNotify } from '@/app/components/AppNotificationProvider';
import {
  PHOTO_BOOKING_RULES,
  PHOTO_EVENT_CATEGORY_LABELS,
  PHOTO_MIN_ADVANCE_DAYS,
  PHOTO_STATUS_LABELS,
  PHOTO_UNIT_TYPE_LABELS,
  type PhotoBookingStatus,
} from '@/lib/photo-booking-constants';
import {
  lookupPhotoSlotByRefCode,
  lookupPhotoSlotsByPhone,
  subscribePhotoPublicSlots,
  type PhotoPublicSlotRecord,
} from '@/lib/photo-booking-service';
import {
  DEFAULT_SITE_PORTAL_CONFIG,
  subscribeSitePortalConfig,
  type SitePortalConfig,
} from '@/lib/site-config-service';
import {
  addDaysIso,
  formatDisplayDate,
  getOffsetIsoDate,
  isPhoneLookupQuery,
} from '@/lib/event-booking-constants';
import { useClientTodayIso } from '@/app/hooks/useClientTodayIso';

type PhotoTab = 'guide' | 'schedule';

const PHOTO_STATUS_BADGE_STYLES: Record<
  PhotoBookingStatus,
  { bg: string; text: string; border: string }
> = {
  pending: { bg: '#fffbeb', text: '#92400e', border: '#fcd34d' },
  approved: { bg: '#eff6ff', text: '#1e40af', border: '#93c5fd' },
  completed: { bg: '#f0fdf4', text: '#166534', border: '#86efac' },
  rejected: { bg: '#fef2f2', text: '#991b1b', border: '#fecaca' },
  cancelled: { bg: '#f1f5f9', text: '#475569', border: '#cbd5e1' },
};

function resolvePhotoTab(param: string | null, refParam: string | null): PhotoTab {
  if (param === 'schedule' || (refParam && refParam.trim())) return 'schedule';
  return 'guide';
}

function PhotoPortalContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialTabParam = searchParams.get('tab');
  const initialRefParam = searchParams.get('ref');
  const todayIso = useClientTodayIso();
  const appNotify = useAppNotify();

  const [activeTab, setActiveTab] = useState<PhotoTab>(
    resolvePhotoTab(initialTabParam, initialRefParam)
  );
  const [portalConfig, setPortalConfig] = useState<SitePortalConfig>(DEFAULT_SITE_PORTAL_CONFIG);
  const [slots, setSlots] = useState<PhotoPublicSlotRecord[]>([]);
  const [slotsLoading, setSlotsLoading] = useState(true);
  const [showPastDates, setShowPastDates] = useState(false);

  // Lookup state
  const [lookupQuery, setLookupQuery] = useState(initialRefParam || '');
  const [lookupResults, setLookupResults] = useState<PhotoPublicSlotRecord[] | null>(null);
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);

  const selectWorkspaceTab = useCallback(
    (nextTab: PhotoTab) => {
      setActiveTab(nextTab);
      const nextUrl = nextTab === 'guide' ? '/chup-hinh/' : `/chup-hinh/?tab=${nextTab}`;
      router.replace(nextUrl, { scroll: false });
    },
    [router]
  );

  useEffect(() => {
    if (initialTabParam === 'register') {
      router.replace('/chup-hinh/dang-ky/');
      return;
    }
    const target = resolvePhotoTab(initialTabParam, initialRefParam);
    const rafId = requestAnimationFrame(() => setActiveTab(target));
    return () => cancelAnimationFrame(rafId);
  }, [initialTabParam, initialRefParam, router]);

  useEffect(() => {
    const unsubCfg = subscribeSitePortalConfig(setPortalConfig);
    const unsubSlots = subscribePhotoPublicSlots(
      (items) => {
        setSlots(items);
        setSlotsLoading(false);
      },
      () => {
        setSlotsLoading(false);
      },
      { minDate: getOffsetIsoDate(-14), maxItems: 180 }
    );
    return () => {
      unsubCfg();
      unsubSlots();
    };
  }, []);

  const runLookup = useCallback(async (raw: string) => {
    const clean = raw.trim();
    if (!clean) {
      setLookupResults(null);
      setLookupError(null);
      return;
    }
    setLookupLoading(true);
    setLookupError(null);
    try {
      if (isPhoneLookupQuery(clean)) {
        const list = await lookupPhotoSlotsByPhone(clean);
        setLookupResults(list);
      } else {
        const single = await lookupPhotoSlotByRefCode(clean);
        setLookupResults(single ? [single] : []);
      }
    } catch {
      setLookupError('Không thể tra cứu hồ sơ lúc này. Vui lòng thử lại sau.');
      setLookupResults(null);
    } finally {
      setLookupLoading(false);
    }
  }, []);

  useEffect(() => {
    if (initialRefParam && initialRefParam.trim()) {
      const t = setTimeout(() => {
        setLookupQuery(initialRefParam.trim());
        void runLookup(initialRefParam.trim());
      }, 0);
      return () => clearTimeout(t);
    }
  }, [initialRefParam, runLookup]);

  const handleLookupSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!lookupQuery.trim()) {
      appNotify.toast.warn('Vui lòng nhập Số điện thoại hoặc Mã hồ sơ (ICC-CH-...).');
      return;
    }
    void runLookup(lookupQuery);
  };

  const minAdvanceDays =
    portalConfig.photoPortal?.minAdvanceDays ?? PHOTO_MIN_ADVANCE_DAYS;
  const earliestEligibleDate = todayIso ? addDaysIso(todayIso, minAdvanceDays) : '';
  const rules =
    portalConfig.photoPortal?.mandatoryRules?.length > 0
      ? portalConfig.photoPortal.mandatoryRules
      : PHOTO_BOOKING_RULES;

  const visibleSlots = useMemo(() => {
    if (!todayIso) return [];
    return slots.filter((s) => {
      if (s.status === 'rejected' || s.status === 'cancelled') return false;
      if (!showPastDates && s.date < todayIso) return false;
      return true;
    });
  }, [slots, todayIso, showPastDates]);

  const upcomingCount = useMemo(
    () =>
      !todayIso
        ? 0
        : slots.filter(
            (s) => s.date >= todayIso && s.status !== 'rejected' && s.status !== 'cancelled'
          ).length,
    [slots, todayIso]
  );

  return (
    <div className="ev-page">
      <PublicHeader />

      <main className="ev-container">
        <div className="ev-shell">
          <div className="ev-ws-head">
            <div className="ev-ws-titlebar">
              <div className="ev-ws-doc-id">
                <span className="ev-ws-doc-icon" aria-hidden="true">
                  <svg
                    width="17"
                    height="17"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.1"
                  >
                    <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
                    <circle cx="12" cy="13" r="4" />
                  </svg>
                </span>
                <div>
                  <h1 className="ev-page-title">Đăng ký Chụp hình Sự kiện</h1>
                </div>
              </div>

              <Link href="/chup-hinh/dang-ky/" className="ev-cmd-cta-gold">
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  aria-hidden="true"
                >
                  <line x1="12" y1="5" x2="12" y2="19" />
                  <line x1="5" y1="12" x2="19" y2="12" />
                </svg>
                <span>Đăng ký chụp hình</span>
              </Link>
            </div>

            <nav
              className="ev-ws-ribbon-tabs"
              role="tablist"
              aria-label="Chức năng Chụp hình sự kiện"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'guide'}
                className={`ev-ws-ribbon-tab ${activeTab === 'guide' ? 'is-active' : ''}`}
                onClick={() => selectWorkspaceTab('guide')}
              >
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.1"
                  aria-hidden="true"
                >
                  <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                  <polyline points="14 2 14 8 20 8" />
                </svg>
                <span>Hướng dẫn &amp; Quy định</span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'schedule'}
                className={`ev-ws-ribbon-tab ${activeTab === 'schedule' ? 'is-active' : ''}`}
                onClick={() => selectWorkspaceTab('schedule')}
              >
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.1"
                  aria-hidden="true"
                >
                  <rect x="3" y="4" width="18" height="18" rx="2" />
                  <line x1="3" y1="10" x2="21" y2="10" />
                  <line x1="9" y1="4" x2="9" y2="22" />
                </svg>
                <span>Lịch chụp hình &amp; Tra cứu ({upcomingCount})</span>
              </button>
            </nav>
          </div>

          <div className="ev-body">
            {activeTab === 'guide' && (
              <div className="wp-tab-fade" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div className="ev-alert ev-alert-info" style={{ margin: 0 }}>
                  <strong>Đăng ký 100% trực tuyến — Không cần giấy tờ bản cứng:</strong> Các Khoa,
                  Viện, Phòng, Trung tâm có nhu cầu hỗ trợ chụp hình hội nghị, hội thảo, lễ ký kết,
                  đón đoàn khách vui lòng đăng ký trực tiếp qua web{' '}
                  <strong>trước tối thiểu {minAdvanceDays} ngày</strong>
                  {earliestEligibleDate
                    ? ` (hôm nay có thể đăng ký cho sự kiện từ ngày ${formatDisplayDate(
                        earliestEligibleDate
                      )} trở đi).`
                    : '.'}
                </div>

                <div className="ev-grid-2">
                  <section className="ev-section-card led-card-tight" style={{ marginBottom: 0 }}>
                    <h2 className="ev-section-title">
                      <span>Quy định Phối hợp Tác nghiệp Ảnh</span>
                      <span
                        className="ev-badge"
                        style={{
                          background: '#eff6ff',
                          color: '#21409a',
                          borderColor: '#bfdbfe',
                        }}
                      >
                        Trước {minAdvanceDays} ngày
                      </span>
                    </h2>

                    <ul className="ev-rule-list" style={{ marginBottom: 0 }}>
                      {rules.map((rule, idx) => (
                        <li key={idx}>{rule}</li>
                      ))}
                    </ul>
                  </section>

                  <section className="ev-section-card led-card-tight" style={{ marginBottom: 0 }}>
                    <h2 className="ev-section-title">
                      <span>Nhận link Album ảnh &amp; Tra cứu nhanh</span>
                    </h2>

                    <p style={{ fontSize: 13, lineHeight: 1.55, color: '#475569', marginTop: 0 }}>
                      Sau khi hoàn tất tác nghiệp và biên tập, Tổ Nhiếp ảnh ICC cập nhật link{' '}
                      <strong>Album Google Photos</strong> trực tiếp lên hệ thống và gửi thông báo
                      qua email người đăng ký.
                    </p>

                    <div
                      style={{
                        display: 'flex',
                        flexWrap: 'wrap',
                        gap: 8,
                        marginBottom: 14,
                      }}
                    >
                      <Link href="/chup-hinh/dang-ky/" className="ev-btn ev-btn-primary">
                        Mở phiếu đăng ký chụp hình
                      </Link>
                      <button
                        type="button"
                        className="ev-btn"
                        onClick={() => selectWorkspaceTab('schedule')}
                      >
                        Xem lịch &amp; Tra cứu hồ sơ
                      </button>
                    </div>

                    <div className="ev-assist-line" style={{ marginBottom: 0 }}>
                      <div className="ev-assist-main-copy">
                        <span className="ev-assist-dot" aria-hidden="true" />
                        <span>
                          Trường hợp sự kiện phát sinh gấp dưới {minAdvanceDays} ngày, đơn vị vui
                          lòng liên hệ trực tiếp Trung tâm Thông tin - Truyền thông (ICC) để kiểm
                          tra nhân sự dự phòng.
                        </span>
                      </div>
                    </div>
                  </section>
                </div>

                <section
                  className="ev-section-card led-card-tight"
                  aria-label="Quy trình đăng ký và trả ảnh sự kiện"
                >
                  <h2 className="ev-section-title">
                    <span>Quy trình 3 Bước Trực tuyến (Không giấy tờ)</span>
                  </h2>

                  <div className="ev-grid-3">
                    <div className="led-workflow-item">
                      <span className="led-step-badge">1. Gửi phiếu qua Web</span>
                      <p>
                        Chọn Khoa/Viện, ngày giờ, địa điểm và đầu mối liên hệ trước tối thiểu{' '}
                        {minAdvanceDays} ngày — hoàn toàn không cần công văn giấy.
                      </p>
                    </div>
                    <div className="led-workflow-item">
                      <span className="led-step-badge">2. ICC Xác nhận lịch</span>
                      <p>
                        ICC tiếp nhận hồ sơ, điều phối nhiếp ảnh gia phụ trách và tự động gửi thông
                        báo trạng thái về email đơn vị.
                      </p>
                    </div>
                    <div className="led-workflow-item">
                      <span className="led-step-badge is-icc">3. Chụp hình &amp; Trả Album</span>
                      <p>
                        Nhiếp ảnh gia tác nghiệp đúng giờ và trả link Album ảnh Google Photos ngay
                        tại mục Tra cứu hồ sơ.
                      </p>
                    </div>
                  </div>
                </section>
              </div>
            )}

            {activeTab === 'schedule' && (
              <div className="wp-tab-fade" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                {/* Khối Tra cứu nhanh theo SĐT hoặc Mã hồ sơ */}
                <section className="ev-section-card led-card-tight" style={{ marginBottom: 0 }}>
                  <h2 className="ev-section-title">
                    <span>Tra cứu Hồ sơ &amp; Lấy link Album ảnh</span>
                  </h2>

                  <form
                    onSubmit={handleLookupSubmit}
                    style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}
                  >
                    <input
                      type="text"
                      className="ev-input"
                      style={{ flex: '1 1 260px' }}
                      placeholder="Nhập SĐT người đăng ký hoặc Mã phiếu (VD: ICC-CH-261210-4821)"
                      value={lookupQuery}
                      onChange={(e) => setLookupQuery(e.target.value)}
                    />
                    <button type="submit" className="ev-btn ev-btn-primary" disabled={lookupLoading}>
                      {lookupLoading ? 'Đang tra cứu...' : 'Tra cứu hồ sơ'}
                    </button>
                    {lookupResults !== null && (
                      <button
                        type="button"
                        className="ev-btn"
                        onClick={() => {
                          setLookupQuery('');
                          setLookupResults(null);
                          setLookupError(null);
                        }}
                      >
                        Xóa kết quả
                      </button>
                    )}
                  </form>

                  {lookupError && (
                    <div className="ev-alert ev-alert-danger" style={{ marginTop: 10, marginBottom: 0 }}>
                      {lookupError}
                    </div>
                  )}

                  {lookupResults !== null && !lookupLoading && (
                    <div style={{ marginTop: 12 }}>
                      {lookupResults.length === 0 ? (
                        <div className="ev-alert ev-alert-warn" style={{ marginBottom: 0 }}>
                          Không tìm thấy hồ sơ chụp hình nào khớp với &ldquo;{lookupQuery}&rdquo;.
                        </div>
                      ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                          {lookupResults.map((item) => {
                            const st = PHOTO_STATUS_BADGE_STYLES[item.status];
                            return (
                              <div
                                key={item.id}
                                style={{
                                  border: '1px solid #cbd5e1',
                                  borderRadius: 10,
                                  padding: '12px 14px',
                                  background: '#f8fafc',
                                  display: 'flex',
                                  justifyContent: 'space-between',
                                  gap: 12,
                                  flexWrap: 'wrap',
                                  alignItems: 'center',
                                }}
                              >
                                <div style={{ minWidth: 240, flex: '1 1 320px' }}>
                                  <div
                                    style={{
                                      display: 'flex',
                                      gap: 8,
                                      alignItems: 'center',
                                      flexWrap: 'wrap',
                                      marginBottom: 4,
                                    }}
                                  >
                                    <strong style={{ color: '#21409a', fontSize: 13.5 }}>
                                      {item.refCode}
                                    </strong>
                                    <span
                                      className="ev-badge"
                                      style={{
                                        background: st.bg,
                                        color: st.text,
                                        borderColor: st.border,
                                      }}
                                    >
                                      {PHOTO_STATUS_LABELS[item.status]}
                                    </span>
                                  </div>
                                  <div style={{ fontWeight: 700, fontSize: 14, color: '#0f172a' }}>
                                    {item.eventTitle}
                                  </div>
                                  <div style={{ fontSize: 12.5, color: '#475569', marginTop: 2 }}>
                                    {item.unitName} ·{' '}
                                    <strong>
                                      {formatDisplayDate(item.date)} ({item.timeStart}–{item.timeEnd})
                                    </strong>{' '}
                                    · {item.location}
                                  </div>
                                  {item.assignedPhotographer && (
                                    <div style={{ fontSize: 12.5, color: '#1e40af', marginTop: 3 }}>
                                      <strong>Phụ trách chụp:</strong> {item.assignedPhotographer}
                                    </div>
                                  )}
                                  {item.statusReason && (
                                    <div style={{ fontSize: 12.5, color: '#92400e', marginTop: 3 }}>
                                      <strong>Phản hồi ICC:</strong> {item.statusReason}
                                    </div>
                                  )}
                                </div>

                                {item.albumUrl && (
                                  <a
                                    href={item.albumUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="ev-btn ev-btn-primary"
                                  >
                                    Mở Album ảnh Google Photos
                                  </a>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}
                </section>

                {/* Thanh chú thích + bật/tắt ngày đã qua */}
                <div className="ev-assist-line" style={{ marginBottom: 0 }}>
                  <div className="ev-assist-main-copy">
                    <span className="ev-assist-dot" aria-hidden="true" />
                    <span>
                      Danh sách lịch chụp hình sự kiện đã tiếp nhận (đăng ký trước tối thiểu{' '}
                      {minAdvanceDays} ngày).
                    </span>
                  </div>
                  <div className="ev-assist-legend" style={{ alignItems: 'center' }}>
                    <span className="ev-assist-legend-item">
                      <span
                        className="ev-assist-legend-dot"
                        style={{ background: '#3b82f6' }}
                        aria-hidden="true"
                      />
                      Đã xếp lịch
                    </span>
                    <span className="ev-assist-legend-item">
                      <span
                        className="ev-assist-legend-dot"
                        style={{ background: '#f59e0b' }}
                        aria-hidden="true"
                      />
                      Chờ tiếp nhận
                    </span>
                    <span className="ev-assist-legend-item">
                      <span
                        className="ev-assist-legend-dot"
                        style={{ background: '#22c55e' }}
                        aria-hidden="true"
                      />
                      Đã trả ảnh
                    </span>
                    <label
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 6,
                        fontSize: 12,
                        fontWeight: 600,
                        color: '#334155',
                        cursor: 'pointer',
                        marginLeft: 6,
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={showPastDates}
                        onChange={(e) => setShowPastDates(e.target.checked)}
                      />
                      Hiện ngày đã qua
                    </label>
                  </div>
                </div>

                {slotsLoading ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10, padding: 8 }}>
                    <div className="wp-skeleton" style={{ height: 38, width: '100%' }} />
                    <div className="wp-skeleton" style={{ height: 42, width: '100%' }} />
                    <div className="wp-skeleton" style={{ height: 42, width: '94%' }} />
                  </div>
                ) : visibleSlots.length === 0 ? (
                  <div
                    className="ev-section-card led-card-tight"
                    style={{ textAlign: 'center', padding: '28px 18px' }}
                  >
                    <p style={{ fontSize: 13.5, color: '#475569', margin: '0 0 14px' }}>
                      {showPastDates
                        ? 'Chưa có lịch đăng ký chụp hình sự kiện nào.'
                        : 'Hiện chưa có lịch đăng ký chụp hình sự kiện nào từ hôm nay.'}
                    </p>
                    <Link href="/chup-hinh/dang-ky/" className="ev-btn ev-btn-primary">
                      Đăng ký lịch chụp hình đầu tiên
                    </Link>
                  </div>
                ) : (
                  <div className="ev-mini-table-wrap">
                    <table className="ev-mini-table">
                      <thead>
                        <tr>
                          <th>Ngày &amp; Giờ</th>
                          <th>Khoa / Đơn vị</th>
                          <th>Sự kiện &amp; Địa điểm</th>
                          <th>Trạng thái &amp; Nhân sự</th>
                        </tr>
                      </thead>
                      <tbody>
                        {visibleSlots.map((slot) => {
                          const st = PHOTO_STATUS_BADGE_STYLES[slot.status];
                          return (
                            <tr key={slot.id}>
                              <td
                                data-label="Ngày & Giờ"
                                style={{
                                  whiteSpace: 'nowrap',
                                  fontWeight: 700,
                                  fontVariantNumeric: 'tabular-nums',
                                }}
                              >
                                <div>{formatDisplayDate(slot.date)}</div>
                                <div style={{ fontSize: 11.5, color: '#64748b', fontWeight: 600 }}>
                                  {slot.timeStart} – {slot.timeEnd}
                                </div>
                              </td>
                              <td data-label="Khoa / Đơn vị">
                                <strong>{slot.unitName}</strong>
                                <div style={{ fontSize: 11.5, color: '#64748b' }}>
                                  {PHOTO_UNIT_TYPE_LABELS[slot.unitType] || slot.unitType}
                                </div>
                              </td>
                              <td data-label="Sự kiện & Địa điểm">
                                <div style={{ fontWeight: 600, color: '#0f172a' }}>
                                  {slot.eventTitle}
                                </div>
                                <div style={{ fontSize: 11.5, color: '#475569', marginTop: 2 }}>
                                  {slot.location} ·{' '}
                                  {PHOTO_EVENT_CATEGORY_LABELS[slot.eventCategory] || 'Sự kiện'}
                                </div>
                              </td>
                              <td data-label="Trạng thái & Nhân sự">
                                <div
                                  style={{
                                    display: 'flex',
                                    flexDirection: 'column',
                                    gap: 5,
                                    alignItems: 'flex-start',
                                  }}
                                >
                                  <span
                                    className="ev-badge"
                                    style={{
                                      background: st.bg,
                                      color: st.text,
                                      borderColor: st.border,
                                    }}
                                  >
                                    {PHOTO_STATUS_LABELS[slot.status]}
                                  </span>
                                  {slot.assignedPhotographer && (
                                    <span style={{ fontSize: 11.5, color: '#1e40af', fontWeight: 600 }}>
                                      Phụ trách: {slot.assignedPhotographer}
                                    </span>
                                  )}
                                  {slot.albumUrl && (
                                    <a
                                      href={slot.albumUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      style={{ fontSize: 12, fontWeight: 700, color: '#15803d' }}
                                    >
                                      Xem Album ảnh
                                    </a>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </main>

      <PublicFooter />
    </div>
  );
}

export default function ChupHinhPage() {
  return (
    <Suspense
      fallback={
        <div className="ev-page">
          <div className="ev-container">
            <div className="ev-shell" style={{ padding: 20 }}>
              <p style={{ fontSize: 14, color: '#475569', margin: 0 }}>
                Đang tải Cổng Đăng ký Chụp hình Sự kiện...
              </p>
            </div>
          </div>
        </div>
      }
    >
      <PhotoPortalContent />
    </Suspense>
  );
}
