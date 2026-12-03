'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  EVENT_LOCATIONS,
  ICC_EVENT_DRIVE_FOLDER_URL,
  ICC_REGULATION_PDF_URL,
  STATUS_LABELS,
  STATUS_STYLES,
  addDaysIso,
  countWorkingDaysBetween,
  formatDisplayDate,
  getLocationName,
} from '@/lib/event-booking-constants';
import type {
  EventBookingStatus,
  EventLocationSpec,
  EventNotificationConfig,
  EventPublicSlotRecord,
  EventSpaceCategory,
} from '@/lib/event-booking-types';

export interface ToastNotice {
  id: number;
  tone: 'success' | 'info' | 'warn';
  message: string;
}

/** Compute the earliest calendar date (YYYY-MM-DD) that satisfies `minWorkingDays` ahead of `fromIso`. */
export function getEarliestStandardDateIso(fromIso: string, minWorkingDays = 10): string {
  let candidate = fromIso;
  let guard = 0;
  while (guard < 45) {
    candidate = addDaysIso(candidate, 1);
    guard += 1;
    if (countWorkingDaysBetween(fromIso, candidate) >= minWorkingDays) {
      return candidate;
    }
  }
  return addDaysIso(fromIso, 14);
}

/** Return visual human guidance & SLA estimate for each registration status. */
function getStatusGuidance(rec: EventPublicSlotRecord): {
  stepIndex: number;
  toneClass: string;
  headline: string;
  actionHint: string;
} {
  if (rec.status === 'rejected') {
    return {
      stepIndex: -1,
      toneClass: 'ev-alert-danger',
      headline: 'Hồ sơ chưa đủ điều kiện phê duyệt',
      actionHint:
        'Vui lòng liên hệ chuyên viên ICC (máy lẻ 829) để biết lý do điều chỉnh vị trí, thời gian hoặc phương án an toàn trước khi đăng ký lại.',
    };
  }
  if (rec.status === 'cancelled') {
    return {
      stepIndex: -1,
      toneClass: 'ev-alert-warn',
      headline: 'Lịch giữ chỗ đã được hủy',
      actionHint:
        'Mặt bằng này đã được giải phóng trên lịch công khai. Quý đơn vị có thể đăng ký lịch mới khi có nhu cầu.',
    };
  }
  if (rec.status === 'completed') {
    return {
      stepIndex: 4,
      toneClass: 'ev-alert-success',
      headline: 'Sự kiện đã hoàn tất và nghiệm thu hoàn trả mặt bằng',
      actionHint:
        'Cảm ơn Quý đơn vị đã phối hợp đảm bảo mỹ quan và an toàn khuôn viên Trường.',
    };
  }
  if (rec.status === 'approved') {
    return {
      stepIndex: 3,
      toneClass: 'ev-alert-success',
      headline: 'Đã phê duyệt — Được phép triển khai theo khung giờ đã đăng ký',
      actionHint: rec.needsThreePartySign
        ? 'Nhớ mang theo Biên bản phối hợp 3 bên (TT TT-TT, Phòng Dịch vụ, Phòng QL KTX) và danh sách nhân sự/CCCD khi vận chuyển thi công.'
        : 'Vui lòng có mặt đúng khung giờ chuẩn bị và hoàn trả nguyên trạng mặt bằng sau khi kết thúc.',
    };
  }
  if (rec.status === 'submitted_bgh') {
    return {
      stepIndex: 2,
      toneClass: 'ev-alert-info',
      headline: 'Hồ sơ đang trình Ban Giám hiệu phê duyệt',
      actionHint:
        'Các đơn vị liên quan đã thống nhất phương án. Trung tâm TT-TT sẽ thông báo kết quả chính thức qua Email/SĐT liên hệ ngay khi có ký duyệt.',
    };
  }
  if (rec.status === 'coordinating') {
    return {
      stepIndex: 1,
      toneClass: 'ev-alert-info',
      headline: 'Đang lấy ý kiến phối hợp liên đơn vị (03–05 ngày làm việc)',
      actionHint:
        'ICC đang chuyển thông tin tới Phòng Dịch vụ / Quản trị / QL KTX (nếu có dùng điện, thi công hoặc phát mẫu) để thống nhất phương án an toàn.',
    };
  }
  return {
    stepIndex: 0,
    toneClass: 'ev-alert-warn',
    headline: 'Đã khóa lịch tạm thời — Đang chờ rà soát hồ sơ (tối đa 03 ngày làm việc)',
    actionHint:
      'Vị trí của Quý đơn vị đã được giữ chỗ để tránh trùng lịch. Đảm bảo đã hoàn thiện bộ hồ sơ bản cứng/mềm theo biểu mẫu trên Google Drive.',
  };
}

