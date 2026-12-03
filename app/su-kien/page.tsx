'use client';

import './su-kien.css';
import Link from 'next/link';
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import EventScheduleMatrix, {
  formatMatrixPeriodLabel,
  stepMatrixAnchorDate,
  type MatrixPeriodMode,
  type MatrixStatusFilter,
} from '@/app/components/EventScheduleMatrix';
import {
  CampusVenueMapModal,
  LookupProgressCard,
  SupportBannerStack,
  type ToastNotice,
} from '@/app/components/EventSupportSystem';
import PublicHeader from '@/app/components/PublicHeader';
import PublicFooter from '@/app/components/PublicFooter';
import { useAppNotify } from '@/app/components/AppNotificationProvider';
import {
  EVENT_LOCATIONS,
  ICC_EVENT_DRIVE_FOLDER_URL,
  ICC_REGULATION_PDF_URL,
  STATUS_LABELS,
  STATUS_STYLES,
  addDaysIso,
  expandDatesBetween,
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
import type {
  EventPublicSlotRecord,
  EventSpaceCategory,
} from '@/lib/event-booking-types';

type PublicTab = 'calendar' | 'lookup' | 'rules';
type ViewType = 'matrix' | 'list';

function getPeriodDateSet(anchorDate: string, periodMode: MatrixPeriodMode): Set<string> {
  if (periodMode === 'month') {
    const [y, m] = anchorDate.slice(0, 7).split('-').map(Number);
    const start = `${y}-${String(m).padStart(2, '0')}-01`;
    const lastDay = new Date(y, m, 0).getDate();
    const end = `${y}-${String(m).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
    return new Set(expandDatesBetween(start, end, 'all', 35));
  }
  const mon = getMondayIso(anchorDate);
  return new Set(Array.from({ length: 7 }, (_, i) => addDaysIso(mon, i)));
}

function PublicEventsContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialRef = searchParams.get('ref') || '';
  const initialTab = searchParams.get('tab');
  const todayIso = getTodayIso();

  const [activeTab, setActiveTab] = useState<PublicTab>(
    initialRef || initialTab === 'lookup'
      ? 'lookup'
      : initialTab === 'rules'
      ? 'rules'
      : 'calendar'
  );
  const [spaceCategory, setSpaceCategory] = useState<EventSpaceCategory>('ban_booth');
  const [periodMode, setPeriodMode] = useState<MatrixPeriodMode>('week');
  const [anchorDate, setAnchorDate] = useState<string>(todayIso);
  const [onlyBookedDays, setOnlyBookedDays] = useState(false);
  const [viewType, setViewType] = useState<ViewType>('matrix');
  const [searchText, setSearchText] = useState('');
  const [statusFilter, setStatusFilter] = useState<MatrixStatusFilter>('all');

  const [slots, setSlots] = useState<EventPublicSlotRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [dataNotice, setDataNotice] = useState<string | null>(null);

  // Modals & Popover
  const [selectedSlot, setSelectedSlot] = useState<EventPublicSlotRecord | null>(null);
  const [mapOpen, setMapOpen] = useState(() => initialTab === 'map');
  const [quickPickDay, setQuickPickDay] = useState<string | null>(null);
  const [filterOpen, setFilterOpen] = useState(false);
  const filterPopoverRef = useRef<HTMLDivElement>(null);

  // Lookup tab state
  const [refInput, setRefInput] = useState(initialRef);
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupResult, setLookupResult] = useState<EventPublicSlotRecord | null>(null);
  const [lookupError, setLookupError] = useState<string | null>(null);

  const appNotify = useAppNotify();

  const pushToast = useCallback(
    (message: string, tone: ToastNotice['tone'] = 'info') => {
      appNotify.toast[tone](message);
    },
    [appNotify]
  );

  const handleCopyText = useCallback(
    async (value: string, label: string) => {
      try {
        if (typeof navigator !== 'undefined' && navigator.clipboard) {
          await navigator.clipboard.writeText(value);
          pushToast(`Đã sao chép ${label}: ${value}`, 'success');
          return;
        }
      } catch {
        // Fallback notice below
      }
      pushToast(`${label}: ${value}`, 'info');
    },
    [pushToast]
  );

  useEffect(() => {
    return subscribePublicEventSlotsWithFallback((items, notice) => {
      setSlots(items);
      setLoading(false);
      setDataNotice(notice);
    });
  }, []);

  useEffect(() => {
    if (!filterOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (filterPopoverRef.current && !filterPopoverRef.current.contains(e.target as Node)) {
        setFilterOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setFilterOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [filterOpen]);

  useEffect(() => {
    if (!selectedSlot && !quickPickDay) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelectedSlot(null);
        setQuickPickDay(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selectedSlot, quickPickDay]);

  const handleLookup = useCallback(
    async (codeOverride?: string) => {
      const raw = (codeOverride ?? refInput).trim();
      const upper = raw.toUpperCase();
      if (!raw) {
        setLookupError('Vui lòng nhập Mã hồ sơ (ví dụ: ICC-SK-... hoặc GS-...) hoặc tên đơn vị.');
        setLookupResult(null);
        return;
      }

      setLookupLoading(true);
      setLookupError(null);

      // 1. Ưu tiên khớp tức thì trong dữ liệu đã tải (bao gồm cả mã GS-... từ Google Sheet)
      const exactLocal = slots.find((s) => s.refCode.toUpperCase() === upper);
      if (exactLocal) {
        setLookupResult(exactLocal);
        setLookupLoading(false);
        return;
      }

      // 2. Thử truy vấn trực tiếp Firestore theo mã chính xác
      try {
        const found = await lookupSlotByRefCode(upper);
        if (found) {
          setLookupResult(found);
          setLookupLoading(false);
          return;
        }
      } catch {
        // Bỏ qua lỗi mạng tạm thời, tiếp tục tìm mờ cục bộ
      }

      // 3. Hỗ trợ tìm theo tên đơn vị / tên sự kiện nếu người dùng quên mã hồ sơ
      const qLower = raw.toLowerCase();
      const fuzzyLocal = slots.find(
        (s) =>
          s.refCode.toUpperCase().includes(upper) ||
          s.companyName.toLowerCase().includes(qLower) ||
          s.eventTitle.toLowerCase().includes(qLower)
      );
      if (fuzzyLocal) {
        setLookupResult(fuzzyLocal);
        pushToast(`Đã tìm thấy hồ sơ khớp với "${raw}": ${fuzzyLocal.refCode}`, 'info');
      } else {
        setLookupResult(null);
        setLookupError(
          `Không tìm thấy hồ sơ mang mã hoặc tên "${raw}". Vui lòng kiểm tra lại hoặc chọn gợi ý gần đây bên dưới.`
        );
      }
      setLookupLoading(false);
    },
    [refInput, slots, pushToast]
  );

  useEffect(() => {
    const target: PublicTab =
      initialRef || initialTab === 'lookup'
        ? 'lookup'
        : initialTab === 'rules'
        ? 'rules'
        : 'calendar';
    const rafId = requestAnimationFrame(() => {
      setActiveTab(target);
      setMapOpen(initialTab === 'map');
    });
    return () => cancelAnimationFrame(rafId);
  }, [initialRef, initialTab]);

  useEffect(() => {
    if (!initialRef) return;
    const t = setTimeout(() => {
      handleLookup(initialRef);
    }, 0);
    return () => clearTimeout(t);
  }, [initialRef, handleLookup]);

  const upcomingList = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    const minDate = addDaysIso(todayIso, -7);
    return slots
      .filter((rec) => {
        if (rec.status === 'rejected' || rec.status === 'cancelled') return false;
        if (rec.spaceCategory !== spaceCategory && viewType === 'list' && !q) {
          return false;
        }
        if (statusFilter === 'approved' && (rec.isHolidayBlock || rec.status !== 'approved')) {
          return false;
        }
        if (
          statusFilter === 'pending_group' &&
          (rec.isHolidayBlock || !['pending', 'coordinating', 'submitted_bgh'].includes(rec.status))
        ) {
          return false;
        }
        if (statusFilter === 'holiday' && !rec.isHolidayBlock) {
          return false;
        }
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
  }, [slots, spaceCategory, viewType, searchText, statusFilter, todayIso]);

  // Phát hiện kỳ đang xem trống trong khi tương lai đã có lịch để gợi ý 1 chạm
  const { periodEmptyButFutureHasSlots, nextUpcomingSlot, futureCount } = useMemo(() => {
    const activeFuture = slots
      .filter((rec) => {
        if (rec.status === 'rejected' || rec.status === 'cancelled') return false;
        return rec.date >= todayIso;
      })
      .sort((a, b) => a.date.localeCompare(b.date));

    const periodDates = getPeriodDateSet(anchorDate, periodMode);
    const hasEventInViewedPeriod = slots.some((rec) => {
      if (rec.status === 'rejected' || rec.status === 'cancelled') return false;
      if (!rec.isHolidayBlock && rec.spaceCategory !== spaceCategory) return false;
      const datesToCheck =
        rec.timeSlots?.length > 0 ? rec.timeSlots.map((s) => s.date) : [rec.date];
      return datesToCheck.some((d) => periodDates.has(d));
    });

    const futureInCategory = activeFuture.filter(
      (rec) => rec.isHolidayBlock || rec.spaceCategory === spaceCategory
    );
    const fallbackFuture = futureInCategory.length > 0 ? futureInCategory : activeFuture;

    return {
      periodEmptyButFutureHasSlots:
        !loading &&
        !hasEventInViewedPeriod &&
        fallbackFuture.length > 0 &&
        !searchText.trim() &&
        statusFilter === 'all',
      nextUpcomingSlot: fallbackFuture[0] || null,
      futureCount: activeFuture.length,
    };
  }, [slots, todayIso, anchorDate, periodMode, spaceCategory, loading, searchText, statusFilter]);

  // Gợi ý mã hồ sơ gần đây cho Tab 2 để tra cứu nhanh 1 chạm
  const recentSampleRefs = useMemo(() => {
    return slots
      .filter((s) => s.status !== 'cancelled' && s.status !== 'rejected' && s.date >= todayIso)
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(0, 4);
  }, [slots, todayIso]);

  const periodLabel = useMemo(
    () => formatMatrixPeriodLabel(anchorDate, periodMode),
    [anchorDate, periodMode]
  );

  const hasActiveFilters = Boolean(searchText.trim() || statusFilter !== 'all' || onlyBookedDays);
  const hasSecondaryOverrides = Boolean(
    statusFilter !== 'all' || onlyBookedDays || viewType !== 'matrix' || periodMode !== 'week'
  );

  const resetFilters = () => {
    setSearchText('');
    setStatusFilter('all');
    setOnlyBookedDays(false);
    setViewType('matrix');
    setPeriodMode('week');
    setFilterOpen(false);
    pushToast('Đã đặt lại toàn bộ bộ lọc hiển thị.', 'info');
  };

  // Danh sách vị trí cho modal chọn nhanh theo ngày (Mobile)
  const quickPickLocations = useMemo(() => {
    if (!quickPickDay) return [];
    const occupiedMap = new Map<string, string>();
    for (const rec of slots) {
      if (rec.status === 'rejected' || rec.status === 'cancelled') continue;
      if (!rec.isHolidayBlock && rec.spaceCategory !== spaceCategory) continue;
      const datesToCheck =
        rec.timeSlots?.length > 0 ? rec.timeSlots.map((s) => s.date) : [rec.date];
      if (!datesToCheck.includes(quickPickDay)) continue;
      for (const id of rec.locationIds) {
        occupiedMap.set(id, rec.companyName);
      }
    }
    return EVENT_LOCATIONS.filter((l) => l.spaceCategory === spaceCategory).map((loc) => ({
      ...loc,
      occupiedBy: occupiedMap.get(loc.id) || null,
    }));
  }, [quickPickDay, slots, spaceCategory]);

  return (
    <div className="ev-page">
      <PublicHeader />

      <main className="ev-container">
        <div className="ev-shell">
          <div className="ev-shell-header ev-shell-header-clean">
            <div>
              <h1 className="ev-page-title">Lịch Mặt bằng Sự kiện</h1>
              <p className="ev-page-sub">
                22 vị trí đặt Bàn, Booth &amp; Backdrop trong hệ thống cơ sở IUH (bao gồm Cơ sở chính &amp; Cơ sở Nguyễn Văn Dung)
              </p>
            </div>
          </div>

          <div className="ev-command-strip" role="navigation" aria-label="Điều hướng và thao tác chính">
            <div className="ev-command-tabs" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'calendar'}
                className={`ev-cmd-btn tone-navy ${activeTab === 'calendar' ? 'active' : ''}`}
                onClick={() => setActiveTab('calendar')}
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" aria-hidden="true">
                  <rect x="3" y="4" width="18" height="18" rx="2" />
                  <line x1="16" y1="2" x2="16" y2="6" />
                  <line x1="8" y1="2" x2="8" y2="6" />
                  <line x1="3" y1="10" x2="21" y2="10" />
                </svg>
                <span>Lịch mặt bằng</span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'lookup'}
                className={`ev-cmd-btn tone-sky ${activeTab === 'lookup' ? 'active' : ''}`}
                onClick={() => setActiveTab('lookup')}
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" aria-hidden="true">
                  <circle cx="11" cy="11" r="7" />
                  <line x1="21" y1="21" x2="16.65" y2="16.65" />
                </svg>
                <span>Tra cứu hồ sơ</span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'rules'}
                className={`ev-cmd-btn tone-amber ${activeTab === 'rules' ? 'active' : ''}`}
                onClick={() => setActiveTab('rules')}
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" aria-hidden="true">
                  <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                  <polyline points="14 2 14 8 20 8" />
                </svg>
                <span>Quy định &amp; Biểu mẫu</span>
              </button>
            </div>

            <div className="ev-command-actions">
              <button
                type="button"
                className="ev-cmd-btn tone-teal"
                onClick={() => setMapOpen(true)}
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" aria-hidden="true">
                  <polygon points="1 6 1 22 8 18 16 22 23 18 23 2 16 6 8 2 1 6" />
                  <line x1="8" y1="2" x2="8" y2="18" />
                  <line x1="16" y1="6" x2="16" y2="22" />
                </svg>
                <span>Sơ đồ vị trí</span>
              </button>

              <Link href="/su-kien/dang-ky/" className="ev-cmd-cta-gold">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
                  <line x1="12" y1="5" x2="12" y2="19" />
                  <line x1="5" y1="12" x2="19" y2="12" />
                </svg>
                <span>Đăng ký mặt bằng</span>
              </Link>
            </div>
          </div>

          <div className="ev-body">
            {activeTab === 'calendar' && (
              <>
                <div className="ev-unified-toolbar">
                  <div className="ev-tool-cluster">
                    <div className="ev-seg" role="tablist" aria-label="Loại mặt bằng">
                      <button
                        type="button"
                        role="tab"
                        aria-selected={spaceCategory === 'ban_booth'}
                        className={`ev-seg-btn ${spaceCategory === 'ban_booth' ? 'active' : ''}`}
                        onClick={() => setSpaceCategory('ban_booth')}
                      >
                        Bàn / Booth
                      </button>
                      <button
                        type="button"
                        role="tab"
                        aria-selected={spaceCategory === 'backdrop'}
                        className={`ev-seg-btn ${spaceCategory === 'backdrop' ? 'active' : ''}`}
                        onClick={() => setSpaceCategory('backdrop')}
                      >
                        Backdrop
                      </button>
                    </div>

                    <div className="ev-seg" aria-label="Điều hướng khoảng thời gian">
                      <button
                        type="button"
                        className="ev-seg-btn ev-seg-icon"
                        onClick={() =>
                          setAnchorDate(stepMatrixAnchorDate(anchorDate, periodMode, -1))
                        }
                        aria-label="Kỳ trước"
                        title="Kỳ trước"
                      >
                        &lsaquo;
                      </button>
                      <span className="ev-seg-label">{periodLabel}</span>
                      <button
                        type="button"
                        className="ev-seg-btn ev-seg-icon"
                        onClick={() =>
                          setAnchorDate(stepMatrixAnchorDate(anchorDate, periodMode, 1))
                        }
                        aria-label="Kỳ sau"
                        title="Kỳ sau"
                      >
                        &rsaquo;
                      </button>
                    </div>

                    <button
                      type="button"
                      className={`ev-btn ev-btn-compact ${anchorDate === todayIso ? 'is-today-active' : ''}`}
                      onClick={() => setAnchorDate(todayIso)}
                      title="Quay về hôm nay"
                    >
                      Hôm nay
                    </button>
                  </div>

                  <div className="ev-tool-cluster ev-tool-right-cluster">
                    <input
                      type="search"
                      className="ev-input ev-search-input"
                      aria-label="Tìm đơn vị, vị trí hoặc mã hồ sơ"
                      placeholder="Tìm đơn vị, vị trí, mã hồ sơ"
                      value={searchText}
                      onChange={(e) => setSearchText(e.target.value)}
                    />

                    <div className="ev-filter-pop-wrap" ref={filterPopoverRef}>
                      <button
                        type="button"
                        className={`ev-btn ev-btn-compact ${filterOpen || hasSecondaryOverrides ? 'is-active-filter' : ''}`}
                        aria-expanded={filterOpen}
                        aria-haspopup="dialog"
                        onClick={() => setFilterOpen((v) => !v)}
                      >
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                          <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3" />
                        </svg>
                        <span>Bộ lọc &amp; hiển thị</span>
                        {hasSecondaryOverrides && <span className="ev-filter-dot" aria-hidden="true" />}
                      </button>

                      {filterOpen && (
                        <div className="ev-filter-popover" role="dialog" aria-label="Bộ lọc và tùy chọn hiển thị">
                          <div className="ev-pop-section">
                            <div className="ev-pop-label">Kiểu hiển thị</div>
                            <div className="ev-seg ev-seg-full">
                              <button
                                type="button"
                                className={`ev-seg-btn ${viewType === 'matrix' ? 'active' : ''}`}
                                onClick={() => setViewType('matrix')}
                              >
                                Bảng lịch
                              </button>
                              <button
                                type="button"
                                className={`ev-seg-btn ${viewType === 'list' ? 'active' : ''}`}
                                onClick={() => setViewType('list')}
                              >
                                Danh sách ({upcomingList.length})
                              </button>
                            </div>
                          </div>

                          <div className="ev-pop-section">
                            <div className="ev-pop-label">Khoảng thời gian</div>
                            <div className="ev-seg ev-seg-full">
                              <button
                                type="button"
                                className={`ev-seg-btn ${periodMode === 'week' ? 'active' : ''}`}
                                onClick={() => setPeriodMode('week')}
                              >
                                Theo tuần
                              </button>
                              <button
                                type="button"
                                className={`ev-seg-btn ${periodMode === 'month' ? 'active' : ''}`}
                                onClick={() => setPeriodMode('month')}
                              >
                                Theo tháng
                              </button>
                            </div>
                          </div>

                          <div className="ev-pop-section">
                            <label htmlFor="ev-status-filter" className="ev-pop-label">
                              Trạng thái hồ sơ
                            </label>
                            <select
                              id="ev-status-filter"
                              className="ev-select"
                              value={statusFilter}
                              onChange={(e) => setStatusFilter(e.target.value as MatrixStatusFilter)}
                            >
                              <option value="all">Tất cả trạng thái</option>
                              <option value="approved">Đã duyệt tổ chức</option>
                              <option value="pending_group">Chờ duyệt / Trình BGH</option>
                              <option value="holiday">Ngày nghỉ lễ / Khóa</option>
                            </select>
                          </div>

                          <label className="ev-pop-check">
                            <input
                              type="checkbox"
                              checked={onlyBookedDays}
                              onChange={(e) => setOnlyBookedDays(e.target.checked)}
                            />
                            <span>Chỉ hiện ngày có lịch</span>
                          </label>

                          <div className="ev-pop-foot">
                            <button
                              type="button"
                              className="ev-inline-link-btn"
                              onClick={resetFilters}
                            >
                              Đặt lại
                            </button>
                            <button
                              type="button"
                              className="ev-btn ev-btn-sm ev-btn-primary"
                              onClick={() => setFilterOpen(false)}
                            >
                              Áp dụng
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                <SupportBannerStack
                  todayIso={todayIso}
                  dataNotice={dataNotice}
                  periodEmptyButFutureHasSlots={periodEmptyButFutureHasSlots}
                  nextUpcomingSlot={nextUpcomingSlot}
                  futureCount={futureCount}
                  onJumpToNextUpcoming={(iso, cat) => {
                    setSpaceCategory(cat);
                    setAnchorDate(iso);
                    pushToast(
                      `Đã chuyển đến lịch có sự kiện ngày ${formatDisplayDate(iso)}.`,
                      'success'
                    );
                  }}
                  onOpenRules={() => setActiveTab('rules')}
                />

                {loading ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10, padding: 8 }}>
                    <div className="wp-skeleton" style={{ height: 38, width: '100%' }} />
                    <div className="wp-skeleton" style={{ height: 42, width: '100%' }} />
                    <div className="wp-skeleton" style={{ height: 42, width: '94%' }} />
                    <div className="wp-skeleton" style={{ height: 42, width: '100%' }} />
                  </div>
                ) : viewType === 'matrix' ? (
                  <div className="wp-tab-fade">
                    <EventScheduleMatrix
                      records={slots}
                      spaceCategory={spaceCategory}
                      onSpaceCategoryChange={setSpaceCategory}
                      periodMode={periodMode}
                      onPeriodModeChange={setPeriodMode}
                      anchorDate={anchorDate}
                      onAnchorDateChange={setAnchorDate}
                      onlyBookedDays={onlyBookedDays}
                      onOnlyBookedDaysChange={setOnlyBookedDays}
                      searchQuery={searchText}
                      statusFilter={statusFilter}
                      hideToolbar
                      onSelectRecord={(rec) => setSelectedSlot(rec)}
                      onSelectEmptyCell={(iso, locId) =>
                        router.push(`/su-kien/dang-ky/?date=${iso}&loc=${encodeURIComponent(locId)}`)
                      }
                      onSelectEmptyDay={(iso) => setQuickPickDay(iso)}
                    />
                  </div>
                ) : upcomingList.length === 0 ? (
                  <div className="ev-alert ev-alert-info">
                    Không có sự kiện nào phù hợp điều kiện lọc hiện tại.{' '}
                    {hasActiveFilters && (
                      <button
                        type="button"
                        className="ev-inline-link-btn"
                        onClick={resetFilters}
                      >
                        Đặt lại bộ lọc
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="ev-list-grid">
                    {upcomingList.map((rec) => {
                      const st = STATUS_STYLES[rec.status];
                      return (
                        <button
                          key={rec.id}
                          type="button"
                          className="ev-card ev-card-clickable"
                          onClick={() => setSelectedSlot(rec)}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'center', width: '100%' }}>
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
                          <span className="ev-card-foot-hint">
                            Bấm để xem chi tiết &amp; theo dõi tiến độ
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </>
            )}

            {activeTab === 'lookup' && (
              <div style={{ maxWidth: 740 }}>
                <div className="ev-section-card">
                  <h2 className="ev-section-title">Tra cứu tiến độ xử lý hồ sơ sự kiện</h2>
                  <p style={{ fontSize: 13, color: '#475569', marginTop: 0 }}>
                    Nhập <strong>Mã hồ sơ</strong> (dạng <code>ICC-SK-...</code> hoặc <code>GS-...</code>) hoặc <strong>Tên đơn vị</strong> để theo dõi tiến trình thẩm định và trình Ban Giám hiệu.
                  </p>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <input
                      type="text"
                      className="ev-input"
                      style={{ flex: 1, minWidth: 220 }}
                      placeholder="Nhập mã hồ sơ (ICC-SK-..., GS-...) hoặc tên đơn vị"
                      value={refInput}
                      onChange={(e) => setRefInput(e.target.value)}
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

                  {recentSampleRefs.length > 0 && (
                    <div className="ev-lookup-chips">
                      <span>Tra cứu nhanh:</span>
                      {recentSampleRefs.map((sample) => (
                        <button
                          key={sample.id}
                          type="button"
                          className="ev-lookup-chip"
                          onClick={() => {
                            setRefInput(sample.refCode);
                            handleLookup(sample.refCode);
                          }}
                        >
                          {sample.refCode} · {sample.companyName}
                        </button>
                      ))}
                    </div>
                  )}

                  {lookupError && (
                    <div className="ev-alert ev-alert-danger" style={{ marginTop: 12, marginBottom: 0 }}>
                      {lookupError}
                    </div>
                  )}

                  {lookupResult && (
                    <LookupProgressCard
                      record={lookupResult}
                      onCopyRef={(code) => handleCopyText(code, 'Mã hồ sơ')}
                    />
                  )}
                </div>
              </div>
            )}

            {activeTab === 'rules' && (
              <div className="ev-grid-2">
                <div className="ev-section-card">
                  <h2 className="ev-section-title">Quy định Tổ chức Sự kiện &amp; Hồ sơ mẫu</h2>
                  <ul className="ev-rule-list">
                    <li>
                      <strong>Thời hạn gửi hồ sơ sân trường:</strong> Tối thiểu{' '}
                      <strong>10 ngày làm việc</strong> trước ngày dự kiến tổ chức, gửi về Trung tâm Thông tin - Truyền thông (ICC).
                    </li>
                    <li>
                      <strong>Quy trình xét duyệt:</strong> Hoạt động quảng bá sản phẩm/dịch vụ được rà soát trong 03 ngày làm việc; sự kiện phức hợp cần lấy ý kiến phối hợp các đơn vị liên quan (03–05 ngày làm việc) trước khi phê duyệt.
                    </li>
                    <li>
                      <strong>Nguyên tắc ưu tiên &amp; chống trùng lịch:</strong> Hệ thống khóa các ô đã giữ chỗ để tránh trùng lặp vị trí và khung giờ.
                    </li>
                    <li>
                      <strong>Trách nhiệm an toàn &amp; hoàn trả:</strong> Không bán vé trái phép, không chuyển nhượng bên thứ ba, bồi thường nếu hư hỏng cơ sở vật chất và hoàn trả nguyên trạng mặt bằng.
                    </li>
                  </ul>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 12 }}>
                    <a
                      href={ICC_EVENT_DRIVE_FOLDER_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="ev-btn ev-btn-primary"
                    >
                      Mở Kho Hồ sơ &amp; Biểu mẫu (Google Drive)
                    </a>
                    <a
                      href={ICC_REGULATION_PDF_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="ev-btn"
                    >
                      Tải văn bản quy định (PDF)
                    </a>
                    <button
                      type="button"
                      className="ev-btn"
                      onClick={() => setMapOpen(true)}
                    >
                      Xem sơ đồ 22 vị trí
                    </button>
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
                      <li>Khu vực Sự kiện A7, E4, Cơ sở Nguyễn Văn Dung (NVD) và Trước/Sau Nhà E (Booth 3x3m cạnh đầu thang cuốn).</li>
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

      {/* Modal Chi tiết Lịch Giữ Chỗ */}
      {selectedSlot && (
        <div
          className="ev-modal-backdrop"
          onClick={(e) => e.target === e.currentTarget && setSelectedSlot(null)}
        >
          <div
            className="ev-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="slot-detail-title"
          >
            <div className="ev-modal-head">
              <h3 id="slot-detail-title" className="ev-modal-title">
                Chi tiết lịch giữ chỗ mặt bằng
              </h3>
              <button
                type="button"
                className="ev-modal-icon-close"
                onClick={() => setSelectedSlot(null)}
                aria-label="Đóng cửa sổ chi tiết"
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                  <line x1="18" y1="6" x2="6" y2="18" />
                  <line x1="6" y1="6" x2="18" y2="18" />
                </svg>
              </button>
            </div>
            <div className="ev-modal-body">
              <p><strong>Mã hồ sơ:</strong> {selectedSlot.refCode}</p>
              <p><strong>Đơn vị:</strong> {selectedSlot.companyName}</p>
              <p><strong>Sự kiện:</strong> {selectedSlot.eventTitle || selectedSlot.companyName}</p>
              <p><strong>Vị trí:</strong> {selectedSlot.locationIds.map(getLocationName).join(', ')}</p>
              <p>
                <strong>Thời gian:</strong>{' '}
                {(selectedSlot.timeSlots || []).map((s) => `${formatDisplayDate(s.date)} (${s.prepStart}–${s.teardownEnd})`).join('; ')}
              </p>
              <p><strong>Trạng thái:</strong> {STATUS_LABELS[selectedSlot.status]}</p>
              {selectedSlot.needsThreePartySign && (
                <div className="ev-alert ev-alert-warn" style={{ marginBottom: 0 }}>
                  Hạng mục có thi công/nguồn điện — áp dụng Biên bản phối hợp 3 bên.
                </div>
              )}
            </div>
            <div className="ev-modal-foot">
              <button
                type="button"
                className="ev-btn"
                onClick={() => handleCopyText(selectedSlot.refCode, 'Mã hồ sơ')}
              >
                Sao chép mã
              </button>
              <button
                type="button"
                className="ev-btn ev-btn-primary"
                onClick={() => {
                  const target = selectedSlot;
                  setSelectedSlot(null);
                  setRefInput(target.refCode);
                  setLookupResult(target);
                  setLookupError(null);
                  setActiveTab('lookup');
                }}
              >
                Theo dõi tiến độ hồ sơ
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Chọn nhanh vị trí khi bấm "+ Đặt lịch ngày này" trên Mobile */}
      {quickPickDay && (
        <div
          className="ev-modal-backdrop"
          onClick={(e) => e.target === e.currentTarget && setQuickPickDay(null)}
        >
          <div
            className="ev-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="quick-pick-title"
          >
            <div className="ev-modal-head">
              <div>
                <h3 id="quick-pick-title" className="ev-modal-title">
                  Chọn vị trí ngày {formatWeekdayVi(quickPickDay)}, {formatDisplayDate(quickPickDay)}
                </h3>
                <p style={{ margin: '2px 0 0', fontSize: 12, color: '#64748b' }}>
                  Nhóm đang xem: {spaceCategory === 'backdrop' ? 'Đặt Backdrop (10 vị trí)' : 'Đặt Bàn / Booth (12 vị trí)'}
                </p>
              </div>
              <button
                type="button"
                className="ev-modal-icon-close"
                onClick={() => setQuickPickDay(null)}
                aria-label="Đóng chọn vị trí"
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                  <line x1="18" y1="6" x2="6" y2="18" />
                  <line x1="6" y1="6" x2="18" y2="18" />
                </svg>
              </button>
            </div>
            <div className="ev-modal-body">
              <div className="ev-quick-pick-grid">
                {quickPickLocations.map((loc) => (
                  <button
                    key={loc.id}
                    type="button"
                    disabled={Boolean(loc.occupiedBy)}
                    className="ev-quick-pick-item"
                    onClick={() => {
                      const d = quickPickDay;
                      setQuickPickDay(null);
                      router.push(`/su-kien/dang-ky/?date=${d}&loc=${encodeURIComponent(loc.id)}`);
                    }}
                  >
                    <div>
                      <div className="ev-map-loc-name">{loc.name}</div>
                      <div className="ev-map-loc-rule">
                        {loc.occupiedBy ? `Đã giữ chỗ: ${loc.occupiedBy}` : loc.capacityRule}
                      </div>
                    </div>
                    <span
                      className="ev-badge"
                      style={
                        loc.occupiedBy
                          ? { background: '#fef2f2', color: '#991b1b', borderColor: '#fecaca' }
                          : { background: '#eff6ff', color: '#1d4ed8', borderColor: '#bfdbfe' }
                      }
                    >
                      {loc.occupiedBy ? 'Đã có lịch' : 'Đặt chỗ'}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Sơ đồ 22 vị trí tương tác */}
      <CampusVenueMapModal
        open={mapOpen}
        activeCategory={spaceCategory}
        onClose={() => setMapOpen(false)}
        onFilterByBuilding={(keyword, cat) => {
          setActiveTab('calendar');
          setSpaceCategory(cat);
          setSearchText(keyword);
          pushToast(`Đang lọc lịch khu vực ${keyword}.`, 'info');
        }}
        onBookLocation={(locId) => {
          setMapOpen(false);
          router.push(`/su-kien/dang-ky/?loc=${encodeURIComponent(locId)}`);
        }}
      />

      <PublicFooter />
    </div>
  );
}

export default function PublicEventsPage() {
  return (
    <Suspense
      fallback={
        <div className="ev-page">
          <div className="ev-container">
            <div className="ev-alert ev-alert-info">Đang tải Cổng Mặt bằng Sự kiện IUH...</div>
          </div>
        </div>
      }
    >
      <PublicEventsContent />
    </Suspense>
  );
}
