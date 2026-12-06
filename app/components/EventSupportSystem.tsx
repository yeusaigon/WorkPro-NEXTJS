'use client';

import { useEffect, useState } from 'react';
import {
  DEFAULT_EVENT_NOTIFICATION_CONFIG,
  EVENT_LOCATIONS,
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
function getStatusGuidance(
  rec: EventPublicSlotRecord,
  hotlinePhone = DEFAULT_EVENT_NOTIFICATION_CONFIG.hotlinePhone
): {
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
      actionHint: rec.statusReason
        ? `Lý do: ${rec.statusReason}. Liên hệ chuyên viên ICC (${hotlinePhone}) nếu cần tư vấn phương án thay thế và nộp lại.`
        : `Vui lòng liên hệ chuyên viên ICC (${hotlinePhone}) để biết lý do điều chỉnh vị trí, thời gian hoặc phương án an toàn trước khi đăng ký lại.`,
    };
  }
  if (rec.status === 'cancelled') {
    return {
      stepIndex: -1,
      toneClass: 'ev-alert-warn',
      headline: 'Lịch giữ chỗ đã được hủy',
      actionHint: rec.statusReason
        ? `Lý do hủy: ${rec.statusReason}. Mặt bằng này đã được giải phóng trên lịch công khai để Quý đơn vị đăng ký lại khi có nhu cầu.`
        : 'Mặt bằng này đã được giải phóng trên lịch công khai. Quý đơn vị có thể đăng ký lịch mới khi có nhu cầu.',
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
    headline: 'Đã khóa giữ chỗ tạm thời — Đang chờ rà soát (tối đa 03 ngày làm việc)',
    actionHint:
      'Khung giờ được đánh dấu "Đã có đơn vị đăng ký · Chờ duyệt" trên bảng để tránh đặt trùng; tên đơn vị và sự kiện sẽ hiển thị công khai sau khi được phê duyệt chính thức.',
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
  hotlinePhone,
}: {
  record: EventPublicSlotRecord;
  onCopyRef: (code: string) => void;
  hotlinePhone?: string;
}) {
  const st = STATUS_STYLES[record.status];
  const guidance = getStatusGuidance(record, hotlinePhone);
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
          <div style={{ fontSize: 15, fontWeight: 700, color: '#0f172a', lineHeight: 1.3 }}>
            {record.companyName}
          </div>
          {record.eventTitle && record.eventTitle !== record.companyName && (
            <div style={{ fontSize: 12.5, color: '#334155', marginTop: 2 }}>
              {record.eventTitle}
            </div>
          )}
          <div className="ev-lookup-ref-row" style={{ marginTop: 6 }}>
            <span className="ev-lookup-sub" style={{ marginTop: 0 }}>
              Mã phiếu: <strong>{record.refCode}</strong>
            </span>
            <button
              type="button"
              className="ev-mini-copy-btn"
              onClick={() => onCopyRef(record.refCode)}
              title="Sao chép mã phiếu để đối chiếu với ICC"
            >
              Sao chép
            </button>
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
        {record.isRushRequest && (
          <div style={{ marginTop: 4, color: '#b91c1c', fontWeight: 600 }}>
            Ghi chú tiến độ: Hồ sơ nộp cận ngày (&lt; 10 ngày làm việc) — ICC đang xem xét ưu tiên.
          </div>
        )}
      </div>
    </div>
  );
}

export interface CampusVenueMapPanelProps {
  activeCategory: EventSpaceCategory;
  onFilterByBuilding: (keyword: string, cat: EventSpaceCategory) => void;
  onBookLocation: (locId: string) => void;
  variant?: 'inline' | 'modal';
}