/** Toast notification bar rendered above all overlays for instant user feedback. */
export function ActionToastBar({
  toast,
  onDismiss,
}: {
  toast: ToastNotice | null;
  onDismiss: () => void;
}) {
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(onDismiss, 3600);
    return () => window.clearTimeout(timer);
  }, [toast, onDismiss]);

  if (!toast) return null;

  return (
    <div
      className={`ev-toast ev-toast-${toast.tone}`}
      role="status"
      aria-live="polite"
    >
      <span className="ev-toast-dot" aria-hidden="true" />
      <span className="ev-toast-text">{toast.message}</span>
      <button
        type="button"
        className="ev-toast-close"
        onClick={onDismiss}
        aria-label="Đóng thông báo"
      >
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
          <line x1="18" y1="6" x2="6" y2="18" />
          <line x1="6" y1="6" x2="18" y2="18" />
        </svg>
      </button>
    </div>
  );
}

/** Visual 4-step workflow tracker & status-specific guidance for Lookup tab. */
export function LookupProgressCard({
  record,
  onCopyRef,
}: {
  record: EventPublicSlotRecord;
  onCopyRef: (code: string) => void;
}) {
  const st = STATUS_STYLES[record.status];
  const guidance = getStatusGuidance(record);
  const steps: Array<{ key: EventBookingStatus; label: string }> = [
    { key: 'pending', label: '1. Tiếp nhận & Khóa lịch' },
    { key: 'coordinating', label: '2. Phối hợp đơn vị' },
    { key: 'submitted_bgh', label: '3. Trình Ban Giám hiệu' },
    { key: 'approved', label: '4. Đã duyệt tổ chức' },
  ];

  return (
    <div className="ev-lookup-result-card">
      <div className="ev-lookup-head">
        <div>
          <div className="ev-lookup-ref-row">
            <strong>Mã hồ sơ: {record.refCode}</strong>
            <button
              type="button"
              className="ev-mini-copy-btn"
              onClick={() => onCopyRef(record.refCode)}
            >
              Sao chép mã
            </button>
          </div>
          <div className="ev-lookup-sub">
            Nguồn dữ liệu:{' '}
            {record.source === 'sheet_import'
              ? 'Lịch đồng bộ tổng hợp ICC'
              : 'Đăng ký trực tuyến Cổng Sự kiện'}
          </div>
        </div>
        <span
          className="ev-badge"
          style={{ background: st.bg, color: st.text, borderColor: st.border }}
        >
          {STATUS_LABELS[record.status]}
        </span>
      </div>

      {guidance.stepIndex >= 0 && (
        <ol className="ev-stepper" aria-label="Tiến trình xử lý hồ sơ">
          {steps.map((step, idx) => {
            const state =
              idx < guidance.stepIndex
                ? 'is-done'
                : idx === guidance.stepIndex
                ? 'is-current'
                : 'is-upcoming';
            return (
              <li key={step.key} className={`ev-step ${state}`}>
                <span className="ev-step-marker" aria-hidden="true">
                  {idx < guidance.stepIndex ? (
                    <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3">
                      <polyline points="20 6 9 17 4 12" />
                    </svg>
                  ) : (
                    idx + 1
                  )}
                </span>
                <span className="ev-step-label">{step.label}</span>
              </li>
            );
          })}
        </ol>
      )}

      <div className={`ev-alert ${guidance.toneClass}`} style={{ marginBottom: 12 }}>
        <strong>{guidance.headline}</strong>
        <div style={{ marginTop: 3 }}>{guidance.actionHint}</div>
      </div>

      <div className="ev-card-meta">
        <div>
          <strong>Đơn vị đăng ký:</strong> {record.companyName}
        </div>
        <div>
          <strong>Sự kiện:</strong> {record.eventTitle || record.companyName}
        </div>
        <div>
          <strong>Vị trí:</strong> {record.locationIds.map(getLocationName).join(', ')}
        </div>
        <div>
          <strong>Lịch thực hiện:</strong>{' '}
          {(record.timeSlots && record.timeSlots.length > 0
            ? record.timeSlots
            : [
                {
                  date: record.date,
                  prepStart: record.prepStart,
                  timeStart: record.timeStart,
                  timeEnd: record.timeEnd,
                  teardownEnd: record.teardownEnd,
                },
              ]
          )
            .map((s) => `${formatDisplayDate(s.date)} (${s.prepStart}–${s.teardownEnd})`)
            .join('; ')}
        </div>
        {record.needsThreePartySign && (
          <div style={{ marginTop: 6, color: '#92400e', fontWeight: 600 }}>
            Lưu ý hồ sơ: Có hạng mục thi công / nguồn điện — áp dụng Biên bản phối hợp 3 bên (TT TT-TT, Phòng Dịch vụ, Phòng QL KTX).
          </div>
        )}
      </div>
    </div>
  );
}

