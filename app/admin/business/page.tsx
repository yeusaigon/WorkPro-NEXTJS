'use client';

import './business.css';
import Link from 'next/link';
import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { onAuthStateChanged } from 'firebase/auth';
import { addDoc, collection } from 'firebase/firestore';
import { getFirebaseAuth, getFirebaseDb } from '@/lib/firebase';
import {
  DEFAULT_CHECKLIST,
  EVENT_LOCATIONS,
  ICC_COORDINATOR_PRESETS,
  POST_EVENT_STATUS_LABELS,
  SETUP_FORMAT_LABELS,
  STATUS_LABELS,
  STATUS_STYLES,
  addDaysIso,
  formatDisplayDate,
  formatWeekdayVi,
  getLocationName,
  getLocationShortName,
  getMondayIso,
  getTodayIso,
} from '@/lib/event-booking-constants';
import {
  type LegacySheetParsedItem,
  createEventRegistration,
  deleteEventBooking,
  detectConflictsAgainstList,
  fetchEventActivityLogs,
  fetchLegacySheetSnapshot,
  getSheetMigrationStatus,
  importLegacySheetItemsToFirestore,
  subscribeAdminRegistrations,
  updateEventBooking,
} from '@/lib/event-booking-service';
import {
  exportCoordinationMinutesDocx,
  exportEventPersonnelXlsx,
  exportSafetyCommitmentDocx,
} from '@/lib/event-docx-exporter';
import type {
  EventActivityLog,
  EventBookingStatus,
  EventComplianceChecklist,
  EventRegistrationRecord,
  EventSetupFormat,
  EventSpaceCategory,
  PostEventStatus,
} from '@/lib/event-booking-types';

type AdminTab = 'list' | 'calendar' | 'create' | 'partners_import';

const CHECKLIST_LABELS: Array<{ key: keyof EventComplianceChecklist; label: string }> = [
  { key: 'thuNgo', label: 'Thư ngỏ / Văn bản đề nghị của đơn vị' },
  { key: 'camKetAnToan', label: 'Bản cam kết đảm bảo an toàn, PCCC, ATVSLĐ' },
  { key: 'danhSachNhanSu', label: 'Danh sách nhân sự + CCCD & thiết bị vào trường' },
  { key: 'yKienPhongDichVu', label: 'Ý kiến phối hợp Phòng Dịch vụ' },
  { key: 'yKienPhongQuanTri', label: 'Ý kiến Phòng Quản trị (điện / kết cấu)' },
  { key: 'yKienPhongKtx', label: 'Ý kiến Phòng QL KTX (xe / người vào trường)' },
  { key: 'toTrinhBgh', label: 'Tờ trình / Chấp thuận Ban Giám hiệu' },
  { key: 'nghiemThuMatBang', label: 'Nghiệm thu hoàn trả nguyên trạng mặt bằng' },
];

