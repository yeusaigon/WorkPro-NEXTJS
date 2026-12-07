'use client';

import './business.css';
import Link from 'next/link';
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { onAuthStateChanged } from 'firebase/auth';
import { addDoc, collection } from 'firebase/firestore';
import EventScheduleMatrix, { type MatrixPeriodMode } from '@/app/components/EventScheduleMatrix';
import { useAppNotify } from '@/app/components/AppNotificationProvider';
import { getFirebaseAuth, getFirebaseDb } from '@/lib/firebase';
import {
  DEFAULT_IUH_UNITS,
  subscribeIuhUnitsDirectory,
  type IuhUnitItem,
} from '@/lib/iuh-units-service';
import {
  ACTIVE_LOCKING_STATUSES,
  DEFAULT_CHECKLIST,
  EVENT_LOCATIONS,
  ICC_COORDINATOR_PRESETS,
  POST_EVENT_STATUS_LABELS,
  SETUP_FORMAT_LABELS,
  STATUS_LABELS,
  STATUS_STYLES,
  formatDisplayDate,
  formatWeekdayVi,
  getLocationName,
  getLocationShortName,
  getTodayIso,
} from '@/lib/event-booking-constants';
import {
  backfillMissingPhoneHashes,
  createEventRegistration,
  deleteEventBooking,
  detectConflictsAgainstList,
  findLiveConflictsForSlots,
  logEventActivity,
  subscribeAdminRegistrations,
  updateEventBooking,
} from '@/lib/event-booking-service';
import { sendEventStatusUpdateEmail } from '@/lib/event-email-service';
import type {
  EventBookingStatus,
  EventComplianceChecklist,
  EventRegistrationRecord,
  EventSetupFormat,
  EventSpaceCategory,
  PostEventStatus,
} from '@/lib/event-booking-types';

type AdminTab = 'queue' | 'matrix' | 'history';
type QueueFilter = 'action_upcoming' | 'pending' | 'coordinating' | 'needs_review' | 'all';
type HistorySortKey = 'latest_desc' | 'latest_asc' | 'name_asc' | 'name_desc' | 'count_desc';

const SOURCE_LABELS: Record<EventRegistrationRecord['source'], string> = {
  portal: 'Doanh nghiệp nộp online',
  admin: 'Cán bộ ICC tạo trực tiếp',
  sheet_import: 'Dữ liệu đồng bộ Sheet',
};

const MONTH_OPTIONS = Array.from({ length: 12 }, (_, idx) => {
  const num = String(idx + 1).padStart(2, '0');
  return { value: num, label: `Tháng ${num}` };
});

function resolveAdminTab(raw: string | null): AdminTab {
  if (raw === 'matrix' || raw === 'history') return raw;
  return 'queue';
}

function getDateDayType(iso: string): 'sun' | 'sat' | 'weekday' {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return 'weekday';
  const [y, m, d] = iso.split('-').map(Number);
  const day = new Date(y, m - 1, d).getDay();
  if (day === 0) return 'sun';
  if (day === 6) return 'sat';
  return 'weekday';
}

const NEW_SUBMISSION_ATTENTION_MS = 30 * 60 * 1000;

