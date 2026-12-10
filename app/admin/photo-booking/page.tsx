'use client';

import '../business/business.css';
import Link from 'next/link';
import { FormEvent, Suspense, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { addDoc, collection } from 'firebase/firestore';
import { getFirebaseAuth, getFirebaseDb } from '@/lib/firebase';
import IuhUnitSelect from '@/app/components/IuhUnitSelect';
import { mapUnitCategoryToLedType } from '@/lib/iuh-units-service';
import {
  PHOTO_CREW_PRESETS,
  PHOTO_EVENT_CATEGORY_LABELS,
  PHOTO_LOCATION_PRESETS,
  PHOTO_STATUS_LABELS,
  PHOTO_UNIT_TYPE_LABELS,
  type PhotoBookingStatus,
  type PhotoEventCategory,
  type PhotoUnitType,
} from '@/lib/photo-booking-constants';
import {
  createPhotoBooking,
  deletePhotoBooking,
  detectPhotoTimeOverlaps,
  subscribePhotoBookingsAdmin,
  updatePhotoBooking,
  type PhotoBookingRecord,
} from '@/lib/photo-booking-service';
import { sendPhotoStatusUpdateEmail } from '@/lib/event-email-service';
import {
  formatDisplayDate,
  formatWeekdayVi,
  getTodayIso,
  sanitizePublicHttpUrl,
} from '@/lib/event-booking-constants';

type PhotoAdminTab = 'queue' | 'schedule';
type QueueFilterKey =
  | 'action_upcoming'
  | 'pending'
  | 'approved'
  | 'completed'
  | 'rejected_cancelled'
  | 'all';

const PHOTO_ADMIN_STATUS_STYLES: Record<
  PhotoBookingStatus,
  { bg: string; text: string; border: string }
> = {
  pending: { bg: '#fffbeb', text: '#92400e', border: '#fcd34d' },
  approved: { bg: '#eff6ff', text: '#1e40af', border: '#93c5fd' },
  completed: { bg: '#f0fdf4', text: '#166534', border: '#86efac' },
  rejected: { bg: '#fef2f2', text: '#991b1b', border: '#fecaca' },
  cancelled: { bg: '#f1f5f9', text: '#475569', border: '#cbd5e1' },
};

const NEW_SUBMISSION_ATTENTION_MS = 30 * 60 * 1000;

function isFreshNewPhotoSubmission(rec: PhotoBookingRecord, nowMs: number): boolean {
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

function resolvePhotoAdminTab(raw: string | null): PhotoAdminTab {
  return raw === 'schedule' ? 'schedule' : 'queue';
}

function AdminPhotoBookingContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const refParam = searchParams.get('ref') || '';
  const todayIso = getTodayIso();

  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [bookings, setBookings] = useState<PhotoBookingRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [firestoreError, setFirestoreError] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(0);

  const activeTab = resolvePhotoAdminTab(searchParams.get('tab'));
  const [queueFilter, setQueueFilter] = useState<QueueFilterKey>(
    refParam ? 'all' : 'action_upcoming'
  );
  const [unitTypeFilter, setUnitTypeFilter] = useState<'all' | PhotoUnitType>('all');
  const [searchText, setSearchText] = useState(refParam);
  const [selectedScheduleDate, setSelectedScheduleDate] = useState(todayIso);

  const navigateTabUrl = (tab: PhotoAdminTab) => {
    router.replace(
      tab === 'schedule' ? '/admin/photo-booking/?tab=schedule' : '/admin/photo-booking/',
      { scroll: false }
    );
  };

  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [selected, setSelected] = useState<PhotoBookingRecord | null>(null);
  const [crewInput, setCrewInput] = useState('');
  const [albumUrlInput, setAlbumUrlInput] = useState('');
  const [statusReasonInput, setStatusReasonInput] = useState('');
  const [adminNoteInput, setAdminNoteInput] = useState('');
  const [notifyEmailOnUpdate, setNotifyEmailOnUpdate] = useState(true);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);

  // Create manual modal (admin bypasses 7-day lead rule)
  const [createOpen, setCreateOpen] = useState(false);
  const [newUnitName, setNewUnitName] = useState('');
  const [newUnitType, setNewUnitType] = useState<PhotoUnitType>('khoa_vien');
  const [newEventTitle, setNewEventTitle] = useState('');
  const [newEventCategory, setNewEventCategory] =
    useState<PhotoEventCategory>('hoi_nghi_hoi_thao');
  const [newDate, setNewDate] = useState(todayIso);
  const [newTimeStart, setNewTimeStart] = useState('07:30');
  const [newTimeEnd, setNewTimeEnd] = useState('11:30');
  const [newLocation, setNewLocation] = useState('');
  const [newRequester, setNewRequester] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newCrew, setNewCrew] = useState('');
  const [newNotes, setNewNotes] = useState('');

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3600);
  };

  useEffect(() => {
    const auth = getFirebaseAuth();
    return onAuthStateChanged(auth, setCurrentUser);
  }, []);

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const unsub = subscribePhotoBookingsAdmin(
      (items) => {
        setBookings(items);
        setNowMs(Date.now());
        setFirestoreError(null);
        setLoading(false);
      },
      (err) => {
        setFirestoreError(err.message);
        setLoading(false);
      }
    );
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!refParam) return;
    const rafId = requestAnimationFrame(() => {
      setSearchText(refParam);
      setQueueFilter('all');
    });
    return () => cancelAnimationFrame(rafId);
  }, [refParam]);

  const actorLabel =
    currentUser?.displayName ||
    (currentUser?.email ? currentUser.email.split('@')[0] : 'Cán bộ ICC');

  const counts = useMemo(() => {
    let pending = 0;
    let approved = 0;
    let completed = 0;
    let rejectedCancelled = 0;
    let actionUpcoming = 0;

    for (const b of bookings) {
      if (b.status === 'pending') pending += 1;
      else if (b.status === 'approved') approved += 1;
      else if (b.status === 'completed') completed += 1;
      else rejectedCancelled += 1;

      if (b.status === 'pending' || (b.status === 'approved' && b.date >= todayIso)) {
        actionUpcoming += 1;
      }
    }

    return {
      total: bookings.length,
      pending,
      approved,
      completed,
      rejectedCancelled,
      actionUpcoming,
    };
  }, [bookings, todayIso]);

  const overlapIdSet = useMemo(() => {
    const active = bookings.filter((b) => b.status !== 'rejected' && b.status !== 'cancelled');
    const flagged = new Set<string>();
    for (const item of active) {
      const hits = detectPhotoTimeOverlaps(active, item.date, item.timeStart, item.timeEnd, item.id);
      if (hits.length > 0) flagged.add(item.id);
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
      } else if (queueFilter === 'approved') {
        if (b.status !== 'approved') return false;
      } else if (queueFilter === 'completed') {
        if (b.status !== 'completed') return false;
      } else if (queueFilter === 'rejected_cancelled') {
        if (b.status !== 'rejected' && b.status !== 'cancelled') return false;
      }

      if (unitTypeFilter !== 'all' && b.unitType !== unitTypeFilter) return false;

      if (!q) return true;
      return (
        b.unitName.toLowerCase().includes(q) ||
        b.eventTitle.toLowerCase().includes(q) ||
        b.refCode.toLowerCase().includes(q) ||
        b.location.toLowerCase().includes(q) ||
        b.requesterName.toLowerCase().includes(q) ||
        b.requesterPhone.toLowerCase().includes(q) ||
        (b.assignedPhotographer || '').toLowerCase().includes(q)
      );
    });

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

  const selectedOverlaps = useMemo(() => {
    if (!selected) return [];
    return detectPhotoTimeOverlaps(
      bookings,
      selected.date,
      selected.timeStart,
      selected.timeEnd,
      selected.id
    );
  }, [bookings, selected]);

  const createOverlaps = useMemo(() => {
    if (!createOpen) return [];
    return detectPhotoTimeOverlaps(bookings, newDate, newTimeStart, newTimeEnd);
  }, [bookings, createOpen, newDate, newTimeStart, newTimeEnd]);

  const openDetailModal = (rec: PhotoBookingRecord) => {
    setSelected(rec);
    setCrewInput(rec.assignedPhotographer || '');
    setAlbumUrlInput(rec.albumUrl || '');
    setStatusReasonInput(rec.statusReason || '');
    setAdminNoteInput(rec.adminNote || '');
    setNotifyEmailOnUpdate(Boolean(rec.requesterEmail));
    setConfirmDelete(false);
  };

  const openCreateModal = (presetDate = todayIso) => {
    setNewDate(presetDate);
    setCreateOpen(true);
  };

  const handleApplyStatus = async (nextStatus?: PhotoBookingStatus) => {
    if (!selected) return;
    const targetStatus = nextStatus || selected.status;

    if (targetStatus === 'rejected' && !statusReasonInput.trim()) {
      showToast('Vui lòng nhập lý do từ chối ở ô Phản hồi công khai.');
      return;
    }

    const cleanAlbum = albumUrlInput.trim() ? sanitizePublicHttpUrl(albumUrlInput) : '';
    if (albumUrlInput.trim() && !cleanAlbum) {
      showToast('Link Album ảnh chưa đúng định dạng https://...');
      return;
    }

    setActionBusy(true);
    try {
      await updatePhotoBooking(
        selected.id,
        {
          refCode: selected.refCode,
          status: targetStatus,
          assignedPhotographer: crewInput.trim(),
          albumUrl: cleanAlbum,
          statusReason: statusReasonInput.trim(),
          adminNote: adminNoteInput.trim(),
        },
        actorLabel,
        `${selected.refCode} → ${PHOTO_STATUS_LABELS[targetStatus]}${
          crewInput.trim() ? ` (${crewInput.trim()})` : ''
        }`
      );

      if (nextStatus && notifyEmailOnUpdate && selected.requesterEmail) {
        sendPhotoStatusUpdateEmail({
          ...selected,
          status: targetStatus,
          assignedPhotographer: crewInput.trim(),
          albumUrl: cleanAlbum,
          statusReason: statusReasonInput.trim(),
        }).catch(() => undefined);
      }

      showToast(
        nextStatus
          ? `Đã cập nhật trạng thái: ${PHOTO_STATUS_LABELS[targetStatus]}.`
          : 'Đã lưu thông tin phân công & Album ảnh.'
      );
      setSelected(null);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Lỗi cập nhật hồ sơ chụp hình.');
    } finally {
      setActionBusy(false);
    }
  };

  const handlePushToPersonalWork = async (rec: PhotoBookingRecord) => {
    if (!currentUser) {
      showToast('Chưa xác định tài khoản đang đăng nhập.');
      return;
    }
    setActionBusy(true);
    try {
      const db = getFirebaseDb();
      const tasksCol = collection(db, 'users', currentUser.uid, 'tasks');
      await addDoc(tasksCol, {
        title: `Chụp hình: ${rec.eventTitle}`,
        category: 'chup_hinh',
        priority: 'Quan trọng',
        endDate: rec.date,
        location: rec.location,
        collaborator: crewInput.trim() || rec.assignedPhotographer || '',
        description: `Đơn vị: ${rec.unitName} (${rec.refCode}) · Khung giờ: ${rec.timeStart}–${rec.timeEnd}. Đầu mối: ${rec.requesterName} (${rec.requesterPhone}).`,
        status: 'doing',
        isRecurring: false,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });

      await updatePhotoBooking(
        rec.id,
        { refCode: rec.refCode, syncedToSchedule: true },
        actorLabel,
        `Nạp ${rec.refCode} vào Công việc cá nhân`
      );
      setSelected((prev) => (prev ? { ...prev, syncedToSchedule: true } : prev));
      showToast('Đã nạp vào mục Cập nhật công việc & Báo cáo tháng!');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Không thể nạp sang Việc cá nhân.');
    } finally {
      setActionBusy(false);
    }
  };

  const handleDelete = async (rec: PhotoBookingRecord) => {
    setActionBusy(true);
    try {
      await deletePhotoBooking(rec.id, actorLabel, rec.refCode);
      showToast(`Đã xóa hồ sơ ${rec.refCode}.`);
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
    if (!newUnitName.trim() || !newEventTitle.trim() || !newLocation.trim()) {
      showToast('Vui lòng nhập đầy đủ Đơn vị, Tên sự kiện và Địa điểm.');
      return;
    }
    if (!newTimeStart || !newTimeEnd || newTimeStart >= newTimeEnd) {
      showToast('Khung giờ chụp không hợp lệ.');
      return;
    }
    setActionBusy(true);
    try {
      const res = await createPhotoBooking({
        unitName: newUnitName.trim(),
        unitType: newUnitType,
        eventTitle: newEventTitle.trim(),
        eventCategory: newEventCategory,
        date: newDate,
        timeStart: newTimeStart,
        timeEnd: newTimeEnd,
        location: newLocation.trim(),
        requesterName: newRequester.trim() || actorLabel,
        requesterPhone: newPhone.trim() || '02838940390',
        requesterEmail: newEmail.trim(),
        notes: newNotes.trim(),
        source: 'admin',
        initialStatus: 'approved',
        assignedPhotographer: newCrew.trim(),
      });
      showToast(`Đã thêm lịch chụp hình (${res.refCode}).`);
      setCreateOpen(false);
      setNewUnitName('');
      setNewEventTitle('');
      setNewLocation('');
      setNewRequester('');
      setNewPhone('');
      setNewEmail('');
      setNewCrew('');
      setNewNotes('');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Lỗi tạo lịch chụp hình.');
    } finally {
      setActionBusy(false);
    }
  };

  return (
    <div className="biz-wrap">
      {toastMsg && <div className="biz-toast">{toastMsg}</div>}

      <header className="biz-header biz-header-title-hide">
        <div className="biz-title-group">
          <h1>Đặt lịch chụp hình sự kiện</h1>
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
              Hồ sơ đặt lịch ({filteredQueue.length})
            </button>
            <button
              type="button"
              className={`biz-tab ${activeTab === 'schedule' ? 'active' : ''}`}
              onClick={() => navigateTabUrl('schedule')}
            >
              Lịch chụp theo Ngày
            </button>
            <Link
              href="/admin/schedule/"
              className="biz-tab"
              style={{ textDecoration: 'none' }}
              title="Mở Lịch tác nghiệp từ Google Sheet & Kho ảnh"
            >
              Lịch Google Sheet &rarr;
            </Link>
            <Link
              href="/admin/report/photo/"
              className="biz-tab"
              style={{ textDecoration: 'none' }}
              title="Mở Báo cáo Nhiếp ảnh Sự kiện"
            >
              Báo cáo Nhiếp ảnh &rarr;
            </Link>
          </div>

          {activeTab === 'queue' && (
            <div className="biz-stat-strip" aria-label="Bộ lọc hồ sơ chụp hình">
              <button
                type="button"
                className={`biz-stat-pill ${queueFilter === 'action_upcoming' ? 'active' : ''}`}
                onClick={() => setQueueFilter('action_upcoming')}
              >
                <span>Chờ &amp; Sắp tới:</span>
                <strong>{counts.actionUpcoming}</strong>
              </button>
              <button
                type="button"
                className={`biz-stat-pill ${queueFilter === 'pending' ? 'active' : ''}`}
                onClick={() => setQueueFilter('pending')}
              >
                <span>Chờ tiếp nhận:</span>
                <strong>{counts.pending}</strong>
              </button>
              <button
                type="button"
                className={`biz-stat-pill ${queueFilter === 'approved' ? 'active' : ''}`}
                onClick={() => setQueueFilter('approved')}
              >
                <span>Đã xếp lịch:</span>
                <strong>{counts.approved}</strong>
              </button>
              <button
                type="button"
                className={`biz-stat-pill ${queueFilter === 'completed' ? 'active' : ''}`}
                onClick={() => setQueueFilter('completed')}
              >
                <span>Đã trả ảnh:</span>
                <strong>{counts.completed}</strong>
              </button>
              <button
                type="button"
                className={`biz-stat-pill ${queueFilter === 'rejected_cancelled' ? 'active' : ''}`}
                onClick={() => setQueueFilter('rejected_cancelled')}
              >
                <span>Từ chối/Hủy:</span>
                <strong>{counts.rejectedCancelled}</strong>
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
          {activeTab === 'queue' ? (
            <>
              <div className="biz-toolbar">
                <input
                  type="text"
                  className="biz-search"
                  placeholder="Tìm theo Khoa/Viện, tên sự kiện, mã ICC-CH-, SĐT, người chụp..."
                  value={searchText}
                  onChange={(e) => setSearchText(e.target.value)}
                />
                <select
                  className="biz-select"
                  value={unitTypeFilter}
                  onChange={(e) => setUnitTypeFilter(e.target.value as 'all' | PhotoUnitType)}
                  aria-label="Lọc theo khối đơn vị"
                >
                  <option value="all">Tất cả khối đơn vị</option>
                  {Object.entries(PHOTO_UNIT_TYPE_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
                <div style={{ flex: 1 }} />
                <button
                  type="button"
                  className="biz-btn biz-btn-primary"
                  onClick={() => openCreateModal(todayIso)}
                >
                  + Tạo lịch chụp
                </button>
              </div>

              {loading ? (
                <div style={{ padding: 20, fontSize: 13, color: '#64748b' }}>
                  Đang tải danh sách đặt lịch chụp hình...
                </div>
              ) : filteredQueue.length === 0 ? (
                <div
                  style={{
                    border: '1px dashed #cbd5e1',
                    borderRadius: 8,
                    padding: 28,
                    textAlign: 'center',
                    color: '#64748b',
                    fontSize: 13,
                  }}
                >
                  Không có hồ sơ chụp hình nào trong bộ lọc hiện tại.
                </div>
              ) : (
                <div className="biz-table-wrap">
                  <table className="biz-table">
                    <thead>
                      <tr>
                        <th className="biz-col-time">Thời gian</th>
                        <th className="biz-col-event">Đơn vị &amp; Sự kiện</th>
                        <th className="biz-col-loc">Địa điểm &amp; Phân công</th>
                        <th className="biz-col-status">Trạng thái</th>
                        <th className="biz-col-action">Xử lý</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredQueue.map((b) => {
                        const st = PHOTO_ADMIN_STATUS_STYLES[b.status];
                        const dayType = getDateDayType(b.date);
                        const calMod =
                          dayType === 'sun' ? 'is-sun' : dayType === 'sat' ? 'is-sat' : '';
                        const isFreshNew = isFreshNewPhotoSubmission(b, nowMs);
                        const hasOverlap = overlapIdSet.has(b.id);

                        return (
                          <tr key={b.id} className={isFreshNew ? 'biz-row-new' : undefined}>
                            <td className="biz-col-time">
                              <div className={`biz-cal-card ${calMod}`}>
                                <div className="biz-cal-head">{formatWeekdayVi(b.date)}</div>
                                <div className="biz-cal-date">{formatDisplayDate(b.date)}</div>
                                <div className="biz-cal-time">
                                  {b.timeStart} – {b.timeEnd}
                                </div>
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
                                    title="Hồ sơ mới gửi từ Cổng công khai"
                                    aria-label="Hồ sơ mới"
                                  />
                                )}
                                <span>{b.unitName}</span>
                              </div>
                              <div
                                style={{
                                  fontSize: 12.5,
                                  fontWeight: 600,
                                  color: '#1e293b',
                                  marginTop: 3,
                                  lineHeight: 1.4,
                                }}
                              >
                                {b.eventTitle}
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
                                <span
                                  style={{
                                    fontFamily: 'monospace',
                                    color: '#1e3a8a',
                                    fontWeight: 700,
                                  }}
                                >
                                  {b.refCode}
                                </span>
                                <span>·</span>
                                <span>{PHOTO_UNIT_TYPE_LABELS[b.unitType] || b.unitType}</span>
                                <span>·</span>
                                <span>
                                  {b.requesterName} (
                                  <a href={`tel:${b.requesterPhone}`} className="biz-inline-link">
                                    {b.requesterPhone}
                                  </a>
                                  )
                                </span>
                              </div>
                            </td>

                            <td className="biz-col-loc">
                              <div style={{ fontWeight: 600, color: '#0f172a', fontSize: 12.5 }}>
                                {b.location}
                              </div>
                              <div style={{ fontSize: 11.5, color: '#64748b', marginTop: 2 }}>
                                {PHOTO_EVENT_CATEGORY_LABELS[b.eventCategory] || b.eventCategory}
                              </div>
                              <div
                                style={{
                                  display: 'flex',
                                  flexWrap: 'wrap',
                                  gap: 5,
                                  marginTop: 5,
                                }}
                              >
                                {b.assignedPhotographer ? (
                                  <span className="biz-badge biz-tag-info">
                                    Phụ trách: {b.assignedPhotographer}
                                  </span>
                                ) : (
                                  <span className="biz-badge is-gray">Chưa phân công</span>
                                )}
                                {hasOverlap && (
                                  <span
                                    className="biz-badge biz-tag-warn"
                                    title="Có sự kiện khác trùng khung giờ trong ngày này"
                                  >
                                    Trùng giờ
                                  </span>
                                )}
                                {b.albumUrl && (
                                  <a
                                    href={b.albumUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="biz-badge biz-tag-success"
                                    style={{ textDecoration: 'none' }}
                                  >
                                    Album ảnh &#8599;
                                  </a>
                                )}
                              </div>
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
                                {PHOTO_STATUS_LABELS[b.status]}
                              </span>
                              {b.syncedToSchedule && (
                                <div style={{ marginTop: 5 }}>
                                  <span className="biz-badge is-gray">Đã nạp việc</span>
                                </div>
                              )}
                            </td>

                            <td className="biz-col-action">
                              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                                <button
                                  type="button"
                                  className="biz-btn biz-btn-primary"
                                  onClick={() => openDetailModal(b)}
                                >
                                  {b.status === 'pending' ? 'Tiếp nhận / Duyệt' : 'Chi tiết & Trả ảnh'}
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          ) : (
            <>
              <div className="biz-toolbar">
                <button
                  type="button"
                  className="biz-btn"
                  onClick={() => setSelectedScheduleDate(shiftIsoDate(selectedScheduleDate, -1))}
                >
                  &larr; Hôm trước
                </button>
                <input
                  type="date"
                  className="biz-input"
                  style={{ width: 165 }}
                  value={selectedScheduleDate}
                  onChange={(e) => setSelectedScheduleDate(e.target.value || todayIso)}
                />
                <button
                  type="button"
                  className="biz-btn"
                  onClick={() => setSelectedScheduleDate(shiftIsoDate(selectedScheduleDate, 1))}
                >
                  Hôm sau &rarr;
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
                  + Thêm lịch chụp ngày {formatDisplayDate(selectedScheduleDate)}
                </button>
              </div>

              <div className="biz-banner" style={{ marginBottom: 12 }}>
                <div>
                  <strong>
                    Lịch chụp hình ngày {formatDisplayDate(selectedScheduleDate)} (
                    {formatWeekdayVi(selectedScheduleDate)})
                  </strong>{' '}
                  — Có {scheduleForDay.length} lịch đăng ký trực tuyến.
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
                  Chưa có yêu cầu chụp hình sự kiện trực tuyến nào trong ngày{' '}
                  {formatDisplayDate(selectedScheduleDate)}.
                </div>
              ) : (
                <div className="biz-table-wrap">
                  <table className="biz-table">
                    <thead>
                      <tr>
                        <th style={{ width: 150 }}>Khung giờ &amp; Mã</th>
                        <th>Đơn vị &amp; Sự kiện</th>
                        <th style={{ width: 180 }}>Địa điểm &amp; Phụ trách</th>
                        <th style={{ width: 150 }}>Trạng thái</th>
                        <th style={{ width: 120, textAlign: 'center' }}>Thao tác</th>
                      </tr>
                    </thead>
                    <tbody>
                      {scheduleForDay.map((rec) => {
                        const st = PHOTO_ADMIN_STATUS_STYLES[rec.status];
                        return (
                          <tr key={rec.id}>
                            <td style={{ fontFamily: 'monospace', fontSize: 12 }}>
                              <strong>
                                {rec.timeStart} – {rec.timeEnd}
                              </strong>
                              <div style={{ color: '#475569', marginTop: 2 }}>{rec.refCode}</div>
                            </td>
                            <td>
                              <strong>{rec.unitName}</strong>
                              <div style={{ fontSize: 12.5, color: '#334155', marginTop: 2 }}>
                                {rec.eventTitle}
                              </div>
                            </td>
                            <td>
                              <div style={{ fontSize: 12.5, fontWeight: 600 }}>{rec.location}</div>
                              <div style={{ fontSize: 11.5, color: '#1e40af', marginTop: 2 }}>
                                {rec.assignedPhotographer || 'Chưa phân công'}
                              </div>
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
                                {PHOTO_STATUS_LABELS[rec.status]}
                              </span>
                            </td>
                            <td style={{ textAlign: 'center' }}>
                              <button
                                type="button"
                                className="biz-btn biz-btn-primary"
                                onClick={() => openDetailModal(rec)}
                              >
                                Xử lý
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}
        </div>
      </section>

      {/* Modal Chi tiết & Phân công / Trả Album ảnh */}
      {selected && (
        <div
          className="biz-modal-backdrop"
          onClick={(e) => e.target === e.currentTarget && setSelected(null)}
        >
          <div className="biz-modal" style={{ maxWidth: 680 }}>
            <div className="biz-modal-head">
              <div>
                <h3 className="biz-modal-title">
                  {selected.refCode} — {selected.unitName}
                </h3>
                <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>
                  {formatWeekdayVi(selected.date)}, {formatDisplayDate(selected.date)} (
                  {selected.timeStart} – {selected.timeEnd}) · {selected.location}
                </div>
              </div>
              <button type="button" className="biz-btn" onClick={() => setSelected(null)}>
                Đóng
              </button>
            </div>

            <div className="biz-modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {selectedOverlaps.length > 0 && (
                <div className="biz-banner" style={{ borderLeftColor: '#d97706' }}>
                  <div>
                    <strong>Cảnh báo trùng khung giờ:</strong> Có {selectedOverlaps.length} sự kiện
                    khác trùng giờ trong ngày {formatDisplayDate(selected.date)} (VD:{' '}
                    {selectedOverlaps[0].unitName} · {selectedOverlaps[0].timeStart}–
                    {selectedOverlaps[0].timeEnd}). Vui lòng phân công người chụp phù hợp.
                  </div>
                </div>
              )}

              <div
                style={{
                  background: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  borderRadius: 8,
                  padding: '10px 12px',
                  fontSize: 12.5,
                  lineHeight: 1.6,
                }}
              >
                <div>
                  <strong>Sự kiện:</strong> {selected.eventTitle} (
                  {PHOTO_EVENT_CATEGORY_LABELS[selected.eventCategory] || selected.eventCategory})
                </div>
                <div>
                  <strong>Đầu mối:</strong> {selected.requesterName} — {selected.requesterPhone}
                  {selected.requesterEmail ? ` · ${selected.requesterEmail}` : ''}
                </div>
                {selected.expectedGuests && (
                  <div>
                    <strong>Quy mô dự kiến:</strong> {selected.expectedGuests}
                  </div>
                )}
                {selected.notes && (
                  <div>
                    <strong>Ghi chú từ đơn vị:</strong> {selected.notes}
                  </div>
                )}
              </div>

              <div className="biz-field">
                <label className="biz-label">Nhiếp ảnh gia / Tổ phụ trách chụp</label>
                <input
                  type="text"
                  className="biz-input"
                  placeholder="Nhập tên chuyên viên phụ trách chụp"
                  value={crewInput}
                  onChange={(e) => setCrewInput(e.target.value)}
                />
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 6 }}>
                  {PHOTO_CREW_PRESETS.map((crew) => (
                    <button
                      key={crew}
                      type="button"
                      className="biz-btn"
                      style={{
                        padding: '3px 9px',
                        fontSize: 11.5,
                        background: crewInput === crew ? '#eff6ff' : undefined,
                        borderColor: crewInput === crew ? '#2563eb' : undefined,
                      }}
                      onClick={() => setCrewInput(crew)}
                    >
                      {crew}
                    </button>
                  ))}
                </div>
              </div>

              <div className="biz-field">
                <label className="biz-label">
                  Link Album ảnh Google Photos (công khai khi đơn vị tra cứu)
                </label>
                <input
                  type="url"
                  className="biz-input"
                  placeholder="https://photos.app.goo.gl/..."
                  value={albumUrlInput}
                  onChange={(e) => setAlbumUrlInput(e.target.value)}
                />
              </div>

              <div className="biz-field">
                <label className="biz-label">
                  Phản hồi công khai cho đơn vị (bắt buộc nếu từ chối)
                </label>
                <textarea
                  className="biz-input"
                  rows={2}
                  placeholder="VD: ICC đã bố trí chuyên viên hỗ trợ tác nghiệp / Hoặc lý do chưa sắp xếp được..."
                  value={statusReasonInput}
                  onChange={(e) => setStatusReasonInput(e.target.value)}
                />
              </div>

              <div className="biz-field">
                <label className="biz-label">Ghi chú nội bộ ICC (chỉ Admin xem)</label>
                <input
                  type="text"
                  className="biz-input"
                  placeholder="Lưu ý thiết bị, góc máy, yêu cầu phối hợp nội bộ..."
                  value={adminNoteInput}
                  onChange={(e) => setAdminNoteInput(e.target.value)}
                />
              </div>

              {selected.requesterEmail && (
                <label
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    fontSize: 12.5,
                    color: '#334155',
                    cursor: 'pointer',
                  }}
                >
                  <input
                    type="checkbox"
                    checked={notifyEmailOnUpdate}
                    onChange={(e) => setNotifyEmailOnUpdate(e.target.checked)}
                  />
                  <span>
                    Gửi email thông báo cho đầu mối ({selected.requesterEmail}) khi thay đổi trạng
                    thái / trả link Album ảnh
                  </span>
                </label>
              )}
            </div>

            <div
              className="biz-modal-foot"
              style={{ display: 'flex', flexWrap: 'wrap', gap: 8, justifyContent: 'space-between' }}
            >
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="biz-btn"
                  disabled={actionBusy}
                  onClick={() => handleApplyStatus()}
                >
                  Lưu chỉnh sửa
                </button>
                <button
                  type="button"
                  className="biz-btn"
                  disabled={actionBusy}
                  onClick={() => handlePushToPersonalWork(selected)}
                >
                  {selected.syncedToSchedule ? 'Nạp lại Việc cá nhân' : '+ Đẩy sang Việc cá nhân'}
                </button>
                {confirmDelete ? (
                  <button
                    type="button"
                    className="biz-btn biz-btn-danger"
                    disabled={actionBusy}
                    onClick={() => handleDelete(selected)}
                  >
                    Xác nhận xóa vĩnh viễn
                  </button>
                ) : (
                  <button
                    type="button"
                    className="biz-btn"
                    style={{ color: '#b91c1c', borderColor: '#fecaca' }}
                    disabled={actionBusy}
                    onClick={() => setConfirmDelete(true)}
                  >
                    Xóa hồ sơ
                  </button>
                )}
              </div>

              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="biz-btn biz-btn-danger"
                  disabled={actionBusy}
                  onClick={() => handleApplyStatus('rejected')}
                >
                  Không bố trí được
                </button>
                <button
                  type="button"
                  className="biz-btn biz-btn-primary"
                  disabled={actionBusy}
                  onClick={() => handleApplyStatus('approved')}
                >
                  Duyệt &amp; Xếp lịch
                </button>
                <button
                  type="button"
                  className="biz-btn biz-btn-success"
                  disabled={actionBusy}
                  onClick={() => handleApplyStatus('completed')}
                >
                  Đã chụp &amp; Trả ảnh
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal Tạo lịch thủ công (bỏ qua giới hạn 7 ngày) */}
      {createOpen && (
        <div
          className="biz-modal-backdrop"
          onClick={(e) => e.target === e.currentTarget && setCreateOpen(false)}
        >
          <div className="biz-modal" style={{ maxWidth: 620 }}>
            <div className="biz-modal-head">
              <div>
                <h3 className="biz-modal-title">Thêm lịch Chụp hình Sự kiện (Nội bộ ICC)</h3>
                <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>
                  Cho phép thêm lịch khẩn / đặt qua điện thoại không bị ràng buộc quy tắc 7 ngày.
                </div>
              </div>
              <button type="button" className="biz-btn" onClick={() => setCreateOpen(false)}>
                Đóng
              </button>
            </div>

            <form onSubmit={handleCreateSubmit}>
              <div
                className="biz-modal-body"
                style={{ display: 'flex', flexDirection: 'column', gap: 10 }}
              >
                {createOverlaps.length > 0 && (
                  <div className="biz-banner" style={{ borderLeftColor: '#d97706', margin: 0 }}>
                    <div>
                      <strong>Lưu ý trùng giờ:</strong> Có {createOverlaps.length} lịch khác trùng
                      giờ trong ngày {formatDisplayDate(newDate)}.
                    </div>
                  </div>
                )}

                <div className="biz-field">
                  <label className="biz-label">Khoa / Viện / Đơn vị *</label>
                  <IuhUnitSelect
                    id="admin-photo-create-unit"
                    value={newUnitName}
                    allowCustom
                    placeholder="-- Chọn hoặc nhập tên đơn vị IUH --"
                    onChangeUnit={(name, item) => {
                      setNewUnitName(name);
                      if (item) {
                        setNewUnitType(mapUnitCategoryToLedType(item.category));
                      }
                    }}
                    required
                  />
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                  <div className="biz-field">
                    <label className="biz-label">Tên Chương trình / Sự kiện *</label>
                    <input
                      type="text"
                      className="biz-input"
                      value={newEventTitle}
                      onChange={(e) => setNewEventTitle(e.target.value)}
                      required
                    />
                  </div>
                  <div className="biz-field">
                    <label className="biz-label">Loại hình sự kiện</label>
                    <select
                      className="biz-input"
                      value={newEventCategory}
                      onChange={(e) => setNewEventCategory(e.target.value as PhotoEventCategory)}
                    >
                      {Object.entries(PHOTO_EVENT_CATEGORY_LABELS).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10 }}>
                  <div className="biz-field">
                    <label className="biz-label">Ngày chụp *</label>
                    <input
                      type="date"
                      className="biz-input"
                      value={newDate}
                      onChange={(e) => setNewDate(e.target.value)}
                      required
                    />
                  </div>
                  <div className="biz-field">
                    <label className="biz-label">Giờ bắt đầu *</label>
                    <input
                      type="time"
                      className="biz-input"
                      value={newTimeStart}
                      onChange={(e) => setNewTimeStart(e.target.value)}
                      required
                    />
                  </div>
                  <div className="biz-field">
                    <label className="biz-label">Giờ kết thúc *</label>
                    <input
                      type="time"
                      className="biz-input"
                      value={newTimeEnd}
                      onChange={(e) => setNewTimeEnd(e.target.value)}
                      required
                    />
                  </div>
                </div>

                <div className="biz-field">
                  <label className="biz-label">Địa điểm chụp hình *</label>
                  <input
                    type="text"
                    className="biz-input"
                    value={newLocation}
                    onChange={(e) => setNewLocation(e.target.value)}
                    placeholder="VD: Hội trường E4, Nhà H..."
                    required
                  />
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 6 }}>
                    {PHOTO_LOCATION_PRESETS.map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        className="biz-btn"
                        style={{ padding: '2px 8px', fontSize: 11 }}
                        onClick={() => setNewLocation(preset)}
                      >
                        {preset}
                      </button>
                    ))}
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10 }}>
                  <div className="biz-field">
                    <label className="biz-label">Đầu mối liên hệ</label>
                    <input
                      type="text"
                      className="biz-input"
                      value={newRequester}
                      onChange={(e) => setNewRequester(e.target.value)}
                      placeholder="Họ tên"
                    />
                  </div>
                  <div className="biz-field">
                    <label className="biz-label">Số điện thoại</label>
                    <input
                      type="tel"
                      className="biz-input"
                      value={newPhone}
                      onChange={(e) => setNewPhone(e.target.value)}
                      placeholder="09..."
                    />
                  </div>
                  <div className="biz-field">
                    <label className="biz-label">Email (nếu có)</label>
                    <input
                      type="email"
                      className="biz-input"
                      value={newEmail}
                      onChange={(e) => setNewEmail(e.target.value)}
                      placeholder="...@iuh.edu.vn"
                    />
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                  <div className="biz-field">
                    <label className="biz-label">Phân công người chụp</label>
                    <input
                      type="text"
                      className="biz-input"
                      value={newCrew}
                      onChange={(e) => setNewCrew(e.target.value)}
                      placeholder="VD: Hà Hữu Tài / Phan Minh Trí"
                    />
                  </div>
                  <div className="biz-field">
                    <label className="biz-label">Ghi chú</label>
                    <input
                      type="text"
                      className="biz-input"
                      value={newNotes}
                      onChange={(e) => setNewNotes(e.target.value)}
                    />
                  </div>
                </div>
              </div>

              <div className="biz-modal-foot">
                <button type="button" className="biz-btn" onClick={() => setCreateOpen(false)}>
                  Hủy
                </button>
                <button type="submit" className="biz-btn biz-btn-primary" disabled={actionBusy}>
                  {actionBusy ? 'Đang lưu...' : 'Tạo & Xác nhận lịch chụp'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default function AdminPhotoBookingPage() {
  return (
    <Suspense
      fallback={
        <div className="biz-wrap">
          <section className="biz-panel">
            <div className="biz-panel-body" style={{ fontSize: 13, color: '#64748b' }}>
              Đang tải phân hệ Đặt lịch chụp hình sự kiện...
            </div>
          </section>
        </div>
      }
    >
      <AdminPhotoBookingContent />
    </Suspense>
  );
}
