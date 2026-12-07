'use client';

import '../report.css';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  POST_EVENT_STATUS_LABELS,
  SETUP_FORMAT_LABELS,
  STATUS_LABELS,
  STATUS_STYLES,
  formatDisplayDate,
  getLocationShortName,
} from '@/lib/event-booking-constants';
import { subscribeAdminRegistrations } from '@/lib/event-booking-service';
import type {
  EventRegistrationRecord,
  PostEventStatus,
} from '@/lib/event-booking-types';
import type {
  BusinessMonthStatInput,
  BusinessPartnerStatInput,
} from '@/lib/event-docx-exporter';

interface BusinessEventsReportProps {
  user: { displayName?: string | null; email?: string | null } | null;
  selMonth: number; // 0-11
  setSelMonth: (m: number) => void;
  selYear: number;
  setSelYear: (y: number) => void;
  showToast: (message: string, type?: 'success' | 'error' | 'warning' | 'info') => void;
}

type SubTabKey = 'stats' | 'partners';
type StatusFilterKey = 'all' | 'approved' | 'pending_flow' | 'rejected_cancelled';

const MONTH_ITEMS = Array.from({ length: 12 }, (_, idx) => ({
  idx,
  value: String(idx + 1).padStart(2, '0'),
  label: `Tháng ${String(idx + 1).padStart(2, '0')}`,
}));

