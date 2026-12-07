'use client';

import '../report.css';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { STATUS_STYLES, formatDisplayDate } from '@/lib/event-booking-constants';
import {
  LED_STATUS_LABELS,
  LED_UNIT_TYPE_LABELS,
  type LedBookingStatus,
} from '@/lib/led-booking-constants';
import {
  subscribeLedBookingsAdmin,
  type LedBookingRecord,
} from '@/lib/led-booking-service';
import {
  buildLedEfficiencyBreakdowns,
  calcLedDurationHours,
  calcLedDurationMinutes,
} from '@/lib/led-stats-helper';
import type {
  LedMonthStatInput,
  LedUnitStatInput,
} from '@/lib/led-report-exporter';

interface LedScreenReportProps {
  user: { displayName?: string | null; email?: string | null } | null;
  selMonth: number; // 0-11
  setSelMonth: (m: number) => void;
  selYear: number;
  setSelYear: (y: number) => void;
  showToast: (message: string, type?: 'success' | 'error' | 'warning' | 'info') => void;
}

type SubTabKey = 'stats' | 'units';
type ChartMetricKey = 'hours' | 'bookings';

const UNIT_CHART_COLORS = ['#21409a', '#0d9488', '#2563eb', '#7c3aed', '#d97706'];

const MONTH_ITEMS = Array.from({ length: 12 }, (_, idx) => ({
  idx,
  value: String(idx + 1).padStart(2, '0'),
  label: `Tháng ${String(idx + 1).padStart(2, '0')}`,
}));

