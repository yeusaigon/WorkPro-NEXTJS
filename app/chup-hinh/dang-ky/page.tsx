'use client';

import '../../su-kien/su-kien.css';
import '../../led-nha-h/led-nha-h.css';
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
  PHOTO_BOOKING_RULES,
  PHOTO_EVENT_CATEGORY_LABELS,
  PHOTO_LOCATION_PRESETS,
  PHOTO_MIN_ADVANCE_DAYS,
  PHOTO_UNIT_TYPE_LABELS,
  type PhotoEventCategory,
  type PhotoUnitType,
} from '@/lib/photo-booking-constants';
import {
  createPhotoBooking,
  detectPhotoTimeOverlaps,
  subscribePhotoPublicSlots,
  type PhotoBookingRecord,
  type PhotoPublicSlotRecord,
} from '@/lib/photo-booking-service';
import { sendPhotoBookingEmails } from '@/lib/event-email-service';
import { mapUnitCategoryToLedType } from '@/lib/iuh-units-service';
import {
  DEFAULT_SITE_PORTAL_CONFIG,
  subscribeSitePortalConfig,
  type SitePortalConfig,
} from '@/lib/site-config-service';
import { addDaysIso, formatDisplayDate, getTodayIso } from '@/lib/event-booking-constants';
import { useClientTodayIso } from '@/app/hooks/useClientTodayIso';

const PHOTO_DRAFT_STORAGE_KEY = 'icc_photo_registration_draft_v1';

interface SubmittedPhotoSummary {
  refCode: string;
  unitName: string;
  eventTitle: string;
  date: string;
  timeStart: string;
  timeEnd: string;
  location: string;
  requesterEmail: string;
}

