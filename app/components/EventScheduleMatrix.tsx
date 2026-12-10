'use client';

import './event-matrix.css';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BACKDROP_MATRIX_GROUPS,
  BAN_BOOTH_MATRIX_GROUPS,
  STATUS_LABELS,
  STATUS_STYLES,
  addDaysIso,
  expandDatesBetween,
  formatDisplayDate,
  formatWeekdayVi,
  getMondayIso,
  isPubliclyVisibleSlot,
} from '@/lib/event-booking-constants';
import { useClientTodayIso } from '@/app/hooks/useClientTodayIso';
import { matchesEventQuery } from '@/lib/event-booking-service';
import type {
  EventPublicSlotRecord,
  EventSpaceCategory,
} from '@/lib/event-booking-types';

export type MatrixPeriodMode = 'week' | 'month';
export type MatrixStatusFilter = 'all' | 'approved' | 'pending_group' | 'holiday';

export interface EventScheduleMatrixProps {
  records: EventPublicSlotRecord[];
  spaceCategory: EventSpaceCategory;
  onSpaceCategoryChange: (cat: EventSpaceCategory) => void;
  periodMode: MatrixPeriodMode;
  onPeriodModeChange: (mode: MatrixPeriodMode) => void;
  anchorDate: string; // YYYY-MM-DD (Monday for week, 1st or any day in target month for month)
  onAnchorDateChange: (nextIso: string) => void;
  onlyBookedDays: boolean;
  onOnlyBookedDaysChange: (val: boolean) => void;
  showPastDays?: boolean;
  onShowPastDaysChange?: (val: boolean) => void;
  searchQuery?: string;
  statusFilter?: MatrixStatusFilter;
  onSelectRecord?: (rec: EventPublicSlotRecord) => void;
  onSelectEmptyCell?: (isoDate: string, locationId: string) => void;
  onSelectEmptyDay?: (isoDate: string) => void;
  hideToolbar?: boolean;
  hideBottomLegend?: boolean;
  scrollToTodaySignal?: number;
  isAdmin?: boolean;
}

