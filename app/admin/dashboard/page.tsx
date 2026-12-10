'use client';

import '../report/report.css';
import './exec-dashboard.css';
import Link from 'next/link';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { collection, getDocs, limit, onSnapshot, orderBy, query } from 'firebase/firestore';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { isAuthorizedIccUser } from '@/lib/admin-auth-guard';
import {
  EVENT_LOGS_COLLECTION,
  STATUS_LABELS,
  formatDisplayDate,
  getTodayIso,
} from '@/lib/event-booking-constants';
import { subscribeAdminRegistrations } from '@/lib/event-booking-service';
import type { EventActivityLog, EventRegistrationRecord } from '@/lib/event-booking-types';
import { getFirebaseAuth, getFirebaseDb } from '@/lib/firebase';
import { LED_STATUS_LABELS } from '@/lib/led-booking-constants';
import { subscribeLedBookingsAdmin, type LedBookingRecord } from '@/lib/led-booking-service';
import { calcLedDurationMinutes } from '@/lib/led-booking-constants';
import { PHOTO_STATUS_LABELS } from '@/lib/photo-booking-constants';
import {
  subscribePhotoBookingsAdmin,
  type PhotoBookingRecord,
} from '@/lib/photo-booking-service';
import { fetchLiveJsonData } from '@/lib/live-data-fetcher';
import { fetchMonthEventsFromGoogleSheet, processPhotoEvents } from '@/lib/photo-sheet-fetcher';
import { useReportPeriodState } from '../report/_components/ReportSectionShell';
import type { IUHNewsItem } from '../report/_components/NewsWebsiteReport';

const MONTH_LABELS = Array.from({ length: 12 }, (_, idx) => `Tháng ${String(idx + 1).padStart(2, '0')}`);

interface TaskSummaryState {
  doing: number;
  dueHigh: number;
  monthTotal: number;
  monthCompleted: number;
  monthOnTime: number;
  monthOverdue: number;
}

interface AttentionQueueItem {
  id: string;
  priorityScore: number;
  module: 'biz' | 'led' | 'photo';
  moduleLabel: string;
  tagLabel: string;
  tagTone: 'danger' | 'warn' | 'info' | 'success';
  title: string;
  subtitle: string;
  dateLabel: string;
  href: string;
}

interface DataStreamEvent {
  id: string;
  sortKey: string;
  module: 'biz' | 'led' | 'photo' | 'news';
  moduleLabel: string;
  title: string;
  detail: string;
  timeDisplay: string;
  href: string;
}

function formatIsoStampShort(raw?: string): string {
  if (!raw) return '--';
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return formatDisplayDate(raw);
  const dt = new Date(raw);
  if (Number.isNaN(dt.getTime())) return raw.slice(0, 16);
  const dd = String(dt.getDate()).padStart(2, '0');
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const hh = String(dt.getHours()).padStart(2, '0');
  const min = String(dt.getMinutes()).padStart(2, '0');
  return `${hh}:${min} · ${dd}/${mm}`;
}

