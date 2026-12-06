'use client';

import '../../su-kien/su-kien.css';
import '../led-nha-h.css';
import Link from 'next/link';
import { FormEvent, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import PublicHeader from '@/app/components/PublicHeader';
import PublicFooter from '@/app/components/PublicFooter';
import MathCaptcha, { type MathCaptchaRef } from '@/app/components/MathCaptcha';
import IuhUnitSelect from '@/app/components/IuhUnitSelect';
import { useAppNotify } from '@/app/components/AppNotificationProvider';
import {
  LED_UNIT_TYPE_LABELS,
  doLedTimesOverlap,
  type LedUnitType,
} from '@/lib/led-booking-constants';
import {
  createLedBooking,
  subscribeLedPublicSlots,
  type LedPublicSlotRecord,
} from '@/lib/led-booking-service';
import { mapUnitCategoryToLedType } from '@/lib/iuh-units-service';
import {
  DEFAULT_SITE_PORTAL_CONFIG,
  subscribeSitePortalConfig,
  type SitePortalConfig,
} from '@/lib/site-config-service';
import { formatDisplayDate, getTodayIso } from '@/lib/event-booking-constants';

function LedRegisterContent() {
  const todayIso = getTodayIso();

  const [slots, setSlots] = useState<LedPublicSlotRecord[]>([]);
  const [portalConfig, setPortalConfig] = useState<SitePortalConfig>(DEFAULT_SITE_PORTAL_CONFIG);
  const [unitName, setUnitName] = useState('');
  const [unitType, setUnitType] = useState<LedUnitType>('khoa_vien');
  const [programTitle, setProgramTitle] = useState('');
  const [date, setDate] = useState(todayIso);
  const [timeStart, setTimeStart] = useState('07:00');
  const [timeEnd, setTimeEnd] = useState('11:30');
  const [requesterName, setRequesterName] = useState('');
  const [requesterPhone, setRequesterPhone] = useState('');
  const [requesterEmail, setRequesterEmail] = useState('');
  const [driveFileUrl, setDriveFileUrl] = useState('');
  const [notes, setNotes] = useState('');
  const [confirmedSpecs, setConfirmedSpecs] = useState(false);
  const [honeypot, setHoneypot] = useState('');
  const captchaRef = useRef<MathCaptchaRef>(null);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submittedRef, setSubmittedRef] = useState<string | null>(null);
  const appNotify = useAppNotify();

  useEffect(() => {
    const unsubCfg = subscribeSitePortalConfig(setPortalConfig);
    const unsubSlots = subscribeLedPublicSlots(
      (items) => setSlots(items),
      () => {}
    );
    return () => {
      unsubCfg();
      unsubSlots();
    };
  }, []);

  const upcomingSlots = useMemo(
    () =>
      slots.filter(
        (s) => s.date >= todayIso && s.status !== 'rejected' && s.status !== 'cancelled'
      ),
    [slots, todayIso]
  );

  const liveConflicts = useMemo(() => {
    if (!date || !timeStart || !timeEnd || timeStart >= timeEnd) return [];
    return slots.filter(
      (s) =>
        s.date === date &&
        s.status !== 'rejected' &&
        s.status !== 'cancelled' &&
        doLedTimesOverlap(timeStart, timeEnd, s.timeStart, s.timeEnd)
    );
  }, [slots, date, timeStart, timeEnd]);

  const handleSubmit = async (e: FormEvent) => {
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
    if (
      !unitName.trim() ||
      !programTitle.trim() ||
      !requesterName.trim() ||
      !requesterPhone.trim() ||
      !requesterEmail.trim() ||
      !driveFileUrl.trim()
    ) {
      setErrorMsg('Vui lòng điền đầy đủ thông tin đơn vị, liên hệ và link file Google Drive.');
      return;
    }
    if (timeStart >= timeEnd) {
      setErrorMsg('Giờ kết thúc phải lớn hơn giờ bắt đầu.');
      return;
    }
    if (liveConflicts.length > 0) {
      setErrorMsg(
        'Khung giờ này đã có đơn vị khác đăng ký sử dụng Màn hình LED khu vực Nhà H (Phòng Truyền thống).'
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
      setErrorMsg('Mã xác nhận chưa chính xác.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await createLedBooking({
        unitName,
        unitType,
        programTitle,
        date,
        timeStart,
        timeEnd,
        requesterName,
        requesterPhone,
        requesterEmail,
        driveFileUrl,
        fileSpecNote: '',
        notes,
        source: 'portal',
      });
      setSubmittedRef(res.refCode);
      appNotify.toast.success(`Đã tiếp nhận hồ sơ Màn hình LED (${res.refCode}).`);
      setProgramTitle('');
      setDriveFileUrl('');
      setNotes('');
      setConfirmedSpecs(false);
      captchaRef.current?.refresh();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Không thể gửi đăng ký lúc này.';
      setErrorMsg(msg);
      appNotify.toast.error(msg);
    } finally {
      setSubmitting(false);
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
            ) : (
            <>
            {submittedRef && (
              <div className="ev-alert ev-alert-success">
                <strong>
                  Đăng ký khai thác Màn hình LED khu vực Nhà H (Phòng Truyền thống) thành công.
                </strong>{' '}
                Mã hồ sơ: <strong>{submittedRef}</strong>. Trung tâm Thông tin - Truyền thông (ICC)
                sẽ kiểm tra file tự thiết kế (3328 × 832 px) của Quý Khoa/Đơn vị, phê duyệt nội
                dung và xác nhận lịch phát sóng.
                <div style={{ marginTop: 10, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="ev-btn ev-btn-sm"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(submittedRef);
                        appNotify.toast.success(`Đã sao chép mã LED: ${submittedRef}`);
                      } catch {
                        appNotify.toast.info(`Mã hồ sơ LED: ${submittedRef}`);
                      }
                    }}
                  >
                    Sao chép mã hồ sơ
                  </button>
                  <Link href="/led-nha-h/?tab=schedule" className="ev-btn ev-btn-sm">
                    Xem lịch đã đăng ký
                  </Link>
                </div>
              </div>
            )}

            {errorMsg && <div className="ev-alert ev-alert-danger">{errorMsg}</div>}

            <div className="ev-form-layout">
              <form onSubmit={handleSubmit} noValidate>
                <input
                  type="text"
                  tabIndex={-1}
                  autoComplete="off"
                  value={honeypot}
                  onChange={(e) => setHoneypot(e.target.value)}
                  style={{ position: 'absolute', left: '-9999px', width: 1, height: 1 }}
                  aria-hidden="true"
                />

                <section className="ev-section-card">
                  <h2 className="ev-section-title">1. Thông tin Đơn vị &amp; Phụ trách</h2>

                  <div className="ev-grid-2">
                    <div className="ev-field">
                      <label htmlFor="led-reg-unit-select" className="ev-label">
                        Tên Khoa / Viện / Đơn vị <span className="ev-req">*</span>
                      </label>
                      <IuhUnitSelect
                        id="led-reg-unit-select"
                        value={unitName}
                        placeholder="-- Chọn Khoa / Viện / Trung tâm IUH --"
                        customPlaceholder="Nhập tên đơn vị / CLB khác..."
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
                      <label className="ev-label">Khối đơn vị</label>
                      <select
                        className="ev-select"
                        value={unitType}
                        onChange={(e) => setUnitType(e.target.value as LedUnitType)}
                      >
                        {Object.entries(LED_UNIT_TYPE_LABELS).map(([k, label]) => (
                          <option key={k} value={k}>
                            {label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="ev-field">
                      <label className="ev-label">
                        Cán bộ phụ trách <span className="ev-req">*</span>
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

                    <div className="ev-field" style={{ gridColumn: '1 / -1' }}>
                      <label className="ev-label">
                        Email đơn vị / cán bộ <span className="ev-req">*</span>
                      </label>
                      <input
                        type="email"
                        className="ev-input"
                        placeholder="email@iuh.edu.vn"
                        value={requesterEmail}
                        onChange={(e) => setRequesterEmail(e.target.value)}
                        required
                      />
                    </div>
                  </div>
                </section>

                <section className="ev-section-card">
                  <h2 className="ev-section-title">
                    2. Lịch Trình chiếu &amp; File Thiết kế 3328 × 832 px
                  </h2>

                  {liveConflicts.length > 0 && (
                    <div className="ev-alert ev-alert-danger">
                      <strong>Phát hiện trùng lịch phát LED:</strong> Khung giờ này đã có{' '}
                      <strong>{liveConflicts[0].unitName}</strong> ({liveConflicts[0].timeStart}–
                      {liveConflicts[0].timeEnd}). Vui lòng chọn khung giờ hoặc ngày khác.
                    </div>
                  )}

                  <div className="ev-grid-2">
                    <div className="ev-field" style={{ gridColumn: '1 / -1' }}>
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
                        min={todayIso}
                        value={date}
                        onChange={(e) => setDate(e.target.value)}
                        required
                      />
                    </div>

                    <div className="ev-field">
                      <label className="ev-label">
                        Khung giờ (Từ – Đến) <span className="ev-req">*</span>
                      </label>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                        <input
                          type="time"
                          className="ev-input"
                          value={timeStart}
                          onChange={(e) => setTimeStart(e.target.value)}
                          required
                        />
                        <input
                          type="time"
                          className="ev-input"
                          value={timeEnd}
                          onChange={(e) => setTimeEnd(e.target.value)}
                          required
                        />
                      </div>
                    </div>

                    <div className="ev-field" style={{ gridColumn: '1 / -1' }}>
                      <label className="ev-label">
                        Link Google Drive chứa file 3328 × 832 px <span className="ev-req">*</span>
                      </label>
                      <input
                        type="url"
                        className="ev-input"
                        placeholder="https://drive.google.com/..."
                        value={driveFileUrl}
                        onChange={(e) => setDriveFileUrl(e.target.value)}
                        required
                      />
                    </div>

                    <div className="ev-field" style={{ gridColumn: '1 / -1' }}>
                      <label className="ev-label">
                        Ghi chú kỹ thuật / Yêu cầu phối hợp giờ chạy thử
                      </label>
                      <textarea
                        rows={2}
                        className="ev-textarea"
                        placeholder="VD: Xin mở màn hình từ 07:00 để đơn vị chạy thử file thực tế trước sự kiện..."
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                      />
                    </div>
                  </div>
                </section>

                <section className="ev-section-card" style={{ marginBottom: 0 }}>
                  <h2 className="ev-section-title">3. Cam kết Kỹ thuật &amp; Gửi Hồ sơ</h2>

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
                      Khoa / Viện / Đơn vị xác nhận đã tự thiết kế nội dung tách riêng 2 vùng (MHL
                      lớn 3328×768 ở trên và dải MHL nhỏ 3328×64 ở dưới), ghép thành 01 file tổng{' '}
                      <strong>3328 × 832 px</strong> và gửi để ICC kiểm tra, phê duyệt trình chiếu.
                    </span>
                  </label>

                  <div style={{ marginBottom: 16 }}>
                    <MathCaptcha ref={captchaRef} />
                  </div>

                  <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                    <button type="submit" className="ev-btn ev-btn-primary" disabled={submitting}>
                      {submitting ? 'Đang gửi đăng ký...' : 'Gửi đăng ký sử dụng Màn hình LED'}
                    </button>
                  </div>
                </section>
              </form>

              <aside className="ev-side-sticky" aria-label="Tóm tắt yêu cầu kỹ thuật LED">
                <section className="ev-section-card led-card-tight">
                  <h2 className="ev-section-title">Tóm tắt Chuẩn File 3328 × 832 px</h2>
                  <ul className="ev-rule-list" style={{ marginBottom: 12 }}>
                    <li>
                      <strong>Vùng MHL lớn (trên):</strong> 3328 × 768 px (tọa độ Y: 0–768 px).
                    </li>
                    <li>
                      <strong>Dải MHL nhỏ (dưới):</strong> 3328 × 64 px (chỉ chạy 1 dòng slogan/tên
                      chương trình).
                    </li>
                    <li>
                      <strong>Định dạng:</strong> .mov ProRes / .mp4 H.264 (30 fps, No Audio) hoặc
                      ảnh .png/.jpg.
                    </li>
                  </ul>
                  <Link href="/led-nha-h/?tab=specs" className="ev-btn" style={{ width: '100%' }}>
                    Mở công cụ kiểm tra kích thước file
                  </Link>
                </section>

                <section className="ev-section-card led-card-tight">
                  <h2 className="ev-section-title">Trạng thái Khung giờ Đang chọn</h2>
                  <div
                    style={{
                      fontSize: 12.5,
                      color: '#334155',
                      marginBottom: 10,
                      fontVariantNumeric: 'tabular-nums',
                    }}
                  >
                    <div>
                      <strong>Ngày:</strong> {date ? formatDisplayDate(date) : 'Chưa chọn'}
                    </div>
                    <div style={{ marginTop: 3 }}>
                      <strong>Giờ:</strong> {timeStart} – {timeEnd}
                    </div>
                  </div>

                  {timeStart >= timeEnd ? (
                    <div className="ev-alert ev-alert-warn" style={{ marginBottom: 10 }}>
                      Giờ kết thúc phải lớn hơn giờ bắt đầu.
                    </div>
                  ) : liveConflicts.length > 0 ? (
                    <div className="ev-alert ev-alert-danger" style={{ marginBottom: 10 }}>
                      Trùng khung giờ với <strong>{liveConflicts[0].unitName}</strong> (
                      {liveConflicts[0].timeStart}–{liveConflicts[0].timeEnd}).
                    </div>
                  ) : (
                    <div className="ev-alert ev-alert-success" style={{ marginBottom: 10 }}>
                      Khung giờ hiện chưa có đơn vị khác đăng ký.
                    </div>
                  )}

                  <Link href="/led-nha-h/?tab=schedule" className="ev-btn" style={{ width: '100%' }}>
                    Xem lịch phát hiện hành ({upcomingSlots.length})
                  </Link>
                </section>
              </aside>
            </div>
            </>
            )}
          </div>
        </div>
      </main>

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
