'use client';

import '../../report/report.css';
import '../exec-dashboard.css';
import Link from 'next/link';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { collection, limit, onSnapshot, orderBy, query } from 'firebase/firestore';
import { useEffect, useMemo, useState } from 'react';
import { isAuthorizedIccUser } from '@/lib/admin-auth-guard';
import {
  EVENT_LOGS_COLLECTION,
  formatDisplayDate,
  getTodayIso,
} from '@/lib/event-booking-constants';
import type { EventActivityLog } from '@/lib/event-booking-types';
import { getFirebaseAuth, getFirebaseDb } from '@/lib/firebase';
import { LED_STATUS_LABELS } from '@/lib/led-booking-constants';
import { subscribeLedBookingsAdmin, type LedBookingRecord } from '@/lib/led-booking-service';
import { fetchLiveJsonData } from '@/lib/live-data-fetcher';
import { fetchMonthEventsFromGoogleSheet } from '@/lib/photo-sheet-fetcher';
import type { ScheduleEvent } from '@/lib/schedule-parser';
import { useReportPeriodState } from '../../report/_components/ReportSectionShell';
import type { IUHNewsItem } from '../../report/_components/NewsWebsiteReport';

type LogModuleFilter = 'all' | 'biz' | 'led' | 'photo' | 'news';
type LogScopeMode = 'month' | 'today' | 'all';
type LogSignalFilter = 'all' | 'attention' | 'completed';

interface UnifiedLogRow {
  id: string;
  sortKey: string;
  isoDateOnly: string;
  module: Exclude<LogModuleFilter, 'all'>;
  moduleLabel: string;
  signal: 'attention' | 'completed' | 'normal';
  actionTag: string;
  refOrCode: string;
  actorOrUnit: string;
  details: string;
  timeDisplay: string;
  href: string;
}

const MONTH_OPTIONS = Array.from({ length: 12 }, (_, idx) => `Tháng ${String(idx + 1).padStart(2, '0')}`);

const BIZ_ACTION_LABELS: Record<EventActivityLog['action'], string> = {
  CREATE_REGISTRATION: 'Tiếp nhận hồ sơ mới',
  UPDATE_STATUS: 'Cập nhật phê duyệt',
  UPDATE_BOOKING: 'Chỉnh sửa thông tin',
  DELETE_BOOKING: 'Xóa hồ sơ',
  IMPORT_SHEET: 'Đồng bộ Google Sheet',
  EXPORT_DOC: 'Xuất biên bản / cam kết',
  POST_EVENT_REVIEW: 'Hậu kiểm Điều 9',
};

function formatTimestampFull(raw?: string): string {
  if (!raw) return '--';
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return formatDisplayDate(raw);
  const dt = new Date(raw);
  if (Number.isNaN(dt.getTime())) return raw.slice(0, 16);
  const dd = String(dt.getDate()).padStart(2, '0');
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const yyyy = dt.getFullYear();
  const hh = String(dt.getHours()).padStart(2, '0');
  const min = String(dt.getMinutes()).padStart(2, '0');
  return `${hh}:${min} · ${dd}/${mm}/${yyyy}`;
}

