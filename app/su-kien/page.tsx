'use client';

import './su-kien.css';
import Link from 'next/link';
import { Suspense, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import EventScheduleMatrix, { type MatrixPeriodMode } from '@/app/components/EventScheduleMatrix';
import {
  ICC_EVENT_DRIVE_FOLDER_URL,
  ICC_REGULATION_PDF_URL,
  STATUS_LABELS,
  STATUS_STYLES,
  addDaysIso,
  formatDisplayDate,
  getLocationName,
  getTodayIso,
} from '@/lib/event-booking-constants';
import {
  lookupSlotByRefCode,
  subscribePublicEventSlotsWithFallback,
} from '@/lib/event-booking-service';
import type { EventPublicSlotRecord, EventSpaceCategory } from '@/lib/event-booking-types';

type PublicTab = 'calendar' | 'lookup' | 'rules';
type ViewType = 'matrix' | 'list';

function PublicEventsContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialRef = searchParams.get('ref') || '';
  const todayIso = getTodayIso();

  const [activeTab, setActiveTab] = useState<PublicTab>(initialRef ? 'lookup' : 'calendar');
  const [spaceCategory, setSpaceCategory] = useState<EventSpaceCategory>('ban_booth');
  const [periodMode, setPeriodMode] = useState<MatrixPeriodMode>('week');
  const [anchorDate, setAnchorDate] = useState<string>(todayIso);
  const [onlyBookedDays, setOnlyBookedDays] = useState(false);
  const [viewType, setViewType] = useState<ViewType>('matrix');
  const [searchText, setSearchText] = useState('');

  const [slots, setSlots] = useState<EventPublicSlotRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [dataNotice, setDataNotice] = useState<string | null>(null);
  const [selectedSlot, setSelectedSlot] = useState<EventPublicSlotRecord | null>(null);

  // Lookup tab state
  const [refInput, setRefInput] = useState(initialRef);
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupResult, setLookupResult] = useState<EventPublicSlotRecord | null>(null);
  const [lookupError, setLookupError] = useState<string | null>(null);

  useEffect(() => {
    return subscribePublicEventSlotsWithFallback((items, notice) => {
      setSlots(items);
      setLoading(false);
      setDataNotice(notice);
    });
  }, []);

  const handleLookup = async (codeOverride?: string) => {
    const code = (codeOverride ?? refInput).trim().toUpperCase();
    if (!code) {
      setLookupError('Vui lòng nhập Mã hồ sơ (ví dụ: ICC-SK-261202-1234).');
      setLookupResult(null);
      return;
    }
    setLookupLoading(true);
    setLookupError(null);
    try {
      const found = await lookupSlotByRefCode(code);
      if (found) {
        setLookupResult(found);
      } else {
        const localMatch = slots.find((s) => s.refCode.toUpperCase() === code) || null;
        if (localMatch) {
          setLookupResult(localMatch);
        } else {
          setLookupResult(null);
          setLookupError(`Không tìm thấy hồ sơ mang mã "${code}". Vui lòng kiểm tra lại.`);
        }
      }
    } catch {
      const localMatch = slots.find((s) => s.refCode.toUpperCase() === code) || null;
      if (localMatch) {
        setLookupResult(localMatch);
      } else {
        setLookupError('Không thể tra cứu trực tuyến lúc này. Vui lòng thử lại sau.');
      }
    } finally {
      setLookupLoading(false);
    }
  };

  useEffect(() => {
    if (!initialRef) return;
    const t = setTimeout(() => {
      handleLookup(initialRef);
    }, 0);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialRef]);

  const upcomingList = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    const minDate = addDaysIso(todayIso, -7);
    return slots
      .filter((rec) => {
        if (rec.status === 'rejected' || rec.status === 'cancelled') return false;
        if (rec.spaceCategory !== spaceCategory && viewType === 'list') {
          // Cho phép lọc gọn theo nhóm đang chọn hoặc tất cả khi tìm kiếm
          if (!q) return false;
        }
        const lastDate =
          rec.timeSlots?.length > 0
            ? [...rec.timeSlots].map((s) => s.date).sort().slice(-1)[0]
            : rec.date;
        if (lastDate < minDate) return false;
        if (!q) return true;
        return (
          rec.companyName.toLowerCase().includes(q) ||
          rec.eventTitle.toLowerCase().includes(q) ||
          rec.refCode.toLowerCase().includes(q) ||
          rec.locationIds.some((id) => getLocationName(id).toLowerCase().includes(q))
        );
      })
      .sort((a, b) => a.date.localeCompare(b.date));
  }, [slots, spaceCategory, viewType, searchText, todayIso]);

  return (
    <div className="ev-page">
      <header className="ev-topbar">
        <div className="ev-topbar-inner">
          <div className="ev-brand">
            <div className="ev-brand-badge" aria-hidden="true">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <rect x="3" y="4" width="18" height="18" rx="2" />
                <line x1="16" y1="2" x2="16" y2="6" />
                <line x1="8" y1="2" x2="8" y2="6" />
                <line x1="3" y1="10" x2="21" y2="10" />
              </svg>
            </div>
            <div>
              <p className="ev-brand-title">CỔNG LỊCH &amp; ĐĂNG KÝ SỰ KIỆN DOANH NGHIỆP — IUH</p>
              <p className="ev-brand-sub">Trung tâm Thông tin - Truyền thông (ICC) | Quy chế 919/QĐ-ĐHCN</p>
            </div>
          </div>

          <div className="ev-topbar-actions">
            <a
              href={ICC_EVENT_DRIVE_FOLDER_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="ev-top-link"
            >
              Kho Hồ sơ mẫu (Drive)
            </a>
            <Link href="/" className="ev-top-link">
              Về ICC WorkFlow
            </Link>
            <Link href="/su-kien/dang-ky/" className="ev-top-cta">
              Đăng ký đặt mặt bằng
            </Link>
          </div>
        </div>
      </header>

      <main className="ev-container">
        <div className="ev-shell">
          <div className="ev-shell-header">
            <div>
              <h1 className="ev-page-title">Theo dõi Lịch Mặt bằng Bàn / Booth &amp; Backdrop</h1>
              <p className="ev-page-sub">
                Tra cứu trực tuyến tình trạng trống theo từng cột địa điểm tại Trường ĐH Công nghiệp TP.HCM trước khi nộp hồ sơ.
              </p>
            </div>
            <Link href="/su-kien/dang-ky/" className="ev-btn ev-btn-primary">
              Tạo phiếu đăng ký mới
            </Link>
          </div>

          <div className="ev-tabs" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'calendar'}
              className={`ev-tab ${activeTab === 'calendar' ? 'active' : ''}`}
              onClick={() => setActiveTab('calendar')}
            >
              Bảng lịch theo Cột Địa điểm
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'lookup'}
              className={`ev-tab ${activeTab === 'lookup' ? 'active' : ''}`}
              onClick={() => setActiveTab('lookup')}
            >
              Tra cứu tiến độ hồ sơ
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'rules'}
              className={`ev-tab ${activeTab === 'rules' ? 'active' : ''}`}
              onClick={() => setActiveTab('rules')}
            >
              Quy chế QĐ 919 &amp; Hồ sơ mẫu (Drive)
            </button>
          </div>

          <div className="ev-body">
            {dataNotice && <div className="ev-alert ev-alert-info">{dataNotice}</div>}

            {activeTab === 'calendar' && (
              <>
                <div className="ev-toolbar">
                  <input
                    type="search"
                    className="ev-input ev-search-input"
                    placeholder="Tìm doanh nghiệp, vị trí, mã..."
                    value={searchText}
                    onChange={(e) => setSearchText(e.target.value)}
                  />

                  <div className="ev-seg" aria-label="Kiểu hiển thị">
                    <button
                      type="button"
                      className={`ev-seg-btn ${viewType === 'matrix' ? 'active' : ''}`}
                      onClick={() => setViewType('matrix')}
                    >
                      Bảng Ngày x Cột Địa điểm
                    </button>
                    <button
                      type="button"
                      className={`ev-seg-btn ${viewType === 'list' ? 'active' : ''}`}
                      onClick={() => setViewType('list')}
                    >
                      Danh sách sự kiện ({upcomingList.length})
                    </button>
                  </div>
                </div>

                {loading ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10, padding: 8 }}>
                    <div className="wp-skeleton" style={{ height: 38, width: '100%' }} />
                    <div className="wp-skeleton" style={{ height: 42, width: '100%' }} />
                    <div className="wp-skeleton" style={{ height: 42, width: '94%' }} />
                    <div className="wp-skeleton" style={{ height: 42, width: '100%' }} />
                  </div>
                ) : viewType === 'matrix' ? (
                  <div className="wp-tab-fade">
                  <EventScheduleMatrix
                    records={slots}
                    spaceCategory={spaceCategory}
                    onSpaceCategoryChange={setSpaceCategory}
                    periodMode={periodMode}
                    onPeriodModeChange={setPeriodMode}
                    anchorDate={anchorDate}
                    onAnchorDateChange={setAnchorDate}
                    onlyBookedDays={onlyBookedDays}
                    onOnlyBookedDaysChange={setOnlyBookedDays}
                    searchQuery={searchText}
                    onSelectRecord={(rec) => setSelectedSlot(rec)}
                    onSelectEmptyCell={(iso, locId) =>
                      router.push(`/su-kien/dang-ky/?date=${iso}&loc=${encodeURIComponent(locId)}`)
                    }
                  />
                  </div>
                ) : upcomingList.length === 0 ? (
                  <div className="ev-alert ev-alert-info">
                    Không có sự kiện nào phù hợp điều kiện lọc hiện tại.
                  </div>
                ) : (
                  <div className="ev-list-grid">
                    {upcomingList.map((rec) => {
                      const st = STATUS_STYLES[rec.status];
                      return (
                        <div key={rec.id} className="ev-card">
                          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'center' }}>
                            <span
                              className="ev-badge"
                              style={{ background: st.bg, color: st.text, borderColor: st.border }}
                            >
                              {STATUS_LABELS[rec.status]}
                            </span>
                            <span style={{ fontSize: 11, color: '#64748b', fontWeight: 600 }}>
                              {rec.refCode}
                            </span>
                          </div>
                          <h3 className="ev-card-title">{rec.eventTitle || rec.companyName}</h3>
                          <div className="ev-card-meta">
                            <div>
                              <strong>Đơn vị:</strong> {rec.companyName}
                            </div>
                            <div>
                              <strong>Vị trí:</strong>{' '}
                              {rec.locationIds.map(getLocationName).join(', ')}
                            </div>
                            <div>
                              <strong>Thời gian:</strong> {formatDisplayDate(rec.date)} ({rec.timeStart}–
                              {rec.timeEnd})
                              {rec.timeSlots && rec.timeSlots.length > 1
                                ? ` + ${rec.timeSlots.length - 1} ngày khác`
                                : ''}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </>
            )}

            {activeTab === 'lookup' && (
              <div style={{ maxWidth: 680 }}>
                <div className="ev-section-card">
                  <h2 className="ev-section-title">Tra cứu tiến độ xử lý hồ sơ sự kiện</h2>
                  <p style={{ fontSize: 13, color: '#475569', marginTop: 0 }}>
                    Nhập Mã hồ sơ được cấp sau khi đăng ký (ví dụ: <code>ICC-SK-261202-1234</code>) để theo dõi tình trạng thẩm định và trình Ban Giám hiệu.
                  </p>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <input
                      type="text"
                      className="ev-input"
                      style={{ flex: 1, minWidth: 220 }}
                      placeholder="Nhập mã hồ sơ ICC-SK-..."
                      value={refInput}
                      onChange={(e) => setRefInput(e.target.value.toUpperCase())}
                      onKeyDown={(e) => e.key === 'Enter' && handleLookup()}
                    />
                    <button
                      type="button"
                      className="ev-btn ev-btn-primary"
                      disabled={lookupLoading}
                      onClick={() => handleLookup()}
                    >
                      {lookupLoading ? 'Đang tra cứu...' : 'Tra cứu hồ sơ'}
                    </button>
                  </div>

                  {lookupError && (
                    <div className="ev-alert ev-alert-danger" style={{ marginTop: 12, marginBottom: 0 }}>
                      {lookupError}
                    </div>
                  )}

                  {lookupResult && (
                    <div
                      className="ev-section-card"
                      style={{ marginTop: 14, marginBottom: 0, background: '#f8fafc' }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
                        <strong>Mã hồ sơ: {lookupResult.refCode}</strong>
                        <span
                          className="ev-badge"
                          style={{
                            background: STATUS_STYLES[lookupResult.status].bg,
                            color: STATUS_STYLES[lookupResult.status].text,
                            borderColor: STATUS_STYLES[lookupResult.status].border,
                          }}
                        >
                          {STATUS_LABELS[lookupResult.status]}
                        </span>
                      </div>
                      <div className="ev-card-meta">
                        <div><strong>Đơn vị đăng ký:</strong> {lookupResult.companyName}</div>
                        <div><strong>Tên sự kiện:</strong> {lookupResult.eventTitle}</div>
                        <div>
                          <strong>Vị trí:</strong> {lookupResult.locationIds.map(getLocationName).join(', ')}
                        </div>
                        <div>
                          <strong>Lịch thực hiện:</strong>{' '}
                          {(lookupResult.timeSlots || []).map((s) => `${formatDisplayDate(s.date)} (${s.prepStart}–${s.teardownEnd})`).join('; ')}
                        </div>
                        {lookupResult.needsThreePartySign && (
                          <div style={{ marginTop: 6, color: '#92400e' }}>
                            Lưu ý hồ sơ: Có hạng mục thi công/điện — áp dụng Biên bản phối hợp 3 bên (TT TT-TT, Phòng Dịch vụ, Phòng QL KTX).
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {activeTab === 'rules' && (
              <div className="ev-grid-2">
                <div className="ev-section-card">
                  <h2 className="ev-section-title">Quy chế 919/QĐ-ĐHCN &amp; Kho Hồ sơ Drive</h2>
                  <ul className="ev-rule-list">
                    <li>
                      <strong>Thời hạn nộp hồ sơ sân trường (Điều 5):</strong> Tối thiểu{' '}
                      <strong>10 ngày làm việc</strong> trước ngày dự kiến tổ chức, gửi về Trung tâm Thông tin - Truyền thông (ICC).
                    </li>
                    <li>
                      <strong>Quy trình thẩm định &amp; trình BGH:</strong> Quảng bá sản phẩm/dịch vụ doanh nghiệp tham mưu BGH trong 03 ngày làm việc; sự kiện phức hợp lấy ý kiến các đơn vị liên quan (Dịch vụ, Quản trị, QL KTX, PCCC, ATVSLĐ, ATVSTP) trong 03–05 ngày làm việc trước khi trình BGH.
                    </li>
                    <li>
                      <strong>Nguyên tắc ưu tiên &amp; chống trùng lịch:</strong> Hệ thống khóa cứng các ô đã giữ chỗ để tránh trùng lặp.
                    </li>
                    <li>
                      <strong>Trách nhiệm an toàn &amp; hoàn trả:</strong> Không bán vé trái phép, không ủy quyền bên thứ ba, bồi thường nếu hư hỏng cơ sở vật chất và hoàn trả nguyên trạng mặt bằng.
                    </li>
                  </ul>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 12 }}>
                    <a
                      href={ICC_EVENT_DRIVE_FOLDER_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="ev-btn ev-btn-primary"
                    >
                      Mở Kho Hồ sơ &amp; Biểu mẫu (Google Drive)
                    </a>
                    <a
                      href={ICC_REGULATION_PDF_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="ev-btn"
                    >
                      Tải toàn văn QĐ 919 (PDF)
                    </a>
                  </div>
                </div>

                <div className="ev-section-card">
                  <h2 className="ev-section-title">Danh mục 22 vị trí &amp; quy cách chuẩn</h2>
                  <div style={{ fontSize: 12.5, color: '#334155', lineHeight: 1.55 }}>
                    <p style={{ marginTop: 0 }}>
                      <strong>1. Khu vực Đặt Bàn / Booth (12 vị trí):</strong>
                    </p>
                    <ul className="ev-rule-list" style={{ marginBottom: 10 }}>
                      <li>Nhà H (Phía nhà A, Phía nhà B): tối đa 02 bàn (1,2 x 2m).</li>
                      <li>Nhà D (Phía nhà X, Phía nhà VHSV): tối đa 02 bàn (1,2 x 2m).</li>
                      <li>Nhà F (Phía nhà VHSV, Phía nhà C): tối đa 02 bàn (1,2 x 2m).</li>
                      <li>Nhà VHSV (Phía nhà D, Phía nhà F): tối đa 02 bàn (1,2 x 2m) hoặc 01 booth.</li>
                      <li>Khu vực Sự kiện A7, E4, Khu vực NVD và Trước/Sau Nhà E (Booth 3x3m cạnh đầu thang cuốn).</li>
                    </ul>
                    <p style={{ marginBottom: 4 }}>
                      <strong>2. Khu vực Đặt Backdrop (10 vị trí):</strong>
                    </p>
                    <ul className="ev-rule-list">
                      <li>Nhà H: Sảnh chính, Tường Alu (Hướng nhà B).</li>
                      <li>Nhà E: Xéo (Hướng nhà B), Giữa, Xéo (Hướng nhà F).</li>
                      <li>Nhà D: Tường Alu (Hướng nhà E), Cầu thang (Hướng Nhà VHSV).</li>
                      <li>Nhà xe Trung tâm (Phía nhà F, Phía nhà H) &amp; Nhà B (Vách Phòng NC3).</li>
                    </ul>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </main>

      {selectedSlot && (
        <div
          className="ev-modal-backdrop"
          onClick={(e) => e.target === e.currentTarget && setSelectedSlot(null)}
        >
          <div className="ev-modal">
            <div className="ev-modal-head">
              <h3 className="ev-modal-title">Chi tiết lịch giữ chỗ mặt bằng</h3>
              <button type="button" className="ev-btn" onClick={() => setSelectedSlot(null)}>
                Đóng
              </button>
            </div>
            <div className="ev-modal-body">
              <p><strong>Mã lịch:</strong> {selectedSlot.refCode}</p>
              <p><strong>Đơn vị:</strong> {selectedSlot.companyName}</p>
              <p><strong>Sự kiện:</strong> {selectedSlot.eventTitle}</p>
              <p><strong>Vị trí:</strong> {selectedSlot.locationIds.map(getLocationName).join(', ')}</p>
              <p>
                <strong>Thời gian:</strong>{' '}
                {(selectedSlot.timeSlots || []).map((s) => `${formatDisplayDate(s.date)} (${s.prepStart}–${s.teardownEnd})`).join('; ')}
              </p>
              <p><strong>Trạng thái:</strong> {STATUS_LABELS[selectedSlot.status]}</p>
            </div>
            <div className="ev-modal-foot">
              <button type="button" className="ev-btn ev-btn-primary" onClick={() => setSelectedSlot(null)}>
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function PublicEventsPage() {
  return (
    <Suspense
      fallback={
        <div className="ev-page">
          <div className="ev-container">
            <div className="ev-alert ev-alert-info">Đang tải Cổng sự kiện doanh nghiệp IUH...</div>
          </div>
        </div>
      }
    >
      <PublicEventsContent />
    </Suspense>
  );
}
