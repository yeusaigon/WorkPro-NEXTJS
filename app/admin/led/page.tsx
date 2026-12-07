'use client';

import '../business/business.css';
import Link from 'next/link';
import { FormEvent, Suspense, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  LED_NHA_H_SPECS,
  LED_STATUS_LABELS,
  LED_UNIT_TYPE_LABELS,
  doLedTimesOverlap,
  type LedBookingStatus,
  type LedUnitType,
} from '@/lib/led-booking-constants';
import {
  createLedBooking,
  deleteLedBooking,
  subscribeLedBookingsAdmin,
  updateLedBookingStatus,
  type LedBookingRecord,
} from '@/lib/led-booking-service';
import {
  STATUS_STYLES,
  formatDisplayDate,
  formatWeekdayVi,
  getTodayIso,
  sanitizePublicHttpUrl,
} from '@/lib/event-booking-constants';
import IuhUnitSelect from '@/app/components/IuhUnitSelect';
import { mapUnitCategoryToLedType } from '@/lib/iuh-units-service';

type LedAdminTab = 'queue' | 'schedule';
type QueueFilterKey = 'action_upcoming' | 'pending' | 'rejected' | 'today' | 'all';

const NEW_SUBMISSION_ATTENTION_MS = 30 * 60 * 1000;

function isFreshNewLedSubmission(rec: LedBookingRecord, nowMs: number): boolean {
  if (nowMs <= 0 || rec.status !== 'pending' || rec.source === 'admin') return false;
  const createdMs = rec.createdAt ? Date.parse(rec.createdAt) : NaN;
  if (!Number.isFinite(createdMs)) return false;
  const diffMs = nowMs - createdMs;
  return diffMs >= 0 && diffMs < NEW_SUBMISSION_ATTENTION_MS;
}

function getDateDayType(iso: string): 'sun' | 'sat' | 'weekday' {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return 'weekday';
  const [y, m, d] = iso.split('-').map(Number);
  const day = new Date(y, m - 1, d).getDay();
  if (day === 0) return 'sun';
  if (day === 6) return 'sat';
  return 'weekday';
}