export function getMonthBounds(iso: string): { start: string; end: string; label: string } {
  const [y, m] = iso.slice(0, 7).split('-').map(Number);
  const start = `${y}-${String(m).padStart(2, '0')}-01`;
  const lastDay = new Date(y, m, 0).getDate();
  const end = `${y}-${String(m).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
  return { start, end, label: `Tháng ${String(m).padStart(2, '0')}/${y}` };
}

export function shiftMonthIso(iso: string, deltaMonths: number): string {
  const [y, m] = iso.slice(0, 7).split('-').map(Number);
  const d = new Date(y, m - 1 + deltaMonths, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
}

/** Format human-readable period range label for either week or month view. */
export function formatMatrixPeriodLabel(anchorDate: string, periodMode: MatrixPeriodMode): string {
  if (periodMode === 'month') {
    return getMonthBounds(anchorDate).label;
  }
  const mon = getMondayIso(anchorDate);
  const sun = addDaysIso(mon, 6);
  const sameYear = mon.slice(0, 4) === sun.slice(0, 4);
  const left = sameYear ? formatDisplayDate(mon).slice(0, 5) : formatDisplayDate(mon);
  return `${left} – ${formatDisplayDate(sun)}`;
}

/** Step anchor date forward or backward by 1 week or 1 month. */
export function stepMatrixAnchorDate(
  anchorDate: string,
  periodMode: MatrixPeriodMode,
  dir: -1 | 1
): string {
  return periodMode === 'month'
    ? shiftMonthIso(anchorDate, dir)
    : addDaysIso(getMondayIso(anchorDate), dir * 7);
}

export default function EventScheduleMatrix({
  records,
  spaceCategory,
  onSpaceCategoryChange,
  periodMode,
  onPeriodModeChange,
  anchorDate,
  onAnchorDateChange,
  onlyBookedDays,
  onOnlyBookedDaysChange,
  showPastDays,
  onShowPastDaysChange,
  searchQuery = '',
  statusFilter = 'all',
  onSelectRecord,
  onSelectEmptyCell,
  onSelectEmptyDay,
  hideToolbar = false,
  hideBottomLegend = false,
  scrollToTodaySignal = 0,
  isAdmin = false,
}: EventScheduleMatrixProps) {
  const todayIso = useClientTodayIso();
  const tableWrapRef = useRef<HTMLDivElement>(null);
  const todayRowRef = useRef<HTMLTableRowElement>(null);
  const lastSignalRef = useRef(0);
  const [hoveredClusterIdx, setHoveredClusterIdx] = useState<number | null>(null);
  const [internalShowPastDays, setInternalShowPastDays] = useState(!isAdmin);

  const effectiveShowPastDays = showPastDays ?? internalShowPastDays;
  const handleShowPastDaysToggle = (next: boolean) => {
    if (onShowPastDaysChange) {
      onShowPastDaysChange(next);
    } else {
      setInternalShowPastDays(next);
    }
  };

  const columnGroups = useMemo(
    () => (spaceCategory === 'backdrop' ? BACKDROP_MATRIX_GROUPS : BAN_BOOTH_MATRIX_GROUPS),
    [spaceCategory]
  );

  const flatColumns = useMemo(
    () =>
      columnGroups.flatMap((g, clusterIdx) =>
        g.columns.map((c) => ({ ...c, cluster: g.cluster, clusterIdx }))
      ),
    [columnGroups]
  );

  const { allDates, periodLabel } = useMemo(() => {
    if (!anchorDate) {
      return { allDates: [] as string[], periodLabel: 'Đang tải lịch...' };
    }
    if (periodMode === 'month') {
      const bounds = getMonthBounds(anchorDate);
      return {
        allDates: expandDatesBetween(bounds.start, bounds.end, 'all', 35),
        periodLabel: bounds.label,
      };
    }
    const mon = getMondayIso(anchorDate);
    const sun = addDaysIso(mon, 6);
    return {
      allDates: Array.from({ length: 7 }, (_, i) => addDaysIso(mon, i)),
      periodLabel: `${formatDisplayDate(mon)} – ${formatDisplayDate(sun)}`,
    };
  }, [periodMode, anchorDate]);

  const colIdSet = useMemo(
    () => new Set(flatColumns.map((c) => c.id)),
    [flatColumns]
  );

  // Lập chỉ mục theo (date__locationId)
  const cellMap = useMemo(() => {
    const map = new Map<string, EventPublicSlotRecord[]>();
    const dateSet = new Set(allDates);

    for (const rec of records) {
      if (rec.status === 'rejected' || rec.status === 'cancelled') continue;
      if (
        !rec.isHolidayBlock &&
        !rec.locationIds?.some((id) => colIdSet.has(id))
      ) {
        continue;
      }

      if (statusFilter === 'approved' && (rec.isHolidayBlock || rec.status !== 'approved')) {
        continue;
      }
      if (
        statusFilter === 'pending_group' &&
        (rec.isHolidayBlock ||
          !['pending', 'coordinating', 'submitted_bgh'].includes(rec.status))
      ) {
        continue;
      }
      if (statusFilter === 'holiday' && !rec.isHolidayBlock) {
        continue;
      }

      const isAnonymizedPending = !isAdmin && !isPubliclyVisibleSlot(rec);
      if (searchQuery.trim() && (isAnonymizedPending || !matchesEventQuery(rec, searchQuery))) {
        continue;
      }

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
        if (!dateSet.has(s.date)) continue;
        if (rec.isHolidayBlock) {
          for (const col of flatColumns) {
            const key = `${s.date}__${col.id}`;
            const arr = map.get(key) || [];
            if (!arr.some((x) => x.id === rec.id)) arr.push(rec);
            map.set(key, arr);
          }
          continue;
        }
        for (const locId of rec.locationIds) {
          if (!colIdSet.has(locId)) continue;
          const key = `${s.date}__${locId}`;
          const arr = map.get(key) || [];
          if (!arr.some((x) => x.id === rec.id)) arr.push(rec);
          map.set(key, arr);
        }
      }
    }
    return map;
  }, [records, allDates, colIdSet, flatColumns, searchQuery, statusFilter, isAdmin]);

  const displayedDates = useMemo(() => {
    let base = allDates;
    if (!effectiveShowPastDays && todayIso) {
      base = base.filter((iso) => iso >= todayIso);
    }
    if (!onlyBookedDays) return base;
    return base.filter((iso) =>
      flatColumns.some((col) => (cellMap.get(`${iso}__${col.id}`)?.length || 0) > 0)
    );
  }, [allDates, effectiveShowPastDays, todayIso, onlyBookedDays, flatColumns, cellMap]);

  const hasHiddenPastDates =
    !effectiveShowPastDays && Boolean(todayIso) && allDates.some((iso) => iso < todayIso);

  const handleStep = (dir: -1 | 1) => {
    if (!anchorDate) return;
    onAnchorDateChange(stepMatrixAnchorDate(anchorDate, periodMode, dir));
  };

  // Khi mở lịch theo tháng có chứa ngày Hôm nay, tự cuộn tới sát Hôm nay (giữ 1-2 ngày đệm phía trên)
  useEffect(() => {
    if (periodMode !== 'month') return;
    const wrap = tableWrapRef.current;
    const todayRow = todayRowRef.current;
    if (!wrap || !todayRow) return;

    const rafId = window.requestAnimationFrame(() => {
      const wrapRect = wrap.getBoundingClientRect();
      const rowRect = todayRow.getBoundingClientRect();
      const theadHeight = wrap.querySelector('thead')?.getBoundingClientRect().height ?? 88;
      // Giữ ~2 dòng đệm phía trên ngày Hôm nay dưới phần thead dính
      const targetTop = rowRect.top - wrapRect.top + wrap.scrollTop - theadHeight - 94;
      const triggeredByClick = scrollToTodaySignal !== lastSignalRef.current;
      lastSignalRef.current = scrollToTodaySignal;
      wrap.scrollTo({
        top: Math.max(0, targetTop),
        behavior: triggeredByClick ? 'smooth' : 'auto',
      });
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [periodMode, anchorDate, spaceCategory, onlyBookedDays, effectiveShowPastDays, scrollToTodaySignal, displayedDates.length]);

  return (
    <div className="evm-root">
      {!hideToolbar && (
        <div className="evm-toolbar">
          <div className="evm-tool-left">
            <div className="evm-seg" role="tablist" aria-label="Loại mặt bằng">
              <button
                type="button"
                className={`evm-seg-btn ${spaceCategory === 'ban_booth' ? 'active' : ''}`}
                onClick={() => onSpaceCategoryChange('ban_booth')}
              >
                Bàn / Booth
              </button>
              <button
                type="button"
                className={`evm-seg-btn ${spaceCategory === 'backdrop' ? 'active' : ''}`}
                onClick={() => onSpaceCategoryChange('backdrop')}
              >
                Backdrop
              </button>
            </div>

            <label className="evm-toggle-check">
              <input
                type="checkbox"
                checked={onlyBookedDays}
                onChange={(e) => onOnlyBookedDaysChange(e.target.checked)}
              />
              <span>Chỉ hiện ngày có lịch</span>
            </label>

            <label className="evm-toggle-check">
              <input
                type="checkbox"
                checked={effectiveShowPastDays}
                onChange={(e) => handleShowPastDaysToggle(e.target.checked)}
              />
              <span>Hiện ngày đã qua</span>
            </label>
          </div>

          <div className="evm-tool-right">
            <div className="evm-seg" aria-label="Kiểu khoảng thời gian">
              <button
                type="button"
                className={`evm-seg-btn ${periodMode === 'week' ? 'active' : ''}`}
                onClick={() => onPeriodModeChange('week')}
              >
                Theo tuần
              </button>
              <button
                type="button"
                className={`evm-seg-btn ${periodMode === 'month' ? 'active' : ''}`}
                onClick={() => onPeriodModeChange('month')}
              >
                Theo tháng
              </button>
            </div>

            <div className="evm-seg" aria-label="Điều hướng thời gian">
              <button
                type="button"
                className="evm-seg-btn"
                onClick={() => handleStep(-1)}
                title="Kỳ trước"
              >
                &lsaquo; Trước
              </button>
              <button
                type="button"
                className="evm-seg-btn"
                onClick={() => onAnchorDateChange(todayIso)}
                title="Về hôm nay"
              >
                Hôm nay
              </button>
              <button
                type="button"
                className="evm-seg-btn"
                onClick={() => handleStep(1)}
                title="Kỳ sau"
              >
                Sau &rsaquo;
              </button>
            </div>

            <span className="evm-period-label">{periodLabel}</span>
          </div>
        </div>
      )}

      {/* Ma trận Ngày x Cột Địa điểm (giống Google Sheet) */}
      {displayedDates.length === 0 ? (
        <div className="evm-empty">
          {hasHiddenPastDates && !onlyBookedDays ? (
            <>
              Toàn bộ các ngày trong khoảng <strong>{periodLabel}</strong> đều đã qua.{' '}
              <button
                type="button"
                className="evm-seg-btn"
                style={{ marginLeft: 8, background: '#fff', border: '1px solid #cbd5e1' }}
                onClick={() => handleShowPastDaysToggle(true)}
              >
                Hiện ngày đã qua
              </button>
            </>
          ) : (
            <>
              Không có sự kiện nào trong khoảng <strong>{periodLabel}</strong>. Bỏ chọn &ldquo;Chỉ hiện ngày có lịch&rdquo;
              {hasHiddenPastDates ? ', bật "Hiện ngày đã qua"' : ''} hoặc chuyển sang tuần/tháng khác để xem lịch trống.
            </>
          )}
        </div>
      ) : (
        <>
          <div className="evm-table-wrap" ref={tableWrapRef}>
            <table className="evm-table" onMouseLeave={() => setHoveredClusterIdx(null)}>
              <thead>
                <tr>
                  <th
                    rowSpan={2}
                    className="evm-date-th"
                    onMouseEnter={() => setHoveredClusterIdx(null)}
                  >
                    <div>THỜI GIAN</div>
                    <div className="evm-th-sub">Ngày &amp; Thứ</div>
                  </th>
                  {columnGroups.map((group, clusterIdx) => (
                    <th
                      key={group.cluster}
                      colSpan={group.columns.length}
                      className="evm-cluster-th"
                      data-cluster-hover={
                        hoveredClusterIdx === clusterIdx ? String(clusterIdx) : undefined
                      }
                      onMouseEnter={() => setHoveredClusterIdx(clusterIdx)}
                    >
                      <div>{group.cluster}</div>
                      {group.capacityHint && (
                        <div className="evm-th-sub">{group.capacityHint}</div>
                      )}
                    </th>
                  ))}
                </tr>
                <tr>
                  {flatColumns.map((col) => {
                    const colText = col.label ? `${col.cluster} — ${col.label}` : col.cluster;
                    return (
                      <th
                        key={col.id}
                        className="evm-loc-th"
                        data-cluster-hover={
                          hoveredClusterIdx === col.clusterIdx
                            ? String(col.clusterIdx)
                            : undefined
                        }
                        onMouseEnter={() => setHoveredClusterIdx(col.clusterIdx)}
                        title={`${colText}. Bấm ô trống (+) để đặt lịch vị trí này`}
                      >
                        {col.label || '\u00A0'}
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody>
                {displayedDates.map((iso) => {
                  const weekday = formatWeekdayVi(iso);
                  const isToday = iso === todayIso;
                  const isWeekend = weekday === 'Thứ Bảy' || weekday === 'Chủ Nhật';
                  const isPast = iso < todayIso;

                  return (
                    <tr
                      key={iso}
                      ref={isToday ? todayRowRef : undefined}
                      className={`${isToday ? 'evm-row-today' : ''} ${
                        isWeekend ? 'evm-row-weekend' : ''
                      } ${isPast ? 'evm-row-past' : ''}`}
                    >
                      <td
                        className="evm-date-td"
                        onMouseEnter={() => setHoveredClusterIdx(null)}
                      >
                        <div className="evm-date-main">
                          <span>{formatDisplayDate(iso)}</span>
                          {isToday && <span className="evm-today-pill">Hôm nay</span>}
                        </div>
                        <div className="evm-date-week">{weekday}</div>
                      </td>

                      {flatColumns.map((col) => {
                        const cellItems = cellMap.get(`${iso}__${col.id}`) || [];
                        const slotDisplayName = col.label
                          ? `${col.cluster} (${col.label})`
                          : col.cluster;
                        return (
                          <td
                            key={col.id}
                            className="evm-cell-td"
                            data-cluster-hover={
                              hoveredClusterIdx === col.clusterIdx
                                ? String(col.clusterIdx)
                                : undefined
                            }
                            onMouseEnter={() => setHoveredClusterIdx(col.clusterIdx)}
                          >
                            {cellItems.length > 0 ? (
                              <div className="evm-cell-stack">
                                {cellItems.map((rec) => {
                                  const isMaskedPending = !isAdmin && !isPubliclyVisibleSlot(rec);
                                  const st = STATUS_STYLES[rec.status];
                                  const tone = rec.isHolidayBlock
                                    ? { bg: '#fef2f2', text: '#991b1b', border: '#fecaca' }
                                    : isMaskedPending
                                    ? { bg: '#fffbeb', text: '#92400e', border: '#fde68a' }
                                    : st;
                                  return (
                                    <button
                                      key={rec.id}
                                      type="button"
                                      className="evm-booking-chip"
                                      style={{
                                        background: tone.bg,
                                        color: tone.text,
                                        borderColor: tone.border,
                                      }}
                                      title={
                                        isMaskedPending
                                          ? `Đã có đơn vị đăng ký (${rec.timeStart}–${rec.timeEnd}) — Đang chờ duyệt`
                                          : `${rec.companyName} — ${rec.eventTitle} (${rec.timeStart}–${rec.timeEnd}) [${STATUS_LABELS[rec.status]}]`
                                      }
                                      onClick={() => onSelectRecord?.(rec)}
                                    >
                                      <span className="evm-chip-name">
                                        {isMaskedPending ? 'Đã có đơn vị đăng ký' : rec.companyName}
                                      </span>
                                      <span className="evm-chip-meta">
                                        {rec.isHolidayBlock
                                          ? 'Nghỉ lễ'
                                          : isMaskedPending
                                          ? `Chờ duyệt · ${rec.timeStart}–${rec.timeEnd}`
                                          : `${rec.timeStart}–${rec.timeEnd}`}
                                        {!isMaskedPending && rec.needsThreePartySign ? ' • 3 bên' : ''}
                                      </span>
                                    </button>
                                  );
                                })}
                              </div>
                            ) : !isPast ? (
                              <button
                                type="button"
                                className="evm-empty-slot-btn"
                                aria-label={`Đặt ${slotDisplayName} ngày ${formatDisplayDate(iso)}`}
                                title={`Đặt ${slotDisplayName} ngày ${formatDisplayDate(iso)}`}
                                onClick={() => onSelectEmptyCell?.(iso, col.id)}
                              >
                                +
                              </button>
                            ) : (
                              <span className="evm-empty-past" aria-hidden="true" />
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile Agenda List (<= 640px) */}
          <div className="evm-mobile-agenda">
            {displayedDates.map((iso) => {
              const weekday = formatWeekdayVi(iso);
              const dayBookings: Array<{ colLabel: string; locId: string; rec: EventPublicSlotRecord }> = [];
              for (const col of flatColumns) {
                const items = cellMap.get(`${iso}__${col.id}`) || [];
                for (const rec of items) {
                  dayBookings.push({
                    colLabel: `${col.cluster} — ${col.label}`,
                    locId: col.id,
                    rec,
                  });
                }
              }
              return (
                <div key={iso} className="evm-mob-day">
                  <div className="evm-mob-day-head">
                    <span>
                      <strong>{weekday}</strong>, {formatDisplayDate(iso)}
                    </span>
                    {iso === todayIso && <span className="evm-today-pill">Hôm nay</span>}
                  </div>
                  {dayBookings.length === 0 ? (
                    <div className="evm-mob-empty">
                      <span>Trống toàn bộ vị trí</span>
                      {!(iso < todayIso) && (onSelectEmptyDay || onSelectEmptyCell) && (
                        <button
                          type="button"
                          className="evm-mob-add-btn"
                          onClick={() =>
                            onSelectEmptyDay
                              ? onSelectEmptyDay(iso)
                              : onSelectEmptyCell?.(iso, flatColumns[0].id)
                          }
                        >
                          + Đặt lịch ngày này
                        </button>
                      )}
                    </div>
                  ) : (
                    <div className="evm-mob-list">
                      {dayBookings.map(({ colLabel, locId, rec }) => {
                        const isMaskedPending = !isAdmin && !isPubliclyVisibleSlot(rec);
                        const st = STATUS_STYLES[rec.status];
                        return (
                          <button
                            key={`${rec.id}_${locId}`}
                            type="button"
                            className="evm-mob-item"
                            onClick={() => onSelectRecord?.(rec)}
                          >
                            <div className="evm-mob-item-top">
                              <strong>{isMaskedPending ? 'Đã có đơn vị đăng ký' : rec.companyName}</strong>
                              <span
                                className="evm-mob-badge"
                                style={{
                                  background: isMaskedPending ? '#fffbeb' : st.bg,
                                  color: isMaskedPending ? '#92400e' : st.text,
                                  borderColor: isMaskedPending ? '#fde68a' : st.border,
                                }}
                              >
                                {isMaskedPending ? 'Chờ duyệt' : STATUS_LABELS[rec.status]}
                              </span>
                            </div>
                            <div className="evm-mob-item-sub">
                              {colLabel} • {rec.timeStart}–{rec.timeEnd}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* Chú thích màu trạng thái đặt bên dưới bảng (ẩn nếu đã hiển thị ở dải trên bảng) */}
      {!hideBottomLegend && (
        <div className="evm-legend">
          <span className="evm-legend-item">
            <span className="evm-dot" style={{ background: '#16a34a' }} />
            Đã duyệt
          </span>
          <span className="evm-legend-item">
            <span className="evm-dot" style={{ background: '#d97706' }} />
            {isAdmin ? 'Chờ duyệt / Trình BGH' : 'Đã có đơn vị đăng ký · Chờ duyệt'}
          </span>
          <span className="evm-legend-item">
            <span className="evm-dot" style={{ background: '#dc2626' }} />
            Nghỉ lễ / Khóa
          </span>
          <span className="evm-legend-hint">
            Bấm ô trống (+) để đặt đúng ngày và vị trí
          </span>
        </div>
      )}
    </div>
  );
}
