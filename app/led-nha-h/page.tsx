'use client';

import './led-nha-h.css';
import { ChangeEvent, FormEvent, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import PublicHeader from '@/app/components/PublicHeader';
import PublicFooter from '@/app/components/PublicFooter';
import MathCaptcha, { type MathCaptchaRef } from '@/app/components/MathCaptcha';
import { useAppNotify } from '@/app/components/AppNotificationProvider';
import {
  LED_NHA_H_SPECS,
  LED_STATUS_LABELS,
  LED_UNIT_TYPE_LABELS,
  doLedTimesOverlap,
  type LedUnitType,
} from '@/lib/led-booking-constants';
import {
  createLedBooking,
  subscribeLedPublicSlots,
  type LedPublicSlotRecord,
} from '@/lib/led-booking-service';
import { formatDisplayDate, getTodayIso } from '@/lib/event-booking-constants';

type LedTab = 'specs' | 'schedule' | 'register';

interface FileCheckResult {
  fileName: string;
  kind: 'image' | 'video' | 'unsupported';
  width: number;
  height: number;
  durationSec?: number;
  verdict: 'ok' | 'partial' | 'invalid';
  message: string;
}

function classifyDimensions(
  w: number,
  h: number
): { verdict: 'ok' | 'partial' | 'invalid'; message: string } {
  if (w === 3328 && h === 832) {
    return {
      verdict: 'ok',
      message: 'Đạt chuẩn 3328 × 832 px (file ghép hoàn chỉnh cho MHL lớn + MHL nhỏ).',
    };
  }
  if (w === 3328 && h === 768) {
    return {
      verdict: 'partial',
      message:
        'Đúng kích thước vùng MHL lớn (3328 × 768 px). Cần ghép dọc thêm MHL nhỏ (3328 × 64 px) thành file tổng 3328 × 832 px trước khi gửi trình chiếu.',
    };
  }
  if (w === 3328 && h === 64) {
    return {
      verdict: 'partial',
      message:
        'Đúng kích thước vùng MHL nhỏ (3328 × 64 px). Cần ghép chung với MHL lớn (3328 × 768 px) thành file tổng 3328 × 832 px trước khi gửi trình chiếu.',
    };
  }
  return {
    verdict: 'invalid',
    message: `Chưa đúng quy chuẩn (kích thước đo được: ${w} × ${h} px). File gửi trình chiếu bắt buộc là 3328 × 832 px.`,
  };
}

function LedPageContent() {
  const searchParams = useSearchParams();
  const initialTabParam = searchParams.get('tab');
  const todayIso = getTodayIso();

  const [activeTab, setActiveTab] = useState<LedTab>(
    initialTabParam === 'schedule'
      ? 'schedule'
      : initialTabParam === 'register'
      ? 'register'
      : 'specs'
  );

  const [slots, setSlots] = useState<LedPublicSlotRecord[]>([]);
  const [slotsLoading, setSlotsLoading] = useState(true);
  const [fileCheck, setFileCheck] = useState<FileCheckResult | null>(null);

  // Registration form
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
    const target: LedTab =
      initialTabParam === 'schedule'
        ? 'schedule'
        : initialTabParam === 'register'
        ? 'register'
        : 'specs';
    const rafId = requestAnimationFrame(() => setActiveTab(target));
    return () => cancelAnimationFrame(rafId);
  }, [initialTabParam]);

  useEffect(() => {
    return subscribeLedPublicSlots(
      (items) => {
        setSlots(items);
        setSlotsLoading(false);
      },
      () => {
        setSlotsLoading(false);
      }
    );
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

  const handleCheckFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const objectUrl = URL.createObjectURL(file);

    if (file.type.startsWith('image/')) {
      const img = new Image();
      img.onload = () => {
        const { verdict, message } = classifyDimensions(img.naturalWidth, img.naturalHeight);
        setFileCheck({
          fileName: file.name,
          kind: 'image',
          width: img.naturalWidth,
          height: img.naturalHeight,
          verdict,
          message,
        });
        if (verdict === 'ok') {
          appNotify.toast.success(`Ảnh "${file.name}" đạt chuẩn ${img.naturalWidth} × ${img.naturalHeight} px.`);
        } else if (verdict === 'partial') {
          appNotify.toast.warn(message);
        } else {
          appNotify.toast.error(message);
        }
        URL.revokeObjectURL(objectUrl);
      };
      img.onerror = () => {
        setFileCheck({
          fileName: file.name,
          kind: 'unsupported',
          width: 0,
          height: 0,
          verdict: 'invalid',
          message: 'Không đọc được kích thước ảnh. Vui lòng thử định dạng .png hoặc .jpg.',
        });
        URL.revokeObjectURL(objectUrl);
      };
      img.src = objectUrl;
      return;
    }

    if (file.type.startsWith('video/') || /\.(mov|mp4|webm)$/i.test(file.name)) {
      const video = document.createElement('video');
      video.preload = 'metadata';
      video.onloadedmetadata = () => {
        const { verdict, message } = classifyDimensions(video.videoWidth, video.videoHeight);
        setFileCheck({
          fileName: file.name,
          kind: 'video',
          width: video.videoWidth,
          height: video.videoHeight,
          durationSec: Number.isFinite(video.duration) ? Math.round(video.duration * 10) / 10 : undefined,
          verdict,
          message,
        });
        if (verdict === 'ok') {
          appNotify.toast.success(`Video "${file.name}" đạt chuẩn ${video.videoWidth} × ${video.videoHeight} px.`);
        } else if (verdict === 'partial') {
          appNotify.toast.warn(message);
        } else {
          appNotify.toast.error(message);
        }
        URL.revokeObjectURL(objectUrl);
      };
      video.onerror = () => {
        setFileCheck({
          fileName: file.name,
          kind: 'unsupported',
          width: 0,
          height: 0,
          verdict: 'invalid',
          message:
            'Trình duyệt không giải mã trực tiếp codec này (nhất là file .mov ProRes). Vui lòng đối chiếu lại thông số 3328 × 832 px trong phần mềm dựng.',
        });
        URL.revokeObjectURL(objectUrl);
      };
      video.src = objectUrl;
      return;
    }

    URL.revokeObjectURL(objectUrl);
    setFileCheck({
      fileName: file.name,
      kind: 'unsupported',
      width: 0,
      height: 0,
      verdict: 'invalid',
      message: 'Định dạng tệp chưa được hỗ trợ kiểm tra trực tiếp.',
    });
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (honeypot.trim()) {
      setErrorMsg('Yêu cầu không hợp lệ.');
      return;
    }
    if (!unitName.trim() || !programTitle.trim() || !requesterName.trim() || !requesterPhone.trim() || !requesterEmail.trim() || !driveFileUrl.trim()) {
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
      setErrorMsg('Vui lòng xác nhận file trình chiếu đã thiết kế tách 2 vùng và ghép tổng 3328 × 832 px.');
      return;
    }
    if (!captchaRef.current?.validate()) {
      setErrorMsg('Mã xác nhận chưa chính xác.');
      return;
    }

    setSubmitting(true);
    try {
      const specSummary = fileCheck
        ? `${fileCheck.fileName} (${fileCheck.width}×${fileCheck.height} px)`
        : '';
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
        fileSpecNote: specSummary,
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
    <div className="led-page">
      <PublicHeader />

      <main className="led-container">
        <div className="led-shell">
          <div className="led-shell-header">
            <div>
              <h1 className="led-page-title">Khai thác Màn hình LED khu vực Nhà H (Phòng Truyền thống)</h1>
              <p className="led-page-sub">
                Hướng dẫn kỹ thuật thiết kế file 3328 × 832 px cho Màn hình LED khu vực Nhà H (Phòng Truyền thống) dành cho các Khoa, Viện, Đơn vị IUH (Đơn vị tự thiết kế nội dung · ICC kiểm tra và phê duyệt).
              </p>
            </div>
            {activeTab !== 'register' && (
              <button
                type="button"
                className="led-btn led-btn-primary"
                onClick={() => setActiveTab('register')}
              >
                Đăng ký Màn hình LED
              </button>
            )}
          </div>

          <div className="led-tabs" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'specs'}
              className={`led-tab ${activeTab === 'specs' ? 'active' : ''}`}
              onClick={() => setActiveTab('specs')}
            >
              Quy chuẩn &amp; Sơ đồ Kỹ thuật
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'schedule'}
              className={`led-tab ${activeTab === 'schedule' ? 'active' : ''}`}
              onClick={() => setActiveTab('schedule')}
            >
              Lịch Phát LED Hiện hành ({upcomingSlots.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'register'}
              className={`led-tab ${activeTab === 'register' ? 'active' : ''}`}
              onClick={() => setActiveTab('register')}
            >
              Đăng ký Sử dụng LED
            </button>
          </div>

          <div className="led-body">
            {activeTab === 'specs' && (
              <>
                <div className="led-workflow-grid" aria-label="Quy trình phối hợp khai thác Màn hình LED khu vực Nhà H (Phòng Truyền thống)">
                  <div className="led-workflow-step">
                    <span className="led-step-badge">1. Khoa / Viện / Đơn vị đăng ký</span>
                    <p>{LED_NHA_H_SPECS.workflowRoles.unitResponsibility}</p>
                  </div>
                  <div className="led-workflow-step">
                    <span className="led-step-badge is-icc">2. ICC tiếp nhận &amp; phê duyệt</span>
                    <p>{LED_NHA_H_SPECS.workflowRoles.iccResponsibility}</p>
                  </div>
                </div>

                <div className="led-diagram-wrap">
                  <div className="led-blueprint-card">
                    <div className="led-blueprint-head">
                      <h2>Tỷ lệ Thực tế &amp; Cấu trúc Ghép dọc 2 Vùng LED</h2>
                      <span className="led-dim-pill">File tổng: 3328 × 832 px</span>
                    </div>

                    <div className="led-screen-stack">
                      <div className="led-screen-top">
                        <span className="led-screen-badge">{LED_NHA_H_SPECS.topScreen.label}</span>
                        <div className="led-screen-res">3328 × 768 Pixel</div>
                        <div className="led-screen-note">
                          Vùng nội dung chính · Tỉ lệ {LED_NHA_H_SPECS.topScreen.ratio}
                        </div>
                        <div className="led-screen-safe">
                          {LED_NHA_H_SPECS.topScreen.note}
                        </div>
                      </div>

                      <div className="led-alu-divider">
                        {LED_NHA_H_SPECS.aluGap.label} (khác bán kính cong R · không nối liền hình)
                      </div>

                      <div className="led-screen-bottom">
                        <span>MHL NHỎ: 3328 × 64 PX · CHỈ CHẠY 1 DÒNG CHỮ / SLOGAN NGẮN</span>
                        <strong>{LED_NHA_H_SPECS.bottomScreen.ratio}</strong>
                      </div>
                    </div>

                    <div className="led-combine-banner">
                      <span>Ký hiệu tài liệu kỹ thuật gốc (Cao × Rộng):</span>
                      <strong>
                        768 × 3328 (trên) + 64 × 3328 (dưới) = {LED_NHA_H_SPECS.combinedNotationDocx}
                      </strong>
                    </div>

                    <div className="led-venue-photo-card">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src="/images/led-nha-h-real.jpg"
                        alt="Ảnh thực tế hệ thống màn hình LED cong phía trên cửa vào Phòng Truyền thống Nhà H"
                        className="led-venue-photo"
                      />
                      <div className="led-venue-caption">
                        <strong>Phối cảnh lắp đặt thực tế tại sảnh Nhà H:</strong> MHL lớn uốn cong trên vòm trần hiển thị đồ họa chính; dải MHL nhỏ (64 px) nằm sát bên dưới ngay phía trên cửa vào Phòng Truyền thống để chạy khẩu hiệu/tên sự kiện.
                      </div>
                    </div>
                  </div>

                  <div className="led-spec-card">
                    <h3>Thông số Xuất bản Chuẩn</h3>
                    <div className="led-spec-rows">
                      <div className="led-spec-row">
                        <span className="led-spec-key">Đối tượng áp dụng</span>
                        <span className="led-spec-val">{LED_NHA_H_SPECS.workflowRoles.targetUsers}</span>
                      </div>
                      <div className="led-spec-row">
                        <span className="led-spec-key">File tổng bắt buộc</span>
                        <span className="led-spec-val">{LED_NHA_H_SPECS.combinedNotationVideo}</span>
                      </div>
                      <div className="led-spec-row">
                        <span className="led-spec-key">Phân vùng Y (trên/dưới)</span>
                        <span className="led-spec-val">
                          0–768 px (MHL lớn) + 769–832 px (MHL nhỏ 64 px)
                        </span>
                      </div>
                      <div className="led-spec-row">
                        <span className="led-spec-key">Định dạng Video</span>
                        <span className="led-spec-val">
                          {LED_NHA_H_SPECS.recommendedFormats.videoContainer}
                        </span>
                      </div>
                      <div className="led-spec-row">
                        <span className="led-spec-key">Định dạng Ảnh tĩnh</span>
                        <span className="led-spec-val">
                          {LED_NHA_H_SPECS.recommendedFormats.imageFormat}
                        </span>
                      </div>
                      <div className="led-spec-row">
                        <span className="led-spec-key">Tốc độ &amp; Hệ màu</span>
                        <span className="led-spec-val">
                          {LED_NHA_H_SPECS.recommendedFormats.frameRate} ·{' '}
                          {LED_NHA_H_SPECS.recommendedFormats.colorSpace}
                        </span>
                      </div>
                      <div className="led-spec-row">
                        <span className="led-spec-key">Chu kỳ Loop &amp; Âm thanh</span>
                        <span className="led-spec-val">
                          {LED_NHA_H_SPECS.recommendedFormats.loopDuration} ·{' '}
                          {LED_NHA_H_SPECS.recommendedFormats.audio}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="led-rules-box">
                  <h3>Quy tắc Thiết kế Bắt buộc (tránh lệch bán kính cong R)</h3>
                  <ul className="led-rules-list">
                    {LED_NHA_H_SPECS.mandatoryRules.map((rule) => (
                      <li key={rule}>{rule}</li>
                    ))}
                  </ul>
                </div>

                <div className="led-checker-card">
                  <div className="led-checker-head">
                    <div>
                      <h3>Kiểm tra nhanh kích thước file trước khi nộp</h3>
                      <p style={{ margin: '3px 0 0', fontSize: 12.5, color: '#475569' }}>
                        Đọc trực tiếp thông số trên máy của đơn vị, không tải tệp dung lượng lớn lên mạng.
                      </p>
                    </div>
                    <label className="led-file-label">
                      <input
                        type="file"
                        accept="image/*,video/mp4,video/quicktime,video/webm"
                        onChange={handleCheckFile}
                        style={{ display: 'none' }}
                      />
                      <span>Chọn file ảnh / video (.mp4, .png)</span>
                    </label>
                  </div>

                  {fileCheck && (
                    <div className={`led-checker-result ${fileCheck.verdict}`}>
                      <strong>{fileCheck.fileName}</strong>
                      {fileCheck.width > 0 && (
                        <span>
                          {' '}
                          — Kích thước: <strong>{fileCheck.width} × {fileCheck.height} px</strong>
                          {fileCheck.durationSec !== undefined
                            ? ` · Thời lượng: ${fileCheck.durationSec}s`
                            : ''}
                        </span>
                      )}
                      <div style={{ marginTop: 4 }}>{fileCheck.message}</div>
                    </div>
                  )}
                </div>
              </>
            )}

            {activeTab === 'schedule' && (
              <>
                {slotsLoading ? (
                  <p style={{ fontSize: 13.5, color: '#64748b' }}>
                    Đang tải lịch phát Màn hình LED khu vực Nhà H (Phòng Truyền thống)...
                  </p>
                ) : upcomingSlots.length === 0 ? (
                  <div style={{ padding: '24px 0', textAlign: 'center' }}>
                    <p style={{ fontSize: 14, color: '#475569', marginBottom: 14 }}>
                      Hiện chưa có lịch trình chiếu Màn hình LED khu vực Nhà H (Phòng Truyền thống) nào được đặt từ hôm nay.
                    </p>
                    <button
                      type="button"
                      className="led-btn led-btn-primary"
                      onClick={() => setActiveTab('register')}
                    >
                      Đăng ký khung giờ đầu tiên
                    </button>
                  </div>
                ) : (
                  <div className="led-table-wrap">
                    <table className="led-table">
                      <thead>
                        <tr>
                          <th>Ngày phát</th>
                          <th>Khung giờ</th>
                          <th>Khoa / Đơn vị</th>
                          <th>Nội dung / Chương trình</th>
                          <th>Trạng thái</th>
                        </tr>
                      </thead>
                      <tbody>
                        {upcomingSlots.map((slot) => (
                          <tr key={slot.id}>
                            <td style={{ whiteSpace: 'nowrap', fontWeight: 700 }}>
                              {formatDisplayDate(slot.date)}
                            </td>
                            <td style={{ whiteSpace: 'nowrap' }}>
                              {slot.timeStart} – {slot.timeEnd}
                            </td>
                            <td>
                              <strong>{slot.unitName}</strong>
                              <div style={{ fontSize: 11.5, color: '#64748b' }}>
                                {LED_UNIT_TYPE_LABELS[slot.unitType] || slot.unitType}
                              </div>
                            </td>
                            <td>{slot.programTitle}</td>
                            <td>
                              <span className={`led-status-pill ${slot.status}`}>
                                {LED_STATUS_LABELS[slot.status]}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </>
            )}

            {activeTab === 'register' && (
              <>
                {submittedRef && (
                  <div className="led-alert led-alert-success">
                    <strong>Đăng ký khai thác Màn hình LED khu vực Nhà H (Phòng Truyền thống) thành công.</strong> Mã hồ sơ:{' '}
                    <strong>{submittedRef}</strong>. Trung tâm Thông tin - Truyền thông (ICC) sẽ kiểm tra file tự thiết kế (3328 × 832 px) của Quý Khoa/Đơn vị, phê duyệt nội dung và xác nhận lịch phát sóng.
                    <div style={{ marginTop: 10, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        className="led-btn"
                        style={{ padding: '5px 11px', fontSize: 12 }}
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
                      <button
                        type="button"
                        className="led-btn"
                        style={{ padding: '5px 11px', fontSize: 12 }}
                        onClick={() => setActiveTab('schedule')}
                      >
                        Xem lịch đã đăng ký
                      </button>
                    </div>
                  </div>
                )}

                {errorMsg && <div className="led-alert led-alert-danger">{errorMsg}</div>}

                {liveConflicts.length > 0 && (
                  <div className="led-alert led-alert-danger">
                    <strong>Phát hiện trùng lịch phát LED:</strong> Khung giờ này đã có{' '}
                    <strong>{liveConflicts[0].unitName}</strong> ({liveConflicts[0].timeStart}–
                    {liveConflicts[0].timeEnd}). Vui lòng chọn khung giờ hoặc ngày khác.
                  </div>
                )}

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

                  <div className="led-form-grid">
                    <div className="led-field">
                      <label className="led-label">
                        Tên Khoa / Viện / Đơn vị <span className="led-req">*</span>
                      </label>
                      <input
                        type="text"
                        className="led-input"
                        placeholder="VD: Khoa Công nghệ Thông tin / Phòng Đào tạo"
                        value={unitName}
                        onChange={(e) => setUnitName(e.target.value)}
                        required
                      />
                    </div>

                    <div className="led-field">
                      <label className="led-label">Khối đơn vị</label>
                      <select
                        className="led-select"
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

                    <div className="led-field full">
                      <label className="led-label">
                        Tên Chương trình / Sự kiện trình chiếu <span className="led-req">*</span>
                      </label>
                      <input
                        type="text"
                        className="led-input"
                        placeholder="VD: Hội nghị Khoa học Trẻ lần X / Lễ Tiếp nhận Tài trợ..."
                        value={programTitle}
                        onChange={(e) => setProgramTitle(e.target.value)}
                        required
                      />
                    </div>

                    <div className="led-field">
                      <label className="led-label">
                        Ngày trình chiếu <span className="led-req">*</span>
                      </label>
                      <input
                        type="date"
                        className="led-input"
                        min={todayIso}
                        value={date}
                        onChange={(e) => setDate(e.target.value)}
                        required
                      />
                    </div>

                    <div className="led-field">
                      <label className="led-label">
                        Khung giờ (Từ – Đến) <span className="led-req">*</span>
                      </label>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                        <input
                          type="time"
                          className="led-input"
                          value={timeStart}
                          onChange={(e) => setTimeStart(e.target.value)}
                          required
                        />
                        <input
                          type="time"
                          className="led-input"
                          value={timeEnd}
                          onChange={(e) => setTimeEnd(e.target.value)}
                          required
                        />
                      </div>
                    </div>

                    <div className="led-field">
                      <label className="led-label">
                        Cán bộ phụ trách <span className="led-req">*</span>
                      </label>
                      <input
                        type="text"
                        className="led-input"
                        placeholder="Họ và tên"
                        value={requesterName}
                        onChange={(e) => setRequesterName(e.target.value)}
                        required
                      />
                    </div>

                    <div className="led-field">
                      <label className="led-label">
                        Số điện thoại liên hệ <span className="led-req">*</span>
                      </label>
                      <input
                        type="tel"
                        className="led-input"
                        placeholder="09xxxxxxxx"
                        value={requesterPhone}
                        onChange={(e) => setRequesterPhone(e.target.value)}
                        required
                      />
                    </div>

                    <div className="led-field">
                      <label className="led-label">
                        Email đơn vị / cán bộ <span className="led-req">*</span>
                      </label>
                      <input
                        type="email"
                        className="led-input"
                        placeholder="email@iuh.edu.vn"
                        value={requesterEmail}
                        onChange={(e) => setRequesterEmail(e.target.value)}
                        required
                      />
                    </div>

                    <div className="led-field">
                      <label className="led-label">
                        Link Google Drive chứa file 3328 × 832 px <span className="led-req">*</span>
                      </label>
                      <input
                        type="url"
                        className="led-input"
                        placeholder="https://drive.google.com/..."
                        value={driveFileUrl}
                        onChange={(e) => setDriveFileUrl(e.target.value)}
                        required
                      />
                    </div>

                    <div className="led-field full">
                      <label className="led-label">Ghi chú kỹ thuật / Yêu cầu phối hợp giờ chạy thử</label>
                      <textarea
                        rows={2}
                        className="led-textarea"
                        placeholder="VD: Xin mở màn hình từ 07:00 để đơn vị chạy thử file thực tế trước sự kiện..."
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                      />
                    </div>

                    <div className="led-field full">
                      <label
                        style={{
                          display: 'flex',
                          alignItems: 'flex-start',
                          gap: 8,
                          fontSize: 13,
                          color: '#334155',
                          cursor: 'pointer',
                        }}
                      >
                        <input
                          type="checkbox"
                          checked={confirmedSpecs}
                          onChange={(e) => setConfirmedSpecs(e.target.checked)}
                          style={{ marginTop: 3 }}
                        />
                        <span>
                          Khoa / Viện / Đơn vị xác nhận đã tự thiết kế nội dung tách riêng 2 vùng (MHL lớn 3328×768 ở trên và dải MHL nhỏ 3328×64 ở dưới), ghép thành 01 file tổng <strong>3328 × 832 px</strong> và gửi để ICC kiểm tra, phê duyệt trình chiếu.
                        </span>
                      </label>
                    </div>

                    <div className="led-field full">
                      <MathCaptcha ref={captchaRef} />
                    </div>
                  </div>

                  <div style={{ marginTop: 18, display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                    <button
                      type="submit"
                      className="led-btn led-btn-primary"
                      disabled={submitting}
                    >
                      {submitting ? 'Đang gửi đăng ký...' : 'Gửi đăng ký sử dụng Màn hình LED'}
                    </button>
                    <button
                      type="button"
                      className="led-btn"
                      onClick={() => setActiveTab('specs')}
                    >
                      Xem lại quy chuẩn 3328 × 832 px
                    </button>
                  </div>
                </form>
              </>
            )}
          </div>
        </div>
      </main>

      <PublicFooter />
    </div>
  );
}

export default function LedNhaHPage() {
  return (
    <Suspense
      fallback={
        <div className="led-page">
          <div className="led-container">
            <p style={{ fontSize: 14, color: '#475569' }}>
              Đang tải thông tin Màn hình LED khu vực Nhà H (Phòng Truyền thống)...
            </p>
          </div>
        </div>
      }
    >
      <LedPageContent />
    </Suspense>
  );
}
