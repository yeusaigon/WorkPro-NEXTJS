'use client';

import './su-kien.css';
import Link from 'next/link';
import { Suspense, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  EVENT_LOCATIONS,
  STATUS_LABELS,
  STATUS_STYLES,
  addDaysIso,
  formatDisplayDate,
  formatWeekdayVi,
  getLocationName,
  getMondayIso,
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
  const searchParams = useSearchParams();
  const initialRef = searchParams.get('ref') || '';

  const [activeTab, setActiveTab] = useState<PublicTab>(initialRef ? 'lookup' : 'calendar');
  const [spaceFilter, setSpaceFilter] = useState<'all' | EventSpaceCategory>('all');
  const [viewType, setViewType] = useState<ViewType>('matrix');
  const [searchText, setSearchText] = useState('');
  const [weekMonday, setWeekMonday] = useState<string>(() => getMondayIso(getTodayIso()));

  const [slots, setSlots] = useState<EventPublicSlotRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [dataNotice, setDataNotice] = useState<string | null>(null);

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

  const todayIso = getTodayIso();

  const weekDays = useMemo(
    () => Array.from({ length: 7 }, (_, i) => addDaysIso(weekMonday, i)),
    [weekMonday]
  );

  const visibleLocations = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return EVENT_LOCATIONS.filter((loc) => {
      if (spaceFilter !== 'all' && loc.spaceCategory !== spaceFilter) return false;
      if (!q) return true;
      return (
        loc.name.toLowerCase().includes(q) ||
        loc.cluster.toLowerCase().includes(q) ||
        slots.some(
          (s) =>
            s.locationIds.includes(loc.id) &&
            (s.companyName.toLowerCase().includes(q) || s.eventTitle.toLowerCase().includes(q))
        )
      );
    });
  }, [spaceFilter, searchText, slots]);

  // Lập chỉ mục slot theo (locationId + date) cho ma trận tuần
  const slotMatrixMap = useMemo(() => {
    const map = new Map<string, EventPublicSlotRecord[]>();
    const weekSet = new Set(weekDays);
    for (const rec of slots) {
      if (rec.status === 'rejected' || rec.status === 'cancelled') continue;
      const sessions =
        rec.timeSlots && rec.timeSlots.length > 0
          ? rec.timeSlots
          : [
              {
                date: rec.date,
                prepStart: rec.prepStart,
                timeStart: rec.timeStart,
                timeEnd: rec.timeEnd,
                teardownEnd: rec.teardownEnd,
              },
            ];
      for (const s of sessions) {
        if (!weekSet.has(s.date)) continue;
        if (rec.isHolidayBlock) {
          for (const loc of EVENT_LOCATIONS) {
            const key = `${loc.id}__${s.date}`;
            const arr = map.get(key) || [];
            if (!arr.some((x) => x.id === rec.id)) arr.push(rec);
            map.set(key, arr);
          }
          continue;
        }
        for (const locId of rec.locationIds) {
          const key = `${locId}__${s.date}`;
          const arr = map.get(key) || [];
          if (!arr.some((x) => x.id === rec.id)) arr.push(rec);
          map.set(key, arr);
        }
      }
    }
    return map;
  }, [slots, weekDays]);

  const upcomingList = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    const minDate = addDaysIso(todayIso, -7);
    return slots
      .filter((rec) => {
        if (rec.status === 'rejected' || rec.status === 'cancelled') return false;
        if (spaceFilter !== 'all' && rec.spaceCategory !== spaceFilter) return false;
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
  }, [slots, spaceFilter, searchText, todayIso]);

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
                Tra cứu trực tuyến tình trạng trống tại 22 vị trí khuôn viên Trường ĐH Công nghiệp TP.HCM trước khi gửi hồ sơ đăng ký.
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
              Bảng lịch mặt bằng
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
              Quy chế QĐ 919 &amp; Quy định vị trí
            </button>
          </div>

          <div className="ev-body">
            {dataNotice && <div className="ev-alert ev-alert-info">{dataNotice}</div>}

            {activeTab === 'calendar' && (
              <>
                <div className="ev-toolbar">
                  <div className="ev-filter-group">
                    <div className="ev-seg" aria-label="Nhóm mặt bằng">
                      <button
                        type="button"
                        className={`ev-seg-btn ${spaceFilter === 'all' ? 'active' : ''}`}
                        onClick={() => setSpaceFilter('all')}
                      >
                        Tất cả (22 vị trí)
                      </button>
                      <button
                        type="button"
                        className={`ev-seg-btn ${spaceFilter === 'ban_booth' ? 'active' : ''}`}
                        onClick={() => setSpaceFilter('ban_booth')}
                      >
                        Bàn / Booth (12)
                      </button>
                      <button
                        type="button"
                        className={`ev-seg-btn ${spaceFilter === 'backdrop' ? 'active' : ''}`}
                        onClick={() => setSpaceFilter('backdrop')}
                      >
                        Backdrop (10)
                      </button>
                    </div>

                    <div className="ev-seg" aria-label="Kiểu hiển thị">
                      <button
                        type="button"
                        className={`ev-seg-btn ${viewType === 'matrix' ? 'active' : ''}`}
                        onClick={() => setViewType('matrix')}
                      >
                        Ma trận tuần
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

                  <div className="ev-filter-group">
                    <input
                      type="search"
                      className="ev-input ev-search-input"
                      placeholder="Tìm doanh nghiệp, vị trí, mã..."
                      value={searchText}
                      onChange={(e) => setSearchText(e.target.value)}
                    />
                    {viewType === 'matrix' && (
                      <div className="ev-seg">
                        <button
                          type="button"
                          className={`ev-seg-btn ${weekMonday < getMondayIso(todayIso) ? 'active' : ''}`}
                          onClick={() => setWeekMonday(addDaysIso(weekMonday, -7))}
                        >
                          Tuần trước
                        </button>
                        <button
                          type="button"
                          className={`ev-seg-btn ${weekMonday === getMondayIso(todayIso) ? 'active' : ''}`}
                          onClick={() => setWeekMonday(getMondayIso(todayIso))}
                        >
                          Tuần này
                        </button>
                        <button
                          type="button"
                          className={`ev-seg-btn ${weekMonday > getMondayIso(todayIso) ? 'active' : ''}`}
                          onClick={() => setWeekMonday(addDaysIso(weekMonday, 7))}
                        >
                          Tuần sau
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {loading ? (
                  <div className="ev-alert ev-alert-info">Đang tải dữ liệu lịch mặt bằng...</div>
                ) : viewType === 'matrix' ? (
                  <div className="ev-matrix-wrap">
                    <table className="ev-matrix">
                      <thead>
                        <tr>
                          <th className="ev-loc-col">Vị trí / Sảnh mặt bằng</th>
                          {weekDays.map((iso) => (
                            <th key={iso} className={iso === todayIso ? 'is-today' : ''}>
                              <div>{formatWeekdayVi(iso)}</div>
                              <div style={{ fontSize: 11.5, fontWeight: 600 }}>
                                {formatDisplayDate(iso)}
                              </div>
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {visibleLocations.map((loc) => (
                          <tr key={loc.id}>
                            <td className="ev-loc-col">
                              <span>{loc.name}</span>
                              <span className="ev-loc-sub">{loc.capacityRule}</span>
                            </td>
                            {weekDays.map((iso) => {
                              const cellItems = slotMatrixMap.get(`${loc.id}__${iso}`) || [];
                              return (
                                <td key={iso}>
                                  <div className="ev-cell-slot">
                                    {cellItems.length > 0 ? (
                                      cellItems.map((rec) => {
                                        const cls = rec.isHolidayBlock
                                          ? 'is-holiday'
                                          : rec.status === 'approved' || rec.status === 'completed'
                                          ? 'is-approved'
                                          : 'is-pending';
                                        return (
                                          <div key={rec.id} className={`ev-slot-booked ${cls}`}>
                                            <div style={{ fontWeight: 700 }}>{rec.companyName}</div>
                                            <div style={{ fontSize: 11, opacity: 0.9 }}>
                                              {rec.isHolidayBlock
                                                ? 'Ngày nghỉ lễ'
                                                : `${rec.timeStart}–${rec.timeEnd} | ${STATUS_LABELS[rec.status]}`}
                                            </div>
                                          </div>
                                        );
                                      })
                                    ) : iso >= todayIso ? (
                                      <Link
                                        href={`/su-kien/dang-ky/?date=${iso}&loc=${encodeURIComponent(loc.id)}`}
                                        className="ev-slot-empty-btn"
                                      >
                                        + Đặt trống
                                      </Link>
                                    ) : (
                                      <span style={{ color: '#cbd5e1', fontSize: 11 }}>Trống</span>
                                    )}
                                  </div>
                                </td>
                              );
                            })}
                          </tr>
                        ))}
                      </tbody>
                    </table>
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
                  <h2 className="ev-section-title">Tóm tắt Quy chế 919/QĐ-ĐHCN (27/03/2025)</h2>
                  <ul className="ev-rule-list">
                    <li>
                      <strong>Thời hạn nộp hồ sơ sân trường (Điều 5):</strong> Tối thiểu{' '}
                      <strong>10 ngày làm việc</strong> trước ngày dự kiến tổ chức, gửi về Trung tâm Thông tin - Truyền thông (ICC).
                    </li>
                    <li>
                      <strong>Quy trình thẩm định &amp; trình BGH:</strong> Quảng bá sản phẩm/dịch vụ doanh nghiệp tham mưu BGH trong 03 ngày làm việc; sự kiện phức hợp lấy ý kiến các đơn vị liên quan (Dịch vụ, Quản trị, QL KTX, PCCC, ATVSLĐ, ATVSTP) trong 03–05 ngày làm việc trước khi trình BGH.
                    </li>
                    <li>
                      <strong>Nguyên tắc ưu tiên &amp; chống trùng lịch:</strong> Ưu tiên sự kiện cấp trường, chương trình ý nghĩa, đơn vị đăng ký trước. Hệ thống khóa cứng các ô đã giữ chỗ để tránh trùng lặp.
                    </li>
                    <li>
                      <strong>Trách nhiệm an toàn &amp; hoàn trả:</strong> Không bán vé trái phép, không ủy quyền bên thứ ba, bồi thường nếu hư hỏng cơ sở vật chất và hoàn trả nguyên trạng mặt bằng.
                    </li>
                  </ul>
                  <div style={{ marginTop: 12 }}>
                    <a
                      href="https://media.iuh.edu.vn/Media/1_eOffice_IUH/EOffice/ThongBao/202503/Documents/qd-919-2025-20250327042405-e.pdf"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="ev-btn"
                    >
                      Xem toàn văn QĐ 919/QĐ-ĐHCN (PDF)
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
