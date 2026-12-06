'use client';

import '../su-kien/su-kien.css';
import './led-nha-h.css';
import Link from 'next/link';
import { ChangeEvent, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import PublicHeader from '@/app/components/PublicHeader';
import PublicFooter from '@/app/components/PublicFooter';
import { useAppNotify } from '@/app/components/AppNotificationProvider';
import {
  LED_NHA_H_SPECS,
  LED_STATUS_LABELS,
  LED_UNIT_TYPE_LABELS,
  type LedBookingStatus,
} from '@/lib/led-booking-constants';
import { subscribeLedPublicSlots, type LedPublicSlotRecord } from '@/lib/led-booking-service';
import {
  DEFAULT_SITE_PORTAL_CONFIG,
  subscribeSitePortalConfig,
  type SitePortalConfig,
} from '@/lib/site-config-service';
import { formatDisplayDate, getTodayIso } from '@/lib/event-booking-constants';

type LedTab = 'specs' | 'schedule';

interface FileCheckResult {
  fileName: string;
  kind: 'image' | 'video' | 'unsupported';
  width: number;
  height: number;
  durationSec?: number;
  verdict: 'ok' | 'partial' | 'invalid';
  message: string;
}

const LED_STATUS_BADGE_STYLES: Record<
  LedBookingStatus,
  { bg: string; text: string; border: string }
> = {
  pending: { bg: '#fffbeb', text: '#92400e', border: '#fcd34d' },
  approved: { bg: '#f0fdf4', text: '#166534', border: '#86efac' },
  rejected: { bg: '#fef2f2', text: '#991b1b', border: '#fecaca' },
  cancelled: { bg: '#f1f5f9', text: '#475569', border: '#cbd5e1' },
};

function resolveLedTab(param: string | null): LedTab {
  return param === 'schedule' ? 'schedule' : 'specs';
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
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialTabParam = searchParams.get('tab');
  const todayIso = getTodayIso();

  const [activeTab, setActiveTab] = useState<LedTab>(resolveLedTab(initialTabParam));
  const [portalConfig, setPortalConfig] = useState<SitePortalConfig>(DEFAULT_SITE_PORTAL_CONFIG);
  const [slots, setSlots] = useState<LedPublicSlotRecord[]>([]);
  const [slotsLoading, setSlotsLoading] = useState(true);
  const [fileCheck, setFileCheck] = useState<FileCheckResult | null>(null);
  const appNotify = useAppNotify();

  const selectWorkspaceTab = useCallback(
    (nextTab: LedTab) => {
      setActiveTab(nextTab);
      const nextUrl = nextTab === 'specs' ? '/led-nha-h/' : `/led-nha-h/?tab=${nextTab}`;
      router.replace(nextUrl, { scroll: false });
    },
    [router]
  );

  // Chuyển hướng đường dẫn cũ ?tab=register sang trang độc lập /led-nha-h/dang-ky/
  useEffect(() => {
    if (initialTabParam === 'register') {
      router.replace('/led-nha-h/dang-ky/');
      return;
    }
    const target = resolveLedTab(initialTabParam);
    const rafId = requestAnimationFrame(() => setActiveTab(target));
    return () => cancelAnimationFrame(rafId);
  }, [initialTabParam, router]);

  useEffect(() => {
    const unsubCfg = subscribeSitePortalConfig(setPortalConfig);
    const unsubSlots = subscribeLedPublicSlots(
      (items) => {
        setSlots(items);
        setSlotsLoading(false);
      },
      () => {
        setSlotsLoading(false);
      }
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
          appNotify.toast.success(
            `Ảnh "${file.name}" đạt chuẩn ${img.naturalWidth} × ${img.naturalHeight} px.`
          );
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
          durationSec: Number.isFinite(video.duration)
            ? Math.round(video.duration * 10) / 10
            : undefined,
          verdict,
          message,
        });
        if (verdict === 'ok') {
          appNotify.toast.success(
            `Video "${file.name}" đạt chuẩn ${video.videoWidth} × ${video.videoHeight} px.`
          );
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
                    <rect x="2" y="3" width="20" height="14" rx="2" />
                    <line x1="2" y1="13" x2="22" y2="13" />
                    <line x1="8" y1="21" x2="16" y2="21" />
                    <line x1="12" y1="17" x2="12" y2="21" />
                  </svg>
                </span>
                <div>
                  <h1 className="ev-page-title">Màn hình LED Nhà H</h1>
                </div>
              </div>

              <Link href="/led-nha-h/dang-ky/" className="ev-cmd-cta-gold">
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
                <span>Đăng ký Màn hình LED</span>
              </Link>
            </div>

            <nav className="ev-ws-ribbon-tabs" role="tablist" aria-label="Chức năng Màn hình LED">
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'specs'}
                className={`ev-ws-ribbon-tab ${activeTab === 'specs' ? 'is-active' : ''}`}
                onClick={() => selectWorkspaceTab('specs')}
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
                <span>Quy chuẩn &amp; Sơ đồ Kỹ thuật</span>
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
                <span>Lịch Phát LED Hiện hành ({upcomingSlots.length})</span>
              </button>
            </nav>
          </div>

          <div className="ev-body">
            {activeTab === 'specs' && (
              <div className="wp-tab-fade">
                <div className="led-specs-hero-grid">
                  {/* Cột trái: Sơ đồ 2 vùng + Ảnh thực tế */}
                  <section className="ev-section-card led-card-tight">
                    <h2 className="ev-section-title">
                      <span>Sơ đồ 2 Vùng Hiển thị</span>
                      <span
                        className="ev-badge"
                        style={{
                          background: '#eff6ff',
                          color: '#21409a',
                          borderColor: '#bfdbfe',
                        }}
                      >
                        3328 × 832 px
                      </span>
                    </h2>

                    <div className="led-blueprint-wrap">
                      <div className="led-screen-stack">
                        <div className="led-wing-alu" aria-label="Vách ngăn Alu cố định bên trái">
                          <span>Vách Alu</span>
                        </div>

                        <div className="led-screen-center">
                          <div className="led-screen-top">
                            <span className="led-screen-badge">MHL lớn (trên)</span>
                            <div className="led-screen-res">3328 × 768 px</div>
                            <div className="led-screen-note">
                              Đồ họa &amp; nội dung chính (Y: 0–768 px)
                            </div>
                          </div>

                          <div className="led-screen-bottom">
                            <span>MHL NHỎ: 3328 × 64 PX · CHỈ CHẠY 1 DÒNG</span>
                            <strong>Y: 769–832 px</strong>
                          </div>
                        </div>

                        <div
                          className="led-wing-alu is-right"
                          aria-label="Vách ngăn Alu cố định bên phải"
                        >
                          <span>Vách Alu</span>
                        </div>
                      </div>

                      <div className="led-venue-photo-card">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src="/images/led-nha-h-real.jpg?v=2"
                          alt="Sơ đồ chú thích thực tế Màn hình LED Nhà H: 2 vách ngăn Alu hai bên, MHL lớn 3328 × 768 px ở trên và dải MHL nhỏ 3328 × 64 px chỉ chạy 1 dòng ở mép dưới"
                          className="led-venue-photo"
                        />
                        <div className="led-venue-caption">
                          <strong>Thực tế tại sảnh Nhà H:</strong> Hai bên là vách ngăn Alu cố
                          định; cụm giữa là MHL lớn (3328 × 768 px) và dải MHL nhỏ ở mép dưới (3328
                          × 64 px · Chỉ chạy 1 dòng).
                        </div>
                      </div>
                    </div>
                  </section>

                  {/* Cột phải: Thông số Chuẩn + 3 Lưu ý thiết kế + Kiểm tra kích thước file */}
                  <div className="led-right-stack">
                    <section className="ev-section-card led-card-tight">
                      <h2 className="ev-section-title">
                        <span>Thông số Xuất file</span>
                        <span style={{ fontSize: 11.5, fontWeight: 600, color: '#64748b' }}>
                          Tỉ lệ 4:1 · No Audio
                        </span>
                      </h2>

                      <div className="led-spec-rows">
                        <div className="led-spec-row">
                          <span className="led-spec-key">Kích thước tổng</span>
                          <span className="led-spec-val">
                            {portalConfig.ledPortal.combinedSpecLabel || LED_NHA_H_SPECS.combinedNotationVideo}
                          </span>
                        </div>
                        <div className="led-spec-row">
                          <span className="led-spec-key">Định dạng Video</span>
                          <span className="led-spec-val">
                            {portalConfig.ledPortal.videoFormatHint || LED_NHA_H_SPECS.recommendedFormats.videoContainer}
                          </span>
                        </div>
                        <div className="led-spec-row">
                          <span className="led-spec-key">Định dạng Ảnh</span>
                          <span className="led-spec-val">
                            {portalConfig.ledPortal.imageFormatHint || LED_NHA_H_SPECS.recommendedFormats.imageFormat}
                          </span>
                        </div>
                        <div className="led-spec-row">
                          <span className="led-spec-key">Khung hình &amp; Màu</span>
                          <span className="led-spec-val">
                            {LED_NHA_H_SPECS.recommendedFormats.frameRate} ·{' '}
                            {LED_NHA_H_SPECS.recommendedFormats.colorSpace}
                          </span>
                        </div>
                        <div className="led-spec-row">
                          <span className="led-spec-key">Loop &amp; Âm thanh</span>
                          <span className="led-spec-val">
                            {LED_NHA_H_SPECS.recommendedFormats.loopDuration} ·{' '}
                            {LED_NHA_H_SPECS.recommendedFormats.audio}
                          </span>
                        </div>
                      </div>
                    </section>

                    <section className="ev-section-card led-card-tight">
                      <h2 className="ev-section-title">
                        <span>Lưu ý Thiết kế</span>
                        <span
                          className="ev-badge"
                          style={{
                            background: '#fffbeb',
                            color: '#92400e',
                            borderColor: '#fcd34d',
                          }}
                        >
                          Màn cong
                        </span>
                      </h2>

                      <ul className="ev-rule-list">
                        <li>
                          <strong>Đặt nội dung ở giữa:</strong> Chữ và logo chính kích thước lớn,
                          tương phản cao, tránh sát hai mép vì màn lắp uốn cong.
                        </li>
                        <li>
                          <strong>Tách riêng 2 vùng LED:</strong> MHL lớn (3328 × 768 px) chiếu đồ
                          họa chính; dải MHL nhỏ mép dưới (3328 × 64 px) chỉ chạy 1 dòng ngắn. Hai
                          cánh xanh bên ngoài là vách ngăn Alu cố định.
                        </li>
                        <li>
                          <strong>Nhận diện IUH 2025:</strong> Ưu tiên font SF Pro Display, giữ
                          đúng tỉ lệ logo, không đặt dấu gạch đứng (|) cạnh Logo IUH.
                        </li>
                      </ul>
                    </section>

                    <section className="ev-section-card led-card-tight">
                      <h2 className="ev-section-title">
                        <span>Kiểm tra nhanh kích thước file</span>
                      </h2>

                      <div className="led-checker-head">
                        <p className="led-checker-sub">
                          Kiểm tra trực tiếp trên máy (.png, .jpg, .mp4, .mov), không tải file lên
                          mạng.
                        </p>
                        <label className="ev-btn ev-btn-primary">
                          <input
                            type="file"
                            accept="image/*,video/mp4,video/quicktime,video/webm"
                            onChange={handleCheckFile}
                            style={{ display: 'none' }}
                          />
                          <span>Chọn file kiểm tra</span>
                        </label>
                      </div>

                      {fileCheck && (
                        <div className={`led-checker-result ${fileCheck.verdict}`}>
                          <strong>{fileCheck.fileName}</strong>
                          {fileCheck.width > 0 && (
                            <span>
                              {' '}
                              — Kích thước:{' '}
                              <strong>
                                {fileCheck.width} × {fileCheck.height} px
                              </strong>
                              {fileCheck.durationSec !== undefined
                                ? ` · Thời lượng: ${fileCheck.durationSec}s`
                                : ''}
                            </span>
                          )}
                          <div style={{ marginTop: 4 }}>{fileCheck.message}</div>
                        </div>
                      )}
                    </section>
                  </div>
                </div>

                {/* Hàng 2: Quy trình 3 bước gọn, dễ hiểu cho Khoa / Viện */}
                <section
                  className="ev-section-card led-card-tight"
                  aria-label="Quy trình đăng ký và phát Màn hình LED Nhà H"
                >
                  <h2 className="ev-section-title">
                    <span>Quy trình 3 Bước cho Khoa / Viện</span>
                  </h2>

                  <div className="ev-grid-3">
                    <div className="led-workflow-item">
                      <span className="led-step-badge">1. Thiết kế &amp; Kiểm tra</span>
                      <p>
                        Đơn vị tự thiết kế file ghép 3328 × 832 px theo sơ đồ trên và kiểm tra
                        kích thước trước khi nộp.
                      </p>
                    </div>
                    <div className="led-workflow-item">
                      <span className="led-step-badge">2. Gửi Đăng ký</span>
                      <p>
                        Chọn khung giờ trống trên Lịch Phát LED, bấm Đăng ký và dán link Google
                        Drive chứa file.
                      </p>
                    </div>
                    <div className="led-workflow-item">
                      <span className="led-step-badge is-icc">3. ICC duyệt &amp; Phát</span>
                      <p>
                        ICC kiểm tra kỹ thuật, phê duyệt lịch và trực tiếp trình chiếu tại sảnh
                        Nhà H.
                      </p>
                    </div>
                  </div>
                </section>
              </div>
            )}

            {activeTab === 'schedule' && (
              <div className="wp-tab-fade">
                <div className="ev-assist-line" style={{ marginBottom: 12 }}>
                  <div className="ev-assist-main-copy">
                    <span className="ev-assist-dot" aria-hidden="true" />
                    <span>
                      Danh sách các khung giờ <strong>Màn hình LED Nhà H</strong> đã đăng ký từ hôm
                      nay (tự động khóa trùng lịch theo khung giờ).
                    </span>
                  </div>
                  <div className="ev-assist-legend">
                    <span className="ev-assist-legend-item">
                      <span
                        className="ev-assist-legend-dot"
                        style={{ background: '#22c55e' }}
                        aria-hidden="true"
                      />
                      Đã duyệt
                    </span>
                    <span className="ev-assist-legend-item">
                      <span
                        className="ev-assist-legend-dot"
                        style={{ background: '#f59e0b' }}
                        aria-hidden="true"
                      />
                      Chờ tiếp nhận
                    </span>
                  </div>
                </div>

                {slotsLoading ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10, padding: 8 }}>
                    <div className="wp-skeleton" style={{ height: 38, width: '100%' }} />
                    <div className="wp-skeleton" style={{ height: 42, width: '100%' }} />
                    <div className="wp-skeleton" style={{ height: 42, width: '94%' }} />
                  </div>
                ) : upcomingSlots.length === 0 ? (
                  <div
                    className="ev-section-card led-card-tight"
                    style={{ textAlign: 'center', padding: '28px 18px' }}
                  >
                    <p style={{ fontSize: 13.5, color: '#475569', margin: '0 0 14px' }}>
                      Hiện chưa có lịch trình chiếu Màn hình LED khu vực Nhà H (Phòng Truyền
                      thống) nào được đặt từ hôm nay.
                    </p>
                    <Link href="/led-nha-h/dang-ky/" className="ev-btn ev-btn-primary">
                      Đăng ký khung giờ đầu tiên
                    </Link>
                  </div>
                ) : (
                  <div className="ev-mini-table-wrap">
                    <table className="ev-mini-table">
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
                        {upcomingSlots.map((slot) => {
                          const st = LED_STATUS_BADGE_STYLES[slot.status];
                          return (
                            <tr key={slot.id}>
                              <td
                                data-label="Ngày phát"
                                style={{
                                  whiteSpace: 'nowrap',
                                  fontWeight: 700,
                                  fontVariantNumeric: 'tabular-nums',
                                }}
                              >
                                {formatDisplayDate(slot.date)}
                              </td>
                              <td
                                data-label="Khung giờ"
                                style={{
                                  whiteSpace: 'nowrap',
                                  fontVariantNumeric: 'tabular-nums',
                                }}
                              >
                                {slot.timeStart} – {slot.timeEnd}
                              </td>
                              <td data-label="Khoa / Đơn vị">
                                <strong>{slot.unitName}</strong>
                                <div style={{ fontSize: 11.5, color: '#64748b' }}>
                                  {LED_UNIT_TYPE_LABELS[slot.unitType] || slot.unitType}
                                </div>
                              </td>
                              <td data-label="Nội dung / Chương trình">{slot.programTitle}</td>
                              <td data-label="Trạng thái">
                                <span
                                  className="ev-badge"
                                  style={{
                                    background: st.bg,
                                    color: st.text,
                                    borderColor: st.border,
                                  }}
                                >
                                  {LED_STATUS_LABELS[slot.status]}
                                </span>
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

export default function LedNhaHPage() {
  return (
    <Suspense
      fallback={
        <div className="ev-page">
          <div className="ev-container">
            <div className="ev-shell" style={{ padding: 20 }}>
              <p style={{ fontSize: 14, color: '#475569', margin: 0 }}>
                Đang tải thông tin Màn hình LED khu vực Nhà H (Phòng Truyền thống)...
              </p>
            </div>
          </div>
        </div>
      }
    >
      <LedPageContent />
    </Suspense>
  );
}