/** Interactive Campus Blueprint Modal visualizing all 22 booth/backdrop locations for non-IUH partners. */
export function CampusVenueMapModal({
  open,
  activeCategory,
  onClose,
  onFilterByBuilding,
  onBookLocation,
}: {
  open: boolean;
  activeCategory: EventSpaceCategory;
  onClose: () => void;
  onFilterByBuilding: (keyword: string, cat: EventSpaceCategory) => void;
  onBookLocation: (locId: string) => void;
}) {
  const [selectedCluster, setSelectedCluster] = useState<string>('Nhà H');
  const [catOverride, setCatOverride] = useState<EventSpaceCategory | null>(null);
  const catTab = catOverride ?? activeCategory;

  const handleClose = () => {
    setCatOverride(null);
    onClose();
  };

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setCatOverride(null);
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const clusterZones: Array<{
    cluster: string;
    shortTitle: string;
    subtitle: string;
    x: number;
    y: number;
    w: number;
    h: number;
  }> = [
    { cluster: 'Nhà H', shortTitle: 'NHÀ H', subtitle: 'Cổng chính · Sảnh H & Phía A/B', x: 24, y: 26, w: 168, h: 86 },
    { cluster: 'Nhà E', shortTitle: 'NHÀ E', subtitle: 'Trung tâm · Thang cuốn & Backdrop', x: 224, y: 26, w: 184, h: 86 },
    { cluster: 'Nhà B', shortTitle: 'NHÀ B', subtitle: 'Vách Phòng NC3', x: 438, y: 26, w: 138, h: 86 },
    { cluster: 'Nhà D', shortTitle: 'NHÀ D', subtitle: 'Phía X, Alu E & VHSV', x: 24, y: 136, w: 168, h: 84 },
    { cluster: 'Sự kiện', shortTitle: 'SÂN A7 / E4', subtitle: 'Khu gian hàng tập trung', x: 224, y: 136, w: 184, h: 84 },
    { cluster: 'Nhà xe Trung tâm', shortTitle: 'NHÀ XE TT', subtitle: 'Backdrop phía F & H', x: 438, y: 136, w: 138, h: 84 },
    { cluster: 'Nhà VHSV', shortTitle: 'NHÀ VHSV', subtitle: 'Phía nhà D & F', x: 24, y: 242, w: 168, h: 72 },
    { cluster: 'Nhà F', shortTitle: 'NHÀ F', subtitle: 'Phía VHSV & nhà C', x: 224, y: 242, w: 184, h: 72 },
    { cluster: 'NVD', shortTitle: 'KHU NVD', subtitle: 'Khu vực NVD', x: 438, y: 242, w: 138, h: 72 },
  ];

  const matchingLocations: EventLocationSpec[] = EVENT_LOCATIONS.filter(
    (loc) =>
      loc.spaceCategory === catTab &&
      (loc.cluster.toLowerCase() === selectedCluster.toLowerCase() ||
        (selectedCluster === 'Nhà xe Trung tâm' && loc.cluster === 'Nhà xe Trung tâm'))
  );

  const fallbackAllInCategory = EVENT_LOCATIONS.filter((loc) => loc.spaceCategory === catTab);
  const shownLocations = matchingLocations.length > 0 ? matchingLocations : fallbackAllInCategory;

  return (
    <div
      className="ev-modal-backdrop"
      onClick={(e) => e.target === e.currentTarget && handleClose()}
    >
      <div
        className="ev-modal ev-modal-wide"
        role="dialog"
        aria-modal="true"
        aria-labelledby="campus-map-title"
      >
        <div className="ev-modal-head">
          <div>
            <h3 id="campus-map-title" className="ev-modal-title">
              Sơ đồ trực quan 22 vị trí Mặt bằng Sự kiện IUH
            </h3>
            <p style={{ margin: '2px 0 0', fontSize: 12, color: '#64748b' }}>
              Bấm vào một tòa nhà hoặc khu vực trên sơ đồ để xem quy cách, lọc lịch hoặc đặt chỗ ngay
            </p>
          </div>
          <button
            type="button"
            className="ev-modal-icon-close"
            onClick={handleClose}
            aria-label="Đóng sơ đồ"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>

        <div className="ev-modal-body">
          <div className="ev-map-hero-banner">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/brand/iuh-campus-pano.webp"
              alt="Toàn cảnh khuôn viên Đại học Công nghiệp TP.HCM (12 Nguyễn Văn Bảo)"
              className="ev-map-hero-img"
            />
            <div className="ev-map-hero-caption">
              <strong>Cơ sở chính IUH — 12 Nguyễn Văn Bảo, P. Hạnh Thông, TP.HCM</strong>
              <span>12 vị trí Bàn/Booth &amp; 10 vị trí Backdrop · Liên hệ khảo sát thực địa: (028) 38940 390 (829)</span>
            </div>
          </div>

          <div className="ev-map-controls">
            <div className="ev-seg" role="tablist" aria-label="Loại mặt bằng trên sơ đồ">
              <button
                type="button"
                className={`ev-seg-btn ${catTab === 'ban_booth' ? 'active' : ''}`}
                onClick={() => setCatOverride('ban_booth')}
              >
                Bàn / Booth (12 vị trí)
              </button>
              <button
                type="button"
                className={`ev-seg-btn ${catTab === 'backdrop' ? 'active' : ''}`}
                onClick={() => setCatOverride('backdrop')}
              >
                Backdrop (10 vị trí)
              </button>
            </div>

            <button
              type="button"
              className="ev-btn ev-btn-primary"
              onClick={() => {
                onFilterByBuilding(selectedCluster, catTab);
                handleClose();
              }}
            >
              Lọc lịch khu {selectedCluster}
            </button>
          </div>

          <div className="ev-map-grid">
            <div className="ev-svg-map-wrap">
              <svg
                viewBox="0 0 600 338"
                className="ev-svg-map"
                role="img"
                aria-label="Sơ đồ phân khu mặt bằng sự kiện tại cơ sở chính IUH"
              >
                <rect x="0" y="0" width="600" height="338" rx="10" fill="#f8fafc" />
                <text x="24" y="16" fontSize="10" fontWeight="700" fill="#64748b">
                  TRỤC GIAO THÔNG CHÍNH — ĐƯỜNG NGUYỄN VĂN BẢO (HƯỚNG TỪ CỔNG CHÍNH)
                </text>
                {clusterZones.map((zone) => {
                  const hasPositionsInCat = EVENT_LOCATIONS.some(
                    (l) => l.spaceCategory === catTab && l.cluster === zone.cluster
                  );
                  const active = selectedCluster === zone.cluster;
                  return (
                    <g
                      key={zone.cluster}
                      className="ev-svg-zone"
                      onClick={() => setSelectedCluster(zone.cluster)}
                      style={{ cursor: 'pointer', opacity: hasPositionsInCat ? 1 : 0.48 }}
                    >
                      <rect
                        x={zone.x}
                        y={zone.y}
                        width={zone.w}
                        height={zone.h}
                        rx="8"
                        fill={active ? '#21409a' : hasPositionsInCat ? '#ffffff' : '#f1f5f9'}
                        stroke={active ? '#fdb924' : '#cbd5e1'}
                        strokeWidth={active ? '2.5' : '1.2'}
                      />
                      <text
                        x={zone.x + 12}
                        y={zone.y + 28}
                        fontSize="13"
                        fontWeight="800"
                        fill={active ? '#ffffff' : '#1e3a8a'}
                      >
                        {zone.shortTitle}
                      </text>
                      <text
                        x={zone.x + 12}
                        y={zone.y + 46}
                        fontSize="10.5"
                        fill={active ? '#e2e8f0' : '#475569'}
                      >
                        {zone.subtitle}
                      </text>
                      <text
                        x={zone.x + 12}
                        y={zone.y + zone.h - 14}
                        fontSize="10"
                        fontWeight="700"
                        fill={active ? '#fdb924' : '#2563eb'}
                      >
                        {hasPositionsInCat
                          ? `${
                              EVENT_LOCATIONS.filter(
                                (l) => l.spaceCategory === catTab && l.cluster === zone.cluster
                              ).length
                            } điểm đặt`
                          : 'Không bố trí loại này'}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>

            <div className="ev-map-detail-panel">
              <div className="ev-map-detail-head">
                <strong>
                  {matchingLocations.length > 0
                    ? `Vị trí tại ${selectedCluster}`
                    : `Chưa có điểm ${catTab === 'backdrop' ? 'Backdrop' : 'Bàn/Booth'} tại ${selectedCluster} — Hiển thị toàn bộ nhóm:`}
                </strong>
              </div>
              <div className="ev-map-loc-list">
                {shownLocations.map((loc) => (
                  <div key={loc.id} className="ev-map-loc-card">
                    <div>
                      <div className="ev-map-loc-name">{loc.name}</div>
                      <div className="ev-map-loc-rule">
                        Quy cách: {loc.capacityRule}
                        {loc.dimensions ? ` · Kích thước: ${loc.dimensions}` : ''}
                      </div>
                    </div>
                    <button
                      type="button"
                      className="ev-btn ev-btn-sm ev-btn-primary"
                      onClick={() => onBookLocation(loc.id)}
                    >
                      Đặt vị trí này
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/** Comprehensive Support Banner Stack: empty-period jump, 10-day SLA calculator, and quick ICC hotline. */
export function SupportBannerStack({
  todayIso,
  dataNotice,
  periodEmptyButFutureHasSlots,
  nextUpcomingSlot,
  futureCount,
  notificationConfig,
  onJumpToNextUpcoming,
  onOpenMap,
  onOpenRules,
  onCopyContact,
}: {
  todayIso: string;
  dataNotice: string | null;
  periodEmptyButFutureHasSlots: boolean;
  nextUpcomingSlot: EventPublicSlotRecord | null;
  futureCount: number;
  notificationConfig: EventNotificationConfig;
  onJumpToNextUpcoming: (isoDate: string, spaceCategory: EventSpaceCategory) => void;
  onOpenMap: () => void;
  onOpenRules: () => void;
  onCopyContact: (value: string, label: string) => void;
}) {
  const [tipsCollapsed, setTipsCollapsed] = useState(false);
  const [emptyDismissed, setEmptyDismissed] = useState(false);

  const earliestStandardDate = getEarliestStandardDateIso(todayIso, 10);

  return (
    <div className="ev-support-stack">
      {dataNotice && (
        <div className="ev-alert ev-alert-info" role="status">
          <strong>Đồng bộ dữ liệu:</strong> {dataNotice}
        </div>
      )}

      {periodEmptyButFutureHasSlots && nextUpcomingSlot && !emptyDismissed && (
        <div className="ev-smart-banner ev-smart-banner-accent" role="status">
          <div className="ev-smart-banner-body">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" aria-hidden="true">
              <circle cx="12" cy="12" r="10" />
              <line x1="12" y1="8" x2="12" y2="12" />
              <line x1="12" y1="16" x2="12.01" y2="16" />
            </svg>
            <div>
              <strong>Khoảng thời gian đang xem hiện trống toàn bộ 22 vị trí.</strong>{' '}
              Hiện có <strong>{futureCount} sự kiện</strong> sắp diễn ra gần nhất từ ngày{' '}
              <strong>{formatDisplayDate(nextUpcomingSlot.date)}</strong> ({nextUpcomingSlot.companyName}).
            </div>
          </div>
          <div className="ev-smart-banner-actions">
            <button
              type="button"
              className="ev-btn ev-btn-sm ev-btn-primary"
              onClick={() =>
                onJumpToNextUpcoming(nextUpcomingSlot.date, nextUpcomingSlot.spaceCategory)
              }
            >
              Đến sự kiện gần nhất
            </button>
            <button
              type="button"
              className="ev-banner-dismiss"
              onClick={() => setEmptyDismissed(true)}
              aria-label="Ẩn gợi ý kỳ trống"
            >
              Đóng
            </button>
          </div>
        </div>
      )}

      <div className={`ev-assist-strip ${tipsCollapsed ? 'is-collapsed' : ''}`}>
        <div className="ev-assist-main">
          <span className="ev-assist-pill">Hỗ trợ đặt lịch</span>
          {!tipsCollapsed ? (
            <span className="ev-assist-text">
              Hồ sơ chuẩn gửi trước tối thiểu <strong>10 ngày làm việc</strong> (tổ chức từ{' '}
              <strong>{formatDisplayDate(earliestStandardDate)}</strong> trở đi). Có thi công/điện cần Biên bản 3 bên.{' '}
              <button
                type="button"
                className="ev-inline-link-btn"
                onClick={onOpenMap}
              >
                Xem sơ đồ 22 vị trí
              </button>
              {' · '}
              <button
                type="button"
                className="ev-inline-link-btn"
                onClick={onOpenRules}
              >
                Quy định &amp; Hồ sơ mẫu
              </button>
              {' · '}
              <button
                type="button"
                className="ev-inline-link-btn"
                onClick={() =>
                  onCopyContact(notificationConfig.hotlinePhone, 'SĐT điều phối ICC')
                }
              >
                Hotline: {notificationConfig.hotlinePhone}
              </button>
            </span>
          ) : (
            <span className="ev-assist-text">
              Đang thu gọn thanh hướng dẫn đặt lịch (Mốc 10 ngày: từ {formatDisplayDate(earliestStandardDate)}).
            </span>
          )}
        </div>

        <div className="ev-assist-right">
          <Link href="/su-kien/dang-ky/" className="ev-inline-link-btn">
            Đăng ký nhanh
          </Link>
          <a
            href={ICC_EVENT_DRIVE_FOLDER_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="ev-inline-link-btn"
          >
            Drive mẫu
          </a>
          <a
            href={ICC_REGULATION_PDF_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="ev-inline-link-btn"
          >
            PDF Quy định
          </a>
          <button
            type="button"
            className="ev-banner-dismiss"
            onClick={() => setTipsCollapsed((v) => !v)}
          >
            {tipsCollapsed ? 'Mở rộng' : 'Thu gọn'}
          </button>
        </div>
      </div>
    </div>
  );
}