/** Interactive Campus Blueprint panel visualizing all 22 booth/backdrop locations. */
export function CampusVenueMapPanel({
  activeCategory,
  onFilterByBuilding,
  onBookLocation,
  variant = 'inline',
}: CampusVenueMapPanelProps) {
  const [selectedCluster, setSelectedCluster] = useState<string>('Nhà H');
  const [catOverride, setCatOverride] = useState<EventSpaceCategory | null>(null);
  const catTab = catOverride ?? activeCategory;

  const banBoothZones: Array<{
    cluster: string;
    shortTitle: string;
    subtitle: string;
    x: number;
    y: number;
    w: number;
    h: number;
  }> = [
    { cluster: 'Nhà H', shortTitle: 'NHÀ H', subtitle: 'Phía nhà A · Phía nhà B', x: 20, y: 18, w: 176, h: 80 },
    { cluster: 'Nhà D', shortTitle: 'NHÀ D', subtitle: 'Phía nhà X · Phía nhà VHSV', x: 212, y: 18, w: 176, h: 80 },
    { cluster: 'Nhà F', shortTitle: 'NHÀ F', subtitle: 'Phía nhà VHSV · Phía nhà C', x: 404, y: 18, w: 176, h: 80 },
    { cluster: 'Nhà VHSV', shortTitle: 'NHÀ VHSV', subtitle: 'Phía nhà D · Phía nhà F', x: 20, y: 112, w: 176, h: 80 },
    { cluster: 'Sự kiện', shortTitle: 'SỰ KIỆN', subtitle: 'A7 · E4', x: 212, y: 112, w: 176, h: 80 },
    { cluster: 'NVD', shortTitle: 'NVD', subtitle: 'CS Nguyễn Văn Dung', x: 404, y: 112, w: 176, h: 80 },
    { cluster: 'Nhà E', shortTitle: 'TRƯỚC/SAU NHÀ E', subtitle: 'Cạnh đầu thang cuốn (Booth 3x3m)', x: 20, y: 206, w: 560, h: 72 },
  ];

  const backdropZones: Array<{
    cluster: string;
    shortTitle: string;
    subtitle: string;
    x: number;
    y: number;
    w: number;
    h: number;
  }> = [
    { cluster: 'Nhà H', shortTitle: 'NHÀ H', subtitle: 'Sảnh chính · Tường Alu', x: 20, y: 18, w: 176, h: 122 },
    { cluster: 'Nhà E', shortTitle: 'NHÀ E', subtitle: 'Xéo (Nhà B) · Giữa · Xéo (Nhà F)', x: 212, y: 18, w: 176, h: 122 },
    { cluster: 'Nhà D', shortTitle: 'NHÀ D', subtitle: 'Tường Alu · Cầu thang', x: 404, y: 18, w: 176, h: 122 },
    { cluster: 'Nhà xe Trung tâm', shortTitle: 'NHÀ XE TRUNG TÂM', subtitle: 'Phía nhà F · Phía nhà H', x: 20, y: 154, w: 272, h: 124 },
    { cluster: 'Nhà B', shortTitle: 'NHÀ B', subtitle: 'Vách Phòng NC3', x: 308, y: 154, w: 272, h: 124 },
  ];

  const activeZones = catTab === 'backdrop' ? backdropZones : banBoothZones;
  const effectiveCluster = activeZones.some((z) => z.cluster === selectedCluster)
    ? selectedCluster
    : activeZones[0].cluster;

  const matchingLocations: EventLocationSpec[] = EVENT_LOCATIONS.filter(
    (loc) =>
      loc.spaceCategory === catTab &&
      loc.cluster.toLowerCase() === effectiveCluster.toLowerCase()
  );

  const fallbackAllInCategory = EVENT_LOCATIONS.filter((loc) => loc.spaceCategory === catTab);
  const shownLocations = matchingLocations.length > 0 ? matchingLocations : fallbackAllInCategory;
  const svgHeight = 296;

  return (
    <div className={variant === 'inline' ? 'ev-inline-map ev-section-card' : undefined} style={variant === 'inline' ? { marginBottom: 0 } : undefined}>
      {variant === 'inline' && (
        <div className="ev-section-title" style={{ marginBottom: 12 }}>
          <span>Sơ đồ trực quan 22 vị trí Mặt bằng Sự kiện IUH</span>
          <span style={{ fontSize: 12, fontWeight: 500, color: '#64748b' }}>
            Bấm vào từng khu vực để xem quy cách chi tiết, lọc lịch hoặc đặt chỗ ngay
          </span>
        </div>
      )}

      <div className="ev-map-controls">
        <div className="ev-seg-soft" role="tablist" aria-label="Loại mặt bằng trên sơ đồ">
          <button
            type="button"
            className={`ev-seg-soft-btn ${catTab === 'ban_booth' ? 'active' : ''}`}
            onClick={() => setCatOverride('ban_booth')}
          >
            Bàn / Booth (12 vị trí)
          </button>
          <button
            type="button"
            className={`ev-seg-soft-btn ${catTab === 'backdrop' ? 'active' : ''}`}
            onClick={() => setCatOverride('backdrop')}
          >
            Backdrop (10 vị trí)
          </button>
        </div>

        <button
          type="button"
          className="ev-btn ev-btn-primary"
          onClick={() => onFilterByBuilding(effectiveCluster, catTab)}
        >
          Lọc lịch khu {effectiveCluster}
        </button>
      </div>

      <div className="ev-map-grid">
        <div className="ev-svg-map-wrap">
          <svg
            viewBox={`0 0 600 ${svgHeight}`}
            className="ev-svg-map"
            role="img"
            aria-label="Sơ đồ phân khu vị trí mặt bằng sự kiện theo dữ liệu bảng Excel"
          >
            <rect x="0" y="0" width="600" height={svgHeight} rx="10" fill="#f8fafc" />
            {activeZones.map((zone) => {
              const posCount = EVENT_LOCATIONS.filter(
                (l) => l.spaceCategory === catTab && l.cluster === zone.cluster
              ).length;
              const active = effectiveCluster === zone.cluster;
              return (
                <g
                  key={zone.cluster}
                  className="ev-svg-zone"
                  onClick={() => setSelectedCluster(zone.cluster)}
                  style={{ cursor: 'pointer' }}
                >
                  <rect
                    x={zone.x}
                    y={zone.y}
                    width={zone.w}
                    height={zone.h}
                    rx="8"
                    fill={active ? '#21409a' : '#ffffff'}
                    stroke={active ? '#fdb924' : '#cbd5e1'}
                    strokeWidth={active ? '2.5' : '1.2'}
                  />
                  <text
                    x={zone.x + 12}
                    y={zone.y + 26}
                    fontSize="12.5"
                    fontWeight="800"
                    fill={active ? '#ffffff' : '#1e3a8a'}
                  >
                    {zone.shortTitle}
                  </text>
                  <text
                    x={zone.x + 12}
                    y={zone.y + 44}
                    fontSize="10.5"
                    fill={active ? '#e2e8f0' : '#475569'}
                  >
                    {zone.subtitle}
                  </text>
                  <text
                    x={zone.x + 12}
                    y={zone.y + zone.h - 13}
                    fontSize="10"
                    fontWeight="700"
                    fill={active ? '#fdb924' : '#2563eb'}
                  >
                    {`${posCount} điểm đặt`}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        <div className="ev-map-detail-panel">
          <div className="ev-map-detail-head">
            <strong>Vị trí tại {effectiveCluster}</strong>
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
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="ev-modal-backdrop"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        className="ev-modal ev-modal-wide ev-modal-map"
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
              Bấm vào khu vực để xem quy cách chi tiết, lọc lịch hoặc đặt chỗ ngay
            </p>
          </div>
          <button
            type="button"
            className="ev-modal-icon-close"
            onClick={onClose}
            aria-label="Đóng sơ đồ"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>

        <div className="ev-modal-body">
          <CampusVenueMapPanel
            activeCategory={activeCategory}
            variant="modal"
            onFilterByBuilding={(kw, cat) => {
              onFilterByBuilding(kw, cat);
              onClose();
            }}
            onBookLocation={onBookLocation}
          />
        </div>
      </div>
    </div>
  );
}

/** Comprehensive Support Banner Stack: empty-period 1-click jump & concise 1-line 10-day reminder. */
export function SupportBannerStack({
  todayIso,
  dataNotice,
  periodEmptyButFutureHasSlots,
  nextUpcomingSlot,
  futureCount,
  showLegend = false,
  onJumpToNextUpcoming,
  onOpenRules,
}: {
  todayIso: string;
  dataNotice: string | null;
  periodEmptyButFutureHasSlots: boolean;
  nextUpcomingSlot: EventPublicSlotRecord | null;
  futureCount: number;
  showLegend?: boolean;
  notificationConfig?: EventNotificationConfig;
  onJumpToNextUpcoming: (isoDate: string, spaceCategory: EventSpaceCategory) => void;
  onOpenMap?: () => void;
  onOpenRules: () => void;
  onCopyContact?: (value: string, label: string) => void;
}) {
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
              <strong>Kỳ đang xem hiện trống lịch.</strong>{' '}
              Có <strong>{futureCount} sự kiện</strong> sắp diễn ra gần nhất từ{' '}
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

      <div className="ev-assist-line">
        <span className="ev-assist-main-copy">
          <span className="ev-assist-dot" aria-hidden="true" />
          <span className="ev-assist-line-text">
            Gửi hồ sơ trước tối thiểu <strong>10 ngày làm việc</strong>, sớm nhất{' '}
            <strong>{formatDisplayDate(earliestStandardDate)}</strong>. Có thi công, dùng điện cần Biên bản 3 bên.{' '}
            <button
              type="button"
              className="ev-inline-link-btn"
              onClick={onOpenRules}
            >
              Chi tiết
            </button>
          </span>
        </span>
        {showLegend && (
          <div className="ev-assist-legend" aria-label="Chú thích trạng thái ô lịch">
            <span className="ev-assist-legend-item">
              <span className="ev-assist-legend-dot" style={{ background: '#16a34a' }} />
              Đã duyệt
            </span>
            <span className="ev-assist-legend-item">
              <span className="ev-assist-legend-dot" style={{ background: '#d97706' }} />
              Chờ duyệt
            </span>
            <span className="ev-assist-legend-item">
              <span className="ev-assist-legend-dot" style={{ background: '#dc2626' }} />
              Nghỉ lễ / Khóa
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