function BusinessAdminContent() {
  const searchParams = useSearchParams();
  const refFromUrl = searchParams.get('ref') || '';
  const autoOpenedRef = useRef(false);

  const [actorName, setActorName] = useState('Chuyên viên ICC');
  const [userUid, setUserUid] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<AdminTab>('list');
  const [registrations, setRegistrations] = useState<EventRegistrationRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [firestoreError, setFirestoreError] = useState<string | null>(null);

  const [migrationStatus, setMigrationStatus] = useState<{
    migratedAt?: string;
    importedCount?: number;
    migratedBy?: string;
  } | null>(null);
  const [legacyPreview, setLegacyPreview] = useState<LegacySheetParsedItem[]>([]);
  const [importingSheet, setImportingSheet] = useState(false);

  const [searchText, setSearchText] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | EventBookingStatus>('all');
  const [spaceFilter, setSpaceFilter] = useState<'all' | EventSpaceCategory>('all');
  const [quickFlag, setQuickFlag] = useState<'all' | 'rush' | 'three_party' | 'sampling'>('all');

  const [weekMonday, setWeekMonday] = useState<string>(() => getMondayIso(getTodayIso()));

  const [selected, setSelected] = useState<EventRegistrationRecord | null>(null);
  const [modalTab, setModalTab] = useState<'info' | 'checklist'>('info');
  const [savingEdit, setSavingEdit] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [logs, setLogs] = useState<EventActivityLog[]>([]);

  const [newCompany, setNewCompany] = useState('');
  const [newTitle, setNewTitle] = useState('');
  const [newSpace, setNewSpace] = useState<EventSpaceCategory>('ban_booth');
  const [newFormat, setNewFormat] = useState<EventSetupFormat>('ban_12x20');
  const [newLocIds, setNewLocIds] = useState<string[]>([]);
  const [newDate, setNewDate] = useState(getTodayIso());
  const [newPrepStart, setNewPrepStart] = useState('06:30');
  const [newTimeStart, setNewTimeStart] = useState('07:30');
  const [newTimeEnd, setNewTimeEnd] = useState('17:00');
  const [newTeardownEnd, setNewTeardownEnd] = useState('18:30');
  const [newContactName, setNewContactName] = useState('');
  const [newContactPhone, setNewContactPhone] = useState('');
  const [newContactEmail, setNewContactEmail] = useState('');
  const [newNeedsPower, setNewNeedsPower] = useState(false);
  const [newSampling, setNewSampling] = useState(false);
  const [newBghOverride, setNewBghOverride] = useState(false);
  const [newHolidayBlock, setNewHolidayBlock] = useState(false);
  const [newAdminNote, setNewAdminNote] = useState('');
  const [creating, setCreating] = useState(false);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 4000);
  };

  useEffect(() => {
    const auth = getFirebaseAuth();
    const off = onAuthStateChanged(auth, (u) => {
      if (u && !u.isAnonymous) {
        setUserUid(u.uid);
        setActorName(u.displayName || u.email || 'Chuyên viên ICC');
      }
    });

    getSheetMigrationStatus()
      .then((m) => setMigrationStatus(m))
      .catch(() => undefined);

    fetchLegacySheetSnapshot()
      .then((snap) => setLegacyPreview(snap.items))
      .catch(() => undefined);

    fetchEventActivityLogs(40)
      .then(setLogs)
      .catch(() => undefined);

    const unsub = subscribeAdminRegistrations(
      (items) => {
        setRegistrations(items);
        setLoading(false);
        setFirestoreError(null);
        if (refFromUrl && !autoOpenedRef.current) {
          const matched = items.find(
            (r) => r.refCode.toUpperCase() === refFromUrl.toUpperCase() || r.id === refFromUrl
          );
          if (matched) {
            autoOpenedRef.current = true;
            setSelected({
              ...matched,
              complianceChecklist: matched.complianceChecklist || { ...DEFAULT_CHECKLIST },
            });
            setModalTab('info');
          }
        }
      },
      (err) => {
        setLoading(false);
        setFirestoreError(
          `Chưa đọc được Firestore (${err.message}). Cần cập nhật bộ firestore.rules đi kèm lên Firebase Console để kích hoạt lưu trữ trực tuyến.`
        );
      }
    );

    return () => {
      off();
      unsub();
    };
  }, [refFromUrl]);

  const kpis = useMemo(() => {
    const pendingCount = registrations.filter((r) => r.status === 'pending').length;
    const bghCount = registrations.filter(
      (r) => r.status === 'coordinating' || r.status === 'submitted_bgh'
    ).length;
    const today = getTodayIso();
    const upcomingApproved = registrations.filter(
      (r) => r.status === 'approved' && !r.isHolidayBlock && r.date >= today
    ).length;
    const rushPending = registrations.filter(
      (r) => r.isRushRequest && (r.status === 'pending' || r.status === 'coordinating')
    ).length;
    return {
      total: registrations.length,
      pendingCount,
      bghCount,
      upcomingApproved,
      rushPending,
    };
  }, [registrations]);

  const filteredList = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return registrations.filter((r) => {
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      if (spaceFilter !== 'all' && r.spaceCategory !== spaceFilter) return false;
      if (quickFlag === 'rush' && !r.isRushRequest) return false;
      if (quickFlag === 'three_party' && !r.needsConstructionOrPower && !r.needsThreePartySign) {
        return false;
      }
      if (quickFlag === 'sampling' && !r.hasSamplingFood) return false;
      if (!q) return true;
      return (
        r.companyName.toLowerCase().includes(q) ||
        r.eventTitle.toLowerCase().includes(q) ||
        r.refCode.toLowerCase().includes(q) ||
        r.contactName.toLowerCase().includes(q) ||
        r.contactPhone.toLowerCase().includes(q) ||
        (r.assignedCoordinator || '').toLowerCase().includes(q) ||
        r.locationIds.some((id) => getLocationName(id).toLowerCase().includes(q))
      );
    });
  }, [registrations, searchText, statusFilter, spaceFilter, quickFlag]);

  const partnerDirectory = useMemo(() => {
    const map = new Map<
      string,
      {
        companyName: string;
        totalEvents: number;
        latestDate: string;
        latestTitle: string;
        worstPostStatus: PostEventStatus;
        contactPhone: string;
        contactEmail: string;
      }
    >();
    for (const r of registrations) {
      if (r.isHolidayBlock) continue;
      const key = r.companyName.trim().toLowerCase();
      if (!key) continue;
      const existing = map.get(key);
      const priority: Record<PostEventStatus, number> = {
        violation: 4,
        reminder: 3,
        pending: 2,
        good: 1,
      };
      const curPost = r.postEventStatus || 'pending';
      if (!existing) {
        map.set(key, {
          companyName: r.companyName,
          totalEvents: 1,
          latestDate: r.date,
          latestTitle: r.eventTitle,
          worstPostStatus: curPost,
          contactPhone: r.contactPhone,
          contactEmail: r.contactEmail,
        });
      } else {
        existing.totalEvents += 1;
        if (r.date > existing.latestDate) {
          existing.latestDate = r.date;
          existing.latestTitle = r.eventTitle;
        }
        if (priority[curPost] > priority[existing.worstPostStatus]) {
          existing.worstPostStatus = curPost;
        }
        if (!existing.contactPhone && r.contactPhone) existing.contactPhone = r.contactPhone;
        if (!existing.contactEmail && r.contactEmail) existing.contactEmail = r.contactEmail;
      }
    }
    return Array.from(map.values()).sort((a, b) => b.totalEvents - a.totalEvents);
  }, [registrations]);

  const weekDays = useMemo(
    () => Array.from({ length: 7 }, (_, i) => addDaysIso(weekMonday, i)),
    [weekMonday]
  );

  const calendarMatrix = useMemo(() => {
    const map = new Map<string, EventRegistrationRecord[]>();
    const weekSet = new Set(weekDays);
    for (const rec of registrations) {
      if (rec.status === 'rejected' || rec.status === 'cancelled') continue;
      const slots =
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
      for (const s of slots) {
        if (!weekSet.has(s.date)) continue;
        for (const locId of rec.locationIds) {
          const key = `${locId}__${s.date}`;
          const arr = map.get(key) || [];
          if (!arr.some((x) => x.id === rec.id)) arr.push(rec);
          map.set(key, arr);
        }
      }
    }
    return map;
  }, [registrations, weekDays]);

  const handleImportGoogleSheet = async () => {
    if (importingSheet) return;
    setImportingSheet(true);
    try {
      const items =
        legacyPreview.length > 0 ? legacyPreview : (await fetchLegacySheetSnapshot()).items;
      const res = await importLegacySheetItemsToFirestore(items, actorName);
      const updatedMig = await getSheetMigrationStatus();
      setMigrationStatus(updatedMig);
      showToast(
        `Đã import ${res.importedCount} lịch từ Google Sheet (bỏ qua ${res.skippedExisting} lịch đã có).`
      );
      fetchEventActivityLogs(40).then(setLogs).catch(() => undefined);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Lỗi khi import Google Sheet.');
    } finally {
      setImportingSheet(false);
    }
  };

  const handleQuickStatusChange = async (
    rec: EventRegistrationRecord,
    nextStatus: EventBookingStatus
  ) => {
    setSavingEdit(true);
    try {
      await updateEventBooking(
        rec.id,
        {
          refCode: rec.refCode,
          status: nextStatus,
          reviewedBy: actorName,
          reviewedAt: new Date().toISOString(),
        },
        actorName,
        `Chuyển trạng thái [${rec.refCode}] sang: ${STATUS_LABELS[nextStatus]}`
      );
      if (selected?.id === rec.id) {
        setSelected({ ...rec, status: nextStatus, reviewedBy: actorName });
      }
      showToast(`Đã chuyển hồ sơ ${rec.refCode} sang "${STATUS_LABELS[nextStatus]}".`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Không thể cập nhật trạng thái.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleSaveSelectedDetails = async () => {
    if (!selected || savingEdit) return;
    setSavingEdit(true);
    try {
      await updateEventBooking(
        selected.id,
        {
          refCode: selected.refCode,
          status: selected.status,
          assignedCoordinator: selected.assignedCoordinator || '',
          adminNote: selected.adminNote || '',
          isBghOverride: Boolean(selected.isBghOverride),
          needsConstructionOrPower: Boolean(selected.needsConstructionOrPower),
          needsThreePartySign: Boolean(
            selected.needsConstructionOrPower || selected.needsThreePartySign
          ),
          hasSamplingFood: Boolean(selected.hasSamplingFood),
          complianceChecklist: selected.complianceChecklist,
          postEventStatus: selected.postEventStatus || 'pending',
          postEventNote: selected.postEventNote || '',
          reviewedBy: actorName,
          reviewedAt: new Date().toISOString(),
        },
        actorName,
        `Lưu thẩm định & checklist QĐ 919 cho hồ sơ ${selected.refCode}`
      );
      showToast(`Đã lưu cập nhật hồ sơ ${selected.refCode}.`);
      fetchEventActivityLogs(40).then(setLogs).catch(() => undefined);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Lỗi khi lưu hồ sơ.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleSyncToPersonalSchedule = async (rec: EventRegistrationRecord) => {
    if (!userUid) return;
    try {
      const db = getFirebaseDb();
      await addDoc(collection(db, 'users', userUid, 'tasks'), {
        title: `[Sự kiện DN] ${rec.companyName} - ${rec.eventTitle}`,
        description: `Mã: ${rec.refCode} | Vị trí: ${rec.locationIds
          .map(getLocationName)
          .join(', ')} | Thời gian: ${formatDisplayDate(rec.date)} (${rec.timeStart}–${rec.timeEnd})`,
        date: rec.date,
        category: 'Quan hệ doanh nghiệp',
        status: 'doing',
        priority: rec.isRushRequest ? 'high' : 'normal',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });
      await updateEventBooking(
        rec.id,
        { refCode: rec.refCode, syncedToSchedule: true },
        actorName,
        `Đẩy sự kiện ${rec.refCode} sang danh sách Cập nhật công việc`
      );
      setSelected((prev) =>
        prev && prev.id === rec.id ? { ...prev, syncedToSchedule: true } : prev
      );
      showToast('Đã đồng bộ sự kiện sang mục Cập nhật công việc (/admin/).');
    } catch {
      showToast('Không thể đồng bộ sang danh sách công việc cá nhân.');
    }
  };

  const handleDeleteRecord = async (rec: EventRegistrationRecord) => {
    try {
      await deleteEventBooking(rec.id, actorName, `${rec.refCode} - ${rec.companyName}`);
      setSelected(null);
      setConfirmDeleteId(null);
      showToast(`Đã xóa hồ sơ ${rec.refCode}.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Lỗi khi xóa hồ sơ.');
    }
  };

  const handleAdminCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCompany.trim() || !newTitle.trim() || newLocIds.length === 0 || !newDate) {
      showToast('Vui lòng nhập Tên đơn vị, Tên sự kiện, Ngày và ít nhất 01 Vị trí.');
      return;
    }

    const reqSlot = [
      {
        date: newDate,
        prepStart: newPrepStart,
        timeStart: newTimeStart,
        timeEnd: newTimeEnd,
        teardownEnd: newTeardownEnd,
      },
    ];
    const conflicts = detectConflictsAgainstList(registrations, newLocIds, reqSlot);
    if (conflicts.length > 0 && !newBghOverride) {
      showToast(
        `Trùng lịch tại ${conflicts[0].locationName} ngày ${formatDisplayDate(newDate)} (${conflicts[0].companyName}). Bật "Ngoại lệ chỉ đạo BGH" nếu cần ghi đè.`
      );
      return;
    }

    setCreating(true);
    try {
      const created = await createEventRegistration({
        companyName: newCompany.trim(),
        companyAddress: 'Tạo trực tiếp bởi Trung tâm TT-TT (ICC)',
        eventTitle: newTitle.trim(),
        organizerType: newHolidayBlock ? 'school_event' : 'business',
        spaceCategory: newSpace,
        setupFormat: newFormat,
        locationIds: newLocIds,
        timeSlots: reqSlot,
        contactName: newContactName.trim() || actorName,
        contactPhone: newContactPhone.trim(),
        contactEmail: newContactEmail.trim(),
        supervisorName: newContactName.trim() || actorName,
        supervisorCccd: '',
        supervisorPhone: newContactPhone.trim(),
        programContent: newAdminNote.trim() || newTitle.trim(),
        areaSize: SETUP_FORMAT_LABELS[newFormat],
        staffCount: 1,
        staffMale: 1,
        staffFemale: 0,
        needsConstructionOrPower: newNeedsPower,
        hasSamplingFood: newSampling,
        hasCommunicationPlan: false,
        notes: newAdminNote.trim(),
        staffList: [],
        equipmentList: [],
        source: 'admin',
        initialStatus: 'approved',
        isBghOverride: newBghOverride,
        actorName,
      });

      if (newHolidayBlock) {
        await updateEventBooking(
          created.id,
          { refCode: created.refCode, isHolidayBlock: true },
          actorName,
          `Khóa ngày nghỉ / sự kiện cấp Trường: ${newTitle}`
        );
      }

      setNewCompany('');
      setNewTitle('');
      setNewLocIds([]);
      setNewAdminNote('');
      setNewBghOverride(false);
      setNewHolidayBlock(false);
      setActiveTab('list');
      showToast(`Đã tạo lịch mới thành công (${created.refCode}).`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Lỗi khi tạo lịch.');
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="biz-wrap">
      {toastMsg && <div className="biz-toast">{toastMsg}</div>}

      <header className="biz-header">
        <div className="biz-title-group biz-header-title-hide">
          <h1>Điều phối Sự kiện Doanh nghiệp &amp; Mặt bằng IUH</h1>
          <span className="biz-subtitle-pill">QĐ 919/QĐ-ĐHCN</span>
        </div>

        <div className="biz-header-actions">
          <Link href="/su-kien/" target="_blank" rel="noopener noreferrer" className="biz-btn">
            Cổng Lịch công khai
          </Link>
          <Link
            href="/su-kien/dang-ky/"
            target="_blank"
            rel="noopener noreferrer"
            className="biz-btn"
          >
            Link Form Đăng ký
          </Link>
          <button
            type="button"
            className="biz-btn biz-btn-primary"
            onClick={() => setActiveTab('create')}
          >
            + Tạo lịch nhanh
          </button>
        </div>
      </header>

      {firestoreError && (
        <div className="biz-banner" style={{ borderLeftColor: '#dc2626', borderColor: '#fecaca' }}>
          <div>
            <strong>Thông báo phân quyền Firestore:</strong> {firestoreError}
          </div>
        </div>
      )}

      {!migrationStatus?.migratedAt && legacyPreview.length > 0 && (
        <div className="biz-banner">
          <div>
            <strong>Chuyển đổi dữ liệu Google Sheet (2025–2026):</strong> Hệ thống đã phân tích sẵn{' '}
            <strong>{legacyPreview.length}</strong> lịch từ Google Sheet cũ (bao gồm các lịch tháng 12/2026 như Vietnamobile, Siu Kay, HSBC, Sting). Import ngay vào Firestore để ngưng sử dụng Google Sheet.
          </div>
          <button
            type="button"
            className="biz-btn biz-btn-primary"
            disabled={importingSheet}
            onClick={handleImportGoogleSheet}
          >
            {importingSheet ? 'Đang import...' : `Import ${legacyPreview.length} lịch ngay`}
          </button>
        </div>
      )}

      <div className="biz-kpi-grid">
        <div className="biz-kpi-card">
          <div className="biz-kpi-label">Tổng hồ sơ &amp; lịch mặt bằng</div>
          <div className="biz-kpi-val">{kpis.total}</div>
        </div>
        <div className="biz-kpi-card">
          <div className="biz-kpi-label">Chờ kiểm tra hồ sơ</div>
          <div className="biz-kpi-val" style={{ color: '#b45309' }}>
            {kpis.pendingCount}
          </div>
        </div>
        <div className="biz-kpi-card">
          <div className="biz-kpi-label">Đang lấy ý kiến / Trình BGH</div>
          <div className="biz-kpi-val" style={{ color: '#1d4ed8' }}>
            {kpis.bghCount}
          </div>
        </div>
        <div className="biz-kpi-card">
          <div className="biz-kpi-label">Đã duyệt sắp diễn ra</div>
          <div className="biz-kpi-val" style={{ color: '#15803d' }}>
            {kpis.upcomingApproved}
          </div>
        </div>
      </div>

      <section className="biz-panel">
        <div className="biz-tabs" role="tablist">
          <button
            type="button"
            className={`biz-tab ${activeTab === 'list' ? 'active' : ''}`}
            onClick={() => setActiveTab('list')}
          >
            Hồ sơ &amp; Điều phối ({filteredList.length})
          </button>
          <button
            type="button"
            className={`biz-tab ${activeTab === 'calendar' ? 'active' : ''}`}
            onClick={() => setActiveTab('calendar')}
          >
            Bảng lịch mặt bằng tuần
          </button>
          <button
            type="button"
            className={`biz-tab ${activeTab === 'create' ? 'active' : ''}`}
            onClick={() => setActiveTab('create')}
          >
            Tạo lịch / Khóa ngày lễ
          </button>
          <button
            type="button"
            className={`biz-tab ${activeTab === 'partners_import' ? 'active' : ''}`}
            onClick={() => setActiveTab('partners_import')}
          >
            Đối tác, Hậu kiểm &amp; Import Sheet
          </button>
        </div>

        <div className="biz-panel-body">
          {activeTab === 'list' && (
            <>
              <div className="biz-filters">
                <input
                  type="search"
                  className="biz-input biz-search"
                  placeholder="Tìm mã hồ sơ, doanh nghiệp, sự kiện, SĐT, vị trí..."
                  value={searchText}
                  onChange={(e) => setSearchText(e.target.value)}
                />
                <select
                  className="biz-select"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as 'all' | EventBookingStatus)}
                >
                  <option value="all">Tất cả trạng thái</option>
                  {Object.entries(STATUS_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
                <select
                  className="biz-select"
                  value={spaceFilter}
                  onChange={(e) => setSpaceFilter(e.target.value as 'all' | EventSpaceCategory)}
                >
                  <option value="all">Cả Bàn/Booth &amp; Backdrop</option>
                  <option value="ban_booth">Nhóm Bàn / Booth</option>
                  <option value="backdrop">Nhóm Backdrop</option>
                </select>
                <select
                  className="biz-select"
                  value={quickFlag}
                  onChange={(e) =>
                    setQuickFlag(e.target.value as 'all' | 'rush' | 'three_party' | 'sampling')
                  }
                >
                  <option value="all">Tất cả điều kiện QĐ 919</option>
                  <option value="rush">Nộp gấp (&lt; 10 ngày làm việc)</option>
                  <option value="three_party">Có thi công / điện (Ký 3 bên)</option>
                  <option value="sampling">Có đồ ăn / thức uống (ATVSTP)</option>
                </select>
              </div>

              {loading ? (
                <div style={{ padding: 20, fontSize: 13, color: '#64748b' }}>
                  Đang tải dữ liệu hồ sơ...
                </div>
              ) : filteredList.length === 0 ? (
                <div style={{ padding: 20, fontSize: 13, color: '#64748b' }}>
                  Chưa có hồ sơ phù hợp điều kiện lọc. Bạn có thể bấm nút Import Google Sheet ở trên để đồng bộ 203 lịch hiện có.
                </div>
              ) : (
                <>
                  <div className="biz-table-wrap biz-table-desktop">
                    <table className="biz-table">
                      <thead>
                        <tr>
                          <th>Mã &amp; Thời gian</th>
                          <th>Doanh nghiệp &amp; Sự kiện</th>
                          <th>Vị trí mặt bằng</th>
                          <th>Điều kiện QĐ 919</th>
                          <th>Trạng thái &amp; Phụ trách</th>
                          <th>Thao tác</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredList.map((rec) => {
                          const st = STATUS_STYLES[rec.status];
                          return (
                            <tr key={rec.id}>
                              <td>
                                <div style={{ fontWeight: 700, fontSize: 12 }}>{rec.refCode}</div>
                                <div style={{ marginTop: 3 }}>
                                  {formatDisplayDate(rec.date)} ({rec.timeStart}–{rec.timeEnd})
                                </div>
                                {rec.timeSlots && rec.timeSlots.length > 1 && (
                                  <div style={{ fontSize: 11, color: '#64748b' }}>
                                    Tổng {rec.timeSlots.length} ngày
                                  </div>
                                )}
                              </td>
                              <td>
                                <div style={{ fontWeight: 700, color: '#0f172a' }}>
                                  {rec.companyName}
                                </div>
                                <div style={{ color: '#475569', marginTop: 2 }}>{rec.eventTitle}</div>
                                {(rec.contactName || rec.contactPhone) && (
                                  <div style={{ fontSize: 11.5, color: '#64748b', marginTop: 2 }}>
                                    {rec.contactName} {rec.contactPhone ? `- ${rec.contactPhone}` : ''}
                                  </div>
                                )}
                              </td>
                              <td>
                                {rec.locationIds.map((id) => (
                                  <div key={id} style={{ fontSize: 12 }}>
                                    {getLocationName(id)}
                                  </div>
                                ))}
                                <div style={{ fontSize: 11, color: '#64748b', marginTop: 2 }}>
                                  {SETUP_FORMAT_LABELS[rec.setupFormat]}
                                </div>
                              </td>
                              <td>
                                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                                  {rec.isRushRequest && (
                                    <span className="biz-badge biz-tag-danger">&lt; 10 ngày làm việc</span>
                                  )}
                                  {(rec.needsConstructionOrPower || rec.needsThreePartySign) && (
                                    <span className="biz-badge biz-tag-warn">Thi công / Ký 3 bên</span>
                                  )}
                                  {rec.hasSamplingFood && (
                                    <span className="biz-badge biz-tag-info">ATVSTP</span>
                                  )}
                                  {rec.hasMergedConflictHint && (
                                    <span className="biz-badge biz-tag-danger">Ô gộp từ Sheet cũ</span>
                                  )}
                                  {rec.source === 'sheet_import' && (
                                    <span className="biz-badge" style={{ background: '#f1f5f9', color: '#475569' }}>
                                      Sheet cũ
                                    </span>
                                  )}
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
                                  {STATUS_LABELS[rec.status]}
                                </span>
                                {rec.assignedCoordinator && (
                                  <div style={{ fontSize: 11.5, color: '#334155', marginTop: 4 }}>
                                    Phụ trách: {rec.assignedCoordinator}
                                  </div>
                                )}
                              </td>
                              <td>
                                <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                                  <button
                                    type="button"
                                    className="biz-btn biz-btn-primary"
                                    onClick={() => {
                                      setSelected({
                                        ...rec,
                                        complianceChecklist:
                                          rec.complianceChecklist || { ...DEFAULT_CHECKLIST },
                                      });
                                      setModalTab('info');
                                    }}
                                  >
                                    Xử lý / Biểu mẫu
                                  </button>
                                  {rec.status === 'pending' && (
                                    <button
                                      type="button"
                                      className="biz-btn"
                                      disabled={savingEdit}
                                      onClick={() => handleQuickStatusChange(rec, 'approved')}
                                    >
                                      Duyệt nhanh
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

                  <div className="biz-mobile-cards">
                    {filteredList.map((rec) => {
                      const st = STATUS_STYLES[rec.status];
                      return (
                        <div key={rec.id} className="biz-mobile-card">
                          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                            <strong style={{ fontSize: 12 }}>{rec.refCode}</strong>
                            <span
                              className="biz-badge"
                              style={{ background: st.bg, color: st.text, borderColor: st.border }}
                            >
                              {STATUS_LABELS[rec.status]}
                            </span>
                          </div>
                          <div style={{ fontWeight: 700, fontSize: 14 }}>{rec.companyName}</div>
                          <div style={{ fontSize: 12.5, color: '#475569' }}>{rec.eventTitle}</div>
                          <div style={{ fontSize: 12, color: '#334155' }}>
                            {formatDisplayDate(rec.date)} |{' '}
                            {rec.locationIds.map(getLocationShortName).join(', ')}
                          </div>
                          <div style={{ display: 'flex', gap: 6, marginTop: 4 }}>
                            <button
                              type="button"
                              className="biz-btn biz-btn-primary"
                              style={{ flex: 1 }}
                              onClick={() => {
                                setSelected({
                                  ...rec,
                                  complianceChecklist:
                                    rec.complianceChecklist || { ...DEFAULT_CHECKLIST },
                                });
                                setModalTab('info');
                              }}
                            >
                              Chi tiết &amp; Xuất Word/Excel
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </>
          )}

          {activeTab === 'calendar' && (
            <>
              <div className="biz-filters" style={{ justifyContent: 'space-between' }}>
                <div style={{ fontSize: 13, fontWeight: 600 }}>
                  Tuần từ {formatDisplayDate(weekDays[0])} đến {formatDisplayDate(weekDays[6])}
                </div>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button
                    type="button"
                    className="biz-btn"
                    onClick={() => setWeekMonday(addDaysIso(weekMonday, -7))}
                  >
                    Tuần trước
                  </button>
                  <button
                    type="button"
                    className="biz-btn biz-btn-primary"
                    onClick={() => setWeekMonday(getMondayIso(getTodayIso()))}
                  >
                    Tuần hiện tại
                  </button>
                  <button
                    type="button"
                    className="biz-btn"
                    onClick={() => setWeekMonday(addDaysIso(weekMonday, 7))}
                  >
                    Tuần sau
                  </button>
                </div>
              </div>

              <div className="biz-table-wrap">
                <table className="biz-table" style={{ minWidth: 920 }}>
                  <thead>
                    <tr>
                      <th style={{ width: 200 }}>Vị trí mặt bằng</th>
                      {weekDays.map((iso) => (
                        <th key={iso} style={{ textAlign: 'center' }}>
                          <div>{formatWeekdayVi(iso)}</div>
                          <div>{formatDisplayDate(iso)}</div>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {EVENT_LOCATIONS.map((loc) => (
                      <tr key={loc.id}>
                        <td>
                          <strong>{loc.shortName}</strong>
                          <div style={{ fontSize: 11, color: '#64748b' }}>{loc.capacityRule}</div>
                        </td>
                        {weekDays.map((iso) => {
                          const cellItems = calendarMatrix.get(`${loc.id}__${iso}`) || [];
                          return (
                            <td key={iso}>
                              {cellItems.length > 0 ? (
                                cellItems.map((rec) => {
                                  const st = STATUS_STYLES[rec.status];
                                  return (
                                    <button
                                      key={rec.id}
                                      type="button"
                                      onClick={() => {
                                        setSelected(rec);
                                        setModalTab('info');
                                      }}
                                      style={{
                                        width: '100%',
                                        textAlign: 'left',
                                        padding: '5px 7px',
                                        borderRadius: 4,
                                        border: `1px solid ${st.border}`,
                                        background: st.bg,
                                        color: st.text,
                                        fontSize: 11.5,
                                        fontWeight: 600,
                                        cursor: 'pointer',
                                        marginBottom: 4,
                                      }}
                                    >
                                      <div>{rec.companyName}</div>
                                      <div style={{ fontSize: 10.5, fontWeight: 500 }}>
                                        {STATUS_LABELS[rec.status]}
                                      </div>
                                    </button>
                                  );
                                })
                              ) : (
                                <button
                                  type="button"
                                  className="biz-btn"
                                  style={{ width: '100%', minHeight: 28, fontSize: 11 }}
                                  onClick={() => {
                                    setNewSpace(loc.spaceCategory);
                                    setNewLocIds([loc.id]);
                                    setNewDate(iso);
                                    setActiveTab('create');
                                  }}
                                >
                                  + Tạo
                                </button>
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}

          {activeTab === 'create' && (
            <form onSubmit={handleAdminCreate} style={{ maxWidth: 780, display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="biz-grid-2">
                <div>
                  <label style={{ display: 'block', fontSize: 12.5, fontWeight: 600, marginBottom: 4 }}>
                    Tên Doanh nghiệp / Đơn vị *
                  </label>
                  <input
                    type="text"
                    className="biz-input"
                    style={{ width: '100%' }}
                    required
                    value={newCompany}
                    onChange={(e) => setNewCompany(e.target.value)}
                    placeholder="VD: Ngân hàng HSBC / Nghỉ lễ 30/4..."
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: 12.5, fontWeight: 600, marginBottom: 4 }}>
                    Tên sự kiện / Nội dung *
                  </label>
                  <input
                    type="text"
                    className="biz-input"
                    style={{ width: '100%' }}
                    required
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: 12.5, fontWeight: 600, marginBottom: 4 }}>
                    Nhóm mặt bằng
                  </label>
                  <select
                    className="biz-select"
                    style={{ width: '100%' }}
                    value={newSpace}
                    onChange={(e) => {
                      const next = e.target.value as EventSpaceCategory;
                      setNewSpace(next);
                      setNewLocIds([]);
                      setNewFormat(next === 'backdrop' ? 'backdrop' : 'ban_12x20');
                    }}
                  >
                    <option value="ban_booth">Đặt Bàn / Booth (12 vị trí)</option>
                    <option value="backdrop">Đặt Backdrop (10 vị trí)</option>
                  </select>
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: 12.5, fontWeight: 600, marginBottom: 4 }}>
                    Ngày tổ chức *
                  </label>
                  <input
                    type="date"
                    className="biz-input"
                    style={{ width: '100%' }}
                    required
                    value={newDate}
                    onChange={(e) => setNewDate(e.target.value)}
                  />
                </div>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: 12.5, fontWeight: 600, marginBottom: 6 }}>
                  Chọn vị trí *
                </label>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 6 }}>
                  {EVENT_LOCATIONS.filter((l) => l.spaceCategory === newSpace).map((loc) => (
                    <label
                      key={loc.id}
                      className={`biz-check-item ${newLocIds.includes(loc.id) ? 'checked' : ''}`}
                    >
                      <input
                        type="checkbox"
                        checked={newLocIds.includes(loc.id)}
                        onChange={() =>
                          setNewLocIds((prev) =>
                            prev.includes(loc.id) ? prev.filter((x) => x !== loc.id) : [...prev, loc.id]
                          )
                        }
                      />
                      <span>{loc.shortName}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="biz-grid-2">
                <div className="biz-grid-2">
                  <div>
                    <label style={{ display: 'block', fontSize: 12, fontWeight: 600 }}>Chuẩn bị</label>
                    <input
                      type="time"
                      className="biz-input"
                      style={{ width: '100%' }}
                      value={newPrepStart}
                      onChange={(e) => setNewPrepStart(e.target.value)}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: 12, fontWeight: 600 }}>Bắt đầu</label>
                    <input
                      type="time"
                      className="biz-input"
                      style={{ width: '100%' }}
                      value={newTimeStart}
                      onChange={(e) => setNewTimeStart(e.target.value)}
                    />
                  </div>
                </div>
                <div className="biz-grid-2">
                  <div>
                    <label style={{ display: 'block', fontSize: 12, fontWeight: 600 }}>Kết thúc</label>
                    <input
                      type="time"
                      className="biz-input"
                      style={{ width: '100%' }}
                      value={newTimeEnd}
                      onChange={(e) => setNewTimeEnd(e.target.value)}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: 12, fontWeight: 600 }}>Tháo dỡ</label>
                    <input
                      type="time"
                      className="biz-input"
                      style={{ width: '100%' }}
                      value={newTeardownEnd}
                      onChange={(e) => setNewTeardownEnd(e.target.value)}
                    />
                  </div>
                </div>
              </div>

              <div className="biz-grid-2">
                <input
                  type="text"
                  className="biz-input"
                  placeholder="Người liên hệ đối tác"
                  value={newContactName}
                  onChange={(e) => setNewContactName(e.target.value)}
                />
                <input
                  type="tel"
                  className="biz-input"
                  placeholder="Số điện thoại đối tác"
                  value={newContactPhone}
                  onChange={(e) => setNewContactPhone(e.target.value)}
                />
                <input
                  type="email"
                  className="biz-input"
                  placeholder="Email đối tác"
                  value={newContactEmail}
                  onChange={(e) => setNewContactEmail(e.target.value)}
                />
                <input
                  type="text"
                  className="biz-input"
                  placeholder="Ghi chú điều phối..."
                  value={newAdminNote}
                  onChange={(e) => setNewAdminNote(e.target.value)}
                />
              </div>

              <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', fontSize: 12.5 }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <input
                    type="checkbox"
                    checked={newNeedsPower}
                    onChange={(e) => setNewNeedsPower(e.target.checked)}
                  />
                  Có thi công / dùng điện (Ký 3 bên)
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <input
                    type="checkbox"
                    checked={newSampling}
                    onChange={(e) => setNewSampling(e.target.checked)}
                  />
                  Có phát mẫu thực phẩm (ATVSTP)
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <input
                    type="checkbox"
                    checked={newHolidayBlock}
                    onChange={(e) => setNewHolidayBlock(e.target.checked)}
                  />
                  Đánh dấu Khóa ngày nghỉ lễ / Sự kiện Trường
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <input
                    type="checkbox"
                    checked={newBghOverride}
                    onChange={(e) => setNewBghOverride(e.target.checked)}
                  />
                  Ngoại lệ chỉ đạo BGH (cho phép tạo kể cả trùng / gấp)
                </label>
              </div>

              <div>
                <button type="submit" className="biz-btn biz-btn-primary" disabled={creating}>
                  {creating ? 'Đang lưu...' : 'Lưu lịch đã duyệt vào hệ thống'}
                </button>
              </div>
            </form>
          )}

          {activeTab === 'partners_import' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div className="biz-banner">
                <div>
                  <strong>Đồng bộ Chuyển đổi Từ Google Sheet Cũ</strong>
                  <div style={{ fontSize: 12, color: '#475569', marginTop: 3 }}>
                    {migrationStatus?.migratedAt
                      ? `Đã chuyển đổi lần cuối lúc ${formatDisplayDate(migrationStatus.migratedAt.slice(0, 10))} (${migrationStatus.importedCount || legacyPreview.length} dòng) bởi ${migrationStatus.migratedBy}. Hệ thống chạy độc lập hoàn toàn khỏi Google Sheet.`
                      : `Chưa thực hiện import lên Firestore. Dữ liệu trích xuất từ Sheet hiện có ${legacyPreview.length} dòng (bao gồm cả tháng 11–12/2026).`}
                  </div>
                </div>
                <button
                  type="button"
                  className="biz-btn biz-btn-primary"
                  disabled={importingSheet}
                  onClick={handleImportGoogleSheet}
                >
                  {importingSheet ? 'Đang import...' : 'Đồng bộ / Import lại từ Snapshot Sheet'}
                </button>
              </div>

              <div>
                <h3 style={{ margin: '0 0 8px', fontSize: 14.5 }}>
                  Danh bạ Đối tác &amp; Theo dõi Hậu kiểm (Điều 9 QĐ 919)
                </h3>
                <div className="biz-table-wrap">
                  <table className="biz-table" style={{ minWidth: 640 }}>
                    <thead>
                      <tr>
                        <th>Đơn vị / Doanh nghiệp</th>
                        <th>Số lần tổ chức</th>
                        <th>Hoạt động gần nhất</th>
                        <th>Liên hệ</th>
                        <th>Trạng thái hậu kiểm</th>
                      </tr>
                    </thead>
                    <tbody>
                      {partnerDirectory.slice(0, 80).map((p) => (
                        <tr key={p.companyName}>
                          <td style={{ fontWeight: 700 }}>{p.companyName}</td>
                          <td>{p.totalEvents}</td>
                          <td>
                            {formatDisplayDate(p.latestDate)} — {p.latestTitle}
                          </td>
                          <td>
                            {p.contactPhone || '-'} {p.contactEmail ? `(${p.contactEmail})` : ''}
                          </td>
                          <td>
                            <span
                              className={`biz-badge ${
                                p.worstPostStatus === 'violation'
                                  ? 'biz-tag-danger'
                                  : p.worstPostStatus === 'reminder'
                                  ? 'biz-tag-warn'
                                  : ''
                              }`}
                            >
                              {POST_EVENT_STATUS_LABELS[p.worstPostStatus]}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {logs.length > 0 && (
                <div>
                  <h3 style={{ margin: '0 0 8px', fontSize: 14.5 }}>Nhật ký thao tác gần nhất</h3>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {logs.slice(0, 12).map((l, idx) => (
                      <div
                        key={l.id || idx}
                        style={{
                          padding: '7px 10px',
                          border: '1px solid #e2e8f0',
                          borderRadius: 6,
                          fontSize: 12,
                          color: '#334155',
                        }}
                      >
                        <strong>{l.actorName}</strong> ({l.action}): {l.details} —{' '}
                        <span style={{ color: '#64748b' }}>{l.timestamp.slice(0, 16).replace('T', ' ')}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </section>

      {selected && (
        <div
          className="biz-modal-backdrop"
          onClick={(e) => e.target === e.currentTarget && setSelected(null)}
        >
          <div className="biz-modal">
            <div className="biz-modal-head">
              <div>
                <div style={{ fontSize: 11.5, color: '#64748b', fontWeight: 600 }}>
                  {selected.refCode} | {formatDisplayDate(selected.date)}
                </div>
                <h2 style={{ margin: 0, fontSize: 16.5 }}>{selected.companyName} — {selected.eventTitle}</h2>
              </div>
              <button type="button" className="biz-btn" onClick={() => setSelected(null)}>
                Đóng
              </button>
            </div>

            <div className="biz-tabs" style={{ padding: '6px 18px' }}>
              <button
                type="button"
                className={`biz-tab ${modalTab === 'info' ? 'active' : ''}`}
                onClick={() => setModalTab('info')}
              >
                Thông tin &amp; Điều phối
              </button>
              <button
                type="button"
                className={`biz-tab ${modalTab === 'checklist' ? 'active' : ''}`}
                onClick={() => setModalTab('checklist')}
              >
                Checklist QĐ 919 &amp; Xuất Biểu Mẫu
              </button>
            </div>

            <div className="biz-modal-body">
              {modalTab === 'info' && (
                <>
                  <div className="biz-grid-2">
                    <div>
                      <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                        Trạng thái xử lý
                      </label>
                      <select
                        className="biz-select"
                        style={{ width: '100%' }}
                        value={selected.status}
                        onChange={(e) =>
                          setSelected({ ...selected, status: e.target.value as EventBookingStatus })
                        }
                      >
                        {Object.entries(STATUS_LABELS).map(([k, v]) => (
                          <option key={k} value={k}>
                            {v}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                        Chuyên viên ICC phụ trách
                      </label>
                      <input
                        type="text"
                        list="icc-coordinator-list"
                        className="biz-input"
                        style={{ width: '100%' }}
                        value={selected.assignedCoordinator || ''}
                        onChange={(e) =>
                          setSelected({ ...selected, assignedCoordinator: e.target.value })
                        }
                        placeholder="Nhập hoặc chọn chuyên viên..."
                      />
                      <datalist id="icc-coordinator-list">
                        {ICC_COORDINATOR_PRESETS.map((name) => (
                          <option key={name} value={name} />
                        ))}
                      </datalist>
                    </div>
                  </div>

                  <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 8, padding: 12, lineHeight: 1.55 }}>
                    <div><strong>Vị trí:</strong> {selected.locationIds.map(getLocationName).join(', ')}</div>
                    <div><strong>Hình thức:</strong> {SETUP_FORMAT_LABELS[selected.setupFormat]} ({selected.areaSize})</div>
                    <div><strong>Liên hệ:</strong> {selected.contactName} | SĐT: {selected.contactPhone} | Email: {selected.contactEmail}</div>
                    <div><strong>Giám sát đối tác:</strong> {selected.supervisorName} — CCCD: {selected.supervisorCccd || 'Chưa cập nhật'}</div>
                    <div><strong>Nội dung chương trình:</strong> {selected.programContent}</div>
                    {selected.staffList?.length > 0 && (
                      <div style={{ marginTop: 4 }}>
                        <strong>Nhân sự vào trường ({selected.staffList.length}):</strong>{' '}
                        {selected.staffList.map((s) => `${s.fullName} (${s.cccd || 'N/A'})`).join(', ')}
                      </div>
                    )}
                    {selected.equipmentList?.length > 0 && (
                      <div style={{ marginTop: 4 }}>
                        <strong>Thiết bị ({selected.equipmentList.length}):</strong>{' '}
                        {selected.equipmentList.map((eq) => `${eq.name} (${eq.quantity} ${eq.unit})`).join(', ')}
                      </div>
                    )}
                  </div>

                  <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', fontSize: 12.5 }}>
                    <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <input
                        type="checkbox"
                        checked={Boolean(selected.needsConstructionOrPower)}
                        onChange={(e) =>
                          setSelected({
                            ...selected,
                            needsConstructionOrPower: e.target.checked,
                            needsThreePartySign: e.target.checked,
                          })
                        }
                      />
                      Có thi công / điện (Áp dụng Biên bản 3 bên ký)
                    </label>
                    <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <input
                        type="checkbox"
                        checked={Boolean(selected.hasSamplingFood)}
                        onChange={(e) =>
                          setSelected({ ...selected, hasSamplingFood: e.target.checked })
                        }
                      />
                      Có phát mẫu đồ ăn/thức uống (ATVSTP)
                    </label>
                    <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <input
                        type="checkbox"
                        checked={Boolean(selected.isBghOverride)}
                        onChange={(e) =>
                          setSelected({ ...selected, isBghOverride: e.target.checked })
                        }
                      />
                      Ngoại lệ Ban Giám hiệu
                    </label>
                  </div>

                  <div className="biz-grid-2">
                    <div>
                      <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                        Đánh giá hậu kiểm sau sự kiện (Điều 9)
                      </label>
                      <select
                        className="biz-select"
                        style={{ width: '100%' }}
                        value={selected.postEventStatus || 'pending'}
                        onChange={(e) =>
                          setSelected({
                            ...selected,
                            postEventStatus: e.target.value as PostEventStatus,
                          })
                        }
                      >
                        {Object.entries(POST_EVENT_STATUS_LABELS).map(([k, v]) => (
                          <option key={k} value={k}>
                            {v}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                        Ghi chú hậu kiểm / Bàn giao mặt bằng
                      </label>
                      <input
                        type="text"
                        className="biz-input"
                        style={{ width: '100%' }}
                        value={selected.postEventNote || ''}
                        onChange={(e) =>
                          setSelected({ ...selected, postEventNote: e.target.value })
                        }
                      />
                    </div>
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                      Ghi chú thẩm định nội bộ
                    </label>
                    <textarea
                      rows={2}
                      className="biz-textarea"
                      style={{ width: '100%' }}
                      value={selected.adminNote || ''}
                      onChange={(e) => setSelected({ ...selected, adminNote: e.target.value })}
                    />
                  </div>
                </>
              )}

              {modalTab === 'checklist' && (
                <>
                  <div>
                    <div style={{ fontWeight: 700, marginBottom: 8 }}>
                      Checklist hồ sơ theo Quy chế 919/QĐ-ĐHCN
                    </div>
                    <div className="biz-checklist-grid">
                      {CHECKLIST_LABELS.map((item) => {
                        const checked = Boolean(selected.complianceChecklist?.[item.key]);
                        return (
                          <label
                            key={item.key}
                            className={`biz-check-item ${checked ? 'checked' : ''}`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(e) =>
                                setSelected({
                                  ...selected,
                                  complianceChecklist: {
                                    ...selected.complianceChecklist,
                                    [item.key]: e.target.checked,
                                  },
                                })
                              }
                            />
                            <span>{item.label}</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>

                  <div style={{ borderTop: '1px solid #e2e8f0', paddingTop: 12 }}>
                    <div style={{ fontWeight: 700, marginBottom: 8 }}>
                      Xuất tự động Bộ Biểu Mẫu Văn bản (Word / Excel chuẩn ICC)
                    </div>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        className="biz-btn biz-btn-primary"
                        onClick={() => exportCoordinationMinutesDocx(selected)}
                      >
                        Xuất Biên bản vào trường (.docx — {selected.needsConstructionOrPower || selected.needsThreePartySign ? '3 bên ký' : '1 chữ ký'})
                      </button>
                      <button
                        type="button"
                        className="biz-btn"
                        onClick={() => exportSafetyCommitmentDocx(selected)}
                      >
                        Xuất Cam kết an toàn (.docx)
                      </button>
                      <button
                        type="button"
                        className="biz-btn"
                        onClick={() => exportEventPersonnelXlsx(selected)}
                      >
                        Xuất DS Nhân sự sự kiện (.xlsx)
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>

            <div className="biz-modal-foot">
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {confirmDeleteId === selected.id ? (
                  <>
                    <button
                      type="button"
                      className="biz-btn biz-btn-danger"
                      onClick={() => handleDeleteRecord(selected)}
                    >
                      Xác nhận xóa vĩnh viễn
                    </button>
                    <button
                      type="button"
                      className="biz-btn"
                      onClick={() => setConfirmDeleteId(null)}
                    >
                      Hủy xóa
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    className="biz-btn biz-btn-danger"
                    onClick={() => setConfirmDeleteId(selected.id)}
                  >
                    Xóa hồ sơ
                  </button>
                )}

                {!selected.syncedToSchedule && (
                  <button
                    type="button"
                    className="biz-btn"
                    onClick={() => handleSyncToPersonalSchedule(selected)}
                  >
                    + Đẩy sang Cập nhật công việc
                  </button>
                )}
              </div>

              <button
                type="button"
                className="biz-btn biz-btn-primary"
                disabled={savingEdit}
                onClick={handleSaveSelectedDetails}
              >
                {savingEdit ? 'Đang lưu...' : 'Lưu toàn bộ thay đổi'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function BusinessPage() {
  return (
    <Suspense fallback={<div style={{ padding: 20 }}>Đang tải phân hệ Quan hệ doanh nghiệp...</div>}>
      <BusinessAdminContent />
    </Suspense>
  );
}