function PhotoRegisterContent() {
  const searchParams = useSearchParams();
  const prefillDate = searchParams.get('date') || '';
  const todayIso = useClientTodayIso();

  const [slots, setSlots] = useState<PhotoPublicSlotRecord[]>([]);
  const [portalConfig, setPortalConfig] = useState<SitePortalConfig>(DEFAULT_SITE_PORTAL_CONFIG);

  // 1. Đơn vị & Đầu mối liên hệ
  const [unitName, setUnitName] = useState('');
  const [unitType, setUnitType] = useState<PhotoUnitType>('khoa_vien');
  const [requesterName, setRequesterName] = useState('');
  const [requesterPhone, setRequesterPhone] = useState('');
  const [requesterEmail, setRequesterEmail] = useState('');

  // 2. Thông tin sự kiện & Thời gian chụp
  const [eventTitle, setEventTitle] = useState('');
  const [eventCategory, setEventCategory] = useState<PhotoEventCategory>('hoi_nghi_hoi_thao');
  const initialDate = /^\d{4}-\d{2}-\d{2}$/.test(prefillDate) ? prefillDate : '';
  const [date, setDate] = useState(initialDate);
  const [timeStart, setTimeStart] = useState('07:30');
  const [timeEnd, setTimeEnd] = useState('11:30');
  const [location, setLocation] = useState('');
  const [expectedGuests, setExpectedGuests] = useState('');
  const [notes, setNotes] = useState('');

  // 3. Cam kết & Anti-spam
  const [confirmedRules, setConfirmedRules] = useState(false);
  const [honeypot, setHoneypot] = useState('');
  const captchaRef = useRef<TurnstileWidgetRef>(null);

  // UI states
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [restoredDraftNotice, setRestoredDraftNotice] = useState(false);
  const [submittedSummary, setSubmittedSummary] = useState<SubmittedPhotoSummary | null>(null);
  const appNotify = useAppNotify();

  useEffect(() => {
    const unsubCfg = subscribeSitePortalConfig((cfg) => {
      setPortalConfig(cfg);
    });
    const unsubSlots = subscribePhotoPublicSlots(
      (items) => setSlots(items),
      () => {},
      { minDate: getTodayIso(), maxItems: 150 }
    );

    const draftTimer = setTimeout(() => {
      try {
        const raw = localStorage.getItem(PHOTO_DRAFT_STORAGE_KEY);
        if (!raw) return;
        const d = JSON.parse(raw);
        const hasMeaningfulContent = Boolean(
          d.unitName ||
            d.requesterName ||
            d.requesterPhone ||
            d.requesterEmail ||
            d.eventTitle ||
            d.location ||
            d.notes
        );
        if (typeof d.unitName === 'string') setUnitName(d.unitName);
        if (d.unitType && d.unitType in PHOTO_UNIT_TYPE_LABELS) setUnitType(d.unitType);
        if (typeof d.requesterName === 'string') setRequesterName(d.requesterName);
        if (typeof d.requesterPhone === 'string') setRequesterPhone(d.requesterPhone);
        if (typeof d.requesterEmail === 'string') setRequesterEmail(d.requesterEmail);
        if (typeof d.eventTitle === 'string') setEventTitle(d.eventTitle);
        if (d.eventCategory && d.eventCategory in PHOTO_EVENT_CATEGORY_LABELS) {
          setEventCategory(d.eventCategory);
        }
        if (!prefillDate && typeof d.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d.date)) {
          setDate(d.date);
        }
        if (typeof d.timeStart === 'string' && d.timeStart) setTimeStart(d.timeStart);
        if (typeof d.timeEnd === 'string' && d.timeEnd) setTimeEnd(d.timeEnd);
        if (typeof d.location === 'string') setLocation(d.location);
        if (typeof d.expectedGuests === 'string') setExpectedGuests(d.expectedGuests);
        if (typeof d.notes === 'string') setNotes(d.notes);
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
          PHOTO_DRAFT_STORAGE_KEY,
          JSON.stringify({
            unitName,
            unitType,
            requesterName,
            requesterPhone,
            requesterEmail,
            eventTitle,
            eventCategory,
            date,
            timeStart,
            timeEnd,
            location,
            expectedGuests,
            notes,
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
    requesterEmail,
    eventTitle,
    eventCategory,
    date,
    timeStart,
    timeEnd,
    location,
    expectedGuests,
    notes,
    submittedSummary,
  ]);

  const photoConfig = portalConfig.photoPortal;
  const minAdvanceDays = photoConfig?.minAdvanceDays ?? PHOTO_MIN_ADVANCE_DAYS;
  const earliestEligibleDate = todayIso ? addDaysIso(todayIso, minAdvanceDays) : '';
  const effectiveDate = date || earliestEligibleDate;

  const isTooCloseDate = Boolean(
    earliestEligibleDate && effectiveDate && effectiveDate < earliestEligibleDate
  );

  const overlappingSlots = useMemo(() => {
    if (!effectiveDate || !timeStart || !timeEnd) return [];
    return detectPhotoTimeOverlaps(slots, effectiveDate, timeStart, timeEnd);
  }, [slots, effectiveDate, timeStart, timeEnd]);

  const upcomingCount = useMemo(
    () =>
      !todayIso
        ? 0
        : slots.filter(
            (s) => s.date >= todayIso && s.status !== 'rejected' && s.status !== 'cancelled'
          ).length,
    [slots, todayIso]
  );

  const mandatoryRules =
    photoConfig?.mandatoryRules?.length > 0 ? photoConfig.mandatoryRules : PHOTO_BOOKING_RULES;

  const handleResetDraft = () => {
    try {
      localStorage.removeItem(PHOTO_DRAFT_STORAGE_KEY);
    } catch {
      // ignore
    }
    setUnitName('');
    setUnitType('khoa_vien');
    setRequesterName('');
    setRequesterPhone('');
    setRequesterEmail('');
    setEventTitle('');
    setEventCategory('hoi_nghi_hoi_thao');
    setDate(initialDate);
    setTimeStart(photoConfig?.defaultTimeStart || '07:30');
    setTimeEnd(photoConfig?.defaultTimeEnd || '11:30');
    setLocation('');
    setExpectedGuests('');
    setNotes('');
    setConfirmedRules(false);
    setRestoredDraftNotice(false);
    setErrorMsg(null);
    appNotify.toast.info('Đã xóa bản nháp và làm mới biểu mẫu.');
  };

  const handleReviewBeforeSubmit = (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (honeypot.trim()) {
      setErrorMsg('Yêu cầu không hợp lệ.');
      return;
    }
    if (!photoConfig.registrationOpen) {
      setErrorMsg(photoConfig.closedNotice || 'Cổng đăng ký chụp hình tạm ngưng tiếp nhận.');
      return;
    }
    if (!unitName.trim()) {
      setErrorMsg('Vui lòng chọn hoặc nhập tên Khoa / Viện / Đơn vị thuộc IUH.');
      return;
    }
    if (!requesterName.trim() || !requesterPhone.trim()) {
      setErrorMsg('Vui lòng điền đầy đủ họ tên cán bộ phụ trách và số điện thoại liên hệ.');
      return;
    }

    const cleanPhone = requesterPhone.replace(/[\s().-]/g, '');
    if (!/^\+?\d{8,15}$/.test(cleanPhone)) {
      setErrorMsg('Số điện thoại liên hệ chưa đúng định dạng (8–15 chữ số).');
      return;
    }
    const cleanEmail = requesterEmail.trim();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setErrorMsg('Vui lòng nhập email hợp lệ để nhận thông báo lịch và link Album ảnh.');
      return;
    }
    if (!eventTitle.trim()) {
      setErrorMsg('Vui lòng nhập tên chương trình / sự kiện cần chụp hình.');
      return;
    }
    if (!effectiveDate) {
      setErrorMsg('Vui lòng chọn ngày tổ chức sự kiện.');
      return;
    }
    if (todayIso && effectiveDate < todayIso) {
      setErrorMsg('Ngày tổ chức không được nằm trong quá khứ.');
      return;
    }
    if (earliestEligibleDate && effectiveDate < earliestEligibleDate) {
      setErrorMsg(
        `Theo quy định, đơn vị cần đăng ký trước tối thiểu ${minAdvanceDays} ngày (sớm nhất từ ngày ${formatDisplayDate(
          earliestEligibleDate
        )}). Trường hợp phát sinh gấp, vui lòng liên hệ trực tiếp ICC.`
      );
      return;
    }
    if (!timeStart || !timeEnd || timeStart >= timeEnd) {
      setErrorMsg('Khung giờ chụp không hợp lệ (giờ kết thúc phải sau giờ bắt đầu).');
      return;
    }
    if (!location.trim()) {
      setErrorMsg('Vui lòng nhập hoặc chọn địa điểm tổ chức sự kiện.');
      return;
    }
    if (!confirmedRules) {
      setErrorMsg('Vui lòng đánh dấu xác nhận thông tin và quy định phối hợp chụp hình.');
      return;
    }
    if (!captchaRef.current?.validate()) {
      setErrorMsg('Vui lòng hoàn tất xác thực bảo mật chống gửi tự động.');
      return;
    }

    setShowConfirmModal(true);
  };

  const handleConfirmSubmit = async () => {
    if (submitting) return;
    setSubmitting(true);
    setErrorMsg(null);

    try {
      const turnstileToken = captchaRef.current?.getToken() || '';
      await verifyTurnstileBeforeSubmit(turnstileToken, 'photo_booking');

      const payload = {
        unitName: unitName.trim(),
        unitType,
        eventTitle: eventTitle.trim(),
        eventCategory,
        date: effectiveDate,
        timeStart,
        timeEnd,
        location: location.trim(),
        requesterName: requesterName.trim(),
        requesterPhone: requesterPhone.trim(),
        requesterEmail: requesterEmail.trim(),
        expectedGuests: expectedGuests.trim(),
        notes: notes.trim(),
        source: 'portal' as const,
      };

      const res = await createPhotoBooking(payload);
      const nowIso = new Date().toISOString();
      const emailRecord: PhotoBookingRecord = {
        id: res.id,
        refCode: res.refCode,
        unitName: payload.unitName,
        unitType: payload.unitType,
        eventTitle: payload.eventTitle,
        eventCategory: payload.eventCategory,
        date: payload.date,
        timeStart: payload.timeStart,
        timeEnd: payload.timeEnd,
        location: payload.location,
        status: 'pending',
        requesterName: payload.requesterName,
        requesterPhone: payload.requesterPhone,
        requesterEmail: payload.requesterEmail,
        expectedGuests: payload.expectedGuests,
        notes: payload.notes,
        source: 'portal',
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      sendPhotoBookingEmails(emailRecord).catch(() => undefined);

      try {
        localStorage.removeItem(PHOTO_DRAFT_STORAGE_KEY);
      } catch {
        // ignore
      }
      setShowConfirmModal(false);
      setRestoredDraftNotice(false);
      setSubmittedSummary({
        refCode: res.refCode,
        unitName: payload.unitName,
        eventTitle: payload.eventTitle,
        date: payload.date,
        timeStart: payload.timeStart,
        timeEnd: payload.timeEnd,
        location: payload.location,
        requesterEmail: payload.requesterEmail,
      });
      appNotify.toast.success(`Đã tiếp nhận lịch chụp hình (${res.refCode}).`);
      setEventTitle('');
      setLocation('');
      setExpectedGuests('');
      setNotes('');
      setConfirmedRules(false);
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
                    <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
                    <circle cx="12" cy="13" r="4" />
                  </svg>
                </span>
                <h1 className="ev-page-title">Phiếu Đăng ký Chụp hình Sự kiện</h1>
              </div>

              <Link href="/chup-hinh/" className="ev-btn ev-ws-back-btn">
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
                <span>Quay lại Quy định &amp; Lịch chụp</span>
              </Link>
            </div>
          </div>

          <div className="ev-body">
            {!photoConfig.registrationOpen ? (
              <div className="ev-alert ev-alert-warn">
                <strong>Thông báo tạm ngưng tiếp nhận lịch chụp hình:</strong>{' '}
                {photoConfig.closedNotice}
                <div style={{ marginTop: 10 }}>
                  <Link href="/chup-hinh/?tab=schedule" className="ev-btn ev-btn-sm">
                    Xem lịch chụp hình hiện hành
                  </Link>
                </div>
              </div>
            ) : submittedSummary ? (
              <div className="ev-section-card" style={{ borderColor: '#86efac', background: '#f0fdf4' }}>
                <h2 className="ev-section-title" style={{ color: '#15803d', borderColor: '#bbf7d0' }}>
                  Đăng ký hỗ trợ Chụp hình Sự kiện thành công
                </h2>
                <p style={{ fontSize: 13.5, lineHeight: 1.6, margin: '8px 0 12px' }}>
                  Mã hồ sơ của đơn vị là{' '}
                  <strong style={{ fontSize: 16, color: '#21409a' }}>
                    {submittedSummary.refCode}
                  </strong>
                  . Trung tâm Thông tin - Truyền thông (ICC) sẽ xem xét điều phối nhân sự và phản
                  hồi qua email <strong>{submittedSummary.requesterEmail}</strong>. Không cần gửi kèm
                  công văn bản cứng.
                </p>

                <div
                  className="ev-alert ev-alert-info"
                  style={{ display: 'flex', flexDirection: 'column', gap: 5 }}
                >
                  <div>
                    <strong>Đơn vị:</strong> {submittedSummary.unitName}
                  </div>
                  <div>
                    <strong>Sự kiện:</strong> {submittedSummary.eventTitle}
                  </div>
                  <div>
                    <strong>Thời gian:</strong> {formatDisplayDate(submittedSummary.date)} (
                    {submittedSummary.timeStart} – {submittedSummary.timeEnd})
                  </div>
                  <div>
                    <strong>Địa điểm:</strong> {submittedSummary.location}
                  </div>
                </div>

                <div style={{ marginTop: 14, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="ev-btn ev-btn-primary"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(submittedSummary.refCode);
                        appNotify.toast.success(
                          `Đã sao chép mã hồ sơ: ${submittedSummary.refCode}`
                        );
                      } catch {
                        appNotify.toast.info(`Mã hồ sơ: ${submittedSummary.refCode}`);
                      }
                    }}
                  >
                    Sao chép mã hồ sơ
                  </button>
                  <Link
                    href={`/chup-hinh/?ref=${encodeURIComponent(submittedSummary.refCode)}`}
                    className="ev-btn"
                  >
                    Xem &amp; Tra cứu hồ sơ này
                  </Link>
                  <button
                    type="button"
                    className="ev-btn"
                    onClick={() => {
                      setSubmittedSummary(null);
                      setDate('');
                    }}
                  >
                    Đăng ký thêm sự kiện khác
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

                    {/* PHẦN 1: ĐƠN VỊ & ĐẦU MỐI LIÊN HỆ */}
                    <RevealSection delayMs={20}>
                      <section className="ev-section-card">
                        <h2 className="ev-section-title">
                          1. Thông tin Đơn vị &amp; Đầu mối Liên hệ
                        </h2>

                        <div className="ev-grid-2" style={{ marginBottom: 12 }}>
                          <div className="ev-field">
                            <label htmlFor="photo-reg-unit-select" className="ev-label">
                              Tên Khoa / Viện / Trung tâm IUH <span className="ev-req">*</span>
                            </label>
                            <IuhUnitSelect
                              id="photo-reg-unit-select"
                              value={unitName}
                              allowCustom
                              placeholder="-- Chọn hoặc nhập tên đơn vị IUH --"
                              onChangeUnit={(name, item) => {
                                setUnitName(name);
                                if (item) {
                                  setUnitType(mapUnitCategoryToLedType(item.category));
                                }
                              }}
                              required
                            />
                          </div>

                          <div className="ev-field">
                            <label htmlFor="photo-reg-unit-type" className="ev-label">
                              Khối đơn vị
                            </label>
                            <select
                              id="photo-reg-unit-type"
                              className="ev-input"
                              value={unitType}
                              onChange={(e) => setUnitType(e.target.value as PhotoUnitType)}
                            >
                              {Object.entries(PHOTO_UNIT_TYPE_LABELS).map(([val, label]) => (
                                <option key={val} value={val}>
                                  {label}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>

                        <div className="ev-grid-3">
                          <div className="ev-field">
                            <label className="ev-label">
                              Cán bộ đầu mối <span className="ev-req">*</span>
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
                              Số điện thoại hiện trường <span className="ev-req">*</span>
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

                          <div className="ev-field">
                            <label className="ev-label">
                              Email nhận Album ảnh <span className="ev-req">*</span>
                            </label>
                            <input
                              type="email"
                              className="ev-input"
                              placeholder="canbo@iuh.edu.vn"
                              value={requesterEmail}
                              onChange={(e) => setRequesterEmail(e.target.value)}
                              required
                            />
                          </div>
                        </div>
                      </section>
                    </RevealSection>

                    {/* PHẦN 2: THÔNG TIN SỰ KIỆN & THỜI GIAN CHỤP */}
                    <RevealSection delayMs={60}>
                      <section className="ev-section-card">
                        <h2 className="ev-section-title">
                          2. Nội dung Sự kiện, Thời gian &amp; Địa điểm Chụp
                        </h2>

                        {isTooCloseDate && (
                          <div className="ev-alert ev-alert-danger">
                            <strong>Chưa đủ thời hạn {minAdvanceDays} ngày:</strong> Ngày{' '}
                            {formatDisplayDate(effectiveDate)} sớm hơn quy định. Vui lòng chọn từ
                            ngày <strong>{formatDisplayDate(earliestEligibleDate)}</strong> trở đi.
                          </div>
                        )}

                        {!isTooCloseDate && overlappingSlots.length > 0 && (
                          <div className="ev-alert ev-alert-warn">
                            <strong>Lưu ý trùng khung giờ:</strong> Trong khung giờ này ngày{' '}
                            {formatDisplayDate(effectiveDate)} đã có{' '}
                            <strong>{overlappingSlots.length}</strong> lịch đăng ký khác (VD:{' '}
                            {overlappingSlots[0].unitName} · {overlappingSlots[0].timeStart}–
                            {overlappingSlots[0].timeEnd}). Bạn vẫn có thể gửi phiếu để ICC xem xét
                            điều phối thêm nhân sự nếu phù hợp.
                          </div>
                        )}

                        <div className="ev-grid-2" style={{ marginBottom: 12 }}>
                          <div className="ev-field">
                            <label className="ev-label">
                              Tên Chương trình / Sự kiện <span className="ev-req">*</span>
                            </label>
                            <input
                              type="text"
                              className="ev-input"
                              placeholder="VD: Hội thảo Khoa học Quốc tế / Lễ Ký kết Doanh nghiệp..."
                              value={eventTitle}
                              onChange={(e) => setEventTitle(e.target.value)}
                              required
                            />
                          </div>

                          <div className="ev-field">
                            <label className="ev-label">Loại hình sự kiện</label>
                            <select
                              className="ev-input"
                              value={eventCategory}
                              onChange={(e) =>
                                setEventCategory(e.target.value as PhotoEventCategory)
                              }
                            >
                              {Object.entries(PHOTO_EVENT_CATEGORY_LABELS).map(([val, label]) => (
                                <option key={val} value={val}>
                                  {label}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>

                        <div className="ev-grid-3" style={{ marginBottom: 12 }}>
                          <div className="ev-field">
                            <label className="ev-label">
                              Ngày tổ chức (trước {minAdvanceDays} ngày){' '}
                              <span className="ev-req">*</span>
                            </label>
                            <input
                              type="date"
                              className="ev-input"
                              min={earliestEligibleDate || undefined}
                              value={effectiveDate}
                              onChange={(e) => setDate(e.target.value)}
                              required
                            />
                          </div>

                          <div className="ev-field">
                            <label className="ev-label">
                              Giờ bắt đầu <span className="ev-req">*</span>
                            </label>
                            <input
                              type="time"
                              className="ev-input"
                              value={timeStart}
                              onChange={(e) => setTimeStart(e.target.value)}
                              required
                            />
                          </div>

                          <div className="ev-field">
                            <label className="ev-label">
                              Giờ kết thúc <span className="ev-req">*</span>
                            </label>
                            <input
                              type="time"
                              className="ev-input"
                              value={timeEnd}
                              onChange={(e) => setTimeEnd(e.target.value)}
                              required
                            />
                          </div>
                        </div>

                        <div className="ev-grid-2" style={{ marginBottom: 12 }}>
                          <div className="ev-field">
                            <label className="ev-label">
                              Địa điểm chụp hình <span className="ev-req">*</span>
                            </label>
                            <input
                              type="text"
                              className="ev-input"
                              placeholder="VD: Hội trường E4, Phòng Truyền thống Nhà H..."
                              value={location}
                              onChange={(e) => setLocation(e.target.value)}
                              required
                            />
                            <div
                              style={{
                                display: 'flex',
                                gap: 6,
                                flexWrap: 'wrap',
                                marginTop: 6,
                              }}
                            >
                              {PHOTO_LOCATION_PRESETS.map((preset) => (
                                <button
                                  key={preset}
                                  type="button"
                                  className="ev-btn ev-btn-sm"
                                  style={{
                                    fontSize: 11.5,
                                    padding: '3px 8px',
                                    background: location === preset ? '#eff6ff' : undefined,
                                    borderColor: location === preset ? '#2563eb' : undefined,
                                    color: location === preset ? '#1d4ed8' : undefined,
                                  }}
                                  onClick={() => setLocation(preset)}
                                >
                                  {preset}
                                </button>
                              ))}
                            </div>
                          </div>

                          <div className="ev-field">
                            <label className="ev-label">Quy mô đại biểu dự kiến</label>
                            <input
                              type="text"
                              className="ev-input"
                              placeholder="VD: Khoảng 150 đại biểu / Có BGH tham dự"
                              value={expectedGuests}
                              onChange={(e) => setExpectedGuests(e.target.value)}
                            />
                          </div>
                        </div>

                        <div className="ev-field">
                          <label className="ev-label">
                            Nội dung cần lưu ý / Nghi thức trọng tâm
                          </label>
                          <textarea
                            className="ev-input"
                            rows={3}
                            placeholder="VD: Chụp đón khách 07h30, nghi thức ký kết MOU lúc 08h30, chụp ảnh tập thể cuối buổi..."
                            value={notes}
                            onChange={(e) => setNotes(e.target.value)}
                          />
                        </div>
                      </section>
                    </RevealSection>

                    {/* PHẦN 3: XÁC NHẬN & GỬI YÊU CẦU */}
                    <RevealSection delayMs={100}>
                      <section className="ev-section-card">
                        <h2 className="ev-section-title">3. Xác nhận &amp; Gửi Yêu cầu Chụp hình</h2>

                        <div style={{ marginBottom: 12 }}>
                          <TurnstileWidget ref={captchaRef} action="photo_booking" />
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
                            checked={confirmedRules}
                            onChange={(e) => setConfirmedRules(e.target.checked)}
                            style={{ marginTop: 3 }}
                          />
                          <span>
                            Đơn vị xác nhận thông tin sự kiện chính xác và cam kết cử đầu mối phối
                            hợp tại hiện trường đúng khung giờ đã đăng ký. (Đăng ký trực tuyến không
                            cần nộp công văn giấy).
                          </span>
                        </label>

                        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                          <button
                            type="submit"
                            className="ev-btn ev-btn-primary"
                            disabled={submitting}
                          >
                            Kiểm tra &amp; Gửi đăng ký chụp hình
                          </button>
                        </div>
                      </section>
                    </RevealSection>
                  </div>

                  {/* SIDEBAR TÓM TẮT */}
                  <aside className="ev-side-sticky" aria-label="Tóm tắt điều kiện đăng ký chụp hình">
                    <section className="ev-section-card led-card-tight">
                      <h2 className="ev-section-title">Điều kiện Thời hạn</h2>
                      <div
                        style={{
                          fontSize: 12.5,
                          color: '#334155',
                          marginBottom: 10,
                          lineHeight: 1.55,
                          fontVariantNumeric: 'tabular-nums',
                        }}
                      >
                        <div>
                          <strong>Tối thiểu trước:</strong> {minAdvanceDays} ngày
                        </div>
                        {earliestEligibleDate && (
                          <div>
                            <strong>Sớm nhất từ ngày:</strong>{' '}
                            <span style={{ color: '#21409a', fontWeight: 700 }}>
                              {formatDisplayDate(earliestEligibleDate)}
                            </span>
                          </div>
                        )}
                        <div>
                          <strong>Ngày đang chọn:</strong>{' '}
                          {effectiveDate ? formatDisplayDate(effectiveDate) : 'Chưa chọn'}
                        </div>
                      </div>

                      {isTooCloseDate ? (
                        <div className="ev-alert ev-alert-danger" style={{ marginBottom: 10 }}>
                          Ngày chọn chưa đủ {minAdvanceDays} ngày trước sự kiện.
                        </div>
                      ) : overlappingSlots.length > 0 ? (
                        <div className="ev-alert ev-alert-warn" style={{ marginBottom: 10 }}>
                          Có {overlappingSlots.length} lịch trùng khung giờ trong ngày này — ICC sẽ
                          cân đối nhân sự điều phối.
                        </div>
                      ) : (
                        <div className="ev-alert ev-alert-success" style={{ marginBottom: 10 }}>
                          Khung giờ ngày này hiện đang trống lịch.
                        </div>
                      )}

                      <Link
                        href="/chup-hinh/?tab=schedule"
                        className="ev-btn"
                        style={{ width: '100%' }}
                      >
                        Xem lịch chụp hiện hành ({upcomingCount})
                      </Link>
                    </section>

                    <section className="ev-section-card led-card-tight">
                      <h2 className="ev-section-title">Quy định Phối hợp</h2>
                      <ul className="ev-rule-list" style={{ marginBottom: 0 }}>
                        {mandatoryRules.map((rule, i) => (
                          <li key={i}>{rule}</li>
                        ))}
                      </ul>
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
              <h3 className="ev-modal-title">Xác nhận Phiếu Đăng ký Chụp hình</h3>
              <button type="button" className="ev-btn" onClick={() => setShowConfirmModal(false)}>
                Sửa lại
              </button>
            </div>
            <div className="ev-modal-body">
              <p>
                <strong>Đơn vị đề nghị:</strong> {unitName} ({PHOTO_UNIT_TYPE_LABELS[unitType]})
              </p>
              <p>
                <strong>Sự kiện:</strong> {eventTitle} (
                {PHOTO_EVENT_CATEGORY_LABELS[eventCategory]})
              </p>
              <p>
                <strong>Đầu mối:</strong> {requesterName} — {requesterPhone} · {requesterEmail}
              </p>
              <p>
                <strong>Thời gian:</strong> {formatDisplayDate(effectiveDate)} ({timeStart} –{' '}
                {timeEnd})
              </p>
              <p>
                <strong>Địa điểm:</strong> {location}
              </p>
              {notes.trim() && (
                <p>
                  <strong>Ghi chú:</strong> {notes.trim()}
                </p>
              )}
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
                {submitting ? 'Đang gửi phiếu...' : 'Xác nhận gửi đăng ký'}
              </button>
            </div>
          </div>
        </div>
      )}

      <PublicFooter />
    </div>
  );
}

export default function PhotoRegisterPage() {
  return (
    <Suspense
      fallback={
        <div className="ev-page">
          <div className="ev-container">
            <div className="ev-shell" style={{ padding: 20 }}>
              <p style={{ fontSize: 14, color: '#475569', margin: 0 }}>
                Đang tải phiếu đăng ký Chụp hình Sự kiện...
              </p>
            </div>
          </div>
        </div>
      }
    >
      <PhotoRegisterContent />
    </Suspense>
  );
}