export default function ExecutiveDashboardPage() {
  const todayIso = getTodayIso();
  const { selMonth, setSelMonth, selYear, setSelYear } = useReportPeriodState();
  const mNum = selMonth + 1;
  const monthStr = String(mNum).padStart(2, '0');
  const yearStr = String(selYear);
  const periodPrefix = `${yearStr}-${monthStr}`;

  const [user, setUser] = useState<User | null>(null);
  const [authChecked, setAuthChecked] = useState(false);

  // Realtime Firestore Streams
  const [bizRecords, setBizRecords] = useState<EventRegistrationRecord[]>([]);
  const [ledRecords, setLedRecords] = useState<LedBookingRecord[]>([]);
  const [photoRecords, setPhotoRecords] = useState<PhotoBookingRecord[]>([]);
  const [activityLogs, setActivityLogs] = useState<EventActivityLog[]>([]);
  const [rawTasks, setRawTasks] = useState<Array<Record<string, unknown>>>([]);

  // External & Monthly Batch Feeds (Photo Google Sheet, Website JSON, Union)
  const [loadingFeeds, setLoadingFeeds] = useState(false);
  const [photoStats, setPhotoStats] = useState({ events: 0, sessions: 0 });
  const [newsList, setNewsList] = useState<IUHNewsItem[]>([]);
  const [unionStats, setUnionStats] = useState({ total: 0, cost: 0, members: 0 });

  useEffect(() => {
    const auth = getFirebaseAuth();
    return onAuthStateChanged(auth, (u) => {
      setUser(isAuthorizedIccUser(u) ? u : null);
      setAuthChecked(true);
    });
  }, []);

  // Realtime Firestore Listeners for Operational Streams
  useEffect(() => {
    if (!authChecked || !user) return;
    const db = getFirebaseDb();

    const unsubBiz = subscribeAdminRegistrations(
      (items) => setBizRecords(items),
      (err) => console.warn('[Dashboard] Business listener warning:', err.message),
    );

    const unsubLed = subscribeLedBookingsAdmin(
      (items) => setLedRecords(items),
      (err) => console.warn('[Dashboard] LED listener warning:', err.message),
    );

    const unsubPhoto = subscribePhotoBookingsAdmin(
      (items) => setPhotoRecords(items),
      (err) => console.warn('[Dashboard] Photo booking listener warning:', err.message),
    );

    const qLogs = query(
      collection(db, EVENT_LOGS_COLLECTION),
      orderBy('timestamp', 'desc'),
      limit(12),
    );
    const unsubLogs = onSnapshot(
      qLogs,
      (snap) => {
        setActivityLogs(
          snap.docs.map((d) => ({ ...(d.data() as EventActivityLog), id: d.id })),
        );
      },
      (err) => console.warn('[Dashboard] Activity log listener warning:', err.message),
    );

    const unsubTasks = onSnapshot(
      collection(db, 'users', user.uid, 'tasks'),
      (snap) => {
        setRawTasks(
          snap.docs
            .map((d) => d.data() as Record<string, unknown>)
            .filter((t) => !t.deletedAt),
        );
      },
      (err) => console.warn('[Dashboard] Tasks listener warning:', err.message),
    );

    return () => {
      unsubBiz();
      unsubLed();
      unsubPhoto();
      unsubLogs();
      unsubTasks();
    };
  }, [authChecked, user]);

  // Period-Scoped External Feeds (Photo Google Sheet + Website JSON + Union)
  const loadMonthlyFeeds = useCallback(async (forceRefresh = false) => {
    if (!user) return;
    setLoadingFeeds(true);
    const db = getFirebaseDb();
    try {
      const [photoRes, newsRes, unionRes] = await Promise.allSettled([
        fetchMonthEventsFromGoogleSheet(selYear, mNum),
        fetchLiveJsonData<IUHNewsItem>('iuh_news.json', { forceRefresh }),
        Promise.all([
          getDocs(collection(db, 'users', user.uid, 'union_activities')),
          getDocs(collection(db, 'users', user.uid, 'union_members')),
        ]),
      ]);

      if (photoRes.status === 'fulfilled') {
        const processed = processPhotoEvents(photoRes.value, selYear, mNum, 'all');
        setPhotoStats({ events: processed.length, sessions: photoRes.value.length });
      }
      if (newsRes.status === 'fulfilled') {
        setNewsList(newsRes.value);
      }
      if (unionRes.status === 'fulfilled') {
        const [actSnap, memSnap] = unionRes.value;
        let uTotal = 0;
        let uCost = 0;
        actSnap.docs.forEach((d) => {
          const data = d.data();
          if (data.year === selYear && data.month === mNum) {
            uTotal += 1;
            uCost += Number(data.cost || 0);
          }
        });
        setUnionStats({ total: uTotal, cost: uCost, members: memSnap.docs.length });
      }
    } finally {
      setLoadingFeeds(false);
    }
  }, [user, selYear, mNum]);

  useEffect(() => {
    if (!authChecked || !user) return;
    const raf = requestAnimationFrame(() => {
      void loadMonthlyFeeds();
    });
    return () => cancelAnimationFrame(raf);
  }, [authChecked, user, loadMonthlyFeeds]);

  // Derived Real-time Operational Pipeline Metrics + Period Summary
  const metrics = useMemo(() => {
    const validBiz = bizRecords.filter((r) => !r.isHolidayBlock && /^\d{4}-\d{2}/.test(r.date));
    let bizPending = 0;
    let bizCoordinating = 0;
    let bizApprovedUpcoming = 0;
    let bizRushPending = 0;
    let bizMonthTotal = 0;
    let bizMonthProcessed = 0;
    let bizMonthApproved = 0;
    const bizMonthCompanies = new Set<string>();

    for (const r of validBiz) {
      if (r.status === 'pending') {
        bizPending += 1;
        if (r.isRushRequest) bizRushPending += 1;
      } else if (r.status === 'coordinating' || r.status === 'submitted_bgh') {
        bizCoordinating += 1;
      } else if (r.status === 'approved' && r.date >= todayIso) {
        bizApprovedUpcoming += 1;
      }

      if (r.date.startsWith(periodPrefix)) {
        bizMonthTotal += 1;
        if (r.status !== 'pending') bizMonthProcessed += 1;
        if (r.status === 'approved' || r.status === 'completed') bizMonthApproved += 1;
        const cKey = r.companyName.trim().toLowerCase();
        if (cKey) bizMonthCompanies.add(cKey);
      }
    }

    let ledPending = 0;
    let ledRejected = 0;
    let ledTodayApproved = 0;
    let ledMonthTotal = 0;
    let ledMonthProcessed = 0;
    let ledMonthApproved = 0;
    let ledMonthMinutes = 0;
    const ledMonthUnits = new Set<string>();

    for (const b of ledRecords) {
      if (b.status === 'pending') ledPending += 1;
      else if (b.status === 'rejected') ledRejected += 1;
      if (b.date === todayIso && b.status === 'approved') ledTodayApproved += 1;

      if (b.date.startsWith(periodPrefix)) {
        ledMonthTotal += 1;
        if (b.status !== 'pending') ledMonthProcessed += 1;
        if (b.status === 'approved') {
          ledMonthApproved += 1;
          ledMonthMinutes += calcLedDurationMinutes(b.timeStart, b.timeEnd);
        }
        const uKey = b.unitName.trim().toLowerCase();
        if (uKey) ledMonthUnits.add(uKey);
      }
    }

    const taskStats: TaskSummaryState = {
      doing: 0,
      dueHigh: 0,
      monthTotal: 0,
      monthCompleted: 0,
      monthOnTime: 0,
      monthOverdue: 0,
    };
    for (const t of rawTasks) {
      const status = String(t.status || '');
      const dateStr = String(t.endDate || t.startDate || t.dueDate || '').slice(0, 10);
      const priority = String(t.priority || '');
      const isDone = status === 'done' || status === 'completed';
      if (!isDone) {
        taskStats.doing += 1;
        if (dateStr && dateStr < todayIso) {
          taskStats.monthOverdue += 1;
        }
        if (
          (dateStr && dateStr <= todayIso) ||
          priority === 'high' ||
          priority === 'urgent' ||
          priority === 'Khẩn cấp' ||
          priority === 'Quan trọng'
        ) {
          taskStats.dueHigh += 1;
        }
      }
      if (dateStr.startsWith(periodPrefix)) {
        taskStats.monthTotal += 1;
        if (isDone) {
          taskStats.monthCompleted += 1;
          const completedAtRaw = typeof t.completedAt === 'string' ? t.completedAt : '';
          let doneKey = '';
          if (completedAtRaw) {
            const dObj = new Date(completedAtRaw);
            if (!Number.isNaN(dObj.getTime())) {
              doneKey = [
                dObj.getFullYear(),
                String(dObj.getMonth() + 1).padStart(2, '0'),
                String(dObj.getDate()).padStart(2, '0'),
              ].join('-');
            }
          }
          if (!doneKey || !dateStr || doneKey <= dateStr) {
            taskStats.monthOnTime += 1;
          }
        }
      }
    }

    let photoPending = 0;
    let photoApprovedUpcoming = 0;
    let photoCompletedMonth = 0;
    let photoMonthTotal = 0;
    let photoMonthProcessed = 0;

    for (const p of photoRecords) {
      if (p.status === 'pending') photoPending += 1;
      else if (p.status === 'approved' && p.date >= todayIso) photoApprovedUpcoming += 1;
      if (p.date.startsWith(periodPrefix)) {
        photoMonthTotal += 1;
        if (p.status !== 'pending') photoMonthProcessed += 1;
        if (p.status === 'completed') photoCompletedMonth += 1;
      }
    }

    const monthNews = newsList.filter((i) => i.date?.startsWith(periodPrefix));
    const newsViews = monthNews.reduce((sum, i) => sum + (i.views || 0), 0);

    return {
      biz: {
        pending: bizPending,
        coordinating: bizCoordinating,
        approvedUpcoming: bizApprovedUpcoming,
        rushPending: bizRushPending,
        monthTotal: bizMonthTotal,
        monthProcessedPct:
          bizMonthTotal > 0 ? Math.round((bizMonthProcessed / bizMonthTotal) * 100) : 0,
        monthApproved: bizMonthApproved,
        monthCompanies: bizMonthCompanies.size,
        activeTotal: bizPending + bizCoordinating + bizApprovedUpcoming,
      },
      led: {
        pending: ledPending,
        rejected: ledRejected,
        todayApproved: ledTodayApproved,
        monthTotal: ledMonthTotal,
        monthProcessedPct:
          ledMonthTotal > 0 ? Math.round((ledMonthProcessed / ledMonthTotal) * 100) : 0,
        monthApproved: ledMonthApproved,
        monthHours: Math.round((ledMonthMinutes / 60) * 10) / 10,
        monthUnits: ledMonthUnits.size,
      },
      photo: {
        pending: photoPending,
        approvedUpcoming: photoApprovedUpcoming,
        completedMonth: photoCompletedMonth,
        monthTotal: photoMonthTotal,
        monthProcessedPct:
          photoMonthTotal > 0 ? Math.round((photoMonthProcessed / photoMonthTotal) * 100) : 0,
      },
      tasks: taskStats,
      news: {
        total: monthNews.length,
        news: monthNews.filter((i) => i.type === 'tin_tuc').length,
        notify: monthNews.filter((i) => i.type === 'thong_bao').length,
        views: newsViews,
      },
    };
  }, [bizRecords, ledRecords, photoRecords, rawTasks, newsList, periodPrefix, todayIso]);

  // Unified Priority Attention Queue (Live Actions + Upcoming)
  const attentionQueue = useMemo<AttentionQueueItem[]>(() => {
    const items: AttentionQueueItem[] = [];

    for (const r of bizRecords) {
      if (r.isHolidayBlock) continue;

      if (r.status === 'pending') {
        items.push({
          id: `biz_${r.id}`,
          priorityScore: r.isRushRequest ? 100 : 85,
          module: 'biz',
          moduleLabel: 'Doanh nghiệp',
          tagLabel: r.isRushRequest ? 'Gấp <10n · Chờ duyệt' : STATUS_LABELS.pending,
          tagTone: r.isRushRequest ? 'danger' : 'warn',
          title: `${r.companyName} — ${r.eventTitle}`,
          subtitle: `${r.refCode} · ${formatDisplayDate(r.date)} (${r.timeStart}–${r.timeEnd})`,
          dateLabel: formatDisplayDate(r.date),
          href: `/admin/business/?ref=${encodeURIComponent(r.refCode)}`,
        });
      } else if (r.status === 'coordinating' || r.status === 'submitted_bgh') {
        items.push({
          id: `biz_coord_${r.id}`,
          priorityScore: 70,
          module: 'biz',
          moduleLabel: 'Doanh nghiệp',
          tagLabel: STATUS_LABELS[r.status],
          tagTone: 'info',
          title: `${r.companyName} — ${r.eventTitle}`,
          subtitle: `${r.refCode} · ${formatDisplayDate(r.date)} (${r.timeStart}–${r.timeEnd})`,
          dateLabel: formatDisplayDate(r.date),
          href: `/admin/business/?ref=${encodeURIComponent(r.refCode)}`,
        });
      } else if (r.status === 'approved' && r.date === todayIso) {
        items.push({
          id: `biz_today_${r.id}`,
          priorityScore: 90,
          module: 'biz',
          moduleLabel: 'Doanh nghiệp',
          tagLabel: 'Diễn ra hôm nay',
          tagTone: 'success',
          title: `${r.companyName} — ${r.eventTitle}`,
          subtitle: `${r.refCode} · ${r.timeStart}–${r.timeEnd}`,
          dateLabel: 'Hôm nay',
          href: `/admin/business/?ref=${encodeURIComponent(r.refCode)}`,
        });
      }
    }

    for (const b of ledRecords) {
      if (b.status === 'pending') {
        items.push({
          id: `led_${b.id}`,
          priorityScore: b.date === todayIso ? 95 : 82,
          module: 'led',
          moduleLabel: 'Màn hình LED',
          tagLabel: LED_STATUS_LABELS.pending,
          tagTone: 'warn',
          title: `${b.unitName} — ${b.programTitle}`,
          subtitle: `${b.refCode} · ${formatDisplayDate(b.date)} (${b.timeStart}–${b.timeEnd})`,
          dateLabel: b.date === todayIso ? 'Hôm nay' : formatDisplayDate(b.date),
          href: '/admin/led/',
        });
      } else if (b.status === 'rejected' && b.date >= todayIso) {
        items.push({
          id: `led_rej_${b.id}`,
          priorityScore: 74,
          module: 'led',
          moduleLabel: 'Màn hình LED',
          tagLabel: LED_STATUS_LABELS.rejected,
          tagTone: 'danger',
          title: `${b.unitName} — ${b.programTitle}`,
          subtitle: `${b.refCode} · ${b.adminNote || 'Đang chờ đơn vị gửi lại file 3328×832'}`,
          dateLabel: formatDisplayDate(b.date),
          href: '/admin/led/',
        });
      } else if (b.status === 'approved' && b.date === todayIso) {
        items.push({
          id: `led_today_${b.id}`,
          priorityScore: 88,
          module: 'led',
          moduleLabel: 'Màn hình LED',
          tagLabel: 'Phát LED hôm nay',
          tagTone: 'success',
          title: `${b.unitName} — ${b.programTitle}`,
          subtitle: `${b.refCode} · ${b.timeStart}–${b.timeEnd}`,
          dateLabel: 'Hôm nay',
          href: '/admin/led/?tab=schedule',
        });
      }
    }

    for (const p of photoRecords) {
      if (p.status === 'pending') {
        items.push({
          id: `photo_${p.id}`,
          priorityScore: p.date === todayIso ? 92 : 80,
          module: 'photo',
          moduleLabel: 'Chụp hình',
          tagLabel: PHOTO_STATUS_LABELS.pending,
          tagTone: 'warn',
          title: `${p.unitName} — ${p.eventTitle}`,
          subtitle: `${p.refCode} · ${formatDisplayDate(p.date)} (${p.timeStart}–${p.timeEnd}) · ${p.location}`,
          dateLabel: p.date === todayIso ? 'Hôm nay' : formatDisplayDate(p.date),
          href: `/admin/photo-booking/?ref=${encodeURIComponent(p.refCode)}`,
        });
      } else if (p.status === 'approved' && p.date === todayIso) {
        items.push({
          id: `photo_today_${p.id}`,
          priorityScore: 87,
          module: 'photo',
          moduleLabel: 'Chụp hình',
          tagLabel: 'Chụp hôm nay',
          tagTone: 'success',
          title: `${p.unitName} — ${p.eventTitle}`,
          subtitle: `${p.refCode} · ${p.timeStart}–${p.timeEnd} · ${p.assignedPhotographer || 'Chưa phân công'}`,
          dateLabel: 'Hôm nay',
          href: `/admin/photo-booking/?ref=${encodeURIComponent(p.refCode)}`,
        });
      }
    }

    return items
      .sort((a, b) => b.priorityScore - a.priorityScore || a.dateLabel.localeCompare(b.dateLabel))
      .slice(0, 6);
  }, [bizRecords, ledRecords, photoRecords, todayIso]);

  // Unified Live System Data Flow Stream (compact preview — full history on /admin/dashboard/logs/)
  const dataStream = useMemo<DataStreamEvent[]>(() => {
    const feed: DataStreamEvent[] = [];

    for (const log of activityLogs) {
      feed.push({
        id: `log_${log.id || log.timestamp}`,
        sortKey: log.timestamp || '',
        module: 'biz',
        moduleLabel: 'Doanh nghiệp',
        title: `${log.actorName || 'Hệ thống'} · ${log.refCode || 'Hồ sơ DN'}`,
        detail: log.details,
        timeDisplay: formatIsoStampShort(log.timestamp),
        href: log.refCode ? `/admin/business/?ref=${encodeURIComponent(log.refCode)}` : '/admin/business/',
      });
    }

    for (const b of ledRecords.slice(0, 6)) {
      const ts = b.updatedAt || b.createdAt || b.date;
      feed.push({
        id: `led_s_${b.id}`,
        sortKey: ts,
        module: 'led',
        moduleLabel: 'LED',
        title: `${b.unitName} · ${LED_STATUS_LABELS[b.status]}`,
        detail: `${b.programTitle} (${formatDisplayDate(b.date)} · ${b.timeStart}–${b.timeEnd})`,
        timeDisplay: formatIsoStampShort(ts),
        href: '/admin/led/',
      });
    }

    newsList.slice(0, 4).forEach((n, idx) => {
      feed.push({
        id: `news_s_${idx}_${n.id || n.title}`,
        sortKey: n.date || '',
        module: 'news',
        moduleLabel: 'Website',
        title: n.title,
        detail: `${n.views ? `${n.views.toLocaleString('vi-VN')} lượt xem · ` : ''}${formatDisplayDate(n.date || '')}`,
        timeDisplay: formatIsoStampShort(n.date),
        href: '/admin/report/news/',
      });
    });

    return feed.sort((a, b) => b.sortKey.localeCompare(a.sortKey)).slice(0, 5);
  }, [activityLogs, ledRecords, newsList]);

  const bizPipeDenom = Math.max(1, metrics.biz.activeTotal);
  const ledPipeDenom = Math.max(1, metrics.led.pending + metrics.led.rejected + metrics.led.monthApproved);
  const photoPipeDenom = Math.max(
    1,
    metrics.photo.pending + metrics.photo.approvedUpcoming + metrics.photo.completedMonth
  );
  const taskPct =
    metrics.tasks.monthTotal > 0
      ? Math.round((metrics.tasks.monthCompleted / metrics.tasks.monthTotal) * 100)
      : 0;
  const taskOnTimePct =
    metrics.tasks.monthCompleted > 0
      ? Math.round((metrics.tasks.monthOnTime / metrics.tasks.monthCompleted) * 100)
      : 0;

  return (
    <div className="dash-wrap">
      <div className="dash-shell">
        {/* Top Executive Bar */}
        <div className="dash-toolbar">
          <div className="dash-toolbar-left">
            <div className="dash-title-wrap">
              <h1 className="dash-title">Tổng quan Hệ thống &amp; Luồng Điều hành ICC</h1>
              <p className="dash-subtitle">
                <span className="dash-live-dot" aria-hidden="true" />
                <span>
                  Giám sát thời gian thực 6 phân hệ · Hôm nay {formatDisplayDate(todayIso)}
                </span>
              </p>
            </div>
          </div>

          <div className="dash-toolbar-right">
            <div className="rp-select-group">
              <select
                className="rp-select"
                value={selMonth}
                onChange={(e) => setSelMonth(Number(e.target.value))}
                aria-label="Chọn tháng tổng hợp"
              >
                {MONTH_LABELS.map((lbl, idx) => (
                  <option key={lbl} value={idx}>
                    {lbl}
                  </option>
                ))}
              </select>
              <select
                className="rp-select"
                value={selYear}
                onChange={(e) => setSelYear(Number(e.target.value))}
                aria-label="Chọn năm tổng hợp"
              >
                {Array.from(new Set([2025, 2026, new Date().getFullYear(), new Date().getFullYear() + 1, selYear]))
                  .sort((a, b) => a - b)
                  .map((y) => (
                  <option key={y} value={y}>
                    Năm {y}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              className="rp-btn-action"
              onClick={() => void loadMonthlyFeeds(true)}
              disabled={loadingFeeds}
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                <path d="M23 4v6h-6M1 20v-6h6" />
                <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15" />
              </svg>
              <span>{loadingFeeds ? 'Đang đồng bộ...' : 'Làm mới nguồn ngoài'}</span>
            </button>
          </div>
        </div>

        <div className="dash-body">
          {/* BLOCK 1: Live Operational Pipelines */}
          <section aria-label="Luồng dữ liệu thời gian thực">
            <div className="dash-section-head">
              <h2 className="dash-section-title">Luồng hồ sơ &amp; tác nghiệp đang vận hành</h2>
              <span className="dash-section-note">Cập nhật tự động từ Firestore</span>
            </div>

            <div className="dash-pipeline-grid">
              {/* Pipeline 1: Business Events */}
              <div className="dash-pipe-card">
                <div className="dash-pipe-top">
                  <div>
                    <h3 className="dash-pipe-name">Sự kiện Doanh nghiệp</h3>
                    <div className="dash-pipe-meta">
                      Tiếp nhận &rarr; Phối hợp BGH &rarr; Phê duyệt · Xử lý T{monthStr}:{' '}
                      <strong>{metrics.biz.monthProcessedPct}%</strong>
                    </div>
                  </div>
                  <Link href="/admin/business/" className="dash-pipe-link">
                    Điều phối &rarr;
                  </Link>
                </div>

                <div className="dash-pipe-bar" aria-hidden="true">
                  <div
                    className="dash-pipe-seg"
                    style={{
                      width: `${Math.round((metrics.biz.pending / bizPipeDenom) * 100)}%`,
                      background: '#d97706',
                    }}
                  />
                  <div
                    className="dash-pipe-seg"
                    style={{
                      width: `${Math.round((metrics.biz.coordinating / bizPipeDenom) * 100)}%`,
                      background: '#2563eb',
                    }}
                  />
                  <div
                    className="dash-pipe-seg"
                    style={{
                      width: `${Math.round((metrics.biz.approvedUpcoming / bizPipeDenom) * 100)}%`,
                      background: '#059669',
                    }}
                  />
                </div>

                <div className="dash-pipe-stages">
                  <div className={`dash-stage-pill ${metrics.biz.rushPending > 0 ? 'is-alert' : ''}`}>
                    <span>Chờ kiểm tra</span>
                    <strong style={{ color: '#b45309' }}>{metrics.biz.pending}</strong>
                  </div>
                  <div className="dash-stage-pill">
                    <span>Phối hợp / BGH</span>
                    <strong style={{ color: '#1d4ed8' }}>{metrics.biz.coordinating}</strong>
                  </div>
                  <div className="dash-stage-pill">
                    <span>Sắp diễn ra</span>
                    <strong style={{ color: '#15803d' }}>{metrics.biz.approvedUpcoming}</strong>
                  </div>
                </div>
              </div>

              {/* Pipeline 2: LED Screen */}
              <div className="dash-pipe-card">
                <div className="dash-pipe-top">
                  <div>
                    <h3 className="dash-pipe-name">Màn hình LED Nhà H (3328×832)</h3>
                    <div className="dash-pipe-meta">
                      Nhận file Drive &rarr; Kiểm chuẩn &rarr; Xử lý T{monthStr}:{' '}
                      <strong>{metrics.led.monthProcessedPct}%</strong>
                    </div>
                  </div>
                  <Link href="/admin/led/" className="dash-pipe-link">
                    Kiểm duyệt &rarr;
                  </Link>
                </div>

                <div className="dash-pipe-bar" aria-hidden="true">
                  <div
                    className="dash-pipe-seg"
                    style={{
                      width: `${Math.round((metrics.led.pending / ledPipeDenom) * 100)}%`,
                      background: '#d97706',
                    }}
                  />
                  <div
                    className="dash-pipe-seg"
                    style={{
                      width: `${Math.round((metrics.led.rejected / ledPipeDenom) * 100)}%`,
                      background: '#dc2626',
                    }}
                  />
                  <div
                    className="dash-pipe-seg"
                    style={{
                      width: `${Math.round((metrics.led.monthApproved / ledPipeDenom) * 100)}%`,
                      background: '#21409a',
                    }}
                  />
                </div>

                <div className="dash-pipe-stages">
                  <div className="dash-stage-pill">
                    <span>Chờ tiếp nhận</span>
                    <strong style={{ color: '#b45309' }}>{metrics.led.pending}</strong>
                  </div>
                  <div className={`dash-stage-pill ${metrics.led.rejected > 0 ? 'is-alert' : ''}`}>
                    <span>Yêu cầu chỉnh file</span>
                    <strong style={{ color: metrics.led.rejected > 0 ? '#dc2626' : '#475569' }}>
                      {metrics.led.rejected}
                    </strong>
                  </div>
                  <div className="dash-stage-pill">
                    <span>Phát hôm nay</span>
                    <strong style={{ color: '#15803d' }}>{metrics.led.todayApproved}</strong>
                  </div>
                  <div className="dash-stage-pill">
                    <span>Giờ phát T{monthStr}</span>
                    <strong style={{ color: '#21409a' }}>{metrics.led.monthHours}g</strong>
                  </div>
                </div>
              </div>

              {/* Pipeline 3: Photo Booking */}
              <div className="dash-pipe-card">
                <div className="dash-pipe-top">
                  <div>
                    <h3 className="dash-pipe-name">Đặt lịch Chụp hình Sự kiện</h3>
                    <div className="dash-pipe-meta">
                      Khoa/Viện đặt web (tối thiểu 7 ngày) · Xử lý T{monthStr}:{' '}
                      <strong>{metrics.photo.monthProcessedPct}%</strong>
                    </div>
                  </div>
                  <Link href="/admin/photo-booking/" className="dash-pipe-link">
                    Phân công &rarr;
                  </Link>
                </div>

                <div className="dash-pipe-bar" aria-hidden="true">
                  <div
                    className="dash-pipe-seg"
                    style={{
                      width: `${Math.round((metrics.photo.pending / photoPipeDenom) * 100)}%`,
                      background: '#d97706',
                    }}
                  />
                  <div
                    className="dash-pipe-seg"
                    style={{
                      width: `${Math.round((metrics.photo.approvedUpcoming / photoPipeDenom) * 100)}%`,
                      background: '#2563eb',
                    }}
                  />
                  <div
                    className="dash-pipe-seg"
                    style={{
                      width: `${Math.round((metrics.photo.completedMonth / photoPipeDenom) * 100)}%`,
                      background: '#059669',
                    }}
                  />
                </div>

                <div className="dash-pipe-stages">
                  <div className={`dash-stage-pill ${metrics.photo.pending > 0 ? 'is-alert' : ''}`}>
                    <span>Chờ tiếp nhận</span>
                    <strong style={{ color: '#b45309' }}>{metrics.photo.pending}</strong>
                  </div>
                  <div className="dash-stage-pill">
                    <span>Đã xếp lịch</span>
                    <strong style={{ color: '#1d4ed8' }}>{metrics.photo.approvedUpcoming}</strong>
                  </div>
                  <div className="dash-stage-pill">
                    <span>Đã trả ảnh T{monthStr}</span>
                    <strong style={{ color: '#15803d' }}>{metrics.photo.completedMonth}</strong>
                  </div>
                </div>
              </div>

              {/* Pipeline 4: Staff Personal Tasks */}
              <div className="dash-pipe-card">
                <div className="dash-pipe-top">
                  <div>
                    <h3 className="dash-pipe-name">Tiến độ Công việc Cá nhân</h3>
                    <div className="dash-pipe-meta">
                      Hoàn thành T{monthStr}/{yearStr}: <strong>{taskPct}%</strong> · Đúng tiến độ:{' '}
                      <strong>
                        {metrics.tasks.monthCompleted > 0 ? `${taskOnTimePct}%` : '--'}
                      </strong>
                    </div>
                  </div>
                  <Link href="/admin/" className="dash-pipe-link">
                    Cập nhật việc &rarr;
                  </Link>
                </div>

                <div className="dash-pipe-bar" aria-hidden="true">
                  <div
                    className="dash-pipe-seg"
                    style={{
                      width: `${taskPct}%`,
                      background: '#059669',
                    }}
                  />
                </div>

                <div className="dash-pipe-stages">
                  <div className="dash-stage-pill">
                    <span>Đúng tiến độ</span>
                    <strong style={{ color: '#15803d' }}>{metrics.tasks.monthOnTime}</strong>
                  </div>
                  <div className={`dash-stage-pill ${metrics.tasks.monthOverdue > 0 ? 'is-alert' : ''}`}>
                    <span>Quá hạn</span>
                    <strong style={{ color: metrics.tasks.monthOverdue > 0 ? '#dc2626' : '#475569' }}>
                      {metrics.tasks.monthOverdue}
                    </strong>
                  </div>
                  <div className="dash-stage-pill">
                    <span>Đang thực hiện</span>
                    <strong style={{ color: '#1d4ed8' }}>{metrics.tasks.doing}</strong>
                  </div>
                  <div className="dash-stage-pill">
                    <span>Xong / Tổng T{monthStr}</span>
                    <strong>
                      {metrics.tasks.monthCompleted}/{metrics.tasks.monthTotal}
                    </strong>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* BLOCK 2: 6-Pillar Monthly Summary */}
          <section aria-label="Tổng hợp số liệu theo tháng">
            <div className="dash-section-head">
              <h2 className="dash-section-title">
                Sản lượng 6 phân hệ — Tháng {monthStr}/{yearStr}
              </h2>
              <span className="dash-section-note">Truy cập nhanh từng báo cáo chuyên sâu</span>
            </div>

            <div className="rp-kpi-grid rp-kpi-grid-3col">
              {/* Card 1: Doanh nghiệp */}
              <div className="rp-kpi-card">
                <div className="rp-kpi-header">
                  <span className="rp-kpi-badge kpi-teal" style={{ background: '#f0fdfa', color: '#0f766e' }}>
                    Sự kiện Doanh nghiệp
                  </span>
                </div>
                <div className="rp-kpi-value">{metrics.biz.monthTotal}</div>
                <div className="rp-kpi-label">
                  Hồ sơ mặt bằng ({metrics.biz.monthCompanies} đơn vị)
                </div>
                <div className="rp-kpi-footer">
                  <span>
                    Đã duyệt / xong: <strong>{metrics.biz.monthApproved}</strong>
                  </span>
                  <div className="dash-kpi-actions">
                    <Link href="/admin/business/" className="dash-kpi-action-link dash-kpi-action-muted">
                      Điều phối
                    </Link>
                    <Link href="/admin/report/business/" className="dash-kpi-action-link">
                      Báo cáo &rarr;
                    </Link>
                  </div>
                </div>
              </div>

              {/* Card 2: LED */}
              <div className="rp-kpi-card">
                <div className="rp-kpi-header">
                  <span className="rp-kpi-badge kpi-blue">Màn hình LED</span>
                </div>
                <div className="rp-kpi-value">{metrics.led.monthTotal}</div>
                <div className="rp-kpi-label">
                  Lượt đăng ký ({metrics.led.monthHours} giờ duyệt)
                </div>
                <div className="rp-kpi-footer">
                  <span>
                    Đơn vị dùng: <strong>{metrics.led.monthUnits}</strong>
                  </span>
                  <div className="dash-kpi-actions">
                    <Link href="/admin/led/" className="dash-kpi-action-link dash-kpi-action-muted">
                      Kiểm duyệt
                    </Link>
                    <Link href="/admin/report/led/" className="dash-kpi-action-link">
                      Báo cáo &rarr;
                    </Link>
                  </div>
                </div>
              </div>

              {/* Card 3: Nhiếp ảnh */}
              <div className="rp-kpi-card">
                <div className="rp-kpi-header">
                  <span className="rp-kpi-badge kpi-purple">Nhiếp ảnh Sự kiện</span>
                </div>
                <div className="rp-kpi-value">{photoStats.events}</div>
                <div className="rp-kpi-label">Sự kiện tác nghiệp chụp ảnh</div>
                <div className="rp-kpi-footer">
                  <span>
                    Sheet: <strong>{photoStats.sessions}</strong> · Đặt web T{monthStr}:{' '}
                    <strong>{metrics.photo.monthTotal}</strong>
                  </span>
                  <div className="dash-kpi-actions">
                    <Link href="/admin/photo-booking/" className="dash-kpi-action-link dash-kpi-action-muted">
                      Đặt lịch
                    </Link>
                    <Link href="/admin/schedule/" className="dash-kpi-action-link dash-kpi-action-muted">
                      Lịch chụp
                    </Link>
                    <Link href="/admin/report/photo/" className="dash-kpi-action-link">
                      Báo cáo &rarr;
                    </Link>
                  </div>
                </div>
              </div>

              {/* Card 4: Website */}
              <div className="rp-kpi-card">
                <div className="rp-kpi-header">
                  <span className="rp-kpi-badge kpi-emerald">Website &amp; Truyền thông</span>
                </div>
                <div className="rp-kpi-value">{metrics.news.total}</div>
                <div className="rp-kpi-label">Tin bài xuất bản cổng IUH</div>
                <div className="rp-kpi-footer">
                  <span>
                    <strong>{metrics.news.views.toLocaleString('vi-VN')}</strong> lượt xem
                  </span>
                  <div className="dash-kpi-actions">
                    <Link href="/admin/news/" className="dash-kpi-action-link dash-kpi-action-muted">
                      Tin tức
                    </Link>
                    <Link href="/admin/report/news/" className="dash-kpi-action-link">
                      Báo cáo &rarr;
                    </Link>
                  </div>
                </div>
              </div>

              {/* Card 5: Cá nhân */}
              <div className="rp-kpi-card">
                <div className="rp-kpi-header">
                  <span className="rp-kpi-badge kpi-blue">Công việc Cá nhân</span>
                </div>
                <div className="rp-kpi-value">{metrics.tasks.monthCompleted}</div>
                <div className="rp-kpi-label">Đầu việc hoàn thành trong tháng</div>
                <div className="rp-kpi-footer">
                  <span>
                    Tổng tháng: <strong>{metrics.tasks.monthTotal}</strong>
                  </span>
                  <div className="dash-kpi-actions">
                    <Link href="/admin/journal/" className="dash-kpi-action-link dash-kpi-action-muted">
                      Nhật ký
                    </Link>
                    <Link href="/admin/report/personal/" className="dash-kpi-action-link">
                      Báo cáo &rarr;
                    </Link>
                  </div>
                </div>
              </div>

              {/* Card 6: Công đoàn */}
              <div className="rp-kpi-card">
                <div className="rp-kpi-header">
                  <span className="rp-kpi-badge kpi-amber">Hoạt động Công đoàn</span>
                </div>
                <div className="rp-kpi-value">{unionStats.total}</div>
                <div className="rp-kpi-label">Hoạt động sinh hoạt / chăm lo</div>
                <div className="rp-kpi-footer">
                  <span>
                    Đoàn viên: <strong>{unionStats.members}</strong>
                  </span>
                  <div className="dash-kpi-actions">
                    <Link href="/admin/union/" className="dash-kpi-action-link dash-kpi-action-muted">
                      Công đoàn
                    </Link>
                    <Link href="/admin/report/union/" className="dash-kpi-action-link">
                      Báo cáo &rarr;
                    </Link>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* BLOCK 3: Compact Attention Queue + Concise Data Flow Feed */}
          <section className="rp-grid-2" aria-label="Hàng đợi ưu tiên và dòng dữ liệu">
            <div className="rp-card">
              <div className="rp-card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <h3 className="rp-card-title">
                  Cần xử lý &amp; Hôm nay ({attentionQueue.length})
                </h3>
                <Link href="/admin/business/" className="dash-pipe-link">
                  Mở hàng đợi &rarr;
                </Link>
              </div>
              <div className="dash-feed-list">
                {attentionQueue.length === 0 ? (
                  <div style={{ padding: 16, fontSize: 12.5, color: '#64748b', textAlign: 'center' }}>
                    Không có hồ sơ tồn đọng hoặc cảnh báo khẩn nào.
                  </div>
                ) : (
                  attentionQueue.map((item) => (
                    <Link key={item.id} href={item.href} className="dash-feed-row">
                      <div className="dash-feed-main">
                        <div className="dash-feed-title">
                          <span
                            className={`dash-mod-tag ${
                              item.module === 'biz'
                                ? 'dash-mod-biz'
                                : item.module === 'photo'
                                  ? 'dash-mod-news'
                                  : 'dash-mod-led'
                            }`}
                          >
                            {item.moduleLabel}
                          </span>
                          <span
                            className={`dash-mod-tag ${
                              item.tagTone === 'danger'
                                ? 'dash-mod-danger'
                                : item.tagTone === 'warn'
                                  ? 'dash-mod-warn'
                                  : item.tagTone === 'success'
                                    ? 'dash-mod-news'
                                    : 'dash-mod-led'
                            }`}
                          >
                            {item.tagLabel}
                          </span>
                          <span className="dash-feed-text-ellipsis">{item.title}</span>
                        </div>
                        <div className="dash-feed-sub">{item.subtitle}</div>
                      </div>
                      <div className="dash-feed-time">{item.dateLabel}</div>
                    </Link>
                  ))
                )}
              </div>
            </div>

            <div className="rp-card">
              <div className="rp-card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <h3 className="rp-card-title">
                  Luồng Dữ liệu Mới nhất
                </h3>
                <Link href="/admin/dashboard/logs/" className="dash-pipe-link">
                  Xem toàn bộ Nhật ký &rarr;
                </Link>
              </div>
              <div className="dash-feed-list">
                {dataStream.length === 0 ? (
                  <div style={{ padding: 16, fontSize: 12.5, color: '#64748b', textAlign: 'center' }}>
                    Chưa có nhật ký luồng dữ liệu mới.
                  </div>
                ) : (
                  dataStream.map((ev) => (
                    <Link key={ev.id} href={ev.href} className="dash-feed-row">
                      <div className="dash-feed-main">
                        <div className="dash-feed-title">
                          <span
                            className={`dash-mod-tag ${
                              ev.module === 'biz'
                                ? 'dash-mod-biz'
                                : ev.module === 'led'
                                  ? 'dash-mod-led'
                                  : 'dash-mod-news'
                            }`}
                          >
                            {ev.moduleLabel}
                          </span>
                          <span className="dash-feed-text-ellipsis">{ev.title}</span>
                        </div>
                        <div className="dash-feed-sub">{ev.detail}</div>
                      </div>
                      <div className="dash-feed-time">{ev.timeDisplay}</div>
                    </Link>
                  ))
                )}
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