export default function BusinessEventsReport({
  user,
  selMonth,
  setSelMonth,
  selYear,
  setSelYear,
  showToast,
}: BusinessEventsReportProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const subTab: SubTabKey = searchParams.get('view') === 'partners' ? 'partners' : 'stats';
  const scopeMode: 'month' | 'year' = searchParams.get('scope') === 'year' ? 'year' : 'month';

  const [registrations, setRegistrations] = useState<EventRegistrationRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<StatusFilterKey>('all');
  const [exportingWord, setExportingWord] = useState(false);
  const [exportingExcel, setExportingExcel] = useState(false);

  useEffect(() => {
    const unsub = subscribeAdminRegistrations(
      (items) => {
        setRegistrations(items);
        setLoading(false);
      },
      (err) => {
        setLoading(false);
        showToast(`Chưa tải được dữ liệu Sự kiện Doanh nghiệp (${err.message}).`, 'error');
      },
      { maxItems: 450 }
    );
    return () => unsub();
  }, [showToast]);

  const yearStr = String(selYear);
  const monthStr = String(selMonth + 1).padStart(2, '0');

  const availableYears = useMemo(() => {
    const years = new Set<number>([new Date().getFullYear(), selYear]);
    for (const r of registrations) {
      if (r.date && /^\d{4}/.test(r.date)) {
        years.add(Number(r.date.slice(0, 4)));
      }
    }
    return Array.from(years).sort((a, b) => b - a);
  }, [registrations, selYear]);

  const reportData = useMemo(() => {
    const bizRecords = registrations.filter(
      (r) => !r.isHolidayBlock && /^\d{4}-\d{2}/.test(r.date)
    );
    const yearRecords = bizRecords.filter((r) => r.date.slice(0, 4) === yearStr);
    const scopedRecords =
      scopeMode === 'month'
        ? yearRecords.filter((r) => r.date.slice(5, 7) === monthStr)
        : yearRecords;

    const monthRows: BusinessMonthStatInput[] = MONTH_ITEMS.map((m) => ({
      month: m.value,
      label: m.label,
      total: 0,
      online: 0,
      approved: 0,
      pendingFlow: 0,
      rejectedOrCancelled: 0,
      banBooth: 0,
      backdrop: 0,
      companyCount: 0,
    }));

    const monthCompanySets = MONTH_ITEMS.map(() => new Set<string>());

    for (const r of yearRecords) {
      const mIdx = Number(r.date.slice(5, 7)) - 1;
      const row = monthRows[mIdx];
      if (!row) continue;
      row.total += 1;
      if (r.source !== 'admin') row.online += 1;
      if (r.status === 'approved' || r.status === 'completed') row.approved += 1;
      else if (
        r.status === 'pending' ||
        r.status === 'coordinating' ||
        r.status === 'submitted_bgh'
      ) {
        row.pendingFlow += 1;
      } else {
        row.rejectedOrCancelled += 1;
      }

      if (r.status !== 'rejected' && r.status !== 'cancelled') {
        if (r.spaceCategory === 'backdrop') row.backdrop += 1;
        else row.banBooth += 1;
      }

      const cKey = r.companyName.trim().toLowerCase();
      if (cKey) monthCompanySets[mIdx].add(cKey);
    }

    monthRows.forEach((row, idx) => {
      row.companyCount = monthCompanySets[idx].size;
    });

    const partnerMap = new Map<string, BusinessPartnerStatInput>();
    const postPriority: Record<PostEventStatus, number> = {
      violation: 4,
      reminder: 3,
      pending: 2,
      good: 1,
    };

    let online = 0;
    let approved = 0;
    let pendingFlow = 0;
    let rejectedOrCancelled = 0;
    let banBooth = 0;
    let backdrop = 0;
    let threePartyCount = 0;
    let postGood = 0;
    let postReminder = 0;
    let postViolation = 0;
    let postPending = 0;

    for (const r of scopedRecords) {
      if (r.source !== 'admin') online += 1;
      const isApproved = r.status === 'approved' || r.status === 'completed';
      if (isApproved) approved += 1;
      else if (
        r.status === 'pending' ||
        r.status === 'coordinating' ||
        r.status === 'submitted_bgh'
      ) {
        pendingFlow += 1;
      } else {
        rejectedOrCancelled += 1;
      }

      if (r.status !== 'rejected' && r.status !== 'cancelled') {
        if (r.spaceCategory === 'backdrop') backdrop += 1;
        else banBooth += 1;
        if (r.needsConstructionOrPower || r.needsThreePartySign) {
          threePartyCount += 1;
        }
      }

      const curPost = r.postEventStatus || 'pending';
      if (curPost === 'good') postGood += 1;
      else if (curPost === 'reminder') postReminder += 1;
      else if (curPost === 'violation') postViolation += 1;
      else postPending += 1;

      const key = r.companyName.trim().toLowerCase();
      if (!key) continue;
      const ex = partnerMap.get(key);
      if (!ex) {
        partnerMap.set(key, {
          companyName: r.companyName,
          totalEvents: 1,
          approvedEvents: isApproved ? 1 : 0,
          latestDate: r.date,
          latestTitle: r.eventTitle,
          contactPhone: r.contactPhone,
          contactEmail: r.contactEmail,
          worstPostStatus: curPost,
        });
      } else {
        ex.totalEvents += 1;
        ex.approvedEvents = (ex.approvedEvents ?? 0) + (isApproved ? 1 : 0);
        if (r.date > ex.latestDate) {
          ex.latestDate = r.date;
          ex.latestTitle = r.eventTitle;
        }
        if (postPriority[curPost] > postPriority[ex.worstPostStatus]) {
          ex.worstPostStatus = curPost;
        }
        if (!ex.contactPhone && r.contactPhone) ex.contactPhone = r.contactPhone;
        if (!ex.contactEmail && r.contactEmail) ex.contactEmail = r.contactEmail;
      }
    }

    const partners = Array.from(partnerMap.values()).sort((a, b) =>
      a.companyName.localeCompare(b.companyName, 'vi', { sensitivity: 'base' })
    );

    const sortedScoped = [...scopedRecords].sort((a, b) => a.date.localeCompare(b.date));
    const filteredRecords = sortedScoped.filter((r) => {
      if (statusFilter === 'approved') {
        return r.status === 'approved' || r.status === 'completed';
      }
      if (statusFilter === 'pending_flow') {
        return (
          r.status === 'pending' ||
          r.status === 'coordinating' ||
          r.status === 'submitted_bgh'
        );
      }
      if (statusFilter === 'rejected_cancelled') {
        return r.status === 'rejected' || r.status === 'cancelled';
      }
      return true;
    });

    const yearTotals = monthRows.reduce(
      (acc, r) => ({
        total: acc.total + r.total,
        online: acc.online + r.online,
        approved: acc.approved + r.approved,
        pendingFlow: acc.pendingFlow + r.pendingFlow,
        rejectedOrCancelled: acc.rejectedOrCancelled + r.rejectedOrCancelled,
        banBooth: acc.banBooth + r.banBooth,
        backdrop: acc.backdrop + r.backdrop,
      }),
      {
        total: 0,
        online: 0,
        approved: 0,
        pendingFlow: 0,
        rejectedOrCancelled: 0,
        banBooth: 0,
        backdrop: 0,
      }
    );

    const approvalRate =
      scopedRecords.length > 0 ? Math.round((approved / scopedRecords.length) * 100) : 0;

    return {
      summary: {
        total: scopedRecords.length,
        online,
        approved,
        pendingFlow,
        rejectedOrCancelled,
        uniqueCompanies: partners.length,
        banBooth,
        backdrop,
        threePartyCount,
        postGood,
        postReminder,
        postViolation,
        postPending,
      },
      approvalRate,
      yearTotals,
      monthRows,
      scopedRecords: sortedScoped,
      filteredRecords,
      partners,
    };
  }, [registrations, yearStr, monthStr, scopeMode, statusFilter]);

  const periodLabel =
    scopeMode === 'month' ? `Tháng ${monthStr}/${yearStr}` : `Cả năm ${yearStr}`;

  const reporterName = user?.displayName?.trim() || user?.email || 'Cán bộ ICC';

  const updateReportQuery = (next: { view?: SubTabKey; scope?: 'month' | 'year' }) => {
    const params = new URLSearchParams(searchParams.toString());
    if (next.view) {
      if (next.view === 'stats') params.delete('view');
      else params.set('view', next.view);
    }
    if (next.scope) {
      if (next.scope === 'month') params.delete('scope');
      else params.set('scope', next.scope);
    }
    const qs = params.toString();
    router.replace(qs ? `/admin/report/business/?${qs}` : '/admin/report/business/', {
      scroll: false,
    });
  };

  const handleExportWord = async () => {
    setExportingWord(true);
    try {
      const { exportBusinessStatsDocx } = await import('@/lib/event-docx-exporter');
      await exportBusinessStatsDocx({
        periodLabel,
        year: yearStr,
        month: scopeMode === 'month' ? monthStr : 'all',
        reporterName,
        summary: reportData.summary,
        monthRows: reportData.monthRows,
        records: reportData.scopedRecords,
        partners: reportData.partners,
      });
      showToast(`Đã xuất file Word Báo cáo Sự kiện Doanh nghiệp (${periodLabel}).`, 'success');
    } catch {
      showToast('Không thể tạo file Word. Vui lòng thử lại.', 'error');
    } finally {
      setExportingWord(false);
    }
  };

  const handleExportExcel = async () => {
    setExportingExcel(true);
    try {
      const { exportBusinessStatsExcel } = await import('@/lib/event-docx-exporter');
      await exportBusinessStatsExcel({
        periodLabel,
        year: yearStr,
        month: scopeMode === 'month' ? monthStr : 'all',
        reporterName,
        summary: reportData.summary,
        monthRows: reportData.monthRows,
        records: reportData.scopedRecords,
        partners: reportData.partners,
      });
      showToast(`Đã xuất file ExcelJS Báo cáo Sự kiện Doanh nghiệp (${periodLabel}).`, 'success');
    } catch {
      showToast('Không thể tạo file ExcelJS. Vui lòng thử lại.', 'error');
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
            <span className="rp-sub-tab-title">Thống kê &amp; Danh sách sự kiện</span>
            <span className="rp-sub-tab-badge">{reportData.summary.total}</span>
          </button>
          <button
            type="button"
            className={`rp-sub-tab ${subTab === 'partners' ? 'active' : ''}`}
            onClick={() => updateReportQuery({ view: 'partners' })}
          >
            <span className="rp-sub-tab-title">Doanh nghiệp đối tác</span>
            <span className="rp-sub-tab-badge">{reportData.partners.length}</span>
          </button>
        </div>

        <div className="rp-sub-toolbar-right">
          <Link href="/admin/business/" className="rp-btn-action" style={{ textDecoration: 'none' }}>
            &larr; Sự kiện Doanh nghiệp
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

      {/* Row 2: Period Filter Bar synchronized with Report Hub */}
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
                  className={`rp-filter-pill ${statusFilter === 'pending_flow' ? 'active' : ''}`}
                  onClick={() => setStatusFilter('pending_flow')}
                >
                  Đang xử lý ({reportData.summary.pendingFlow})
                </button>
                {(reportData.summary.rejectedOrCancelled > 0 || statusFilter === 'rejected_cancelled') && (
                  <button
                    type="button"
                    className={`rp-filter-pill ${statusFilter === 'rejected_cancelled' ? 'active' : ''}`}
                    onClick={() => setStatusFilter('rejected_cancelled')}
                  >
                    Từ chối / Hủy ({reportData.summary.rejectedOrCancelled})
                  </button>
                )}
              </div>
            </>
          )}
        </div>

        <div className="rp-sub-toolbar-right">
          <span style={{ fontSize: 12, color: '#64748b' }}>
            {subTab === 'stats'
              ? `${reportData.filteredRecords.length} hồ sơ hiển thị`
              : `${reportData.partners.length} đơn vị đối tác`}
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
            <div className="rp-kpi-label">Hồ sơ sự kiện doanh nghiệp</div>
            <div className="rp-kpi-footer">
              <span>
                {reportData.summary.online} gửi online · Tỷ lệ duyệt {reportData.approvalRate}%
              </span>
            </div>
          </div>

          <div className="rp-kpi-card">
            <div className="rp-kpi-header">
              <span className="rp-kpi-badge kpi-emerald">Đã duyệt</span>
            </div>
            <div className="rp-kpi-value">{reportData.summary.approved}</div>
            <div className="rp-kpi-label">Sự kiện được duyệt / nghiệm thu</div>
            <div className="rp-kpi-footer">
              <span>
                Xử lý: {reportData.summary.pendingFlow} · Từ chối/Hủy: {reportData.summary.rejectedOrCancelled}
              </span>
            </div>
          </div>

          <div className="rp-kpi-card">
            <div className="rp-kpi-header">
              <span className="rp-kpi-badge kpi-amber">Mặt bằng hiệu lực</span>
            </div>
            <div className="rp-kpi-value">
              {reportData.summary.banBooth + reportData.summary.backdrop}
            </div>
            <div className="rp-kpi-label">Không tính hồ sơ từ chối / hủy</div>
            <div className="rp-kpi-footer">
              <span>
                Bàn/Booth: {reportData.summary.banBooth} · Backdrop: {reportData.summary.backdrop} · Ký 3 bên: {reportData.summary.threePartyCount}
              </span>
            </div>
          </div>

          <div className="rp-kpi-card">
            <div className="rp-kpi-header">
              <span className="rp-kpi-badge kpi-purple">Điều 9 &amp; Đối tác</span>
            </div>
            <div className="rp-kpi-value">{reportData.summary.postGood}</div>
            <div className="rp-kpi-label">Đạt chuẩn ({reportData.summary.uniqueCompanies} DN đối tác)</div>
            <div className="rp-kpi-footer">
              <span>
                Nhắc nhở: {reportData.summary.postReminder} · Vi phạm: {reportData.summary.postViolation} · Chờ: {reportData.summary.postPending}
              </span>
            </div>
          </div>
        </div>

        {subTab === 'stats' && (
          <>
            {scopeMode === 'year' && (
              <div className="rp-card">
                <div className="rp-card-header">
                  <h3 className="rp-card-title">
                    Bảng Tổng hợp 12 Tháng — Năm {yearStr}
                  </h3>
                </div>
                <div className="rp-table-wrapper">
                  <table className="rp-table">
                    <thead>
                      <tr>
                        <th>Tháng</th>
                        <th style={{ textAlign: 'center' }}>Tổng ĐK</th>
                        <th style={{ textAlign: 'center' }}>DN gửi online</th>
                        <th style={{ textAlign: 'center' }}>Đã duyệt</th>
                        <th style={{ textAlign: 'center' }}>Đang xử lý</th>
                        <th style={{ textAlign: 'center' }}>Từ chối / Hủy</th>
                        <th style={{ textAlign: 'center' }}>Số DN</th>
                        <th style={{ textAlign: 'center' }}>Bàn · Backdrop</th>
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
                          <td style={{ textAlign: 'center' }}>{row.online}</td>
                          <td style={{ textAlign: 'center' }}>{row.approved}</td>
                          <td style={{ textAlign: 'center' }}>{row.pendingFlow}</td>
                          <td style={{ textAlign: 'center' }}>{row.rejectedOrCancelled}</td>
                          <td style={{ textAlign: 'center' }}>{row.companyCount}</td>
                          <td style={{ textAlign: 'center' }}>
                            {row.banBooth} · {row.backdrop}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr style={{ background: '#f8fafc', fontWeight: 700 }}>
                        <td>Tổng cả năm</td>
                        <td style={{ textAlign: 'center', color: '#21409a' }}>
                          {reportData.yearTotals.total}
                        </td>
                        <td style={{ textAlign: 'center' }}>{reportData.yearTotals.online}</td>
                        <td style={{ textAlign: 'center' }}>{reportData.yearTotals.approved}</td>
                        <td style={{ textAlign: 'center' }}>{reportData.yearTotals.pendingFlow}</td>
                        <td style={{ textAlign: 'center' }}>
                          {reportData.yearTotals.rejectedOrCancelled}
                        </td>
                        <td style={{ textAlign: 'center' }}>{reportData.summary.uniqueCompanies}</td>
                        <td style={{ textAlign: 'center' }}>
                          {reportData.yearTotals.banBooth} · {reportData.yearTotals.backdrop}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>
            )}

            <div className="rp-card">
              <div className="rp-card-header">
                <h3 className="rp-card-title">
                  Danh sách Hồ sơ trong {periodLabel} ({reportData.filteredRecords.length})
                </h3>
              </div>
              <div className="rp-table-wrapper">
                <table className="rp-table">
                  <thead>
                    <tr>
                      <th style={{ width: 48, textAlign: 'center' }}>STT</th>
                      <th style={{ width: 150 }}>Mã HS &amp; Thời gian</th>
                      <th>Doanh nghiệp &amp; Sự kiện</th>
                      <th>Mặt bằng &amp; Hình thức</th>
                      <th style={{ width: 150 }}>Trạng thái</th>
                      <th style={{ width: 170 }}>Hậu kiểm Điều 9</th>
                    </tr>
                  </thead>
                  <tbody>
                    {reportData.filteredRecords.length === 0 ? (
                      <tr>
                        <td colSpan={6} style={{ textAlign: 'center', padding: 20, color: '#64748b' }}>
                          Không có hồ sơ sự kiện doanh nghiệp phù hợp trong {periodLabel}.
                        </td>
                      </tr>
                    ) : (
                      reportData.filteredRecords.map((rec, idx) => {
                        const st = STATUS_STYLES[rec.status];
                        const isThreeParty = Boolean(
                          rec.needsConstructionOrPower || rec.needsThreePartySign
                        );
                        const postNote = [rec.postEventNote, rec.statusReason]
                          .filter(Boolean)
                          .join(' · ');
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
                            <td>
                              <div style={{ fontWeight: 700 }}>{rec.companyName}</div>
                              <div style={{ fontSize: 12.5, color: '#475569' }}>{rec.eventTitle}</div>
                              {(rec.contactPhone || rec.contactEmail) && (
                                <div style={{ fontSize: 11.5, color: '#64748b', marginTop: 2 }}>
                                  {[rec.contactName, rec.contactPhone, rec.contactEmail]
                                    .filter(Boolean)
                                    .join(' · ')}
                                </div>
                              )}
                            </td>
                            <td>
                              <div style={{ fontWeight: 600 }}>
                                {rec.locationIds.map(getLocationShortName).join(', ')}
                              </div>
                              <div style={{ fontSize: 11.5, color: '#64748b', marginTop: 2 }}>
                                {rec.spaceCategory === 'backdrop' ? 'Backdrop' : 'Bàn / Booth'} ·{' '}
                                {SETUP_FORMAT_LABELS[rec.setupFormat] || rec.setupFormat}
                                {isThreeParty ? ' · Ký 3 bên' : ''}
                              </div>
                            </td>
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
                                {STATUS_LABELS[rec.status]}
                              </span>
                            </td>
                            <td>
                              <div>{POST_EVENT_STATUS_LABELS[rec.postEventStatus || 'pending']}</div>
                              {postNote && (
                                <div style={{ fontSize: 11.5, color: '#64748b', marginTop: 2 }}>
                                  {postNote}
                                </div>
                              )}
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

        {subTab === 'partners' && (
          <div className="rp-card">
            <div className="rp-card-header">
              <h3 className="rp-card-title">
                Tổng hợp Doanh nghiệp Đối tác — {periodLabel} ({reportData.partners.length} đơn vị)
              </h3>
            </div>
            <div className="rp-table-wrapper">
              <table className="rp-table">
                <thead>
                  <tr>
                    <th style={{ width: 52, textAlign: 'center' }}>STT</th>
                    <th>Đơn vị / Doanh nghiệp</th>
                    <th style={{ width: 85, textAlign: 'center' }}>Tổng ĐK</th>
                    <th style={{ width: 85, textAlign: 'center' }}>Đã duyệt</th>
                    <th>Lần tổ chức gần nhất</th>
                    <th>Liên hệ</th>
                    <th style={{ width: 170 }}>Hậu kiểm Điều 9</th>
                  </tr>
                </thead>
                <tbody>
                  {reportData.partners.length === 0 ? (
                    <tr>
                      <td colSpan={7} style={{ textAlign: 'center', padding: 20, color: '#64748b' }}>
                        Chưa ghi nhận doanh nghiệp đối tác nào trong {periodLabel}.
                      </td>
                    </tr>
                  ) : (
                    reportData.partners.map((p, idx) => (
                      <tr key={p.companyName}>
                        <td style={{ textAlign: 'center', color: '#64748b' }}>{idx + 1}</td>
                        <td style={{ fontWeight: 700 }}>{p.companyName}</td>
                        <td style={{ textAlign: 'center', fontWeight: 600 }}>{p.totalEvents}</td>
                        <td style={{ textAlign: 'center', fontWeight: 600, color: '#166534' }}>
                          {p.approvedEvents ?? 0}
                        </td>
                        <td>
                          {formatDisplayDate(p.latestDate)} — {p.latestTitle}
                        </td>
                        <td>
                          {[p.contactPhone, p.contactEmail].filter(Boolean).join(' · ') || '--'}
                        </td>
                        <td>{POST_EVENT_STATUS_LABELS[p.worstPostStatus]}</td>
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