function extractIsoDate(raw?: string): string {
  if (!raw) return '';
  if (/^\d{4}-\d{2}-\d{2}/.test(raw)) return raw.slice(0, 10);
  const dt = new Date(raw);
  if (Number.isNaN(dt.getTime())) return '';
  const yyyy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const dd = String(dt.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export default function WorkflowLogsPage() {
  const todayIso = getTodayIso();
  const { selMonth, setSelMonth, selYear, setSelYear } = useReportPeriodState();
  const mNum = selMonth + 1;
  const monthPrefix = `${selYear}-${String(mNum).padStart(2, '0')}`;

  const [user, setUser] = useState<User | null>(null);
  const [authChecked, setAuthChecked] = useState(false);

  const [activityLogs, setActivityLogs] = useState<EventActivityLog[]>([]);
  const [ledRecords, setLedRecords] = useState<LedBookingRecord[]>([]);
  const [photoEvents, setPhotoEvents] = useState<ScheduleEvent[]>([]);
  const [newsList, setNewsList] = useState<IUHNewsItem[]>([]);

  const [scopeMode, setScopeMode] = useState<LogScopeMode>('month');
  const [moduleFilter, setModuleFilter] = useState<LogModuleFilter>('all');
  const [signalFilter, setSignalFilter] = useState<LogSignalFilter>('all');
  const [searchText, setSearchText] = useState('');

  useEffect(() => {
    const auth = getFirebaseAuth();
    return onAuthStateChanged(auth, (u) => {
      setUser(isAuthorizedIccUser(u) ? u : null);
      setAuthChecked(true);
    });
  }, []);

  // Realtime Firestore listeners (Doanh nghiep Logs + LED Bookings)
  useEffect(() => {
    if (!authChecked || !user) return;
    const db = getFirebaseDb();

    const qLogs = query(
      collection(db, EVENT_LOGS_COLLECTION),
      orderBy('timestamp', 'desc'),
      limit(180),
    );
    const unsubLogs = onSnapshot(
      qLogs,
      (snap) => {
        setActivityLogs(
          snap.docs.map((d) => ({ ...(d.data() as EventActivityLog), id: d.id })),
        );
      },
      (err) => console.warn('[WorkflowLogs] Business logs warning:', err.message),
    );

    const unsubLed = subscribeLedBookingsAdmin(
      (items) => setLedRecords(items),
      (err) => console.warn('[WorkflowLogs] LED logs warning:', err.message),
    );

    fetchLiveJsonData<IUHNewsItem>('iuh_news.json')
      .then((items) => setNewsList(items))
      .catch((err) => console.warn('[WorkflowLogs] News feed warning:', err));

    return () => {
      unsubLogs();
      unsubLed();
    };
  }, [authChecked, user]);

  // Period-aware Photo Schedule fetch from Google Sheet
  useEffect(() => {
    if (!authChecked || !user) return;
    let cancelled = false;
    const targetYear = scopeMode === 'today' ? Number(todayIso.slice(0, 4)) : selYear;
    const targetMonth = scopeMode === 'today' ? Number(todayIso.slice(5, 7)) : mNum;

    fetchMonthEventsFromGoogleSheet(targetYear, targetMonth)
      .then((events) => {
        if (!cancelled) setPhotoEvents(events);
      })
      .catch((err) => console.warn('[WorkflowLogs] Photo sheet warning:', err));

    return () => {
      cancelled = true;
    };
  }, [authChecked, user, selYear, mNum, scopeMode, todayIso]);

  const unifiedLogs = useMemo<UnifiedLogRow[]>(() => {
    const rows: UnifiedLogRow[] = [];

    for (const log of activityLogs) {
      const lower = (log.details || '').toLowerCase();
      const isAttention =
        log.action === 'DELETE_BOOKING' ||
        log.action === 'CREATE_REGISTRATION' ||
        lower.includes('từ chối') ||
        lower.includes('hủy') ||
        lower.includes('nhắc nhở') ||
        lower.includes('vi phạm');
      const isCompleted =
        lower.includes('đã duyệt') ||
        lower.includes('nghiệm thu') ||
        log.action === 'POST_EVENT_REVIEW';

      rows.push({
        id: `biz_${log.id || log.timestamp}`,
        sortKey: log.timestamp || '',
        isoDateOnly: extractIsoDate(log.timestamp),
        module: 'biz',
        moduleLabel: 'Sự kiện DN',
        signal: isAttention ? 'attention' : isCompleted ? 'completed' : 'normal',
        actionTag: BIZ_ACTION_LABELS[log.action] || log.action,
        refOrCode: log.refCode || '--',
        actorOrUnit: log.actorName || 'Hệ thống ICC',
        details: log.details,
        timeDisplay: formatTimestampFull(log.timestamp),
        href: log.refCode
          ? `/admin/business/?ref=${encodeURIComponent(log.refCode)}`
          : '/admin/business/',
      });
    }

    for (const b of ledRecords) {
      const ts = b.updatedAt || b.createdAt || b.date;
      const isAttention = b.status === 'pending' || b.status === 'rejected' || b.status === 'cancelled';
      const isCompleted = b.status === 'approved';
      rows.push({
        id: `led_${b.id}`,
        sortKey: ts,
        isoDateOnly: extractIsoDate(ts),
        module: 'led',
        moduleLabel: 'Màn hình LED',
        signal: isAttention ? 'attention' : isCompleted ? 'completed' : 'normal',
        actionTag: LED_STATUS_LABELS[b.status] || b.status,
        refOrCode: b.refCode,
        actorOrUnit: b.unitName,
        details: `${b.programTitle} — Ngày phát ${formatDisplayDate(b.date)} (${b.timeStart}–${b.timeEnd})${
          b.adminNote ? ` · ICC: ${b.adminNote}` : ''
        }`,
        timeDisplay: formatTimestampFull(ts),
        href: '/admin/led/',
      });
    }

    photoEvents.forEach((ev, idx) => {
      const dateStr = ev.date || '';
      if (!dateStr) return;
      const crew =
        ev.assigned.length > 0
          ? ev.assigned.join(', ')
          : ev.registered.length > 0
            ? ev.registered.join(', ')
            : 'Chờ phân công';
      const timeRange = ev.start ? `${ev.start}${ev.end ? `–${ev.end}` : ''}` : 'Cả ngày';
      rows.push({
        id: `photo_${idx}_${ev.id}_${dateStr}`,
        sortKey: `${dateStr}T${ev.start || '00:00'}`,
        isoDateOnly: extractIsoDate(dateStr),
        module: 'photo',
        moduleLabel: 'Nhiếp ảnh',
        signal: ev.assigned.length > 0 ? 'completed' : 'attention',
        actionTag: ev.assigned.length > 0 ? 'Đã phân công chụp' : 'Lịch chưa gán người',
        refOrCode: timeRange,
        actorOrUnit: crew,
        details: `${ev.title}${ev.location ? ` · ${ev.location}` : ''}${ev.notes ? ` · ${ev.notes}` : ''}`,
        timeDisplay: formatDisplayDate(dateStr),
        href: '/admin/schedule/',
      });
    });

    newsList.forEach((n, idx) => {
      const ts = n.date || '';
      if (!ts) return;
      rows.push({
        id: `news_${idx}_${n.id || n.title}`,
        sortKey: ts,
        isoDateOnly: extractIsoDate(ts),
        module: 'news',
        moduleLabel: 'Website IUH',
        signal: 'completed',
        actionTag: 'Xuất bản bài viết',
        refOrCode: n.type || 'tin_tuc',
        actorOrUnit: 'Cổng thông tin IUH',
        details: `${n.title}${n.views ? ` (${n.views.toLocaleString('vi-VN')} lượt xem)` : ''}`,
        timeDisplay: formatTimestampFull(ts),
        href: '/admin/report/news/',
      });
    });

    return rows.sort((a, b) => b.sortKey.localeCompare(a.sortKey));
  }, [activityLogs, ledRecords, photoEvents, newsList]);

  // First filter by period scope (default: Month)
  const periodScopedLogs = useMemo(() => {
    return unifiedLogs.filter((row) => {
      if (scopeMode === 'month') {
        return row.isoDateOnly.startsWith(monthPrefix);
      }
      if (scopeMode === 'today') {
        return row.isoDateOnly === todayIso;
      }
      return true;
    });
  }, [unifiedLogs, scopeMode, monthPrefix, todayIso]);

  const moduleCounts = useMemo(() => {
    const c = { all: periodScopedLogs.length, biz: 0, led: 0, photo: 0, news: 0, attention: 0, completed: 0 };
    for (const r of periodScopedLogs) {
      c[r.module] += 1;
      if (r.signal === 'attention') c.attention += 1;
      else if (r.signal === 'completed') c.completed += 1;
    }
    return c;
  }, [periodScopedLogs]);

  const filteredLogs = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return periodScopedLogs.filter((row) => {
      if (moduleFilter !== 'all' && row.module !== moduleFilter) return false;
      if (signalFilter !== 'all' && row.signal !== signalFilter) return false;
      if (!q) return true;
      return (
        row.details.toLowerCase().includes(q) ||
        row.actorOrUnit.toLowerCase().includes(q) ||
        row.refOrCode.toLowerCase().includes(q) ||
        row.actionTag.toLowerCase().includes(q)
      );
    });
  }, [periodScopedLogs, moduleFilter, signalFilter, searchText]);

  const periodSubtitle =
    scopeMode === 'month'
      ? `Tháng ${String(mNum).padStart(2, '0')}/${selYear}`
      : scopeMode === 'today'
        ? `Hôm nay (${formatDisplayDate(todayIso)})`
        : 'Toàn bộ lịch sử';

  return (
    <div className="dash-wrap">
      <div className="dash-shell">
        <div className="dash-toolbar">
          <div className="dash-toolbar-left">
            <div className="dash-title-wrap">
              <h1 className="dash-title">Nhật ký Luồng Công việc &amp; Dữ liệu Hệ thống</h1>
              <p className="dash-subtitle">
                <span className="dash-live-dot" aria-hidden="true" />
                <span>Kỳ xem: {periodSubtitle} · Tổng {moduleCounts.all} biến động (cần chú ý: {moduleCounts.attention})</span>
              </p>
            </div>
          </div>

          <div className="dash-toolbar-right">
            <div className="rp-select-group">
              <select
                className="rp-select"
                value={scopeMode}
                onChange={(e) => setScopeMode(e.target.value as LogScopeMode)}
                aria-label="Phạm vi thời gian"
              >
                <option value="month">Theo Tháng</option>
                <option value="today">Hôm nay</option>
                <option value="all">Toàn bộ lịch sử</option>
              </select>

              {scopeMode === 'month' && (
                <>
                  <select
                    className="rp-select"
                    value={selMonth}
                    onChange={(e) => setSelMonth(Number(e.target.value))}
                    aria-label="Chọn tháng"
                  >
                    {MONTH_OPTIONS.map((lbl, idx) => (
                      <option key={lbl} value={idx}>
                        {lbl}
                      </option>
                    ))}
                  </select>
                  <select
                    className="rp-select"
                    value={selYear}
                    onChange={(e) => setSelYear(Number(e.target.value))}
                    aria-label="Chọn năm"
                  >
                    {Array.from(new Set([2025, 2026, new Date().getFullYear(), new Date().getFullYear() + 1, selYear]))
                      .sort((a, b) => a - b)
                      .map((y) => (
                      <option key={y} value={y}>
                        Năm {y}
                      </option>
                    ))}
                  </select>
                </>
              )}
            </div>

            <Link href="/admin/dashboard/" className="rp-btn-action" style={{ textDecoration: 'none' }}>
              &larr; Bảng điều hành Tổng quan
            </Link>
          </div>
        </div>

        <div className="rp-sub-toolbar">
          <div className="rp-sub-toolbar-left">
            <div className="rp-filter-pills">
              <button
                type="button"
                className={`rp-filter-pill ${moduleFilter === 'all' ? 'active' : ''}`}
                onClick={() => setModuleFilter('all')}
              >
                Tất cả ({moduleCounts.all})
              </button>
              <button
                type="button"
                className={`rp-filter-pill ${moduleFilter === 'biz' ? 'active' : ''}`}
                onClick={() => setModuleFilter('biz')}
              >
                Sự kiện DN ({moduleCounts.biz})
              </button>
              <button
                type="button"
                className={`rp-filter-pill ${moduleFilter === 'led' ? 'active' : ''}`}
                onClick={() => setModuleFilter('led')}
              >
                Màn hình LED ({moduleCounts.led})
              </button>
              <button
                type="button"
                className={`rp-filter-pill ${moduleFilter === 'photo' ? 'active' : ''}`}
                onClick={() => setModuleFilter('photo')}
              >
                Nhiếp ảnh Sự kiện ({moduleCounts.photo})
              </button>
              <button
                type="button"
                className={`rp-filter-pill ${moduleFilter === 'news' ? 'active' : ''}`}
                onClick={() => setModuleFilter('news')}
              >
                Website ({moduleCounts.news})
              </button>
            </div>
          </div>

          <div className="rp-sub-toolbar-right">
            <select
              className="rp-select"
              value={signalFilter}
              onChange={(e) => setSignalFilter(e.target.value as LogSignalFilter)}
              aria-label="Lọc theo tính chất biến động"
            >
              <option value="all">Mọi tác vụ</option>
              <option value="attention">Cần chú ý / Trả hồ sơ ({moduleCounts.attention})</option>
              <option value="completed">Đã duyệt / Xuất bản ({moduleCounts.completed})</option>
            </select>

            <input
              type="search"
              placeholder="Tìm mã HS, đơn vị, nhân sự..."
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              style={{
                padding: '6px 10px',
                border: '1px solid #cbd5e1',
                borderRadius: 6,
                fontSize: 12.5,
                minWidth: 200,
                outline: 'none',
              }}
            />
          </div>
        </div>

        <div className="dash-body">
          <div className="rp-card">
            <div className="rp-card-header">
              <h3 className="rp-card-title">
                Nhật ký Luồng hoạt động — {periodSubtitle} ({filteredLogs.length} bản ghi)
              </h3>
            </div>
            <div className="rp-table-wrapper">
              <table className="rp-table">
                <thead>
                  <tr>
                    <th style={{ width: 155 }}>Thời gian</th>
                    <th style={{ width: 130 }}>Phân hệ</th>
                    <th style={{ width: 170 }}>Tác vụ / Mã HS</th>
                    <th style={{ width: 185 }}>Đơn vị / Nhân sự</th>
                    <th>Nội dung chi tiết</th>
                    <th style={{ width: 85, textAlign: 'center' }}>Truy cập</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredLogs.length === 0 ? (
                    <tr>
                      <td colSpan={6} style={{ textAlign: 'center', padding: 24, color: '#64748b' }}>
                        Không có nhật ký hoạt động nào trong {periodSubtitle} phù hợp bộ lọc.
                      </td>
                    </tr>
                  ) : (
                    filteredLogs.slice(0, 150).map((row) => (
                      <tr key={row.id}>
                        <td style={{ fontSize: 12, color: '#475569', whiteSpace: 'nowrap' }}>
                          {row.timeDisplay}
                        </td>
                        <td>
                          <span
                            className={`dash-mod-tag ${
                              row.module === 'biz'
                                ? 'dash-mod-biz'
                                : row.module === 'led'
                                  ? 'dash-mod-led'
                                  : row.module === 'news'
                                    ? 'dash-mod-news'
                                    : 'dash-mod-warn'
                            }`}
                          >
                            {row.moduleLabel}
                          </span>
                        </td>
                        <td>
                          <div
                            style={{
                              fontWeight: 700,
                              fontSize: 12,
                              color: row.signal === 'attention' ? '#b45309' : '#0f172a',
                            }}
                          >
                            {row.actionTag}
                          </div>
                          <div style={{ fontSize: 11, fontFamily: 'monospace', color: '#64748b' }}>
                            {row.refOrCode}
                          </div>
                        </td>
                        <td style={{ fontWeight: 600, fontSize: 12.5 }}>{row.actorOrUnit}</td>
                        <td style={{ fontSize: 12.5, color: '#334155' }}>{row.details}</td>
                        <td style={{ textAlign: 'center' }}>
                          <Link
                            href={row.href}
                            style={{
                              fontSize: 12,
                              fontWeight: 600,
                              color: '#21409a',
                              textDecoration: 'none',
                            }}
                          >
                            Mở &rarr;
                          </Link>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
