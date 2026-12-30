'use client';

import '../../su-kien/su-kien.css';
import '../led-nha-h.css';
import Link from 'next/link';
import { FormEvent, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import PublicHeader from '@/app/components/PublicHeader';
import PublicFooter from '@/app/components/PublicFooter';
import TurnstileWidget, {
  verifyTurnstileBeforeSubmit,
  type TurnstileWidgetRef,
} from '@/app/components/TurnstileWidget';
import IuhUnitSelect from '@/app/components/IuhUnitSelect';
import RevealSection from '@/app/components/RevealSection';
import { useAppNotify } from '@/app/components/AppNotificationProvider';
import {
  LED_STATUS_LABELS,
  LED_UNIT_TYPE_LABELS,
  doLedTimesOverlap,
  type LedUnitType,
} from '@/lib/led-booking-constants';
import {
  createLedBooking,
  findLedSlotConflicts,
  subscribeLedPublicSlots,
  type LedPublicSlotRecord,
} from '@/lib/led-booking-service';
import { mapUnitCategoryToLedType } from '@/lib/iuh-units-service';
import {
  DEFAULT_SITE_PORTAL_CONFIG,
  subscribeSitePortalConfig,
  type SitePortalConfig,
} from '@/lib/site-config-service';
import { formatDisplayDate, getTodayIso, sanitizePublicHttpUrl } from '@/lib/event-booking-constants';
import { useClientTodayIso } from '@/app/hooks/useClientTodayIso';

const LED_DRAFT_STORAGE_KEY = 'icc_led_registration_draft_v1';

const DEFAULT_LED_TIME_START = '07:00';
const DEFAULT_LED_TIME_END = '17:30';

interface SubmittedLedSummary {
  refCode: string;
  unitName: string;
  programTitle: string;
  date: string;
  driveFileUrl: string;
}

function LedRegisterContent() {
  const searchParams = useSearchParams();
  const prefillDate = searchParams.get('date') || '';
  const todayIso = useClientTodayIso();

  const [slots, setSlots] = useState<LedPublicSlotRecord[]>([]);
  const [portalConfig, setPortalConfig] = useState<SitePortalConfig>(DEFAULT_SITE_PORTAL_CONFIG);

  // 1. Đơn vị & Phụ trách
  const [unitName, setUnitName] = useState('');
  const [unitType, setUnitType] = useState<LedUnitType>('khoa_vien');
  const [requesterName, setRequesterName] = useState('');
  const [requesterPhone, setRequesterPhone] = useState('');

  // 2. Lịch trình chiếu & File 3328 × 832 px
  const [programTitle, setProgramTitle] = useState('');
  const initialDate = /^\d{4}-\d{2}-\d{2}$/.test(prefillDate) ? prefillDate : '';
  const [date, setDate] = useState(initialDate);
  const [driveFileUrl, setDriveFileUrl] = useState('');

  // 3. Cam kết & Anti-spam
  const [confirmedSpecs, setConfirmedSpecs] = useState(false);
  const [honeypot, setHoneypot] = useState('');
  const captchaRef = useRef<TurnstileWidgetRef>(null);

  // UI states
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [restoredDraftNotice, setRestoredDraftNotice] = useState(false);
  const [submittedSummary, setSubmittedSummary] = useState<SubmittedLedSummary | null>(null);
  const appNotify = useAppNotify();

  useEffect(() => {
    const unsubCfg = subscribeSitePortalConfig(setPortalConfig);
    const unsubSlots = subscribeLedPublicSlots(
      (items) => setSlots(items),
      () => {},
      { minDate: getTodayIso(), maxItems: 120 }
    );

    const draftTimer = setTimeout(() => {
      try {
        const raw = localStorage.getItem(LED_DRAFT_STORAGE_KEY);
        if (!raw) return;
        const d = JSON.parse(raw);
        const hasMeaningfulContent = Boolean(
          d.unitName ||
            d.requesterName ||
            d.requesterPhone ||
            d.programTitle ||
            d.driveFileUrl
        );
        if (typeof d.unitName === 'string') setUnitName(d.unitName);
        if (d.unitType && d.unitType in LED_UNIT_TYPE_LABELS) setUnitType(d.unitType);
        if (typeof d.requesterName === 'string') setRequesterName(d.requesterName);
        if (typeof d.requesterPhone === 'string') setRequesterPhone(d.requesterPhone);
        if (typeof d.programTitle === 'string') setProgramTitle(d.programTitle);
        if (!prefillDate && typeof d.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d.date)) {
          setDate(d.date);
        }
        if (typeof d.driveFileUrl === 'string') setDriveFileUrl(d.driveFileUrl);
        if (hasMeaningfulContent) setRestoredDraftNotice(true);
      } catch {
        // ignore invalid local draft
      }
    }, 0);

    return () => {
      clearTimeout(draftTimer);
      unsubCfg();
      unsubSlots();
    };
  }, [prefillDate]);

  useEffect(() => {
    if (submittedSummary) return;
    const t = setTimeout(() => {
      try {
        localStorage.setItem(
          LED_DRAFT_STORAGE_KEY,
          JSON.stringify({
            unitName,
            unitType,
            requesterName,
            requesterPhone,
            programTitle,
            date,
            driveFileUrl,
          })
        );
      } catch {
        // ignore storage quota errors
      }
    }, 500);
    return () => clearTimeout(t);
  }, [
    unitName,
    unitType,
    requesterName,
    requesterPhone,
    programTitle,
    date,
    driveFileUrl,
    submittedSummary,
  ]);

  const effectiveDate = date || todayIso;

  const upcomingSlots = useMemo(
    () =>
      !todayIso
        ? []
        : slots.filter(
            (s) => s.date >= todayIso && s.status !== 'rejected' && s.status !== 'cancelled'
          ),
    [slots, todayIso]
  );

  const slotsForSelectedDate = useMemo(() => {
    if (!effectiveDate) return [];
    return slots.filter(
      (s) => s.date === effectiveDate && s.status !== 'rejected' && s.status !== 'cancelled'
    );
  }, [slots, effectiveDate]);

  const liveConflicts = useMemo(() => {
    if (!effectiveDate) return [];
    return slotsForSelectedDate.filter((s) =>
      doLedTimesOverlap(DEFAULT_LED_TIME_START, DEFAULT_LED_TIME_END, s.timeStart, s.timeEnd)
    );
  }, [slotsForSelectedDate, effectiveDate]);

  const handleResetDraft = () => {
    try {
      localStorage.removeItem(LED_DRAFT_STORAGE_KEY);
    } catch {
      // ignore
    }
    setUnitName('');
    setUnitType('khoa_vien');
    setRequesterName('');
    setRequesterPhone('');
    setProgramTitle('');
    setDate(initialDate);
    setDriveFileUrl('');
    setConfirmedSpecs(false);
    setRestoredDraftNotice(false);
    setErrorMsg(null);
    appNotify.toast.info('Đã xóa bản nháp và làm mới biểu mẫu.');
  };

  const handleReviewBeforeSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (honeypot.trim()) {
      setErrorMsg('Yêu cầu không hợp lệ.');
      return;
    }
    if (!portalConfig.ledPortal.registrationOpen) {
      setErrorMsg(portalConfig.ledPortal.closedNotice || 'Cổng đăng ký LED tạm ngưng tiếp nhận.');
      return;
    }
    if (!unitName.trim()) {
      setErrorMsg('Vui lòng chọn Khoa / Viện / Đơn vị thuộc IUH.');
      return;
    }
    if (!requesterName.trim() || !requesterPhone.trim()) {
      setErrorMsg('Vui lòng điền đầy đủ thông tin cán bộ phụ trách và số điện thoại liên hệ.');
      return;
    }

    const cleanPhone = requesterPhone.replace(/[\s().-]/g, '');
    if (!/^\+?\d{8,15}$/.test(cleanPhone)) {
      setErrorMsg('Số điện thoại liên hệ chưa đúng định dạng (8–15 chữ số).');
      return;
    }
    if (!programTitle.trim()) {
      setErrorMsg('Vui lòng nhập tên chương trình / sự kiện trình chiếu.');
      return;
    }
    if (!effectiveDate) {
      setErrorMsg('Vui lòng chọn ngày trình chiếu.');
      return;
    }
    if (todayIso && effectiveDate < todayIso) {
      setErrorMsg('Ngày trình chiếu không được nằm trong quá khứ. Vui lòng chọn lại.');
      return;
    }
    if (liveConflicts.length > 0) {
      setErrorMsg(
        `Ngày ${formatDisplayDate(effectiveDate)} đã có đơn vị khác đăng ký sử dụng Màn hình LED khu vực Nhà H (Phòng Truyền thống).`
      );
      return;
    }

    const normalizedDrive = sanitizePublicHttpUrl(driveFileUrl);
    if (!normalizedDrive) {
      setErrorMsg(
        'Vui lòng dán đường link Google Drive công khai hợp lệ (https://...) chứa file 3328 × 832 px.'
      );
      return;
    }
    if (!confirmedSpecs) {
      setErrorMsg(
        'Vui lòng xác nhận file trình chiếu đã thiết kế tách 2 vùng và ghép tổng 3328 × 832 px.'
      );
      return;
    }
    if (!captchaRef.current?.validate()) {
      setErrorMsg('Vui lòng hoàn tất xác thực bảo mật chống gửi tự động.');
      return;
    }

    setSubmitting(true);
    try {
      try {
        const live = await findLedSlotConflicts(
          effectiveDate,
          DEFAULT_LED_TIME_START,
          DEFAULT_LED_TIME_END
        );
        if (live.length > 0) {
          const first = live[0];
          setErrorMsg(
            `Ngày ${formatDisplayDate(effectiveDate)} vừa có đăng ký của "${first.unitName}" (${first.timeStart}–${first.timeEnd}). Vui lòng chọn ngày khác.`
          );
          return;
        }
      } catch {
        // Bỏ qua lỗi đọc mạng tạm thời vì createLedBooking sẽ kiểm tra lại trước khi ghi
      }
      setShowConfirmModal(true);
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmSubmit = async () => {
    if (submitting) return;
    setSubmitting(true);
    setErrorMsg(null);

    try {
      const turnstileToken = captchaRef.current?.getToken() || '';
      await verifyTurnstileBeforeSubmit(turnstileToken, 'led_booking');

      const sanitizedDrive = sanitizePublicHttpUrl(driveFileUrl);
      const res = await createLedBooking({
        unitName: unitName.trim(),
        unitType,
        programTitle: programTitle.trim(),
        date: effectiveDate,
        timeStart: DEFAULT_LED_TIME_START,
        timeEnd: DEFAULT_LED_TIME_END,
        requesterName: requesterName.trim(),
        requesterPhone: requesterPhone.trim(),
        requesterEmail: '',
        driveFileUrl: sanitizedDrive,
        fileSpecNote: '',
        notes: '',
        source: 'portal',
      });

      try {
        localStorage.removeItem(LED_DRAFT_STORAGE_KEY);
      } catch {
        // ignore
      }
      setShowConfirmModal(false);
      setRestoredDraftNotice(false);
      setSubmittedSummary({
        refCode: res.refCode,
        unitName: unitName.trim(),
        programTitle: programTitle.trim(),
        date: effectiveDate,
        driveFileUrl: sanitizedDrive,
      });
      appNotify.toast.success(`Đã tiếp nhận hồ sơ Màn hình LED (${res.refCode}).`);
      setProgramTitle('');
      setDriveFileUrl('');
      setConfirmedSpecs(false);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Không thể gửi đăng ký lúc này.';
      setErrorMsg(msg);
      setShowConfirmModal(false);
      appNotify.toast.error(msg);
    } finally {
      setSubmitting(false);
      captchaRef.current?.refresh();
    }
  };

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
                    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                    <polyline points="14 2 14 8 20 8" />
                    <line x1="8" y1="13" x2="16" y2="13" />
                    <line x1="8" y1="17" x2="13" y2="17" />
                  </svg>
                </span>
                <h1 className="ev-page-title">Phiếu Đăng ký Màn hình LED Nhà H</h1>
              </div>

              <Link href="/led-nha-h/" className="ev-btn ev-ws-back-btn">
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  aria-hidden="true"
                >
                  <path d="M19 12H5" />
                  <path d="m12 19-7-7 7-7" />
                </svg>
                <span>Quay lại Quy chuẩn &amp; Lịch LED</span>
              </Link>
            </div>
          </div>

          <div className="ev-body">
            {!portalConfig.ledPortal.registrationOpen ? (
              <div className="ev-alert ev-alert-warn">
                <strong>Thông báo tạm ngưng tiếp nhận lịch LED:</strong>{' '}
                {portalConfig.ledPortal.closedNotice}
                <div style={{ marginTop: 10 }}>
                  <Link href="/led-nha-h/?tab=schedule" className="ev-btn ev-btn-sm">
                    Xem lịch trình chiếu hiện hành
                  </Link>
                </div>
              </div>
            ) : submittedSummary ? (
              <div className="ev-section-card" style={{ borderColor: '#86efac', background: '#f0fdf4' }}>
                <h2 className="ev-section-title" style={{ color: '#15803d', borderColor: '#bbf7d0' }}>
                  Đăng ký khai thác Màn hình LED Nhà H thành công
                </h2>
                <p style={{ fontSize: 13.5, lineHeight: 1.6, margin: '8px 0 12px' }}>
                  Mã hồ sơ của đơn vị là{' '}
                  <strong style={{ fontSize: 16, color: '#21409a' }}>{submittedSummary.refCode}</strong>.{' '}
                  Trung tâm Thông tin - Truyền thông (ICC) sẽ kiểm tra file tự thiết kế (3328 × 832 px),
                  thẩm định nội dung và xác nhận lịch phát sóng.
                </p>

                <div
                  className="ev-alert ev-alert-info"
                  style={{ display: 'flex', flexDirection: 'column', gap: 5 }}
                >
                  <div>
                    <strong>Đơn vị:</strong> {submittedSummary.unitName}
                  </div>
                  <div>
                    <strong>Chương trình:</strong> {submittedSummary.programTitle}
                  </div>
                  <div>
                    <strong>Ngày trình chiếu:</strong> {formatDisplayDate(submittedSummary.date)}
                  </div>
                  <div>
                    <strong>Link file 3328 × 832 px:</strong>{' '}
                    <a
                      href={submittedSummary.driveFileUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      style={{ color: '#1d4ed8', fontWeight: 600, wordBreak: 'break-all' }}
                    >
                      {submittedSummary.driveFileUrl}
                    </a>
                  </div>
                </div>

                <div style={{ marginTop: 14, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="ev-btn ev-btn-primary"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(submittedSummary.refCode);
                        appNotify.toast.success(`Đã sao chép mã LED: ${submittedSummary.refCode}`);
                      } catch {
                        appNotify.toast.info(`Mã hồ sơ LED: ${submittedSummary.refCode}`);
                      }
                    }}
                  >
                    Sao chép mã hồ sơ
                  </button>
                  <Link href="/led-nha-h/?tab=schedule" className="ev-btn">
                    Xem lịch đã đăng ký
                  </Link>
                  <button
                    type="button"
                    className="ev-btn"
                    onClick={() => {
                      setSubmittedSummary(null);
                      setDate('');
                    }}
                  >
                    Đăng ký thêm lượt khác
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleReviewBeforeSubmit} noValidate>
                <input
                  type="text"
                  tabIndex={-1}
                  autoComplete="off"
                  value={honeypot}
                  onChange={(e) => setHoneypot(e.target.value)}
                  style={{ position: 'absolute', left: '-9999px', width: 1, height: 1 }}
                  aria-hidden="true"
                />

                <div className="ev-form-layout">
                  <div>
                    {restoredDraftNotice && (
                      <div className="ev-draft-bar" role="status">
                        <span>Đã khôi phục nội dung đang nhập trước đó từ trình duyệt này.</span>
                        <button
                          type="button"
                          className="ev-link-btn ev-link-btn-danger"
                          onClick={handleResetDraft}
                        >
                          Xóa nháp / Nhập mới
                        </button>
                      </div>
                    )}

                    {errorMsg && <div className="ev-alert ev-alert-danger">{errorMsg}</div>}

                    {/* PHẦN 1: ĐƠN VỊ & PHỤ TRÁCH */}
                    <RevealSection delayMs={20}>
                      <section className="ev-section-card">
                        <h2 className="ev-section-title">1. Thông tin Đơn vị &amp; Phụ trách</h2>

                        <div className="ev-field" style={{ marginBottom: 12 }}>
                          <label htmlFor="led-reg-unit-select" className="ev-label">
                            Tên Khoa / Viện / Trung tâm IUH <span className="ev-req">*</span>
                          </label>
                          <IuhUnitSelect
                            id="led-reg-unit-select"
                            value={unitName}
                            allowCustom={false}
                            placeholder="-- Chọn Khoa / Viện / Trung tâm IUH --"
                            onChangeUnit={(name, item) => {
                              setUnitName(name);
                              if (item) {
                                setUnitType(mapUnitCategoryToLedType(item.category));
                              }
                            }}
                            required
                          />
                          {unitName && (
                            <span style={{ fontSize: 11.5, color: '#21409a', fontWeight: 600 }}>
                              Khối tự nhận diện: {LED_UNIT_TYPE_LABELS[unitType]}
                            </span>
                          )}
                        </div>

                        <div className="ev-grid-2">
                          <div className="ev-field">
                            <label className="ev-label">
                              Cán bộ / Người phụ trách <span className="ev-req">*</span>
                            </label>
                            <input
                              type="text"
                              className="ev-input"
                              placeholder="Họ và tên"
                              value={requesterName}
                              onChange={(e) => setRequesterName(e.target.value)}
                              required
                            />
                          </div>

                          <div className="ev-field">
                            <label className="ev-label">
                              Số điện thoại liên hệ <span className="ev-req">*</span>
                            </label>
                            <input
                              type="tel"
                              className="ev-input"
                              placeholder="09xxxxxxxx"
                              value={requesterPhone}
                              onChange={(e) => setRequesterPhone(e.target.value)}
                              required
                            />
                          </div>
                        </div>
                      </section>
                    </RevealSection>

                    {/* PHẦN 2: LỊCH TRÌNH CHIẾU & FILE */}
                    <RevealSection delayMs={60}>
                      <section className="ev-section-card">
                        <h2 className="ev-section-title">
                          2. Lịch Trình chiếu &amp; File Thiết kế 3328 × 832 px
                        </h2>

                        {liveConflicts.length > 0 && (
                          <div className="ev-alert ev-alert-danger">
                            <strong>Phát hiện trùng lịch phát LED:</strong> Ngày{' '}
                            {formatDisplayDate(effectiveDate)} đã có{' '}
                            <strong>{liveConflicts[0].unitName}</strong> đăng ký (
                            {liveConflicts[0].timeStart}–{liveConflicts[0].timeEnd}). Vui lòng chọn
                            ngày khác.
                          </div>
                        )}

                        <div className="ev-grid-2" style={{ marginBottom: 12 }}>
                          <div className="ev-field">
                            <label className="ev-label">
                              Tên Chương trình / Sự kiện trình chiếu <span className="ev-req">*</span>
                            </label>
                            <input
                              type="text"
                              className="ev-input"
                              placeholder="VD: Hội nghị Khoa học Trẻ lần X / Lễ Tiếp nhận Tài trợ..."
                              value={programTitle}
                              onChange={(e) => setProgramTitle(e.target.value)}
                              required
                            />
                          </div>

                          <div className="ev-field">
                            <label className="ev-label">
                              Ngày trình chiếu <span className="ev-req">*</span>
                            </label>
                            <input
                              type="date"
                              className="ev-input"
                              min={todayIso || undefined}
                              value={effectiveDate}
                              onChange={(e) => setDate(e.target.value)}
                              required
                            />
                          </div>
                        </div>

                        {slotsForSelectedDate.length > 0 && (
                          <div
                            className="ev-alert ev-alert-info"
                            style={{ marginBottom: 12, fontSize: 12.5 }}
                          >
                            <strong>
                              Lịch đã đăng ký ngày {formatDisplayDate(effectiveDate)} (
                              {slotsForSelectedDate.length} lượt):
                            </strong>
                            <ul style={{ margin: '5px 0 0', paddingLeft: 18 }}>
                              {slotsForSelectedDate.map((s) => (
                                <li key={s.id}>
                                  {s.unitName} ({LED_STATUS_LABELS[s.status]})
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}

                        <div className="ev-field">
                          <label className="ev-label">
                            Link Google Drive công khai chứa file 3328 × 832 px{' '}
                            <span className="ev-req">*</span>
                          </label>
                          <input
                            type="url"
                            className="ev-input"
                            placeholder="Dán link Google Drive công khai (https://drive.google.com/...)"
                            value={driveFileUrl}
                            onChange={(e) => setDriveFileUrl(e.target.value)}
                            required
                          />
                          <span style={{ fontSize: 11.5, color: '#64748b' }}>
                            Vui lòng bật quyền xem &ldquo;Bất kỳ ai có đường liên kết&rdquo; để ICC
                            kiểm tra và tải file phát sóng nhanh chóng.
                          </span>
                        </div>
                      </section>
                    </RevealSection>

                    {/* PHẦN 3: CAM KẾT & CAPTCHA */}
                    <RevealSection delayMs={90}>
                      <section className="ev-section-card" style={{ marginBottom: 0 }}>
                        <h2 className="ev-section-title">3. Cam kết Kỹ thuật &amp; Xác nhận gửi</h2>

                        <div style={{ marginBottom: 12 }}>
                          <TurnstileWidget ref={captchaRef} action="led_booking" />
                        </div>

                        <label
                          style={{
                            display: 'flex',
                            alignItems: 'flex-start',
                            gap: 8,
                            fontSize: 13,
                            lineHeight: 1.5,
                            color: '#334155',
                            cursor: 'pointer',
                            marginBottom: 14,
                          }}
                        >
                          <input
                            type="checkbox"
                            checked={confirmedSpecs}
                            onChange={(e) => setConfirmedSpecs(e.target.checked)}
                            style={{ marginTop: 3 }}
                          />
                          <span>
                            Đơn vị xác nhận đã tự thiết kế nội dung tách riêng 2 vùng (MHL lớn
                            3328×768 ở trên và dải MHL nhỏ 3328×64 ở dưới), ghép thành 01 file tổng{' '}
                            <strong>3328 × 832 px</strong> đúng chuẩn để ICC kiểm tra và trình chiếu.
                          </span>
                        </label>

                        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                          <button
                            type="submit"
                            className="ev-btn ev-btn-primary"
                            disabled={submitting}
                          >
                            {submitting
                              ? 'Đang kiểm tra khung giờ...'
                              : 'Kiểm tra & Gửi đăng ký Màn hình LED'}
                          </button>
                        </div>
                      </section>
                    </RevealSection>
                  </div>

                  {/* SIDEBAR TÓM TẮT */}
                  <aside className="ev-side-sticky" aria-label="Tóm tắt yêu cầu kỹ thuật LED">
                    <section className="ev-section-card led-card-tight">
                      <h2 className="ev-section-title">Trạng thái Ngày Đang chọn</h2>
                      <div
                        style={{
                          fontSize: 12.5,
                          color: '#334155',
                          marginBottom: 10,
                          fontVariantNumeric: 'tabular-nums',
                        }}
                      >
                        <div>
                          <strong>Ngày:</strong>{' '}
                          {effectiveDate ? formatDisplayDate(effectiveDate) : 'Chưa chọn'}
                        </div>
                      </div>

                      {liveConflicts.length > 0 ? (
                        <div className="ev-alert ev-alert-danger" style={{ marginBottom: 10 }}>
                          Đã có đăng ký của <strong>{liveConflicts[0].unitName}</strong> trong ngày này.
                        </div>
                      ) : (
                        <div className="ev-alert ev-alert-success" style={{ marginBottom: 10 }}>
                          Ngày này hiện chưa có đơn vị khác đăng ký.
                        </div>
                      )}

                      <Link href="/led-nha-h/?tab=schedule" className="ev-btn" style={{ width: '100%' }}>
                        Xem lịch phát hiện hành ({upcomingSlots.length})
                      </Link>
                    </section>

                    <section className="ev-section-card led-card-tight">
                      <h2 className="ev-section-title">Chuẩn File 3328 × 832 px</h2>
                      <ul className="ev-rule-list" style={{ marginBottom: 12 }}>
                        <li>
                          <strong>Vùng MHL lớn (trên):</strong> 3328 × 768 px (tọa độ Y: 0–768 px).
                        </li>
                        <li>
                          <strong>Dải MHL nhỏ (dưới):</strong> 3328 × 64 px (1 dòng slogan/tên
                          chương trình).
                        </li>
                        <li>
                          <strong>Định dạng:</strong> .mov ProRes / .mp4 H.264 (30 fps, No Audio)
                          hoặc ảnh .png/.jpg.
                        </li>
                      </ul>
                      <Link href="/led-nha-h/?tab=specs" className="ev-btn" style={{ width: '100%' }}>
                        Mở công cụ kiểm tra kích thước file
                      </Link>
                    </section>
                  </aside>
                </div>
              </form>
            )}
          </div>
        </div>
      </main>

      {showConfirmModal && (
        <div
          className="ev-modal-backdrop"
          onClick={(e) => e.target === e.currentTarget && setShowConfirmModal(false)}
        >
          <div className="ev-modal">
            <div className="ev-modal-head">
              <h3 className="ev-modal-title">Xác nhận thông tin đăng ký LED Nhà H</h3>
              <button type="button" className="ev-btn" onClick={() => setShowConfirmModal(false)}>
                Sửa lại
              </button>
            </div>
            <div className="ev-modal-body">
              <p>
                <strong>Đơn vị đề nghị:</strong> {unitName} ({LED_UNIT_TYPE_LABELS[unitType]})
              </p>
              <p>
                <strong>Chương trình:</strong> {programTitle}
              </p>
              <p>
                <strong>Phụ trách:</strong> {requesterName} — {requesterPhone}
              </p>
              <p>
                <strong>Ngày trình chiếu:</strong> {formatDisplayDate(effectiveDate)}
              </p>
              <p>
                <strong>Link file 3328 × 832 px:</strong> {sanitizePublicHttpUrl(driveFileUrl)}
              </p>
            </div>
            <div className="ev-modal-foot">
              <button
                type="button"
                className="ev-btn"
                disabled={submitting}
                onClick={() => setShowConfirmModal(false)}
              >
                Quay lại
              </button>
              <button
                type="button"
                className="ev-btn ev-btn-primary"
                disabled={submitting}
                onClick={handleConfirmSubmit}
              >
                {submitting ? 'Đang lưu hồ sơ...' : 'Xác nhận gửi đăng ký'}
              </button>
            </div>
          </div>
        </div>
      )}

      <PublicFooter />
    </div>
  );
}

export default function LedRegisterPage() {
  return (
    <Suspense
      fallback={
        <div className="ev-page">
          <div className="ev-container">
            <div className="ev-shell" style={{ padding: 20 }}>
              <p style={{ fontSize: 14, color: '#475569', margin: 0 }}>
                Đang tải phiếu đăng ký Màn hình LED Nhà H...
              </p>
            </div>
          </div>
        </div>
      }
    >
      <LedRegisterContent />
    </Suspense>
  );
}