function isFreshNewSubmission(rec: EventRegistrationRecord, nowMs: number): boolean {
  if (nowMs <= 0 || rec.status !== 'pending' || rec.source === 'admin') return false;
  const createdMs = rec.createdAt ? Date.parse(rec.createdAt) : NaN;
  if (!Number.isFinite(createdMs)) return false;
  const diffMs = nowMs - createdMs;
  return diffMs >= 0 && diffMs < NEW_SUBMISSION_ATTENTION_MS;
}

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
  const router = useRouter();
  const searchParams = useSearchParams();
  const refFromUrl = searchParams.get('ref') || '';
  const todayIso = getTodayIso();
  const currentYear = todayIso.slice(0, 4);
  const currentMonth = todayIso.slice(5, 7);

  const rawTabParam = searchParams.get('tab');
  const activeTab = resolveAdminTab(rawTabParam);
  const historyYear = activeTab === 'history' ? searchParams.get('year') || currentYear : currentYear;
  const historyMonth = activeTab === 'history' ? searchParams.get('month') || currentMonth : currentMonth;

  useEffect(() => {
    if (rawTabParam === 'stats') {
      router.replace('/admin/report/business/', { scroll: false });
    }
  }, [rawTabParam, router]);

  const appNotify = useAppNotify();
  const lastOpenedRefRef = useRef('');
  const phoneBackfillDoneRef = useRef(false);
  const selectedBaselineRef = useRef<EventRegistrationRecord | null>(null);

  const [actorName, setActorName] = useState('Chuyên viên ICC');
  const [userUid, setUserUid] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(0);
  const [registrations, setRegistrations] = useState<EventRegistrationRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [firestoreError, setFirestoreError] = useState<string | null>(null);

  // Matrix state
  const [matrixSpace, setMatrixSpace] = useState<EventSpaceCategory>('ban_booth');
  const [periodMode, setPeriodMode] = useState<MatrixPeriodMode>('month');
  const [anchorDate, setAnchorDate] = useState<string>(todayIso);
  const [onlyBookedDays, setOnlyBookedDays] = useState(false);

  // Queue & History local filters
  const [searchText, setSearchText] = useState('');
  const [statusFilter, setStatusFilter] = useState<QueueFilter>('action_upcoming');
  const [spaceFilter, setSpaceFilter] = useState<'all' | EventSpaceCategory>('all');
  const [partnerSearch, setPartnerSearch] = useState('');
  const [historySort, setHistorySort] = useState<HistorySortKey>('name_asc');

  const navigateTabUrl = useCallback(
    (
      nextTab: AdminTab,
      opts?: { year?: string; month?: string; replace?: boolean }
    ) => {
      const params = new URLSearchParams();
      if (nextTab !== 'queue') {
        params.set('tab', nextTab);
      }
      if (nextTab === 'history') {
        if (opts?.year && opts.year !== currentYear) params.set('year', opts.year);
        if (opts?.month && opts.month !== currentMonth) params.set('month', opts.month);
      }
      const qs = params.toString();
      const target = qs ? `/admin/business/?${qs}` : '/admin/business/';
      if (opts?.replace) {
        router.replace(target, { scroll: false });
      } else {
        router.push(target, { scroll: false });
      }
    },
    [router, currentYear, currentMonth]
  );

  // Detail modal
  const [selected, setSelected] = useState<EventRegistrationRecord | null>(null);
  const [modalTab, setModalTab] = useState<'info' | 'checklist'>('info');
  const [savingEdit, setSavingEdit] = useState(false);

  const openDetailModal = useCallback((rec: EventRegistrationRecord) => {
    const normalized: EventRegistrationRecord = {
      ...rec,
      complianceChecklist: rec.complianceChecklist || { ...DEFAULT_CHECKLIST },
    };
    selectedBaselineRef.current = normalized;
    setSelected(normalized);
    setModalTab('info');
  }, []);

  const hasUnsavedChanges = useCallback((current: EventRegistrationRecord | null) => {
    const base = selectedBaselineRef.current;
    if (!current || !base || current.id !== base.id) return false;
    return (
      current.status !== base.status ||
      (current.statusReason || '') !== (base.statusReason || '') ||
      (current.assignedCoordinator || '') !== (base.assignedCoordinator || '') ||
      (current.adminNote || '') !== (base.adminNote || '') ||
      Boolean(current.isBghOverride) !== Boolean(base.isBghOverride) ||
      Boolean(current.needsConstructionOrPower) !== Boolean(base.needsConstructionOrPower) ||
      Boolean(current.hasSamplingFood) !== Boolean(base.hasSamplingFood) ||
      (current.postEventStatus || 'pending') !== (base.postEventStatus || 'pending') ||
      (current.postEventNote || '') !== (base.postEventNote || '') ||
      JSON.stringify(current.complianceChecklist) !== JSON.stringify(base.complianceChecklist)
    );
  }, []);

  const closeDetailModal = useCallback(async () => {
    if (!selected) return;
    if (hasUnsavedChanges(selected)) {
      const ok = await appNotify.confirm({
        title: 'Chưa lưu thay đổi hồ sơ',
        message: `Hồ sơ ${selected.refCode} có chỉnh sửa chưa lưu. Bạn có chắc muốn đóng mà không lưu?`,
        confirmLabel: 'Đóng không lưu',
        cancelLabel: 'Tiếp tục sửa',
        tone: 'danger',
      });
      if (!ok) return;
    }
    selectedBaselineRef.current = null;
    setSelected(null);
    if (typeof window !== 'undefined' && window.location.search.includes('ref=')) {
      const cleanUrl = new URL(window.location.href);
      cleanUrl.searchParams.delete('ref');
      window.history.replaceState(null, '', cleanUrl.pathname + cleanUrl.search + cleanUrl.hash);
    }
  }, [selected, hasUnsavedChanges, appNotify]);

  // Quick Create Modal (mở trực tiếp khi bấm "+ Tạo lịch" hoặc bấm ô trống trên bảng)
  const [createOpen, setCreateOpen] = useState(false);
  const [newCompany, setNewCompany] = useState('');
  const [iuhUnits, setIuhUnits] = useState<IuhUnitItem[]>(DEFAULT_IUH_UNITS);
  const [newTitle, setNewTitle] = useState('');
  const [newSpace, setNewSpace] = useState<EventSpaceCategory>('ban_booth');
  const [newFormat, setNewFormat] = useState<EventSetupFormat>('ban_12x20');
  const [newLocIds, setNewLocIds] = useState<string[]>([]);
  const [newDate, setNewDate] = useState(todayIso);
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

  const showToast = useCallback(
    (msg: string, tone: 'success' | 'info' | 'warn' | 'error' = 'info') => {
      appNotify.toast[tone](msg);
    },
    [appNotify]
  );

  useEffect(() => {
    const auth = getFirebaseAuth();
    const off = onAuthStateChanged(auth, (u) => {
      if (u && !u.isAnonymous) {
        setUserUid(u.uid);
        setActorName(u.displayName || u.email || 'Cán bộ ICC');
      }
    });

    const unsubUnits = subscribeIuhUnitsDirectory((list) => {
      setIuhUnits(list.filter((u) => u.active));
    });

    const unsub = subscribeAdminRegistrations(
      (items) => {
        setRegistrations(items);
        setLoading(false);
        setFirestoreError(null);
      },
      (err) => {
        setLoading(false);
        setFirestoreError(`Chưa đọc được Firestore (${err.message}).`);
      }
    );

    return () => {
      off();
      unsubUnits();
      unsub();
    };
  }, []);

  useEffect(() => {
    const syncNow = () => setNowMs(Date.now());
    const rafId = requestAnimationFrame(syncNow);
    const timer = window.setInterval(syncNow, 30000);
    return () => {
      cancelAnimationFrame(rafId);
      window.clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    if (!refFromUrl) {
      lastOpenedRefRef.current = '';
      return;
    }
    if (lastOpenedRefRef.current === refFromUrl || registrations.length === 0) return;
    const matched = registrations.find(
      (r) => r.refCode.toUpperCase() === refFromUrl.toUpperCase() || r.id === refFromUrl
    );
    if (!matched) return;
    lastOpenedRefRef.current = refFromUrl;
    const rafId = requestAnimationFrame(() => openDetailModal(matched));
    return () => cancelAnimationFrame(rafId);
  }, [refFromUrl, registrations, openDetailModal]);

  useEffect(() => {
    if (!userUid || registrations.length === 0 || phoneBackfillDoneRef.current) return;
    phoneBackfillDoneRef.current = true;
    backfillMissingPhoneHashes(registrations).catch(() => undefined);
  }, [userUid, registrations]);

  const companyRiskMap = useMemo(() => {
    const risk = new Map<string, { violations: number; reminders: number }>();
    for (const r of registrations) {
      if (r.isHolidayBlock) continue;
      const key = r.companyName.trim().toLowerCase();
      if (!key) continue;
      if (r.postEventStatus === 'violation' || r.postEventStatus === 'reminder') {
        const cur = risk.get(key) || { violations: 0, reminders: 0 };
        if (r.postEventStatus === 'violation') cur.violations += 1;
        else cur.reminders += 1;
        risk.set(key, cur);
      }
    }
    return risk;
  }, [registrations]);

  const counts = useMemo(() => {
    const pending = registrations.filter((r) => r.status === 'pending').length;
    const coordinating = registrations.filter(
      (r) => r.status === 'coordinating' || r.status === 'submitted_bgh'
    ).length;
    const needsReview = registrations.filter(
      (r) =>
        !r.isHolidayBlock &&
        r.date < todayIso &&
        (r.status === 'approved' || r.status === 'coordinating' || r.status === 'submitted_bgh') &&
        (!r.postEventStatus || r.postEventStatus === 'pending')
    ).length;
    const actionUpcoming = registrations.filter((r) => {
      const isPendingFlow =
        r.status === 'pending' || r.status === 'coordinating' || r.status === 'submitted_bgh';
      if (isPendingFlow) return true;
      return r.status === 'approved' && !r.isHolidayBlock && r.date >= todayIso;
    }).length;
    return {
      total: registrations.length,
      pending,
      coordinating,
      needsReview,
      actionUpcoming,
    };
  }, [registrations, todayIso]);

  const filteredQueue = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    const statusWeight: Record<EventBookingStatus, number> = {
      pending: 1,
      coordinating: 2,
      submitted_bgh: 3,
      approved: 4,
      completed: 5,
      rejected: 6,
      cancelled: 7,
    };
    return registrations
      .filter((r) => {
        if (spaceFilter !== 'all' && r.spaceCategory !== spaceFilter) return false;
        if (!q) {
          if (statusFilter === 'pending' && r.status !== 'pending') return false;
          if (
            statusFilter === 'coordinating' &&
            r.status !== 'coordinating' &&
            r.status !== 'submitted_bgh'
          ) {
            return false;
          }
          if (statusFilter === 'needs_review') {
            const isNeedReview =
              !r.isHolidayBlock &&
              r.date < todayIso &&
              (r.status === 'approved' ||
                r.status === 'coordinating' ||
                r.status === 'submitted_bgh') &&
              (!r.postEventStatus || r.postEventStatus === 'pending');
            if (!isNeedReview) return false;
          }
          if (statusFilter === 'action_upcoming') {
            const isPendingFlow =
              r.status === 'pending' ||
              r.status === 'coordinating' ||
              r.status === 'submitted_bgh';
            if (!isPendingFlow && !(r.status === 'approved' && r.date >= todayIso)) {
              return false;
            }
          }
        } else {
          const matchesSearch =
            r.companyName.toLowerCase().includes(q) ||
            r.eventTitle.toLowerCase().includes(q) ||
            r.refCode.toLowerCase().includes(q) ||
            r.contactName.toLowerCase().includes(q) ||
            r.contactPhone.toLowerCase().includes(q) ||
            (r.assignedCoordinator || '').toLowerCase().includes(q) ||
            r.locationIds.some((id) => getLocationName(id).toLowerCase().includes(q));
          if (!matchesSearch) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const wa = statusWeight[a.status] ?? 9;
        const wb = statusWeight[b.status] ?? 9;
        if (wa !== wb) return wa - wb;
        if (a.status === 'pending' && b.status === 'pending') {
          const createdCmp = (b.createdAt || '').localeCompare(a.createdAt || '');
          if (createdCmp !== 0) return createdCmp;
        }
        return a.date.localeCompare(b.date);
      });
  }, [registrations, searchText, statusFilter, spaceFilter, todayIso]);

  const availableYears = useMemo(() => {
    const years = new Set<string>([currentYear]);
    for (const r of registrations) {
      if (r.date && /^\d{4}/.test(r.date)) {
        years.add(r.date.slice(0, 4));
      }
    }
    return Array.from(years).sort((a, b) => b.localeCompare(a));
  }, [registrations, currentYear]);

  const partnerDirectory = useMemo(() => {
    const map = new Map<
      string,
      {
        latestId: string;
        priorityId: string;
        companyName: string;
        totalEvents: number;
        latestDate: string;
        latestTitle: string;
        worstPostStatus: PostEventStatus;
        contactPhone: string;
        contactEmail: string;
      }
    >();
    const priority: Record<PostEventStatus, number> = {
      violation: 4,
      reminder: 3,
      pending: 2,
      good: 1,
    };
    for (const r of registrations) {
      if (r.isHolidayBlock) continue;
      // Chỉ tính sự kiện đã qua hoặc đã kết thúc/hủy/từ chối để tách bạch khỏi Phân bổ mặt bằng tương lai
      const isHistorical =
        r.date < todayIso ||
        r.status === 'completed' ||
        r.status === 'rejected' ||
        r.status === 'cancelled';
      if (!isHistorical) continue;
      if (historyYear !== 'all' && r.date.slice(0, 4) !== historyYear) continue;
      if (historyMonth !== 'all' && r.date.slice(5, 7) !== historyMonth) continue;
      const key = r.companyName.trim().toLowerCase();
      if (!key) continue;
      const curPost = r.postEventStatus || 'pending';
      const ex = map.get(key);
      if (!ex) {
        map.set(key, {
          latestId: r.id,
          priorityId: r.id,
          companyName: r.companyName,
          totalEvents: 1,
          latestDate: r.date,
          latestTitle: r.eventTitle,
          worstPostStatus: curPost,
          contactPhone: r.contactPhone,
          contactEmail: r.contactEmail,
        });
      } else {
        ex.totalEvents += 1;
        if (r.date > ex.latestDate) {
          ex.latestId = r.id;
          ex.latestDate = r.date;
          ex.latestTitle = r.eventTitle;
        }
        if (priority[curPost] > priority[ex.worstPostStatus]) {
          ex.worstPostStatus = curPost;
          ex.priorityId = r.id;
        }
        if (!ex.contactPhone && r.contactPhone) ex.contactPhone = r.contactPhone;
        if (!ex.contactEmail && r.contactEmail) ex.contactEmail = r.contactEmail;
      }
    }
    return Array.from(map.values());
  }, [registrations, historyYear, historyMonth, todayIso]);

  const filteredPartners = useMemo(() => {
    const q = partnerSearch.trim().toLowerCase();
    const list = !q
      ? [...partnerDirectory]
      : partnerDirectory.filter(
          (p) =>
            p.companyName.toLowerCase().includes(q) ||
            p.latestTitle.toLowerCase().includes(q) ||
            (p.contactPhone || '').toLowerCase().includes(q) ||
            (p.contactEmail || '').toLowerCase().includes(q)
        );

    return list.sort((a, b) => {
      if (historySort === 'name_asc') {
        return a.companyName.localeCompare(b.companyName, 'vi', { sensitivity: 'base' });
      }
      if (historySort === 'name_desc') {
        return b.companyName.localeCompare(a.companyName, 'vi', { sensitivity: 'base' });
      }
      if (historySort === 'count_desc') {
        if (b.totalEvents !== a.totalEvents) return b.totalEvents - a.totalEvents;
        return b.latestDate.localeCompare(a.latestDate);
      }
      if (historySort === 'latest_asc') {
        if (a.latestDate !== b.latestDate) return a.latestDate.localeCompare(b.latestDate);
        return a.companyName.localeCompare(b.companyName, 'vi', { sensitivity: 'base' });
      }
      if (b.latestDate !== a.latestDate) return b.latestDate.localeCompare(a.latestDate);
      return a.companyName.localeCompare(b.companyName, 'vi', { sensitivity: 'base' });
    });
  }, [partnerDirectory, partnerSearch, historySort]);

  const resetCreateFormFields = (isoDate = todayIso) => {
    setNewCompany('');
    setNewTitle('');
    setNewLocIds([]);
    setNewDate(isoDate);
    setNewPrepStart('06:30');
    setNewTimeStart('07:30');
    setNewTimeEnd('17:00');
    setNewTeardownEnd('18:30');
    setNewContactName('');
    setNewContactPhone('');
    setNewContactEmail('');
    setNewNeedsPower(false);
    setNewSampling(false);
    setNewBghOverride(false);
    setNewHolidayBlock(false);
    setNewAdminNote('');
  };

  const openCreateModalFor = (isoDate: string, locId?: string) => {
    const loc = locId ? EVENT_LOCATIONS.find((l) => l.id === locId) : undefined;
    const cat = loc ? loc.spaceCategory : matrixSpace;
    resetCreateFormFields(isoDate || todayIso);
    setNewSpace(cat);
    setNewFormat(cat === 'backdrop' ? 'backdrop' : 'ban_12x20');
    setNewLocIds(locId ? [locId] : []);
    setCreateOpen(true);
  };

  const handleQuickStatusChange = async (
    rec: EventRegistrationRecord,
    nextStatus: EventBookingStatus
  ) => {
    if (ACTIVE_LOCKING_STATUSES.includes(nextStatus) && !rec.isBghOverride) {
      const slotsToCheck = rec.timeSlots?.length
        ? rec.timeSlots
        : [{ date: rec.date, prepStart: rec.prepStart, timeStart: rec.timeStart, timeEnd: rec.timeEnd, teardownEnd: rec.teardownEnd }];
      const liveCheck = await findLiveConflictsForSlots(rec.locationIds, slotsToCheck, rec.id);
      if (!liveCheck.checkFailed && liveCheck.conflicts.length > 0) {
        const first = liveCheck.conflicts[0];
        showToast(
          `Không thể chuyển trạng thái vì trùng lịch tại ${first.locationName} (${first.companyName}). Mở chi tiết để kiểm tra hoặc bật Ngoại lệ BGH.`,
          'error'
        );
        return;
      }
    }

    const companyRisk = companyRiskMap.get(rec.companyName.trim().toLowerCase());
    if (
      nextStatus === 'approved' &&
      companyRisk &&
      companyRisk.violations > 0 &&
      rec.postEventStatus !== 'violation'
    ) {
      const proceed = await appNotify.confirm({
        title: 'Cảnh báo lịch sử vi phạm Điều 9',
        message: `Đơn vị "${rec.companyName}" có ${companyRisk.violations} lần bị đánh giá Vi phạm trước đây. Bạn có chắc chắn muốn duyệt nhanh hồ sơ ${rec.refCode}?`,
        confirmLabel: 'Vẫn duyệt hồ sơ',
        cancelLabel: 'Mở kiểm tra kỹ',
        tone: 'danger',
      });
      if (!proceed) {
        openDetailModal(rec);
        return;
      }
    }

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
        openDetailModal({ ...rec, status: nextStatus, reviewedBy: actorName });
      }
      if (nextStatus === 'approved' && rec.contactEmail) {
        const mailRes = await sendEventStatusUpdateEmail(rec, nextStatus);
        showToast(
          mailRes.sent
            ? `Đã chuyển hồ sơ ${rec.refCode} sang "${STATUS_LABELS[nextStatus]}" và gửi email thông báo đối tác.`
            : `Đã chuyển hồ sơ ${rec.refCode} sang "${STATUS_LABELS[nextStatus]}". (${mailRes.skippedReason || 'EmailJS chưa kích hoạt'})`,
          'success'
        );
      } else {
        showToast(`Đã chuyển hồ sơ ${rec.refCode} sang "${STATUS_LABELS[nextStatus]}".`, 'success');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Không thể cập nhật trạng thái.', 'error');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleSaveSelectedDetails = async () => {
    if (!selected || savingEdit) return;
    const base = selectedBaselineRef.current;

    let nextStatus = selected.status;
    let nextReason = (selected.statusReason || '').trim();
    const nextChecklist = { ...selected.complianceChecklist };
    const nextPostStatus = selected.postEventStatus || 'pending';
    const nextPostNote = (selected.postEventNote || '').trim();

    if ((nextStatus === 'rejected' || nextStatus === 'cancelled') && !nextReason) {
      const entered = await appNotify.prompt({
        title: `Nhập lý do ${nextStatus === 'rejected' ? 'từ chối' : 'hủy lịch'}`,
        label: 'Lý do công khai (hiển thị khi doanh nghiệp tra cứu bằng SĐT/Mã hồ sơ)',
        placeholder: 'VD: Trùng thời gian Lễ khai giảng / Chưa bổ sung bản cam kết an toàn thi công...',
        confirmLabel: 'Xác nhận & Lưu',
      });
      if (!entered || !entered.trim()) {
        showToast('Vui lòng nhập lý do rõ ràng khi từ chối hoặc hủy hồ sơ.', 'warn');
        return;
      }
      nextReason = entered.trim();
    }

    if ((nextPostStatus === 'reminder' || nextPostStatus === 'violation') && !nextPostNote) {
      showToast('Vui lòng nhập Ghi chú hậu kiểm cụ thể khi đánh dấu Nhắc nhở hoặc Vi phạm Điều 9.', 'warn');
      return;
    }

    if (
      ACTIVE_LOCKING_STATUSES.includes(nextStatus) &&
      (!base || !ACTIVE_LOCKING_STATUSES.includes(base.status)) &&
      !selected.isBghOverride
    ) {
      const slotsToCheck = selected.timeSlots?.length
        ? selected.timeSlots
        : [{ date: selected.date, prepStart: selected.prepStart, timeStart: selected.timeStart, timeEnd: selected.timeEnd, teardownEnd: selected.teardownEnd }];
      const liveCheck = await findLiveConflictsForSlots(selected.locationIds, slotsToCheck, selected.id);
      if (!liveCheck.checkFailed && liveCheck.conflicts.length > 0) {
        const first = liveCheck.conflicts[0];
        showToast(
          `Không thể kích hoạt lại lịch vì vị trí ${first.locationName} (${first.companyName}) đã có đơn vị khác giữ chỗ. Bật "Ngoại lệ Ban Giám hiệu" nếu có chỉ đạo ghi đè.`,
          'error'
        );
        return;
      }
    }

    if (
      (nextStatus === 'submitted_bgh' || nextStatus === 'approved') &&
      (!base || (base.status !== 'submitted_bgh' && base.status !== 'approved'))
    ) {
      const missingCritical: string[] = [];
      if (!nextChecklist.thuNgo) missingCritical.push('Thư ngỏ / Đề nghị');
      if (selected.needsConstructionOrPower || selected.needsThreePartySign) {
        if (!nextChecklist.camKetAnToan) missingCritical.push('Cam kết an toàn thi công');
        if (!nextChecklist.yKienPhongDichVu) missingCritical.push('Ý kiến Phòng Dịch vụ');
        if (!nextChecklist.yKienPhongKtx) missingCritical.push('Ý kiến Phòng QL KTX');
      }
      if (missingCritical.length > 0) {
        const okMissing = await appNotify.confirm({
          title: 'Checklist QĐ 919 chưa đánh dấu đủ',
          message: `Các mục sau chưa được đánh dấu hoàn tất: ${missingCritical.join(', ')}. Bạn vẫn muốn lưu trạng thái "${STATUS_LABELS[nextStatus]}"?`,
          confirmLabel: 'Vẫn lưu trạng thái',
          cancelLabel: 'Quay lại rà soát',
          tone: 'primary',
        });
        if (!okMissing) return;
      }
    }

    let autoCompletedFromPostReview = false;
    if (nextPostStatus === 'good') {
      if (!nextChecklist.nghiemThuMatBang) nextChecklist.nghiemThuMatBang = true;
      if (nextStatus === 'approved' || nextStatus === 'coordinating' || nextStatus === 'submitted_bgh') {
        nextStatus = 'completed';
        autoCompletedFromPostReview = true;
      }
    }

    setSavingEdit(true);
    try {
      await updateEventBooking(
        selected.id,
        {
          refCode: selected.refCode,
          status: nextStatus,
          statusReason: nextStatus === 'rejected' || nextStatus === 'cancelled' ? nextReason : '',
          assignedCoordinator: selected.assignedCoordinator || '',
          adminNote: selected.adminNote || '',
          isBghOverride: Boolean(selected.isBghOverride),
          needsConstructionOrPower: Boolean(selected.needsConstructionOrPower),
          needsThreePartySign: Boolean(
            selected.needsConstructionOrPower || selected.needsThreePartySign
          ),
          hasSamplingFood: Boolean(selected.hasSamplingFood),
          complianceChecklist: nextChecklist,
          postEventStatus: nextPostStatus,
          postEventNote: nextPostNote,
          reviewedBy: actorName,
          reviewedAt: new Date().toISOString(),
        },
        actorName,
        `Lưu thẩm định & checklist QĐ 919 cho hồ sơ ${selected.refCode}`
      );

      if (base && (base.postEventStatus || 'pending') !== nextPostStatus) {
        logEventActivity({
          action: 'POST_EVENT_REVIEW',
          targetId: selected.id,
          refCode: selected.refCode,
          actorName,
          details: `Đánh giá Điều 9 [${selected.refCode}]: ${POST_EVENT_STATUS_LABELS[nextPostStatus]}${nextPostNote ? ` — ${nextPostNote}` : ''}`,
          timestamp: new Date().toISOString(),
        }).catch(() => undefined);
      }

      const updatedObj: EventRegistrationRecord = {
        ...selected,
        status: nextStatus,
        statusReason: nextStatus === 'rejected' || nextStatus === 'cancelled' ? nextReason : '',
        complianceChecklist: nextChecklist,
        postEventStatus: nextPostStatus,
        postEventNote: nextPostNote,
        reviewedBy: actorName,
      };
      selectedBaselineRef.current = updatedObj;
      setSelected(updatedObj);

      const statusChanged = base && base.status !== nextStatus;
      if (
        statusChanged &&
        (nextStatus === 'approved' || nextStatus === 'rejected' || nextStatus === 'cancelled') &&
        selected.contactEmail
      ) {
        const mailRes = await sendEventStatusUpdateEmail(updatedObj, nextStatus, nextReason);
        showToast(
          `Đã lưu hồ sơ ${selected.refCode}${autoCompletedFromPostReview ? ' (tự động chốt Hoàn tất sau nghiệm thu)' : ''}. ${
            mailRes.sent
              ? 'Đã gửi email thông báo đối tác.'
              : `Email thông báo chưa gửi (${mailRes.skippedReason || 'tắt'}).`
          }`,
          'success'
        );
      } else {
        showToast(
          `Đã lưu cập nhật hồ sơ ${selected.refCode}${autoCompletedFromPostReview ? ' và tự động chốt Hoàn tất.' : '.'}`,
          'success'
        );
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Lỗi khi lưu hồ sơ.', 'error');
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
        endDate: rec.date,
        dueDate: rec.date,
        category: 'Quan hệ doanh nghiệp',
        status: 'doing',
        priority: rec.isRushRequest ? 'Khẩn cấp' : 'Quan trọng',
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
      if (selectedBaselineRef.current && selectedBaselineRef.current.id === rec.id) {
        selectedBaselineRef.current = { ...selectedBaselineRef.current, syncedToSchedule: true };
      }
      showToast('Đã đồng bộ sự kiện sang mục Cập nhật công việc (/admin/).', 'success');
    } catch {
      showToast('Không thể đồng bộ sang danh sách công việc cá nhân.', 'error');
    }
  };

  const handleDeleteRecord = async (rec: EventRegistrationRecord) => {
    const ok = await appNotify.confirm({
      title: `Xóa vĩnh viễn hồ sơ ${rec.refCode}?`,
      message: `Hồ sơ "${rec.companyName} — ${rec.eventTitle}" sẽ bị xóa khỏi cả hệ thống quản trị lẫn lịch công khai.`,
      confirmLabel: 'Xóa vĩnh viễn',
      cancelLabel: 'Hủy bỏ',
      tone: 'danger',
    });
    if (!ok) return;
    try {
      await deleteEventBooking(rec.id, actorName, `${rec.refCode} - ${rec.companyName}`);
      selectedBaselineRef.current = null;
      setSelected(null);
      showToast(`Đã xóa hồ sơ ${rec.refCode}.`, 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Lỗi khi xóa hồ sơ.', 'error');
    }
  };

  const handleAdminCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCompany.trim() || !newTitle.trim() || newLocIds.length === 0 || !newDate) {
      showToast('Vui lòng nhập Tên đơn vị, Tên sự kiện, Ngày và ít nhất 01 Vị trí.', 'warn');
      return;
    }
    if (!newTimeStart || !newTimeEnd || newTimeStart >= newTimeEnd) {
      showToast('Khung giờ chưa hợp lệ: Giờ bắt đầu phải nhỏ hơn Giờ kết thúc.', 'warn');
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
        `Trùng lịch tại ${conflicts[0].locationName} ngày ${formatDisplayDate(newDate)} (${conflicts[0].companyName}). Bật "Ngoại lệ chỉ đạo BGH" nếu cần ghi đè.`,
        'error'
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
        isHolidayBlock: newHolidayBlock,
        isBghOverride: newBghOverride,
        actorName,
      });

      resetCreateFormFields(todayIso);
      setCreateOpen(false);
      showToast(`Đã tạo lịch mới thành công (${created.refCode}).`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Lỗi khi tạo lịch.', 'error');
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="biz-wrap">
      <header className="biz-header biz-header-title-hide">
        <div className="biz-title-group">
          <h1>Sự kiện Doanh nghiệp</h1>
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
              className={`biz-tab ${activeTab === 'matrix' ? 'active' : ''}`}
              onClick={() => navigateTabUrl('matrix')}
            >
              Phân bổ mặt bằng
            </button>
            <button
              type="button"
              className={`biz-tab ${activeTab === 'history' ? 'active' : ''}`}
              onClick={() => navigateTabUrl('history')}
            >
              Lịch sử đăng ký ({filteredPartners.length})
            </button>
            <Link
              href="/admin/report/business/"
              className="biz-tab"
              style={{ textDecoration: 'none' }}
              title="Mở Báo cáo & Thống kê tập trung theo form chung"
            >
              Báo cáo &amp; Thống kê &rarr;
            </Link>
          </div>

          {activeTab === 'queue' && (
            <div className="biz-stat-strip" aria-label="Bộ lọc trạng thái hồ sơ">
              <button
                type="button"
                className={`biz-stat-pill ${statusFilter === 'action_upcoming' ? 'active' : ''}`}
                onClick={() => setStatusFilter('action_upcoming')}
              >
                <span>Mới &amp; Sắp tới:</span>
                <strong>{counts.actionUpcoming}</strong>
              </button>
              <button
                type="button"
                className={`biz-stat-pill ${statusFilter === 'pending' ? 'active' : ''}`}
                onClick={() => setStatusFilter('pending')}
              >
                <span>Chờ duyệt:</span>
                <strong style={{ color: '#b45309' }}>{counts.pending}</strong>
              </button>
              <button
                type="button"
                className={`biz-stat-pill ${statusFilter === 'coordinating' ? 'active' : ''}`}
                onClick={() => setStatusFilter('coordinating')}
              >
                <span>Đang phối hợp:</span>
                <strong style={{ color: '#1d4ed8' }}>{counts.coordinating}</strong>
              </button>
              {counts.needsReview > 0 && (
                <button
                  type="button"
                  className={`biz-stat-pill ${statusFilter === 'needs_review' ? 'active' : ''}`}
                  onClick={() => setStatusFilter('needs_review')}
                >
                  <span>Chờ hậu kiểm Điều 9:</span>
                  <strong style={{ color: '#dc2626' }}>{counts.needsReview}</strong>
                </button>
              )}
              <button
                type="button"
                className={`biz-stat-pill ${statusFilter === 'all' ? 'active' : ''}`}
                onClick={() => setStatusFilter('all')}
              >
                <span>Tất cả:</span>
                <strong>{counts.total}</strong>
              </button>
            </div>
          )}
        </div>

        <div className="biz-panel-body">
          {/* TAB 1 (MẶC ĐỊNH): DANH SÁCH HỒ SƠ DOANH NGHIỆP */}
          {activeTab === 'queue' && (
            <div className="wp-tab-fade">
              {counts.needsReview > 0 && statusFilter !== 'needs_review' && (
                <div
                  className="biz-banner"
                  style={{ marginBottom: 10, borderColor: '#fcd34d', borderLeftColor: '#d97706', background: '#fffbeb' }}
                >
                  <div style={{ color: '#92400e' }}>
                    Có <strong>{counts.needsReview} sự kiện đã qua ngày tổ chức</strong> chưa cập nhật đánh giá hậu kiểm Điều 9.
                  </div>
                  <button
                    type="button"
                    className="biz-btn"
                    onClick={() => setStatusFilter('needs_review')}
                  >
                    Xem danh sách hậu kiểm
                  </button>
                </div>
              )}

              <div className="biz-filters">
                <input
                  type="search"
                  className="biz-input biz-search"
                  placeholder="Tìm tên công ty, sự kiện, người liên hệ, SĐT hoặc vị trí..."
                  value={searchText}
                  onChange={(e) => setSearchText(e.target.value)}
                />
                <select
                  className="biz-select"
                  value={spaceFilter}
                  onChange={(e) => setSpaceFilter(e.target.value as 'all' | EventSpaceCategory)}
                  aria-label="Lọc theo khu vực mặt bằng"
                >
                  <option value="all">Tất cả khu vực (Bàn/Booth &amp; Backdrop)</option>
                  <option value="ban_booth">Nhóm Bàn / Booth</option>
                  <option value="backdrop">Nhóm Backdrop</option>
                </select>
                <button
                  type="button"
                  className="biz-btn biz-btn-primary"
                  style={{ marginLeft: 'auto' }}
                  onClick={() => openCreateModalFor(todayIso)}
                >
                  + Tạo lịch / Khóa lễ
                </button>
              </div>

              {loading ? (
                <div style={{ padding: 20, fontSize: 13, color: '#64748b' }}>
                  Đang tải danh sách hồ sơ...
                </div>
              ) : filteredQueue.length === 0 ? (
                <div style={{ padding: 20, fontSize: 13, color: '#64748b' }}>
                  Không có hồ sơ nào khớp điều kiện lọc hiện tại. Chọn mục &ldquo;Tất cả&rdquo; ở góc trên để xem toàn bộ lịch sử.
                </div>
              ) : (
                <>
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
                          <th className="biz-col-event">Doanh nghiệp</th>
                          <th className="biz-col-loc">Vị trí đặt</th>
                          <th className="biz-col-status">Trạng thái</th>
                          <th className="biz-col-action">Xử lý</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredQueue.map((rec) => {
                          const st = STATUS_STYLES[rec.status];
                          const dayType = getDateDayType(rec.date);
                          const calModifier =
                            dayType === 'sun' ? 'is-sun' : dayType === 'sat' ? 'is-sat' : '';
                          const isFreshNew = isFreshNewSubmission(rec, nowMs);
                          return (
                            <tr key={rec.id} className={isFreshNew ? 'biz-row-new' : undefined}>
                              <td className="biz-col-time">
                                <div className={`biz-cal-card ${calModifier}`}>
                                  <div className="biz-cal-head">{formatWeekdayVi(rec.date)}</div>
                                  <div className="biz-cal-date">{formatDisplayDate(rec.date)}</div>
                                  <div className="biz-cal-time">
                                    {rec.timeStart}–{rec.timeEnd}
                                  </div>
                                </div>
                              </td>
                              <td className="biz-col-event">
                                <div style={{ fontWeight: 700, fontSize: 13.5, color: '#0f172a', lineHeight: 1.35, display: 'flex', alignItems: 'center', gap: 7 }}>
                                  {isFreshNew && (
                                    <span
                                      className="biz-new-dot"
                                      title="Hồ sơ mới gửi về (đang chờ tiếp nhận)"
                                      aria-label="Hồ sơ mới gửi về"
                                    />
                                  )}
                                  <span>{rec.companyName}</span>
                                </div>
                                <div style={{ fontSize: 12.5, fontWeight: 500, color: '#334155', marginTop: 3, lineHeight: 1.4 }}>
                                  {rec.eventTitle}
                                </div>
                                {(rec.contactName || rec.contactPhone) && (
                                  <div style={{ fontSize: 11.5, color: '#64748b', marginTop: 4 }}>
                                    {rec.contactName || 'Liên hệ'}
                                    {rec.contactPhone ? (
                                      <>
                                        {' · '}
                                        <a href={`tel:${rec.contactPhone}`} className="biz-inline-link">
                                          {rec.contactPhone}
                                        </a>
                                      </>
                                    ) : null}
                                  </div>
                                )}
                                {(rec.isRushRequest ||
                                  rec.needsConstructionOrPower ||
                                  rec.needsThreePartySign ||
                                  rec.hasSamplingFood ||
                                  (companyRiskMap.get(rec.companyName.trim().toLowerCase())?.violations || 0) > 0 ||
                                  (companyRiskMap.get(rec.companyName.trim().toLowerCase())?.reminders || 0) > 0 ||
                                  (rec.scanDeliveryMethod === 'drive' && rec.scanDriveUrl)) && (
                                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 6 }}>
                                    {rec.isRushRequest && (
                                      <span className="biz-badge biz-tag-danger">Gấp (&lt; 10 ngày)</span>
                                    )}
                                    {(companyRiskMap.get(rec.companyName.trim().toLowerCase())?.violations || 0) > 0 && (
                                      <span className="biz-badge biz-tag-danger">
                                        Lịch sử vi phạm Điều 9
                                      </span>
                                    )}
                                    {(companyRiskMap.get(rec.companyName.trim().toLowerCase())?.violations || 0) === 0 &&
                                      (companyRiskMap.get(rec.companyName.trim().toLowerCase())?.reminders || 0) > 0 && (
                                        <span className="biz-badge biz-tag-warn">
                                          Từng nhắc nhở Điều 9
                                        </span>
                                      )}
                                    {(rec.needsConstructionOrPower || rec.needsThreePartySign) && (
                                      <span className="biz-badge biz-tag-warn">Ký 3 bên</span>
                                    )}
                                    {rec.hasSamplingFood && (
                                      <span className="biz-badge biz-tag-info">ATVSTP</span>
                                    )}
                                    {rec.scanDeliveryMethod === 'drive' && rec.scanDriveUrl && (
                                      <a
                                        href={rec.scanDriveUrl}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="biz-badge biz-tag-info"
                                        style={{ textDecoration: 'none' }}
                                      >
                                        Hồ sơ Drive &rarr;
                                      </a>
                                    )}
                                  </div>
                                )}
                              </td>
                              <td className="biz-col-loc">
                                <div className="biz-queue-loc-list">
                                  {rec.locationIds.map((id) => (
                                    <span key={id} className="biz-loc-pill">
                                      {getLocationShortName(id)}
                                    </span>
                                  ))}
                                </div>
                                <div className="biz-queue-setup">
                                  {SETUP_FORMAT_LABELS[rec.setupFormat]}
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
                                  {STATUS_LABELS[rec.status]}
                                </span>
                                {rec.assignedCoordinator && (
                                  <div className="biz-queue-coord">
                                    Phụ trách: {rec.assignedCoordinator}
                                  </div>
                                )}
                              </td>
                              <td className="biz-col-action">
                                <div className="biz-queue-actions">
                                  <button
                                    type="button"
                                    className="biz-btn biz-btn-primary"
                                    onClick={() => openDetailModal(rec)}
                                  >
                                    Xem &amp; Xử lý
                                  </button>
                                  {rec.status === 'pending' && (
                                    <button
                                      type="button"
                                      className="biz-btn"
                                      disabled={savingEdit}
                                      onClick={() => handleQuickStatusChange(rec, 'approved')}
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

                  <div className="biz-mobile-cards">
                    {filteredQueue.map((rec) => {
                      const st = STATUS_STYLES[rec.status];
                      const isFreshNew = isFreshNewSubmission(rec, nowMs);
                      return (
                        <div key={rec.id} className={`biz-mobile-card ${isFreshNew ? 'is-new' : ''}`}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                            <strong>{formatDisplayDate(rec.date)} ({rec.timeStart}–{rec.timeEnd})</strong>
                            <span
                              className="biz-badge"
                              style={{ background: st.bg, color: st.text, borderColor: st.border }}
                            >
                              {STATUS_LABELS[rec.status]}
                            </span>
                          </div>
                          <div style={{ fontWeight: 700, fontSize: 14, display: 'flex', alignItems: 'center', gap: 7 }}>
                            {isFreshNew && (
                              <span
                                className="biz-new-dot"
                                title="Hồ sơ mới gửi về (đang chờ tiếp nhận)"
                                aria-label="Hồ sơ mới gửi về"
                              />
                            )}
                            <span>{rec.companyName}</span>
                          </div>
                          <div style={{ fontSize: 12.5, color: '#475569' }}>{rec.eventTitle}</div>
                          {(rec.isRushRequest || rec.needsThreePartySign) && (
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                              {rec.isRushRequest && (
                                <span className="biz-badge biz-tag-danger">Gấp (&lt; 10 ngày)</span>
                              )}
                              {rec.needsThreePartySign && (
                                <span className="biz-badge biz-tag-warn">Ký 3 bên</span>
                              )}
                            </div>
                          )}
                          <div>
                            {rec.locationIds.map((id) => (
                              <span key={id} className="biz-loc-pill">
                                {getLocationShortName(id)}
                              </span>
                            ))}
                          </div>
                          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                            <button
                              type="button"
                              className="biz-btn biz-btn-primary"
                              style={{ flex: 1 }}
                              onClick={() => openDetailModal(rec)}
                            >
                              Xem &amp; Xử lý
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
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </div>
          )}

          {/* TAB 2: PHÂN BỔ MẶT BẰNG (HIỆN TẠI & TƯƠNG LAI) */}
          {activeTab === 'matrix' && (
            <>
              <div className="biz-filters" style={{ marginBottom: 10 }}>
                <input
                  type="search"
                  className="biz-input biz-search"
                  placeholder="Lọc nhanh tên công ty, sự kiện hoặc SĐT trên bảng lịch..."
                  value={searchText}
                  onChange={(e) => setSearchText(e.target.value)}
                />
                <span style={{ fontSize: 12, color: '#64748b' }}>
                  Điều phối mặt bằng hiện tại &amp; sắp tới · Bấm ô trống để tạo lịch mới
                </span>
              </div>

              {loading ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10, padding: 8 }}>
                  <div className="wp-skeleton" style={{ height: 38, width: '100%' }} />
                  <div className="wp-skeleton" style={{ height: 42, width: '100%' }} />
                  <div className="wp-skeleton" style={{ height: 42, width: '96%' }} />
                  <div className="wp-skeleton" style={{ height: 42, width: '100%' }} />
                </div>
              ) : (
                <div className="biz-matrix-stage">
                  <EventScheduleMatrix
                    records={registrations}
                    spaceCategory={matrixSpace}
                    onSpaceCategoryChange={setMatrixSpace}
                    periodMode={periodMode}
                    onPeriodModeChange={setPeriodMode}
                    anchorDate={anchorDate}
                    onAnchorDateChange={setAnchorDate}
                    onlyBookedDays={onlyBookedDays}
                    onOnlyBookedDaysChange={setOnlyBookedDays}
                    searchQuery={searchText}
                    isAdmin
                    onSelectRecord={(rec) => {
                      const full = registrations.find((x) => x.id === rec.id);
                      if (full) {
                        openDetailModal(full);
                      }
                    }}
                    onSelectEmptyCell={(iso, locId) => openCreateModalFor(iso, locId)}
                  />
                </div>
              )}
            </>
          )}

          {/* TAB 3: LỊCH SỬ ĐĂNG KÝ */}
          {activeTab === 'history' && (
            <div className="wp-tab-fade" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div className="biz-filters" style={{ marginBottom: 0 }}>
                <input
                  type="search"
                  className="biz-input biz-search"
                  placeholder="Tìm tên doanh nghiệp, sự kiện gần nhất, SĐT hoặc email..."
                  value={partnerSearch}
                  onChange={(e) => setPartnerSearch(e.target.value)}
                />
                <select
                  className="biz-select"
                  value={historyYear}
                  onChange={(e) =>
                    navigateTabUrl('history', {
                      year: e.target.value,
                      month: historyMonth,
                      replace: true,
                    })
                  }
                  aria-label="Lọc theo năm"
                >
                  <option value="all">Tất cả năm</option>
                  {availableYears.map((y) => (
                    <option key={y} value={y}>
                      Năm {y}
                    </option>
                  ))}
                </select>
                <select
                  className="biz-select"
                  value={historyMonth}
                  onChange={(e) =>
                    navigateTabUrl('history', {
                      year: historyYear,
                      month: e.target.value,
                      replace: true,
                    })
                  }
                  aria-label="Lọc theo tháng"
                >
                  <option value="all">Tất cả tháng</option>
                  {MONTH_OPTIONS.map((m) => (
                    <option key={m.value} value={m.value}>
                      {m.label}
                    </option>
                  ))}
                </select>
                <select
                  className="biz-select"
                  value={historySort}
                  onChange={(e) => setHistorySort(e.target.value as HistorySortKey)}
                  aria-label="Sắp xếp danh sách"
                >
                  <option value="name_asc">Tên doanh nghiệp A &rarr; Z</option>
                  <option value="name_desc">Tên doanh nghiệp Z &rarr; A</option>
                  <option value="latest_desc">Thời gian mới nhất trước</option>
                  <option value="latest_asc">Thời gian cũ nhất trước</option>
                  <option value="count_desc">Số lần đăng ký nhiều nhất</option>
                </select>
                {(historyYear !== currentYear ||
                  historyMonth !== currentMonth ||
                  partnerSearch.trim()) && (
                  <button
                    type="button"
                    className="biz-btn"
                    onClick={() => {
                      setPartnerSearch('');
                      navigateTabUrl('history', {
                        year: currentYear,
                        month: currentMonth,
                        replace: true,
                      });
                    }}
                  >
                    Tháng hiện tại
                  </button>
                )}
              </div>

              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, flexWrap: 'wrap', gap: 6 }}>
                  <h3 style={{ margin: 0, fontSize: 14 }}>
                    Doanh nghiệp đã tổ chức &amp; Đánh giá hợp tác
                    {historyYear !== 'all' || historyMonth !== 'all'
                      ? ` (${historyMonth !== 'all' ? `Tháng ${historyMonth}` : 'Cả năm'}${
                          historyYear !== 'all' ? `/${historyYear}` : ''
                        })`
                      : ''}
                  </h3>
                  <span style={{ fontSize: 11.5, color: '#64748b' }}>
                    Chỉ hiển thị các sự kiện đã qua / đã kết thúc · Bấm vào dòng để cập nhật đánh giá Điều 9
                  </span>
                </div>
                <div className="biz-table-wrap">
                  <table className="biz-table biz-history-table">
                    <colgroup>
                      <col style={{ width: 56 }} />
                      <col style={{ width: '25%' }} />
                      <col style={{ width: 84 }} />
                      <col />
                      <col style={{ width: '19%' }} />
                      <col style={{ width: 132 }} />
                    </colgroup>
                    <thead>
                      <tr>
                        <th style={{ textAlign: 'center' }}>STT</th>
                        <th>
                          <button
                            type="button"
                            className="biz-th-sort-btn"
                            onClick={() =>
                              setHistorySort((prev) =>
                                prev === 'name_asc' ? 'name_desc' : 'name_asc'
                              )
                            }
                            title="Bấm để sắp xếp theo chữ cái ABC"
                          >
                            <span>Đơn vị / Doanh nghiệp</span>
                            <span
                              className={`biz-sort-pill ${
                                historySort === 'name_asc' || historySort === 'name_desc'
                                  ? 'active'
                                  : ''
                              }`}
                            >
                              {historySort === 'name_asc'
                                ? 'A-Z'
                                : historySort === 'name_desc'
                                ? 'Z-A'
                                : 'ABC'}
                            </span>
                          </button>
                        </th>
                        <th style={{ textAlign: 'center' }}>Số lần</th>
                        <th>
                          <button
                            type="button"
                            className="biz-th-sort-btn"
                            onClick={() =>
                              setHistorySort((prev) =>
                                prev === 'latest_desc' ? 'latest_asc' : 'latest_desc'
                              )
                            }
                            title="Bấm để sắp xếp theo thời gian mới nhất hoặc cũ nhất"
                          >
                            <span>Lần tổ chức gần nhất</span>
                            <span
                              className={`biz-sort-pill ${
                                historySort === 'latest_desc' || historySort === 'latest_asc'
                                  ? 'active'
                                  : ''
                              }`}
                            >
                              {historySort === 'latest_desc'
                                ? 'Mới nhất'
                                : historySort === 'latest_asc'
                                ? 'Cũ nhất'
                                : 'Thời gian'}
                            </span>
                          </button>
                        </th>
                        <th>Liên hệ</th>
                        <th style={{ textAlign: 'center' }}>Đánh giá</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredPartners.length === 0 ? (
                        <tr>
                          <td colSpan={6} style={{ textAlign: 'center', padding: 20, color: '#64748b' }}>
                            Chưa có sự kiện đã tổ chức nào trong khoảng thời gian đã chọn.
                          </td>
                        </tr>
                      ) : (
                        filteredPartners.slice(0, 150).map((p, index) => (
                          <tr
                            key={p.companyName}
                            className="biz-row-clickable"
                            onClick={() => {
                              const rec =
                                registrations.find((x) => x.id === p.priorityId) ||
                                registrations.find((x) => x.id === p.latestId);
                              if (rec) {
                                openDetailModal(rec);
                              }
                            }}
                          >
                            <td style={{ textAlign: 'center', color: '#64748b', fontWeight: 600 }}>
                              {index + 1}
                            </td>
                            <td style={{ fontWeight: 700, color: '#0f172a' }}>{p.companyName}</td>
                            <td style={{ textAlign: 'center', fontWeight: 600 }}>{p.totalEvents}</td>
                            <td>
                              {formatDisplayDate(p.latestDate)} — {p.latestTitle}
                            </td>
                            <td onClick={(e) => e.stopPropagation()}>
                              {p.contactPhone ? (
                                <a href={`tel:${p.contactPhone}`} className="biz-inline-link">
                                  {p.contactPhone}
                                </a>
                              ) : (
                                '-'
                              )}
                              {p.contactEmail ? (
                                <div style={{ fontSize: 11.5, color: '#64748b', marginTop: 2, wordBreak: 'break-word' }}>
                                  {p.contactEmail}
                                </div>
                              ) : null}
                            </td>
                            <td style={{ textAlign: 'center' }}>
                              <span
                                className={`biz-badge ${
                                  p.worstPostStatus === 'violation'
                                    ? 'biz-tag-danger'
                                    : p.worstPostStatus === 'reminder'
                                    ? 'biz-tag-warn'
                                    : p.worstPostStatus === 'good'
                                    ? 'biz-tag-success'
                                    : ''
                                }`}
                              >
                                {POST_EVENT_STATUS_LABELS[p.worstPostStatus]}
                              </span>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* MODAL TẠO LỊCH MỚI / KHÓA NGÀY LỄ (TỪ NÚT TẠO HOẶC BẤM Ô TRỐNG TRÊN LỊCH) */}
      {createOpen && (
        <div
          className="biz-modal-backdrop"
          onClick={(e) => e.target === e.currentTarget && setCreateOpen(false)}
        >
          <div className="biz-modal">
            <div className="biz-modal-head">
              <h2 style={{ margin: 0, fontSize: 16 }}>
                Tạo Lịch Sự kiện / Khóa Ngày lễ ({formatDisplayDate(newDate)})
              </h2>
              <button type="button" className="biz-btn" onClick={() => setCreateOpen(false)}>
                Đóng
              </button>
            </div>
            <form onSubmit={handleAdminCreate}>
              <div className="biz-modal-body">
                <div className="biz-grid-2">
                  <div>
                    <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                      Tên Doanh nghiệp / Đơn vị *
                    </label>
                    <input
                      type="text"
                      list="biz-iuh-units-list"
                      className="biz-input"
                      style={{ width: '100%' }}
                      required
                      value={newCompany}
                      onChange={(e) => setNewCompany(e.target.value)}
                      placeholder="Gõ tên DN hoặc chọn Khoa / Viện IUH..."
                    />
                    <datalist id="biz-iuh-units-list">
                      {iuhUnits.map((u) => (
                        <option key={u.id} value={u.name} />
                      ))}
                    </datalist>
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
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
                    <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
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
                    <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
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
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 6 }}>
                    Chọn vị trí đặt *
                  </label>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(195px, 1fr))', gap: 6 }}>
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
                              prev.includes(loc.id)
                                ? prev.filter((x) => x !== loc.id)
                                : [...prev, loc.id]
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
                      <label style={{ display: 'block', fontSize: 11.5, fontWeight: 600 }}>Chuẩn bị</label>
                      <input
                        type="time"
                        className="biz-input"
                        style={{ width: '100%' }}
                        value={newPrepStart}
                        onChange={(e) => setNewPrepStart(e.target.value)}
                      />
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: 11.5, fontWeight: 600 }}>Bắt đầu</label>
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
                      <label style={{ display: 'block', fontSize: 11.5, fontWeight: 600 }}>Kết thúc</label>
                      <input
                        type="time"
                        className="biz-input"
                        style={{ width: '100%' }}
                        value={newTimeEnd}
                        onChange={(e) => setNewTimeEnd(e.target.value)}
                      />
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: 11.5, fontWeight: 600 }}>Tháo dỡ</label>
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
                    placeholder="Ghi chú nội bộ..."
                    value={newAdminNote}
                    onChange={(e) => setNewAdminNote(e.target.value)}
                  />
                </div>

                <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', fontSize: 12.5 }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <input
                      type="checkbox"
                      checked={newNeedsPower}
                      onChange={(e) => setNewNeedsPower(e.target.checked)}
                    />
                    Có thi công / điện (Ký 3 bên)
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
                    Khóa ngày nghỉ lễ / Sự kiện Trường
                  </label>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <input
                      type="checkbox"
                      checked={newBghOverride}
                      onChange={(e) => setNewBghOverride(e.target.checked)}
                    />
                    Ngoại lệ chỉ đạo BGH
                  </label>
                </div>
              </div>
              <div className="biz-modal-foot">
                <button type="button" className="biz-btn" onClick={() => setCreateOpen(false)}>
                  Hủy
                </button>
                <button type="submit" className="biz-btn biz-btn-primary" disabled={creating}>
                  {creating ? 'Đang lưu...' : 'Lưu lịch đã duyệt'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL CHI TIẾT HỒ SƠ, CHECKLIST QĐ 919 & XUẤT WORD / EXCEL */}
      {selected && (
        <div
          className="biz-modal-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget) void closeDetailModal();
          }}
        >
          <div className="biz-modal">
            <div className="biz-modal-head">
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', fontSize: 11.5, color: '#64748b', fontWeight: 600 }}>
                  <span>
                    {selected.refCode} · {formatDisplayDate(selected.date)} ({selected.timeStart}–{selected.timeEnd})
                    {selected.contactPhone ? ` · SĐT: ${selected.contactPhone}` : ''}
                  </span>
                  <span className="biz-badge biz-tag-info">
                    {SOURCE_LABELS[selected.source] || selected.source}
                  </span>
                  {selected.isRushRequest && (
                    <span className="biz-badge biz-tag-danger">Gấp (&lt; 10 ngày)</span>
                  )}
                </div>
                <h2 style={{ margin: '3px 0 0', fontSize: 16 }}>
                  {selected.companyName} — {selected.eventTitle}
                </h2>
              </div>
              <button type="button" className="biz-btn" onClick={() => void closeDetailModal()}>
                Đóng
              </button>
            </div>

            <div className="biz-tabs" style={{ padding: '6px 18px', borderBottom: '1px solid #e2e8f0' }}>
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
                aria-label="Tiến độ xử lý hồ sơ"
              >
                {[
                  { label: '1. Tiếp nhận', done: true },
                  {
                    label: '2. Phối hợp / BGH',
                    done: ['coordinating', 'submitted_bgh', 'approved', 'completed'].includes(selected.status),
                  },
                  {
                    label: '3. Đã duyệt',
                    done: ['approved', 'completed'].includes(selected.status),
                  },
                  {
                    label: '4. Hậu kiểm Đ9',
                    done:
                      selected.status === 'completed' ||
                      Boolean(selected.postEventStatus && selected.postEventStatus !== 'pending'),
                  },
                ].map((step) => {
                  const isStopped = selected.status === 'rejected' || selected.status === 'cancelled';
                  return (
                    <div
                      key={step.label}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 5,
                        fontSize: 11.5,
                        fontWeight: step.done ? 700 : 500,
                        color: step.done ? '#15803d' : isStopped ? '#94a3b8' : '#64748b',
                      }}
                    >
                      <span
                        style={{
                          width: 8,
                          height: 8,
                          borderRadius: '50%',
                          flexShrink: 0,
                          background: step.done ? '#16a34a' : '#cbd5e1',
                        }}
                      />
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {step.label}
                      </span>
                    </div>
                  );
                })}
              </div>

              {modalTab === 'info' && (
                <>
                  {(companyRiskMap.get(selected.companyName.trim().toLowerCase())?.violations || 0) > 0 && (
                    <div
                      className="biz-banner"
                      style={{ borderColor: '#fecaca', borderLeftColor: '#dc2626', background: '#fef2f2', color: '#991b1b' }}
                    >
                      <div>
                        <strong>Cảnh báo lịch sử Điều 9:</strong> Đơn vị này từng có{' '}
                        <strong>
                          {companyRiskMap.get(selected.companyName.trim().toLowerCase())?.violations} lần vi phạm
                        </strong>{' '}
                        trong lịch sử tổ chức. Cân nhắc kỹ trước khi phê duyệt mặt bằng.
                      </div>
                    </div>
                  )}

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

                  {(selected.status === 'rejected' || selected.status === 'cancelled') && (
                    <div>
                      <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4, color: '#991b1b' }}>
                        Lý do {selected.status === 'rejected' ? 'từ chối' : 'hủy lịch'} công khai * (hiển thị khi doanh nghiệp tra cứu)
                      </label>
                      <input
                        type="text"
                        className="biz-input"
                        style={{ width: '100%', borderColor: '#fca5a5' }}
                        value={selected.statusReason || ''}
                        onChange={(e) =>
                          setSelected({ ...selected, statusReason: e.target.value })
                        }
                        placeholder="VD: Trùng sự kiện cấp Trường / Chưa bổ sung bản cam kết an toàn thi công..."
                      />
                    </div>
                  )}

                  <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 8, padding: 12, lineHeight: 1.55 }}>
                    <div><strong>Địa điểm:</strong> {selected.locationIds.map(getLocationName).join(', ')}</div>
                    <div><strong>Hình thức:</strong> {SETUP_FORMAT_LABELS[selected.setupFormat]} ({selected.areaSize})</div>
                    <div><strong>Liên hệ:</strong> {selected.contactName || 'Chưa cập nhật'} | SĐT: {selected.contactPhone || '-'} | Email: {selected.contactEmail || '-'}</div>
                    {((selected.supervisorName && selected.supervisorName.trim() !== (selected.contactName || '').trim()) || Boolean(selected.supervisorCccd)) && (
                      <div><strong>Giám sát đối tác:</strong> {selected.supervisorName || '-'}{selected.supervisorCccd ? ` — CCCD: ${selected.supervisorCccd}` : ''}</div>
                    )}
                    <div><strong>Nội dung chương trình:</strong> {selected.programContent}</div>
                    <div>
                      <strong>Hồ sơ bản scan:</strong>{' '}
                      {selected.scanDeliveryMethod === 'drive' && selected.scanDriveUrl ? (
                        <a
                          href={selected.scanDriveUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          style={{ color: '#21409a', fontWeight: 600, textDecoration: 'underline', wordBreak: 'break-all' }}
                        >
                          Mở link Google Drive công khai
                        </a>
                      ) : selected.scanDeliveryMethod === 'email' ? (
                        'Gửi bản scan qua Email ICC (dhcn@iuh.edu.vn)'
                      ) : (
                        'Chưa đính kèm link Drive'
                      )}
                    </div>
                    {(selected.samplingCosmetics || selected.samplingFood || selected.hasSamplingFood) && (
                      <div>
                        <strong>Phát mẫu dùng thử:</strong>{' '}
                        {[
                          selected.samplingCosmetics ? 'Hóa mỹ phẩm (Công bố & Kiểm định CL)' : '',
                          selected.samplingFood || (selected.hasSamplingFood && !selected.samplingCosmetics)
                            ? 'Đồ ăn / Thức uống (Công bố & ATVSTP)'
                            : '',
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                        {selected.samplingDetails ? ` — ${selected.samplingDetails}` : ''}
                      </div>
                    )}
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
                      Xuất nhanh Biểu mẫu Word / Excel
                    </div>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        className="biz-btn biz-btn-primary"
                        onClick={async () => {
                          const { exportCoordinationMinutesDocx } = await import('@/lib/event-docx-exporter');
                          await exportCoordinationMinutesDocx(selected);
                          logEventActivity({
                            action: 'EXPORT_DOC',
                            targetId: selected.id,
                            refCode: selected.refCode,
                            actorName,
                            details: `Xuất Biên bản vào trường (.docx) cho ${selected.refCode}`,
                            timestamp: new Date().toISOString(),
                          }).catch(() => undefined);
                          showToast(`Đã xuất Biên bản vào trường (${selected.refCode}).`, 'success');
                        }}
                      >
                        Biên bản vào trường (.docx — {selected.needsConstructionOrPower || selected.needsThreePartySign ? '3 bên ký' : '1 chữ ký'})
                      </button>
                      <button
                        type="button"
                        className="biz-btn"
                        onClick={async () => {
                          const { exportSafetyCommitmentDocx } = await import('@/lib/event-docx-exporter');
                          await exportSafetyCommitmentDocx(selected);
                          logEventActivity({
                            action: 'EXPORT_DOC',
                            targetId: selected.id,
                            refCode: selected.refCode,
                            actorName,
                            details: `Xuất Cam kết an toàn (.docx) cho ${selected.refCode}`,
                            timestamp: new Date().toISOString(),
                          }).catch(() => undefined);
                          showToast(`Đã xuất Cam kết an toàn (${selected.refCode}).`, 'success');
                        }}
                      >
                        Cam kết an toàn (.docx)
                      </button>
                      <button
                        type="button"
                        className="biz-btn"
                        onClick={async () => {
                          const { exportEventPersonnelXlsx } = await import('@/lib/event-docx-exporter');
                          await exportEventPersonnelXlsx(selected);
                          logEventActivity({
                            action: 'EXPORT_DOC',
                            targetId: selected.id,
                            refCode: selected.refCode,
                            actorName,
                            details: `Xuất DS Nhân sự (.xlsx) cho ${selected.refCode}`,
                            timestamp: new Date().toISOString(),
                          }).catch(() => undefined);
                          showToast(`Đã xuất DS Nhân sự (${selected.refCode}).`, 'success');
                        }}
                      >
                        DS Nhân sự (.xlsx)
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>

            <div className="biz-modal-foot">
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="biz-btn biz-btn-danger"
                  onClick={() => void handleDeleteRecord(selected)}
                >
                  Xóa hồ sơ
                </button>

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