function shiftIsoDate(iso: string, deltaDays: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) return getTodayIso();
  const dt = new Date(y, m - 1, d + deltaDays);
  const yy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const dd = String(dt.getDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

function findOverlappingBookings(
  all: LedBookingRecord[],
  date: string,
  timeStart: string,
  timeEnd: string,
  ignoreId?: string,
): LedBookingRecord[] {
  if (!date || !timeStart || !timeEnd) return [];
  return all.filter((other) => {
    if (ignoreId && other.id === ignoreId) return false;
    if (other.date !== date) return false;
    if (other.status === 'rejected' || other.status === 'cancelled') return false;
    return doLedTimesOverlap(timeStart, timeEnd, other.timeStart, other.timeEnd);
  });
}

function resolveLedTab(raw: string | null): LedAdminTab {
  return raw === 'schedule' ? 'schedule' : 'queue';
}

function AdminLedContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const todayIso = getTodayIso();

  const [bookings, setBookings] = useState<LedBookingRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [firestoreError, setFirestoreError] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(0);

  const activeTab = resolveLedTab(searchParams.get('tab'));
  const [queueFilter, setQueueFilter] = useState<QueueFilterKey>('action_upcoming');
  const [unitTypeFilter, setUnitTypeFilter] = useState<'all' | LedUnitType>('all');
  const [searchText, setSearchText] = useState('');
  const [selectedScheduleDate, setSelectedScheduleDate] = useState(todayIso);

  const navigateTabUrl = (tab: LedAdminTab) => {
    router.replace(tab === 'schedule' ? '/admin/led/?tab=schedule' : '/admin/led/', {
      scroll: false,
    });
  };

  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [selected, setSelected] = useState<LedBookingRecord | null>(null);
  const [adminNoteInput, setAdminNoteInput] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);

  // Quick manual slot create modal
  const [createOpen, setCreateOpen] = useState(false);
  const [newUnitName, setNewUnitName] = useState('');
  const [newUnitType, setNewUnitType] = useState<LedUnitType>('khoa_vien');
  const [newProgramTitle, setNewProgramTitle] = useState('');
  const [newDate, setNewDate] = useState(todayIso);
  const [newRequester, setNewRequester] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newDriveUrl, setNewDriveUrl] = useState('');

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3400);
  };

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const unsub = subscribeLedBookingsAdmin(
      (items) => {
        setBookings(items);
        setNowMs(Date.now());
        setFirestoreError(null);
        setLoading(false);
      },
      (err) => {
        setFirestoreError(err.message);
        setLoading(false);
      },
    );
    return () => unsub();
  }, []);

  const counts = useMemo(() => {
    let pending = 0;
    let approved = 0;
    let rejected = 0;
    let cancelled = 0;
    let actionUpcoming = 0;
    let todayActive = 0;
    let todayApproved = 0;

    for (const b of bookings) {
      if (b.status === 'pending') pending += 1;
      else if (b.status === 'approved') approved += 1;
      else if (b.status === 'rejected') rejected += 1;
      else cancelled += 1;

      if (b.status === 'pending' || (b.status === 'approved' && b.date >= todayIso)) {
        actionUpcoming += 1;
      }
      if (b.date === todayIso && b.status !== 'rejected' && b.status !== 'cancelled') {
        todayActive += 1;
        if (b.status === 'approved') todayApproved += 1;
      }
    }

    return {
      total: bookings.length,
      pending,
      approved,
      rejected,
      cancelled,
      actionUpcoming,
      todayActive,
      todayApproved,
    };
  }, [bookings, todayIso]);

  const conflictIdSet = useMemo(() => {
    const active = bookings.filter((b) => b.status !== 'rejected' && b.status !== 'cancelled');
    const flagged = new Set<string>();
    for (let i = 0; i < active.length; i += 1) {
      for (let j = i + 1; j < active.length; j += 1) {
        const a = active[i];
        const b = active[j];
        if (a.date === b.date && doLedTimesOverlap(a.timeStart, a.timeEnd, b.timeStart, b.timeEnd)) {
          flagged.add(a.id);
          flagged.add(b.id);
        }
      }
    }
    return flagged;
  }, [bookings]);

  const filteredQueue = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    const list = bookings.filter((b) => {
      if (queueFilter === 'action_upcoming') {
        if (b.status !== 'pending' && !(b.status === 'approved' && b.date >= todayIso)) {
          return false;
        }
      } else if (queueFilter === 'pending') {
        if (b.status !== 'pending') return false;
      } else if (queueFilter === 'rejected') {
        if (b.status !== 'rejected') return false;
      } else if (queueFilter === 'today') {
        if (b.date !== todayIso || b.status === 'rejected' || b.status === 'cancelled') {
          return false;
        }
      }

      if (unitTypeFilter !== 'all' && b.unitType !== unitTypeFilter) return false;

      if (!q) return true;
      return (
        b.unitName.toLowerCase().includes(q) ||
        b.programTitle.toLowerCase().includes(q) ||
        b.refCode.toLowerCase().includes(q) ||
        b.requesterName.toLowerCase().includes(q) ||
        b.requesterPhone.toLowerCase().includes(q)
      );
    });

    // Prioritize pending newest first, then upcoming broadcast date ascending
    return [...list].sort((a, b) => {
      if (queueFilter === 'action_upcoming') {
        if (a.status === 'pending' && b.status !== 'pending') return -1;
        if (a.status !== 'pending' && b.status === 'pending') return 1;
        if (a.status === 'pending' && b.status === 'pending') {
          return (b.createdAt || '').localeCompare(a.createdAt || '');
        }
        return a.date.localeCompare(b.date) || a.timeStart.localeCompare(b.timeStart);
      }
      return b.date.localeCompare(a.date) || a.timeStart.localeCompare(b.timeStart);
    });
  }, [bookings, queueFilter, unitTypeFilter, searchText, todayIso]);

  const scheduleForDay = useMemo(() => {
    return bookings
      .filter((b) => b.date === selectedScheduleDate)
      .sort((a, b) => a.timeStart.localeCompare(b.timeStart));
  }, [bookings, selectedScheduleDate]);

  const selectedConflicts = useMemo(() => {
    if (!selected) return [];
    return findOverlappingBookings(
      bookings,
      selected.date,
      selected.timeStart,
      selected.timeEnd,
      selected.id,
    );
  }, [bookings, selected]);

  const selectedApprovedConflicts = useMemo(
    () => selectedConflicts.filter((c) => c.status === 'approved'),
    [selectedConflicts]
  );

  const createConflicts = useMemo(() => {
    if (!createOpen) return [];
    return findOverlappingBookings(bookings, newDate, '07:00', '17:30');
  }, [bookings, createOpen, newDate]);

  const openReviewModal = (rec: LedBookingRecord) => {
    setSelected(rec);
    setAdminNoteInput(rec.adminNote || '');
    setConfirmDelete(false);
  };

  const openCreateModal = (presetDate = todayIso) => {
    setNewDate(presetDate);
    setCreateOpen(true);
  };

  const handleStatusChange = async (id: string, nextStatus: LedBookingStatus) => {
    if (nextStatus === 'rejected' && !adminNoteInput.trim()) {
      showToast('Vui lòng nhập lý do/hướng dẫn chỉnh file ở ô phản hồi trước khi trả hồ sơ.');
      return;
    }
    if (nextStatus === 'approved') {
      const targetRec = bookings.find((r) => r.id === id);
      const hasApprovedConflict =
        targetRec &&
        bookings.some(
          (other) =>
            other.id !== id &&
            other.status === 'approved' &&
            other.date === targetRec.date &&
            doLedTimesOverlap(targetRec.timeStart, targetRec.timeEnd, other.timeStart, other.timeEnd)
        );
      if (hasApprovedConflict) {
        showToast('Không thể duyệt: khung giờ đang trùng với lịch LED đã duyệt trong cùng ngày.');
        return;
      }
    }
    setActionBusy(true);
    try {
      await updateLedBookingStatus(id, nextStatus, adminNoteInput);
      showToast(`Đã cập nhật trạng thái: ${LED_STATUS_LABELS[nextStatus]}.`);
      setSelected(null);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Lỗi cập nhật trạng thái.');
    } finally {
      setActionBusy(false);
    }
  };

  const handleDelete = async (id: string) => {
    setActionBusy(true);
    try {
      await deleteLedBooking(id);
      showToast('Đã xóa hồ sơ đăng ký LED.');
      setSelected(null);
      setConfirmDelete(false);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Không xóa được hồ sơ.');
    } finally {
      setActionBusy(false);
    }
  };

  const handleCreateSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!newUnitName.trim() || !newProgramTitle.trim()) {
      showToast('Vui lòng chọn Khoa / Viện / Đơn vị và nhập Tên chương trình.');
      return;
    }
    setActionBusy(true);
    try {
      const res = await createLedBooking({
        unitName: newUnitName,
        unitType: newUnitType,
        programTitle: newProgramTitle,
        date: newDate,
        timeStart: '07:00',
        timeEnd: '17:30',
        requesterName: newRequester || 'Cán bộ ICC nhập lịch',
        requesterPhone: newPhone || '02838940390',
        requesterEmail: '',
        driveFileUrl: sanitizePublicHttpUrl(newDriveUrl),
        notes: '',
        source: 'admin',
        initialStatus: 'approved',
      });
      showToast(`Đã thêm lịch LED (${res.refCode}).`);
      setCreateOpen(false);
      setNewUnitName('');
      setNewProgramTitle('');
      setNewRequester('');
      setNewPhone('');
      setNewDriveUrl('');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Lỗi tạo lịch LED.');
    } finally {
      setActionBusy(false);
    }
  };

  return (
    <div className="biz-wrap">
      {toastMsg && <div className="biz-toast">{toastMsg}</div>}

      <header className="biz-header biz-header-title-hide">
        <div className="biz-title-group">
          <h1>Màn hình LED</h1>
        </div>
      </header>

      {firestoreError && (
        <div className="biz-banner" style={{ borderLeftColor: '#dc2626', borderColor: '#fecaca' }}>
          <div>
            <strong>Thông báo Firestore:</strong> {firestoreError}
          </div>
        </div>
      )}

      <section className="biz-panel">
        <div className="biz-panel-top">
          <div className="biz-tabs" role="tablist">
            <button
              type="button"
              className={`biz-tab ${activeTab === 'queue' ? 'active' : ''}`}
              onClick={() => navigateTabUrl('queue')}
            >
              Hồ sơ tiếp nhận ({filteredQueue.length})
            </button>
            <button
              type="button"
              className={`biz-tab ${activeTab === 'schedule' ? 'active' : ''}`}
              onClick={() => navigateTabUrl('schedule')}
            >
              Lịch phát theo Ngày
            </button>
            <Link
              href="/admin/report/led/"
              className="biz-tab"
              style={{ textDecoration: 'none' }}
              title="Mở Báo cáo & Thống kê hiệu quả Màn hình LED"
            >
              Báo cáo &amp; Thống kê &rarr;
            </Link>
          </div>

          {activeTab === 'queue' && (
            <div className="biz-stat-strip" aria-label="Bộ lọc hồ sơ LED">
              <button
                type="button"
                className={`biz-stat-pill ${queueFilter === 'action_upcoming' ? 'active' : ''}`}
                onClick={() => setQueueFilter('action_upcoming')}
              >
                <span>Chờ &amp; Sắp phát:</span>
                <strong>{counts.actionUpcoming}</strong>
              </button>
              <button
                type="button"
                className={`biz-stat-pill ${queueFilter === 'pending' ? 'active' : ''}`}
                onClick={() => setQueueFilter('pending')}
              >
                <span>Chờ tiếp nhận:</span>
                <strong style={{ color: '#b45309' }}>{counts.pending}</strong>
              </button>
              {counts.rejected > 0 && (
                <button
                  type="button"
                  className={`biz-stat-pill ${queueFilter === 'rejected' ? 'active' : ''}`}
                  onClick={() => setQueueFilter('rejected')}
                >
                  <span>Chỉnh file:</span>
                  <strong style={{ color: '#dc2626' }}>{counts.rejected}</strong>
                </button>
              )}
              <button
                type="button"
                className={`biz-stat-pill ${queueFilter === 'today' ? 'active' : ''}`}
                onClick={() => setQueueFilter('today')}
              >
                <span>Hôm nay:</span>
                <strong style={{ color: '#166534' }}>{counts.todayActive}</strong>
              </button>
              <button
                type="button"
                className={`biz-stat-pill ${queueFilter === 'all' ? 'active' : ''}`}
                onClick={() => setQueueFilter('all')}
              >
                <span>Tất cả:</span>
                <strong>{counts.total}</strong>
              </button>
            </div>
          )}
        </div>

        <div className="biz-panel-body">
          {/* Today's Broadcast Operational Alert */}
          {counts.todayApproved > 0 && !(activeTab === 'schedule' && selectedScheduleDate === todayIso) && (
            <div
              className="biz-banner"
              style={{
                marginBottom: 12,
                borderColor: '#86efac',
                borderLeftColor: '#16a34a',
                background: '#f0fdf4',
              }}
            >
              <div style={{ color: '#166534' }}>
                Hôm nay ({formatDisplayDate(todayIso)}) có{' '}
                <strong>{counts.todayApproved} chương trình đã duyệt</strong> phát trên Màn hình LED
                Nhà H (chuẩn {LED_NHA_H_SPECS.combinedWidth}×{LED_NHA_H_SPECS.combinedHeight} px).
              </div>
              <button
                type="button"
                className="biz-btn"
                onClick={() => {
                  setSelectedScheduleDate(todayIso);
                  navigateTabUrl('schedule');
                }}
              >
                Xem lịch phát hôm nay
              </button>
            </div>
          )}

          {activeTab === 'queue' && (
            <div className="wp-tab-fade">
              <div className="biz-filters">
                <input
                  type="search"
                  className="biz-input biz-search"
                  placeholder="Tìm theo Khoa/đơn vị, tên chương trình, mã hồ sơ, SĐT..."
                  value={searchText}
                  onChange={(e) => setSearchText(e.target.value)}
                />
                <select
                  className="biz-select"
                  value={unitTypeFilter}
                  onChange={(e) => setUnitTypeFilter(e.target.value as 'all' | LedUnitType)}
                  aria-label="Lọc theo phân loại đơn vị"
                >
                  <option value="all">Tất cả nhóm đơn vị</option>
                  {Object.entries(LED_UNIT_TYPE_LABELS).map(([k, lbl]) => (
                    <option key={k} value={k}>
                      {lbl}
                    </option>
                  ))}
                </select>
                <Link
                  href="/led-nha-h/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="biz-btn"
                >
                  Cổng ĐK công khai &#8599;
                </Link>
                <button
                  type="button"
                  className="biz-btn biz-btn-primary"
                  onClick={() => openCreateModal(todayIso)}
                >
                  + Thêm lịch phát LED
                </button>
              </div>

              {loading ? (
                <div style={{ padding: 20, fontSize: 13, color: '#64748b' }}>
                  Đang tải danh sách đăng ký Màn hình LED...
                </div>
              ) : filteredQueue.length === 0 ? (
                <div style={{ padding: 20, fontSize: 13, color: '#64748b' }}>
                  Không có hồ sơ LED nào khớp điều kiện lọc hiện tại. Chọn mục &ldquo;Tất cả&rdquo; ở góc trên để xem toàn bộ lịch sử.
                </div>
              ) : (
                <>
                  {/* Desktop Table */}
                  <div className="biz-table-wrap biz-table-desktop">
                    <table className="biz-table biz-queue-table">
                      <colgroup>
                        <col style={{ width: 144 }} />
                        <col />
                        <col style={{ width: '24%' }} />
                        <col style={{ width: 164 }} />
                        <col style={{ width: 148 }} />
                      </colgroup>
                      <thead>
                        <tr>
                          <th className="biz-col-time">Thời gian</th>
                          <th className="biz-col-event">Đơn vị</th>
                          <th className="biz-col-loc">Tệp &amp; Quy chuẩn</th>
                          <th className="biz-col-status">Trạng thái</th>
                          <th className="biz-col-action">Xử lý</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredQueue.map((b) => {
                          const st = STATUS_STYLES[b.status] || STATUS_STYLES.pending;
                          const dayType = getDateDayType(b.date);
                          const calMod =
                            dayType === 'sun' ? 'is-sun' : dayType === 'sat' ? 'is-sat' : '';
                          const isFreshNew = isFreshNewLedSubmission(b, nowMs);
                          const hasConflict = conflictIdSet.has(b.id);

                          return (
                            <tr key={b.id} className={isFreshNew ? 'biz-row-new' : undefined}>
                              <td className="biz-col-time">
                                <div className={`biz-cal-card ${calMod}`}>
                                  <div className="biz-cal-head">{formatWeekdayVi(b.date)}</div>
                                  <div className="biz-cal-date">{formatDisplayDate(b.date)}</div>
                                  {(b.timeStart !== '07:00' || b.timeEnd !== '17:30') && (
                                    <div className="biz-cal-time">
                                      {b.timeStart} – {b.timeEnd}
                                    </div>
                                  )}
                                </div>
                                {b.date === todayIso && (
                                  <span
                                    className="biz-badge biz-tag-success"
                                    style={{ marginTop: 5, fontSize: 10 }}
                                  >
                                    Hôm nay
                                  </span>
                                )}
                              </td>

                              <td className="biz-col-event">
                                <div
                                  style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: 7,
                                    fontWeight: 700,
                                    color: '#0f172a',
                                    fontSize: 13.5,
                                  }}
                                >
                                  {isFreshNew && (
                                    <span
                                      className="biz-new-dot"
                                      title="Hồ sơ mới gửi về (chờ kiểm duyệt file)"
                                      aria-label="Hồ sơ mới gửi"
                                    />
                                  )}
                                  <span>{b.unitName}</span>
                                </div>
                                <div
                                  style={{
                                    fontSize: 12.5,
                                    fontWeight: 500,
                                    color: '#334155',
                                    marginTop: 3,
                                    lineHeight: 1.4,
                                  }}
                                >
                                  {b.programTitle}
                                </div>
                                <div
                                  style={{
                                    display: 'flex',
                                    flexWrap: 'wrap',
                                    gap: 6,
                                    marginTop: 5,
                                    fontSize: 11.5,
                                    color: '#64748b',
                                  }}
                                >
                                  <span style={{ fontFamily: 'monospace', color: '#1e3a8a', fontWeight: 700 }}>
                                    {b.refCode}
                                  </span>
                                  <span>·</span>
                                  <span>{LED_UNIT_TYPE_LABELS[b.unitType] || b.unitType}</span>
                                  {b.requesterName && (
                                    <>
                                      <span>·</span>
                                      <span>
                                        {b.requesterName}
                                        {b.requesterPhone ? (
                                          <>
                                            {' ('}
                                            <a href={`tel:${b.requesterPhone}`} className="biz-inline-link">
                                              {b.requesterPhone}
                                            </a>
                                            {')'}
                                          </>
                                        ) : null}
                                      </span>
                                    </>
                                  )}
                                </div>
                                {hasConflict && (
                                  <div style={{ marginTop: 5 }}>
                                    <span className="biz-badge biz-tag-danger">
                                      Trùng khung giờ trong ngày
                                    </span>
                                  </div>
                                )}
                              </td>

                              <td className="biz-col-loc">
                                {sanitizePublicHttpUrl(b.driveFileUrl) ? (
                                  <a
                                    href={sanitizePublicHttpUrl(b.driveFileUrl)}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="biz-inline-link"
                                    style={{ fontSize: 12.5 }}
                                  >
                                    Mở file Drive &#8599;
                                  </a>
                                ) : (
                                  <span className="biz-badge is-gray">Chưa có link Drive</span>
                                )}
                                {b.fileSpecNote && (
                                  <div className="biz-queue-setup">{b.fileSpecNote}</div>
                                )}
                                {b.adminNote && (
                                  <div className="biz-queue-coord" style={{ color: '#b45309' }}>
                                    ICC: {b.adminNote}
                                  </div>
                                )}
                              </td>

                              <td className="biz-col-status">
                                <span
                                  className="biz-badge"
                                  style={{
                                    background: st.bg,
                                    color: st.text,
                                    borderColor: st.border,
                                  }}
                                >
                                  {LED_STATUS_LABELS[b.status]}
                                </span>
                                <div style={{ fontSize: 11, color: '#64748b', marginTop: 4 }}>
                                  {b.source === 'admin' ? 'ICC tạo trực tiếp' : 'Đơn vị gửi portal'}
                                </div>
                              </td>

                              <td className="biz-col-action">
                                <div className="biz-queue-actions">
                                  <button
                                    type="button"
                                    className="biz-btn biz-btn-primary"
                                    onClick={() => openReviewModal(b)}
                                  >
                                    Xem &amp; Xử lý
                                  </button>
                                  {b.status === 'pending' && !hasConflict && (
                                    <button
                                      type="button"
                                      className="biz-btn"
                                      disabled={actionBusy}
                                      onClick={() => handleStatusChange(b.id, 'approved')}
                                    >
                                      Duyệt ngay
                                    </button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  {/* Mobile Cards */}
                  <div className="biz-mobile-cards">
                    {filteredQueue.map((b) => {
                      const st = STATUS_STYLES[b.status] || STATUS_STYLES.pending;
                      const isFreshNew = isFreshNewLedSubmission(b, nowMs);
                      return (
                        <div
                          key={b.id}
                          className={`biz-mobile-card ${isFreshNew ? 'is-new' : ''}`}
                        >
                          <div
                            style={{
                              display: 'flex',
                              justifyContent: 'space-between',
                              alignItems: 'center',
                              gap: 8,
                            }}
                          >
                            <span style={{ fontFamily: 'monospace', fontSize: 12, fontWeight: 700, color: '#1e3a8a' }}>
                              {b.refCode}
                            </span>
                            <span
                              className="biz-badge"
                              style={{ background: st.bg, color: st.text, borderColor: st.border }}
                            >
                              {LED_STATUS_LABELS[b.status]}
                            </span>
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700 }}>
                            {isFreshNew && <span className="biz-new-dot" />}
                            <span>{b.unitName}</span>
                          </div>
                          <div style={{ fontSize: 12.5, color: '#334155' }}>{b.programTitle}</div>
                          <div style={{ fontSize: 12, color: '#475569' }}>
                            {formatDisplayDate(b.date)}
                            {b.timeStart !== '07:00' || b.timeEnd !== '17:30'
                              ? ` · ${b.timeStart}–${b.timeEnd}`
                              : ''}
                          </div>
                          <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
                            {sanitizePublicHttpUrl(b.driveFileUrl) ? (
                              <a
                                href={sanitizePublicHttpUrl(b.driveFileUrl)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="biz-btn"
                                style={{ flex: 1 }}
                              >
                                Mở file Drive
                              </a>
                            ) : (
                              <span className="biz-badge is-gray" style={{ flex: 1, justifyContent: 'center' }}>
                                Chưa có link
                              </span>
                            )}
                            <button
                              type="button"
                              className="biz-btn biz-btn-primary"
                              style={{ flex: 1 }}
                              onClick={() => openReviewModal(b)}
                            >
                              Kiểm duyệt
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </div>
          )}

          {/* TAB 2: DAY BROADCAST SCHEDULE LOOKUP */}
          {activeTab === 'schedule' && (
            <div className="wp-tab-fade">
              <div className="biz-filters">
                <button
                  type="button"
                  className="biz-btn"
                  onClick={() => setSelectedScheduleDate(shiftIsoDate(selectedScheduleDate, -1))}
                >
                  &lsaquo; Hôm trước
                </button>
                <input
                  type="date"
                  className="biz-input"
                  value={selectedScheduleDate}
                  onChange={(e) => setSelectedScheduleDate(e.target.value || todayIso)}
                  aria-label="Chọn ngày xem lịch phát LED"
                />
                <button
                  type="button"
                  className="biz-btn"
                  onClick={() => setSelectedScheduleDate(shiftIsoDate(selectedScheduleDate, 1))}
                >
                  Ngày sau &rsaquo;
                </button>
                {selectedScheduleDate !== todayIso && (
                  <button
                    type="button"
                    className="biz-btn"
                    onClick={() => setSelectedScheduleDate(todayIso)}
                  >
                    Về hôm nay
                  </button>
                )}
                <div style={{ flex: 1 }} />
                <button
                  type="button"
                  className="biz-btn biz-btn-primary"
                  onClick={() => openCreateModal(selectedScheduleDate)}
                >
                  + Thêm lịch vào ngày {formatDisplayDate(selectedScheduleDate)}
                </button>
              </div>

              <div className="biz-banner" style={{ marginBottom: 12 }}>
                <div>
                  <strong>
                    Lịch vận hành Màn hình LED ngày {formatDisplayDate(selectedScheduleDate)} (
                    {formatWeekdayVi(selectedScheduleDate)})
                  </strong>{' '}
                  — Khung tự động toàn ngày: 07:00–17:30 ({scheduleForDay.length} hồ sơ ghi nhận)
                </div>
              </div>

              {scheduleForDay.length === 0 ? (
                <div
                  style={{
                    border: '1px dashed #cbd5e1',
                    borderRadius: 8,
                    padding: 24,
                    textAlign: 'center',
                    color: '#64748b',
                    fontSize: 13,
                  }}
                >
                  Chưa có chương trình đăng ký phát riêng trong ngày{' '}
                  {formatDisplayDate(selectedScheduleDate)}. Hệ thống trình chiếu nội dung truyền
                  thông nền mặc định của ICC.
                </div>
              ) : (
                <div className="biz-table-wrap">
                  <table className="biz-table">
                    <thead>
                      <tr>
                        <th style={{ width: 150 }}>Mã HS</th>
                        <th>Đơn vị &amp; Chương trình</th>
                        <th style={{ width: 160 }}>File trình chiếu</th>
                        <th style={{ width: 160 }}>Trạng thái</th>
                        <th style={{ width: 110, textAlign: 'center' }}>Thao tác</th>
                      </tr>
                    </thead>
                    <tbody>
                      {scheduleForDay.map((rec) => {
                        const st = STATUS_STYLES[rec.status] || STATUS_STYLES.pending;
                        const hasOverlap = conflictIdSet.has(rec.id);
                        return (
                          <tr key={rec.id}>
                            <td style={{ fontFamily: 'monospace', fontSize: 12 }}>
                              {rec.refCode}
                              {(rec.timeStart !== '07:00' || rec.timeEnd !== '17:30') && (
                                <div style={{ fontSize: 11, color: '#475569', marginTop: 2 }}>
                                  {rec.timeStart} – {rec.timeEnd}
                                </div>
                              )}
                              {hasOverlap && (
                                <div style={{ marginTop: 4 }}>
                                  <span className="biz-badge biz-tag-danger">Trùng lịch</span>
                                </div>
                              )}
                            </td>
                            <td>
                              <strong>{rec.unitName}</strong>
                              <div style={{ fontSize: 12, color: '#475569' }}>{rec.programTitle}</div>
                            </td>
                            <td>
                              {sanitizePublicHttpUrl(rec.driveFileUrl) ? (
                                <a
                                  href={sanitizePublicHttpUrl(rec.driveFileUrl)}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="biz-inline-link"
                                >
                                  Mở Google Drive &#8599;
                                </a>
                              ) : (
                                <span className="biz-badge is-gray">Chưa đính kèm</span>
                              )}
                            </td>
                            <td>
                              <span
                                className="biz-badge"
                                style={{
                                  background: st.bg,
                                  color: st.text,
                                  borderColor: st.border,
                                }}
                              >
                                {LED_STATUS_LABELS[rec.status]}
                              </span>
                            </td>
                            <td style={{ textAlign: 'center' }}>
                              <button
                                type="button"
                                className="biz-btn"
                                onClick={() => openReviewModal(rec)}
                              >
                                Kiểm duyệt
                              </button>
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
      </section>

      {/* Review Modal */}
      {selected && (
        <div
          className="biz-modal-backdrop"
          onClick={(e) => e.target === e.currentTarget && setSelected(null)}
        >
          <div className="biz-modal">
            <div className="biz-modal-head">
              <h3>Kiểm duyệt Hồ sơ LED: {selected.refCode}</h3>
              <button type="button" className="biz-btn" onClick={() => setSelected(null)}>
                Đóng
              </button>
            </div>

            <div className="biz-modal-body">
              {/* Stepper tiến độ quy trình 4 bước */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
                  gap: 6,
                  padding: '8px 10px',
                  background: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  borderRadius: 8,
                }}
                aria-label="Tiến độ xử lý lịch LED"
              >
                {[
                  { label: '1. Tiếp nhận', done: true, warn: false },
                  {
                    label: selected.status === 'rejected' ? '2. Chỉnh lại file' : '2. Kiểm file 3328×832',
                    done:
                      selected.status === 'approved' || Boolean(sanitizePublicHttpUrl(selected.driveFileUrl)),
                    warn: selected.status === 'rejected',
                  },
                  { label: '3. Đã duyệt phát', done: selected.status === 'approved', warn: false },
                  {
                    label: '4. Đã trình chiếu',
                    done: selected.status === 'approved' && selected.date < todayIso,
                    warn: false,
                  },
                ].map((step) => (
                  <div
                    key={step.label}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 5,
                      fontSize: 11.5,
                      fontWeight: step.done || step.warn ? 700 : 500,
                      color: step.warn ? '#b91c1c' : step.done ? '#15803d' : '#64748b',
                    }}
                  >
                    <span
                      style={{
                        width: 8,
                        height: 8,
                        borderRadius: '50%',
                        flexShrink: 0,
                        background: step.warn ? '#dc2626' : step.done ? '#16a34a' : '#cbd5e1',
                      }}
                    />
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {step.label}
                    </span>
                  </div>
                ))}
              </div>

              {selectedConflicts.length > 0 && (
                <div
                  className="biz-banner"
                  style={{
                    borderColor: '#fca5a5',
                    borderLeftColor: '#dc2626',
                    background: '#fef2f2',
                  }}
                >
                  <div style={{ color: '#991b1b' }}>
                    <strong>Cảnh báo trùng khung giờ:</strong> Lịch này trùng thời gian với{' '}
                    {selectedConflicts
                      .map((c) => `${c.unitName} (${c.timeStart}–${c.timeEnd})`)
                      .join(', ')}
                    . Vui lòng kiểm tra trước khi phê duyệt.
                  </div>
                </div>
              )}

              <div className="biz-grid-2">
                <div>
                  <strong>Đơn vị đăng ký:</strong> {selected.unitName} (
                  {LED_UNIT_TYPE_LABELS[selected.unitType] || selected.unitType})
                </div>
                <div>
                  <strong>Ngày phát:</strong> {formatDisplayDate(selected.date)}
                  {(selected.timeStart !== '07:00' || selected.timeEnd !== '17:30') &&
                    ` (${selected.timeStart}–${selected.timeEnd})`}
                </div>
                <div>
                  <strong>Chương trình:</strong> {selected.programTitle}
                </div>
                <div>
                  <strong>Người liên hệ:</strong>{' '}
                  {[selected.requesterName, selected.requesterPhone, selected.requesterEmail]
                    .filter(Boolean)
                    .join(' · ')}
                </div>
              </div>

              <div
                style={{
                  background: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  borderRadius: 8,
                  padding: '10px 12px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 6,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                  <strong>Kiểm tra tệp trình chiếu (Chuẩn {LED_NHA_H_SPECS.combinedWidth}×{LED_NHA_H_SPECS.combinedHeight} px)</strong>
                  {sanitizePublicHttpUrl(selected.driveFileUrl) ? (
                    <a
                      href={sanitizePublicHttpUrl(selected.driveFileUrl)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="biz-btn"
                    >
                      Mở Google Drive kiểm tra file &#8599;
                    </a>
                  ) : (
                    <span className="biz-badge is-gray">Chưa đính kèm link Drive hợp lệ</span>
                  )}
                </div>
                <div style={{ fontSize: 12, color: '#475569' }}>
                  • {LED_NHA_H_SPECS.topScreen.label}: {LED_NHA_H_SPECS.topScreen.width}×
                  {LED_NHA_H_SPECS.topScreen.height} px · {LED_NHA_H_SPECS.bottomScreen.label}:{' '}
                  {LED_NHA_H_SPECS.bottomScreen.width}×{LED_NHA_H_SPECS.bottomScreen.height} px ·{' '}
                  {LED_NHA_H_SPECS.recommendedFormats.audio}
                </div>
                {selected.fileSpecNote && (
                  <div style={{ fontSize: 12, color: '#1e3a8a' }}>
                    <strong>Khai báo kỹ thuật:</strong> {selected.fileSpecNote}
                  </div>
                )}
                {selected.notes && (
                  <div style={{ fontSize: 12, color: '#334155' }}>
                    <strong>Ghi chú đơn vị:</strong> {selected.notes}
                  </div>
                )}
              </div>

              <div>
                <label
                  style={{
                    display: 'block',
                    fontSize: 12.5,
                    fontWeight: 600,
                    color: '#334155',
                    marginBottom: 4,
                  }}
                >
                  Phản hồi / Ghi chú ICC (bắt buộc nếu yêu cầu chỉnh file):
                </label>
                <textarea
                  rows={2}
                  className="biz-textarea"
                  style={{ width: '100%' }}
                  value={adminNoteInput}
                  onChange={(e) => setAdminNoteInput(e.target.value)}
                  placeholder="VD: File cần ghép đúng 3328×832 px (MHL trên 768 + MHL dưới 64) và tắt âm thanh..."
                />
              </div>
            </div>

            <div className="biz-modal-foot">
              {!confirmDelete ? (
                <button
                  type="button"
                  className="biz-btn biz-btn-danger"
                  disabled={actionBusy}
                  onClick={() => setConfirmDelete(true)}
                >
                  Xóa hồ sơ
                </button>
              ) : (
                <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                  <button
                    type="button"
                    className="biz-btn biz-btn-danger"
                    disabled={actionBusy}
                    onClick={() => handleDelete(selected.id)}
                  >
                    Xác nhận xóa vĩnh viễn
                  </button>
                  <button
                    type="button"
                    className="biz-btn"
                    disabled={actionBusy}
                    onClick={() => setConfirmDelete(false)}
                  >
                    Thôi
                  </button>
                </div>
              )}

              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="biz-btn"
                  disabled={actionBusy}
                  onClick={() => handleStatusChange(selected.id, 'cancelled')}
                >
                  Hủy lịch
                </button>
                <button
                  type="button"
                  className="biz-btn"
                  style={{ color: '#b45309', borderColor: '#fcd34d' }}
                  disabled={actionBusy}
                  onClick={() => handleStatusChange(selected.id, 'rejected')}
                >
                  Yêu cầu chỉnh file
                </button>
                <button
                  type="button"
                  className="biz-btn biz-btn-primary"
                  disabled={actionBusy || selectedApprovedConflicts.length > 0}
                  title={
                    selectedApprovedConflicts.length > 0
                      ? 'Không thể duyệt khi đã có lịch khác được phê duyệt trùng khung giờ'
                      : 'Phê duyệt phát Màn hình LED'
                  }
                  onClick={() => handleStatusChange(selected.id, 'approved')}
                >
                  {selectedApprovedConflicts.length > 0 ? 'Trùng lịch đã duyệt' : 'Duyệt phát LED'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Create Modal */}
      {createOpen && (
        <div
          className="biz-modal-backdrop"
          onClick={(e) => e.target === e.currentTarget && setCreateOpen(false)}
        >
          <div className="biz-modal">
            <div className="biz-modal-head">
              <h3>Thêm lịch Màn hình LED Nhà H</h3>
              <button type="button" className="biz-btn" onClick={() => setCreateOpen(false)}>
                Đóng
              </button>
            </div>

            <form onSubmit={handleCreateSubmit}>
              <div className="biz-modal-body">
                {createConflicts.length > 0 && (
                  <div
                    className="biz-banner"
                    style={{
                      borderColor: '#fca5a5',
                      borderLeftColor: '#dc2626',
                      background: '#fef2f2',
                    }}
                  >
                    <div style={{ color: '#991b1b' }}>
                      <strong>Trùng lịch phát:</strong> Khung giờ đang chọn trùng với{' '}
                      {createConflicts
                        .map((c) => `${c.unitName} (${c.timeStart}–${c.timeEnd})`)
                        .join(', ')}
                      .
                    </div>
                  </div>
                )}

                <div>
                  <IuhUnitSelect
                    selectClassName="biz-select"
                    inputClassName="biz-input"
                    value={newUnitName}
                    allowCustom={false}
                    placeholder="-- Chọn Khoa / Viện / Trung tâm IUH --"
                    onChangeUnit={(name, item) => {
                      setNewUnitName(name);
                      if (item) {
                        setNewUnitType(mapUnitCategoryToLedType(item.category));
                      }
                    }}
                    required
                  />
                  {newUnitName && (
                    <div style={{ fontSize: 11.5, color: '#21409a', fontWeight: 600, marginTop: 4 }}>
                      Khối tự nhận diện: {LED_UNIT_TYPE_LABELS[newUnitType]}
                    </div>
                  )}
                </div>

                <div className="biz-grid-2">
                  <input
                    type="text"
                    className="biz-input"
                    placeholder="Tên chương trình trình chiếu *"
                    value={newProgramTitle}
                    onChange={(e) => setNewProgramTitle(e.target.value)}
                    required
                  />
                  <input
                    type="date"
                    className="biz-input"
                    value={newDate}
                    onChange={(e) => setNewDate(e.target.value)}
                    required
                  />
                </div>

                <input
                  type="url"
                  className="biz-input"
                  placeholder="Link Google Drive file 3328×832 px (tùy chọn)"
                  value={newDriveUrl}
                  onChange={(e) => setNewDriveUrl(e.target.value)}
                />

                <div className="biz-grid-2">
                  <input
                    type="text"
                    className="biz-input"
                    placeholder="Cán bộ / Người phụ trách"
                    value={newRequester}
                    onChange={(e) => setNewRequester(e.target.value)}
                  />
                  <input
                    type="text"
                    className="biz-input"
                    placeholder="SĐT liên hệ"
                    value={newPhone}
                    onChange={(e) => setNewPhone(e.target.value)}
                  />
                </div>
              </div>

              <div className="biz-modal-foot">
                <span style={{ fontSize: 11.5, color: '#64748b' }}>
                  Lịch do ICC tạo trực tiếp được đặt trạng thái Đã duyệt phát LED.
                </span>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button type="button" className="biz-btn" onClick={() => setCreateOpen(false)}>
                    Hủy
                  </button>
                  <button
                    type="submit"
                    className="biz-btn biz-btn-primary"
                    disabled={actionBusy || createConflicts.length > 0}
                  >
                    Lưu lịch LED
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default function AdminLedPage() {
  return (
    <Suspense fallback={<div style={{ padding: 20 }}>Đang tải phân hệ Màn hình LED...</div>}>
      <AdminLedContent />
    </Suspense>
  );
}