export default function LedScreenReport({
  user,
  selMonth,
  setSelMonth,
  selYear,
  setSelYear,
  showToast,
}: LedScreenReportProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const subTab: SubTabKey = searchParams.get('view') === 'units' ? 'units' : 'stats';
  const scopeMode: 'month' | 'year' = searchParams.get('scope') === 'year' ? 'year' : 'month';

  const [bookings, setBookings] = useState<LedBookingRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<'all' | LedBookingStatus>('all');
  const [chartMetric, setChartMetric] = useState<ChartMetricKey>('hours');
  const [exportingWord, setExportingWord] = useState(false);
  const [exportingExcel, setExportingExcel] = useState(false);

  useEffect(() => {
    const unsub = subscribeLedBookingsAdmin(
      (items) => {
        setBookings(items);
        setLoading(false);
      },
      (err) => {
        setLoading(false);
        showToast(`Chưa tải được dữ liệu Màn hình LED (${err.message}).`, 'error');
      },
      { maxItems: 450 }
    );
    return () => unsub();
  }, [showToast]);

  const yearStr = String(selYear);
  const monthStr = String(selMonth + 1).padStart(2, '0');

  const availableYears = useMemo(() => {
    const years = new Set<number>([new Date().getFullYear(), selYear]);
    for (const b of bookings) {
      if (b.date && /^\d{4}/.test(b.date)) {
        years.add(Number(b.date.slice(0, 4)));
      }
    }
    return Array.from(years).sort((a, b) => b - a);
  }, [bookings, selYear]);

  const reportData = useMemo(() => {
    const validRecords = bookings.filter((b) => /^\d{4}-\d{2}/.test(b.date));
    const yearRecords = validRecords.filter((b) => b.date.slice(0, 4) === yearStr);
    const scopedRecords =
      scopeMode === 'month'
        ? yearRecords.filter((b) => b.date.slice(5, 7) === monthStr)
        : yearRecords;

    const sortedScoped = [...scopedRecords].sort(
      (a, b) => a.date.localeCompare(b.date) || a.timeStart.localeCompare(b.timeStart),
    );
    const filteredScoped =
      statusFilter === 'all'
        ? sortedScoped
        : sortedScoped.filter((b) => b.status === statusFilter);

    const monthRows: LedMonthStatInput[] = MONTH_ITEMS.map((m) => ({
      month: m.value,
      label: m.label,
      total: 0,
      approved: 0,
      pending: 0,
      rejected: 0,
      cancelled: 0,
      approvedHours: 0,
      unitCount: 0,
    }));

    const monthApprovedMinutes = Array(12).fill(0) as number[];
    const monthUnitSets = MONTH_ITEMS.map(() => new Set<string>());

    for (const b of yearRecords) {
      const mIdx = Number(b.date.slice(5, 7)) - 1;
      const row = monthRows[mIdx];
      if (!row) continue;
      row.total += 1;
      if (b.status === 'approved') {
        row.approved += 1;
        monthApprovedMinutes[mIdx] += calcLedDurationMinutes(b.timeStart, b.timeEnd);
      } else if (b.status === 'pending') {
        row.pending += 1;
      } else if (b.status === 'rejected') {
        row.rejected += 1;
      } else {
        row.cancelled += 1;
      }
      const key = b.unitName.trim().toLowerCase();
      if (key) monthUnitSets[mIdx].add(key);
    }

    monthRows.forEach((row, idx) => {
      row.unitCount = monthUnitSets[idx].size;
      row.approvedHours = Math.round((monthApprovedMinutes[idx] / 60) * 10) / 10;
    });

    const unitMap = new Map<string, LedUnitStatInput & { _minutes: number }>();
    let approvedCount = 0;
    let pendingCount = 0;
    let rejectedCount = 0;
    let cancelledCount = 0;
    let totalApprovedMinutes = 0;

    for (const b of sortedScoped) {
      const mins = calcLedDurationMinutes(b.timeStart, b.timeEnd);
      if (b.status === 'approved') {
        approvedCount += 1;
        totalApprovedMinutes += mins;
      } else if (b.status === 'pending') {
        pendingCount += 1;
      } else if (b.status === 'rejected') {
        rejectedCount += 1;
      } else {
        cancelledCount += 1;
      }

      const key = b.unitName.trim().toLowerCase();
      if (!key) continue;
      const addedMins = b.status === 'approved' ? mins : 0;
      const prev = unitMap.get(key);
      if (!prev) {
        unitMap.set(key, {
          unitName: b.unitName.trim(),
          unitTypeLabel: LED_UNIT_TYPE_LABELS[b.unitType] || b.unitType,
          totalBookings: 1,
          approvedBookings: b.status === 'approved' ? 1 : 0,
          approvedHours: Math.round((addedMins / 60) * 10) / 10,
          latestDate: b.date,
          latestProgram: b.programTitle,
          requesterName: b.requesterName || '',
          requesterPhone: b.requesterPhone || '',
          _minutes: addedMins,
        });
      } else {
        prev.totalBookings += 1;
        if (b.status === 'approved') prev.approvedBookings += 1;
        prev._minutes += addedMins;
        prev.approvedHours = Math.round((prev._minutes / 60) * 10) / 10;
        if (b.date >= prev.latestDate) {
          prev.latestDate = b.date;
          prev.latestProgram = b.programTitle;
          if (b.requesterName) prev.requesterName = b.requesterName;
          if (b.requesterPhone) prev.requesterPhone = b.requesterPhone;
        }
      }
    }

    const units: LedUnitStatInput[] = Array.from(unitMap.values())
      .map(({ _minutes, ...rest }) => {
        void _minutes;
        return rest;
      })
      .sort(
        (a, b) =>
          b.approvedHours - a.approvedHours ||
          b.totalBookings - a.totalBookings ||
          a.unitName.localeCompare(b.unitName, 'vi'),
      );

    const efficiency = buildLedEfficiencyBreakdowns(sortedScoped);
    const totalApprovedHours = Math.round((totalApprovedMinutes / 60) * 10) / 10;
    const yearTotals = monthRows.reduce(
      (acc, r) => ({
        total: acc.total + r.total,
        approved: acc.approved + r.approved,
        pending: acc.pending + r.pending,
        rejected: acc.rejected + r.rejected,
        cancelled: acc.cancelled + r.cancelled,
        approvedHours: Math.round((acc.approvedHours + r.approvedHours) * 10) / 10,
      }),
      { total: 0, approved: 0, pending: 0, rejected: 0, cancelled: 0, approvedHours: 0 },
    );
    const peakMonthHours = Math.max(1, ...monthRows.map((m) => m.approvedHours));
    const peakMonthBookings = Math.max(1, ...monthRows.map((m) => m.total));

    return {
      scopedRecords: sortedScoped,
      filteredScoped,
      monthRows,
      yearTotals,
      peakMonthHours,
      peakMonthBookings,
      units,
      unitTypeBreakdown: efficiency.unitTypeBreakdown,
      summary: {
        total: sortedScoped.length,
        approved: approvedCount,
        pending: pendingCount,
        rejected: rejectedCount,
        cancelled: cancelledCount,
        approvedHours: totalApprovedHours,
        uniqueUnits: units.length,
        approvalRate: efficiency.approvalRate,
        techPassRate: efficiency.techPassRate,
        activeDays: efficiency.activeDays,
        avgHoursPerApproved: efficiency.avgHoursPerApproved,
        portalCount: efficiency.portalCount,
      },
    };
  }, [bookings, yearStr, monthStr, scopeMode, statusFilter]);

  const periodLabel = scopeMode === 'month' ? `Tháng ${monthStr}/${yearStr}` : `Cả năm ${yearStr}`;
  const reporterName = user?.displayName || user?.email || 'Chuyên viên ICC';

  const updateReportQuery = (next: { view?: SubTabKey; scope?: 'month' | 'year' }) => {
    const params = new URLSearchParams(searchParams.toString());
    const nextView = next.view ?? subTab;
    const nextScope = next.scope ?? scopeMode;
    if (nextView === 'stats') params.delete('view');
    else params.set('view', nextView);
    if (nextScope === 'month') params.delete('scope');
    else params.set('scope', nextScope);
    const qs = params.toString();
    router.replace(qs ? `/admin/report/led/?${qs}` : '/admin/report/led/', { scroll: false });
  };

  const handleExportWord = async () => {
    setExportingWord(true);
    try {
      const { exportLedStatsDocx } = await import('@/lib/led-report-exporter');
      await exportLedStatsDocx({
        periodLabel,
        year: yearStr,
        month: scopeMode === 'month' ? monthStr : 'all',
        reporterName,
        summary: reportData.summary,
        monthRows: reportData.monthRows,
        records: reportData.scopedRecords,
        units: reportData.units,
        unitTypeBreakdown: reportData.unitTypeBreakdown,
      });
      showToast(`Đã xuất file Word Báo cáo Màn hình LED (${periodLabel}).`, 'success');
    } catch {
      showToast('Không thể tạo file Word. Vui lòng thử lại.', 'error');
    } finally {
      setExportingWord(false);
    }
  };

  const handleExportExcel = async () => {
    setExportingExcel(true);
    try {
      const { exportLedStatsExcel } = await import('@/lib/led-report-exporter');
      await exportLedStatsExcel({
        periodLabel,
        year: yearStr,
        month: scopeMode === 'month' ? monthStr : 'all',
        reporterName,
        summary: reportData.summary,
        monthRows: reportData.monthRows,
        records: reportData.scopedRecords,
        units: reportData.units,
        unitTypeBreakdown: reportData.unitTypeBreakdown,
      });
      showToast(`Đã xuất file Excel Báo cáo Màn hình LED (${periodLabel}).`, 'success');
    } catch {
      showToast('Không thể tạo file Excel. Vui lòng thử lại.', 'error');
    } finally {
      setExportingExcel(false);
    }
  };

  return (
    <div className="rp-sub-module">
      {/* Row 1: Sub Navigation & Export Actions */}
      <div className="rp-sub-nav">
        <div className="rp-sub-tabs">
          <button
            type="button"
            className={`rp-sub-tab ${subTab === 'stats' ? 'active' : ''}`}
            onClick={() => updateReportQuery({ view: 'stats' })}
          >
            <span className="rp-sub-tab-title">Thống kê &amp; Lịch phát LED</span>
            <span className="rp-sub-tab-badge">{reportData.summary.total}</span>
          </button>
          <button
            type="button"
            className={`rp-sub-tab ${subTab === 'units' ? 'active' : ''}`}
            onClick={() => updateReportQuery({ view: 'units' })}
          >
            <span className="rp-sub-tab-title">Đơn vị sử dụng</span>
            <span className="rp-sub-tab-badge">{reportData.units.length}</span>
          </button>
        </div>

        <div className="rp-sub-toolbar-right">
          <Link href="/admin/led/" className="rp-btn-action" style={{ textDecoration: 'none' }}>
            &larr; Màn hình LED
          </Link>

          <button
            type="button"
            className="rp-btn-action rp-btn-docx"
            onClick={handleExportWord}
            disabled={loading || exportingWord}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
              <polyline points="14 2 14 8 20 8" />
              <line x1="16" y1="13" x2="8" y2="13" />
              <line x1="16" y1="17" x2="8" y2="17" />
            </svg>
            <span>{exportingWord ? 'Đang xuất Word...' : 'Xuất Word (.docx)'}</span>
          </button>

          <button
            type="button"
            className="rp-btn-action rp-btn-download"
            onClick={handleExportExcel}
            disabled={loading || exportingExcel}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
              <rect x="3" y="3" width="18" height="18" rx="2" />
              <path d="M3 9h18M9 21V9" />
            </svg>
            <span>{exportingExcel ? 'Đang xuất Excel...' : 'Xuất Excel (.xlsx)'}</span>
          </button>
        </div>
      </div>

      {/* Row 2: Period & Status Filters */}
      <div className="rp-sub-toolbar">
        <div className="rp-sub-toolbar-left">
          <div className="rp-select-group">
            <select
              className="rp-select"
              value={scopeMode}
              onChange={(e) =>
                updateReportQuery({ scope: e.target.value === 'year' ? 'year' : 'month' })
              }
              aria-label="Phạm vi kỳ báo cáo"
            >
              <option value="month">Theo Tháng</option>
              <option value="year">Tổng hợp Cả năm</option>
            </select>

            {scopeMode === 'month' && (
              <select
                className="rp-select"
                value={selMonth}
                onChange={(e) => setSelMonth(Number(e.target.value))}
                aria-label="Chọn tháng"
              >
                {MONTH_ITEMS.map((m) => (
                  <option key={m.idx} value={m.idx}>
                    {m.label}
                  </option>
                ))}
              </select>
            )}

            <select
              className="rp-select"
              value={selYear}
              onChange={(e) => setSelYear(Number(e.target.value))}
              aria-label="Chọn năm"
            >
              {availableYears.map((y) => (
                <option key={y} value={y}>
                  Năm {y}
                </option>
              ))}
            </select>
          </div>

          {subTab === 'stats' && (
            <>
              <div className="rp-toolbar-divider" />
              <div className="rp-filter-pills">
                <button
                  type="button"
                  className={`rp-filter-pill ${statusFilter === 'all' ? 'active' : ''}`}
                  onClick={() => setStatusFilter('all')}
                >
                  Tất cả ({reportData.summary.total})
                </button>
                <button
                  type="button"
                  className={`rp-filter-pill ${statusFilter === 'approved' ? 'active' : ''}`}
                  onClick={() => setStatusFilter('approved')}
                >
                  Đã duyệt ({reportData.summary.approved})
                </button>
                <button
                  type="button"
                  className={`rp-filter-pill ${statusFilter === 'pending' ? 'active' : ''}`}
                  onClick={() => setStatusFilter('pending')}
                >
                  Chờ tiếp nhận ({reportData.summary.pending})
                </button>
                {(reportData.summary.rejected > 0 || statusFilter === 'rejected') && (
                  <button
                    type="button"
                    className={`rp-filter-pill ${statusFilter === 'rejected' ? 'active' : ''}`}
                    onClick={() => setStatusFilter('rejected')}
                  >
                    Chỉnh file ({reportData.summary.rejected})
                  </button>
                )}
              </div>
            </>
          )}
        </div>

        <div className="rp-sub-toolbar-right">
          <span style={{ fontSize: 12, color: '#64748b' }}>
            {subTab === 'stats'
              ? `${reportData.filteredScoped.length} lịch phát hiển thị`
              : `${reportData.units.length} đơn vị sử dụng`}
          </span>
        </div>
      </div>

      {/* Body */}
      <div className="rp-sub-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div className="rp-kpi-grid">
          <div className="rp-kpi-card">
            <div className="rp-kpi-header">
              <span className="rp-kpi-badge kpi-blue">Tổng tiếp nhận</span>
            </div>
            <div className="rp-kpi-value">{reportData.summary.total}</div>
            <div className="rp-kpi-label">Lượt đăng ký Màn hình LED</div>
            <div className="rp-kpi-footer">
              <span>
                {reportData.summary.portalCount} online · {reportData.summary.uniqueUnits} đơn vị
              </span>
            </div>
          </div>

          <div className="rp-kpi-card">
            <div className="rp-kpi-header">
              <span className="rp-kpi-badge kpi-emerald">Tỷ lệ duyệt phát</span>
            </div>
            <div className="rp-kpi-value">{reportData.summary.approvalRate}%</div>
            <div className="rp-kpi-label">
              {reportData.summary.approved}/{reportData.summary.total} lượt được duyệt phát
            </div>
            <div className="rp-kpi-footer">
              <span>
                Chờ: {reportData.summary.pending} · Chỉnh file: {reportData.summary.rejected} · Hủy: {reportData.summary.cancelled}
              </span>
            </div>
          </div>

          <div className="rp-kpi-card">
            <div className="rp-kpi-header">
              <span className="rp-kpi-badge kpi-amber">Hiệu suất thời lượng</span>
            </div>
            <div className="rp-kpi-value">{reportData.summary.approvedHours} giờ</div>
            <div className="rp-kpi-label">Thời lượng trình chiếu đã duyệt</div>
            <div className="rp-kpi-footer">
              <span>
                {reportData.summary.activeDays} ngày phát · TB {reportData.summary.avgHoursPerApproved} giờ/lịch
              </span>
            </div>
          </div>

          <div className="rp-kpi-card">
            <div className="rp-kpi-header">
              <span className="rp-kpi-badge kpi-purple">Chuẩn 3328×832</span>
            </div>
            <div className="rp-kpi-value">{reportData.summary.techPassRate}%</div>
            <div className="rp-kpi-label">Tỷ lệ hồ sơ đạt kỹ thuật file</div>
            <div className="rp-kpi-footer">
              <span>Yêu cầu chỉnh file: {reportData.summary.rejected} lượt</span>
            </div>
          </div>
        </div>

        {subTab === 'stats' && (
          <>
            {/* Khu vực Biểu đồ Hiệu quả Khai thác Màn hình LED */}
            <div className="rp-grid-2">
              <div className="rp-card" style={{ padding: 16 }}>
                <div className="rp-chart-card-header" style={{ marginBottom: 12 }}>
                  <div>
                    <h3 className="rp-chart-card-title">
                      Xu hướng khai thác LED 12 tháng — Năm {yearStr}
                    </h3>
                    <p className="rp-chart-card-subtitle">
                      Nhấp vào cột tháng để chuyển nhanh kỳ xem chi tiết
                    </p>
                  </div>
                  <div className="rp-chart-toggle-group">
                    <button
                      type="button"
                      className={`rp-chart-toggle-btn ${chartMetric === 'hours' ? 'active' : ''}`}
                      onClick={() => setChartMetric('hours')}
                    >
                      Giờ phát
                    </button>
                    <button
                      type="button"
                      className={`rp-chart-toggle-btn ${chartMetric === 'bookings' ? 'active' : ''}`}
                      onClick={() => setChartMetric('bookings')}
                    >
                      Lượt ĐK
                    </button>
                  </div>
                </div>

                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(12, minmax(0, 1fr))',
                    alignItems: 'end',
                    gap: 6,
                    height: 185,
                    padding: '18px 8px 6px',
                    background: '#f8fafc',
                    borderRadius: 8,
                    border: '1px solid #e2e8f0',
                  }}
                >
                  {reportData.monthRows.map((row, idx) => {
                    const val = chartMetric === 'hours' ? row.approvedHours : row.total;
                    const maxVal =
                      chartMetric === 'hours'
                        ? reportData.peakMonthHours
                        : reportData.peakMonthBookings;
                    const heightPct = val > 0 ? Math.max(10, Math.round((val / maxVal) * 100)) : 3;
                    const isSelected = scopeMode === 'month' && selMonth === idx;
                    return (
                      <button
                        key={row.month}
                        type="button"
                        onClick={() => {
                          setSelMonth(idx);
                          if (scopeMode !== 'month') updateReportQuery({ scope: 'month' });
                        }}
                        title={`${row.label}: ${row.approvedHours} giờ phát duyệt · ${row.total} lượt ĐK`}
                        style={{
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: 'center',
                          justifyContent: 'flex-end',
                          height: '100%',
                          gap: 5,
                          padding: 0,
                          border: 'none',
                          background: 'transparent',
                          cursor: 'pointer',
                        }}
                      >
                        <span
                          style={{
                            fontSize: 10.5,
                            fontWeight: 700,
                            color: isSelected ? '#0f766e' : val > 0 ? '#1e3a8a' : '#94a3b8',
                            lineHeight: 1,
                          }}
                        >
                          {val > 0 ? (chartMetric === 'hours' ? `${val}g` : val) : '0'}
                        </span>
                        <div
                          style={{
                            width: '100%',
                            maxWidth: 24,
                            height: 122,
                            display: 'flex',
                            alignItems: 'flex-end',
                            justifyContent: 'center',
                          }}
                        >
                          <div
                            style={{
                              width: '100%',
                              height: `${heightPct}%`,
                              borderRadius: '4px 4px 2px 2px',
                              background:
                                val === 0
                                  ? '#e2e8f0'
                                  : isSelected
                                    ? '#0d9488'
                                    : '#21409a',
                              transition: 'height 0.2s ease',
                            }}
                          />
                        </div>
                        <span
                          style={{
                            fontSize: 11,
                            fontWeight: isSelected ? 800 : 600,
                            color: isSelected ? '#0f766e' : '#475569',
                          }}
                        >
                          T{row.month}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="rp-card" style={{ padding: 16 }}>
                <div className="rp-chart-card-header" style={{ marginBottom: 12 }}>
                  <div>
                    <h3 className="rp-chart-card-title">
                      Cơ cấu khai thác theo Nhóm đơn vị — {periodLabel}
                    </h3>
                    <p className="rp-chart-card-subtitle">
                      Tỷ trọng giờ phát duyệt trên khung vận hành tự động 06:30–19:00
                    </p>
                  </div>
                </div>

                <div className="rp-channel-bars-list">
                  {reportData.unitTypeBreakdown.map((item, idx) => (
                    <div key={item.unitType} className="rp-channel-bar-item">
                      <div className="rp-channel-bar-meta">
                        <div className="rp-channel-name-box">
                          <span
                            className="rp-channel-color-dot"
                            style={{ background: UNIT_CHART_COLORS[idx % UNIT_CHART_COLORS.length] }}
                          />
                          <span className="rp-channel-name">{item.label}</span>
                        </div>
                        <div className="rp-channel-stats">
                          <span className="rp-channel-views">
                            <strong>{item.approvedHours} giờ</strong> ({item.sharePct}%)
                          </span>
                          <span>· {item.totalBookings} lượt</span>
                        </div>
                      </div>
                      <div className="rp-channel-progress-track">
                        <div
                          className="rp-channel-progress-fill"
                          style={{
                            width: `${item.sharePct}%`,
                            background: UNIT_CHART_COLORS[idx % UNIT_CHART_COLORS.length],
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {scopeMode === 'year' && (
              <div className="rp-card">
                <div className="rp-card-header">
                  <h3 className="rp-card-title">Bảng Tổng hợp 12 Tháng — Năm {yearStr}</h3>
                </div>
                <div className="rp-table-wrapper">
                  <table className="rp-table">
                    <thead>
                      <tr>
                        <th>Tháng</th>
                        <th style={{ textAlign: 'center' }}>Tổng ĐK</th>
                        <th style={{ textAlign: 'center' }}>Đã duyệt</th>
                        <th style={{ textAlign: 'center' }}>Chờ tiếp nhận</th>
                        <th style={{ textAlign: 'center' }}>Chỉnh file</th>
                        <th style={{ textAlign: 'center' }}>Đã hủy</th>
                        <th style={{ textAlign: 'center' }}>Giờ phát</th>
                        <th style={{ textAlign: 'center' }}>Đơn vị</th>
                      </tr>
                    </thead>
                    <tbody>
                      {reportData.monthRows.map((row, idx) => (
                        <tr
                          key={row.month}
                          style={{ cursor: 'pointer' }}
                          onClick={() => {
                            setSelMonth(idx);
                            updateReportQuery({ scope: 'month' });
                          }}
                        >
                          <td style={{ fontWeight: 700, color: '#0f172a' }}>{row.label}</td>
                          <td style={{ textAlign: 'center', fontWeight: 700, color: '#21409a' }}>
                            {row.total}
                          </td>
                          <td style={{ textAlign: 'center' }}>{row.approved}</td>
                          <td style={{ textAlign: 'center' }}>{row.pending}</td>
                          <td style={{ textAlign: 'center' }}>{row.rejected}</td>
                          <td style={{ textAlign: 'center' }}>{row.cancelled}</td>
                          <td style={{ textAlign: 'center' }}>{row.approvedHours} giờ</td>
                          <td style={{ textAlign: 'center' }}>{row.unitCount}</td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr style={{ background: '#f8fafc', fontWeight: 700 }}>
                        <td>Tổng cả năm</td>
                        <td style={{ textAlign: 'center', color: '#21409a' }}>
                          {reportData.yearTotals.total}
                        </td>
                        <td style={{ textAlign: 'center' }}>{reportData.yearTotals.approved}</td>
                        <td style={{ textAlign: 'center' }}>{reportData.yearTotals.pending}</td>
                        <td style={{ textAlign: 'center' }}>{reportData.yearTotals.rejected}</td>
                        <td style={{ textAlign: 'center' }}>{reportData.yearTotals.cancelled}</td>
                        <td style={{ textAlign: 'center' }}>{reportData.yearTotals.approvedHours} giờ</td>
                        <td style={{ textAlign: 'center' }}>{reportData.summary.uniqueUnits}</td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>
            )}

            <div className="rp-card">
              <div className="rp-card-header">
                <h3 className="rp-card-title">
                  Danh sách Lịch phát Màn hình LED — {periodLabel} ({reportData.filteredScoped.length})
                </h3>
              </div>
              <div className="rp-table-wrapper">
                <table className="rp-table">
                  <thead>
                    <tr>
                      <th style={{ width: 48, textAlign: 'center' }}>STT</th>
                      <th style={{ width: 155 }}>Mã HS &amp; Thời gian</th>
                      <th style={{ width: 95, textAlign: 'center' }}>Thời lượng</th>
                      <th>Đơn vị &amp; Chương trình</th>
                      <th style={{ width: 170 }}>Phân loại đơn vị</th>
                      <th style={{ width: 150 }}>Trạng thái</th>
                    </tr>
                  </thead>
                  <tbody>
                    {reportData.filteredScoped.length === 0 ? (
                      <tr>
                        <td colSpan={6} style={{ textAlign: 'center', padding: 20, color: '#64748b' }}>
                          Không có lịch phát Màn hình LED phù hợp trong {periodLabel}.
                        </td>
                      </tr>
                    ) : (
                      reportData.filteredScoped.map((rec, idx) => {
                        const st = STATUS_STYLES[rec.status] || STATUS_STYLES.pending;
                        return (
                          <tr key={rec.id}>
                            <td style={{ textAlign: 'center', color: '#64748b' }}>{idx + 1}</td>
                            <td>
                              <div style={{ fontWeight: 700, color: '#1e3a8a', fontSize: 12 }}>
                                {rec.refCode}
                              </div>
                              <div style={{ fontWeight: 600 }}>{formatDisplayDate(rec.date)}</div>
                              <div style={{ fontSize: 11.5, color: '#64748b' }}>
                                {rec.timeStart}–{rec.timeEnd}
                              </div>
                            </td>
                            <td style={{ textAlign: 'center', fontWeight: 600 }}>
                              {calcLedDurationHours(rec.timeStart, rec.timeEnd)} giờ
                            </td>
                            <td>
                              <div style={{ fontWeight: 700 }}>{rec.unitName}</div>
                              <div style={{ fontSize: 12.5, color: '#475569' }}>{rec.programTitle}</div>
                              {rec.adminNote && (
                                <div style={{ fontSize: 11.5, color: '#64748b', marginTop: 2 }}>
                                  Ghi chú ICC: {rec.adminNote}
                                </div>
                              )}
                            </td>
                            <td>{LED_UNIT_TYPE_LABELS[rec.unitType] || rec.unitType}</td>
                            <td>
                              <span
                                style={{
                                  display: 'inline-block',
                                  padding: '2px 7px',
                                  borderRadius: 4,
                                  fontSize: 11,
                                  fontWeight: 600,
                                  background: st.bg,
                                  color: st.text,
                                  border: `1px solid ${st.border}`,
                                }}
                              >
                                {LED_STATUS_LABELS[rec.status]}
                              </span>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}

        {subTab === 'units' && (
          <div className="rp-card">
            <div className="rp-card-header">
              <h3 className="rp-card-title">
                Đơn vị sử dụng Màn hình LED — {periodLabel} ({reportData.units.length} đơn vị)
              </h3>
            </div>
            <div className="rp-table-wrapper">
              <table className="rp-table">
                <thead>
                  <tr>
                    <th style={{ width: 52, textAlign: 'center' }}>STT</th>
                    <th>Đơn vị</th>
                    <th style={{ width: 170 }}>Phân loại</th>
                    <th style={{ width: 85, textAlign: 'center' }}>Tổng ĐK</th>
                    <th style={{ width: 85, textAlign: 'center' }}>Đã duyệt</th>
                    <th style={{ width: 95, textAlign: 'center' }}>Giờ duyệt</th>
                    <th>Chương trình gần nhất</th>
                    <th>Liên hệ</th>
                  </tr>
                </thead>
                <tbody>
                  {reportData.units.length === 0 ? (
                    <tr>
                      <td colSpan={8} style={{ textAlign: 'center', padding: 20, color: '#64748b' }}>
                        Chưa ghi nhận đơn vị nào trong {periodLabel}.
                      </td>
                    </tr>
                  ) : (
                    reportData.units.map((u, idx) => (
                      <tr key={u.unitName}>
                        <td style={{ textAlign: 'center', color: '#64748b' }}>{idx + 1}</td>
                        <td style={{ fontWeight: 700 }}>{u.unitName}</td>
                        <td>{u.unitTypeLabel}</td>
                        <td style={{ textAlign: 'center', fontWeight: 600 }}>{u.totalBookings}</td>
                        <td style={{ textAlign: 'center', fontWeight: 600, color: '#166534' }}>
                          {u.approvedBookings}
                        </td>
                        <td style={{ textAlign: 'center' }}>{u.approvedHours} giờ</td>
                        <td>
                          {formatDisplayDate(u.latestDate)} — {u.latestProgram}
                        </td>
                        <td>
                          {[u.requesterName, u.requesterPhone].filter(Boolean).join(' · ') || '--'}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
