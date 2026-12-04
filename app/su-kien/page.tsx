'use client';

import './su-kien.css';
import Link from 'next/link';
import { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import EventScheduleMatrix, {
  formatMatrixPeriodLabel,
  stepMatrixAnchorDate,
  type MatrixPeriodMode,
} from '@/app/components/EventScheduleMatrix';
import {
  CampusVenueMapModal,
  LookupProgressCard,
  getEarliestStandardDateIso,
  type ToastNotice,
} from '@/app/components/EventSupportSystem';
import PublicHeader from '@/app/components/PublicHeader';
import PublicFooter from '@/app/components/PublicFooter';
import { useAppNotify } from '@/app/components/AppNotificationProvider';
import {
  EVENT_LOCATIONS,
  ICC_EVENT_DRIVE_FOLDER_URL,
  STATUS_LABELS,
  STATUS_STYLES,
  addDaysIso,
  buildPhoneLookupToken,
  formatDisplayDate,
  formatWeekdayVi,
  getLocationName,
  getTodayIso,
  isPhoneLookupQuery,
} from '@/lib/event-booking-constants';
import {
  lookupSlotByRefCode,
  lookupSlotsByPhone,
  matchesEventQuery,
  subscribePublicEventSlotsWithFallback,
} from '@/lib/event-booking-service';
import type {
  EventPublicSlotRecord,
  EventSpaceCategory,
} from '@/lib/event-booking-types';

type PublicTab = 'calendar' | 'lookup' | 'rules';
type ViewType = 'matrix' | 'list';

function dedupeSortRecords(items: EventPublicSlotRecord[]): EventPublicSlotRecord[] {
  const map = new Map<string, EventPublicSlotRecord>();
  for (const item of items) {
    if (!item.isHolidayBlock) {
      map.set(item.id, item);
    }
  }
  return Array.from(map.values()).sort((a, b) => b.date.localeCompare(a.date));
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
  // Mặc định hiển thị lịch theo tháng, có nút chuyển nhanh sang tuần ngay bên ngoài
  const [periodMode, setPeriodMode] = useState<MatrixPeriodMode>('month');
  const [anchorDate, setAnchorDate] = useState<string>(todayIso);
  const [onlyBookedDays, setOnlyBookedDays] = useState(false);
  const [viewType, setViewType] = useState<ViewType>('matrix');
  const [searchText, setSearchText] = useState('');
  const [scrollToTodaySignal, setScrollToTodaySignal] = useState(0);

  const [slots, setSlots] = useState<EventPublicSlotRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [dataNotice, setDataNotice] = useState<string | null>(null);

  // Modals chi tiết & Sơ đồ
  const [selectedSlot, setSelectedSlot] = useState<EventPublicSlotRecord | null>(null);
  const [mapOpen, setMapOpen] = useState(() => initialTab === 'map');
  const [quickPickDay, setQuickPickDay] = useState<string | null>(null);

  // Kết quả tra cứu kết hợp ngay trên thanh tìm kiếm
  const [inlineLookupOpen, setInlineLookupOpen] = useState(false);
  const [inlineLookupLoading, setInlineLookupLoading] = useState(false);
  const [inlineLookupResults, setInlineLookupResults] = useState<EventPublicSlotRecord[]>([]);
  const [inlineLookupError, setInlineLookupError] = useState<string | null>(null);

  // State cho URL ?tab=lookup hoặc ?ref=...
  const [refInput, setRefInput] = useState(initialRef);
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupResults, setLookupResults] = useState<EventPublicSlotRecord[]>([]);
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
        // Fallback bên dưới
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

  /** Thực thi tra cứu hồ sơ hợp nhất theo Mã hồ sơ (SK-..., ICC-SK-..., GS-...), SĐT hoặc Tên đơn vị. */
  const executeLookupQuery = useCallback(
    async (rawInput: string): Promise<EventPublicSlotRecord[]> => {
      const raw = rawInput.trim();
      if (!raw) return [];
      const upper = raw.toUpperCase();
      const compactUpper = upper.replace(/[^A-Z0-9]/g, '');

      // 1. Tra cứu theo Số điện thoại người đăng ký (token băm SHA-256 + truy vấn live)
      if (isPhoneLookupQuery(raw)) {
        const token = buildPhoneLookupToken(raw);
        const localPhoneMatches = token
          ? slots.filter((s) => !s.isHolidayBlock && s.lookupPhoneHashes?.includes(token))
          : [];
        let remotePhoneMatches: EventPublicSlotRecord[] = [];
        try {
          remotePhoneMatches = await lookupSlotsByPhone(raw);
        } catch {
          // Tiếp tục dùng dữ liệu cục bộ nếu ngoại tuyến
        }
        return dedupeSortRecords([...localPhoneMatches, ...remotePhoneMatches]);
      }

      // 2. Ưu tiên khớp chính xác Mã hồ sơ (cả mã gọn SK-... lẫn mã cũ ICC-SK-... / GS-...)
      const exactLocal = slots.filter(
        (s) =>
          !s.isHolidayBlock &&
          (s.refCode.toUpperCase() === upper ||
            (compactUpper.length >= 4 &&
              s.refCode.toUpperCase().replace(/[^A-Z0-9]/g, '') === compactUpper))
      );
      if (exactLocal.length > 0) {
        return dedupeSortRecords(exactLocal);
      }

      // 3. Thử truy vấn trực tiếp Firestore theo Mã hồ sơ
      try {
        const found = await lookupSlotByRefCode(upper);
        if (found) return [found];
      } catch {
        // Bỏ qua lỗi mạng tạm thời, chuyển sang tìm mờ
      }

      // 4. Tìm khớp mờ theo phần số mã, tên đơn vị, tên sự kiện hoặc vị trí
      const fuzzy = slots.filter((s) => !s.isHolidayBlock && matchesEventQuery(s, raw));
      return dedupeSortRecords(fuzzy).slice(0, 8);
    },
    [slots]
  );

  // Khi mở trang từ ?ref=... hoặc ?tab=lookup trong URL, chạy tra cứu và đồng bộ tab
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

  const handleLookup = useCallback(
    async (codeOverride?: string) => {
      const isSystemOverride = typeof codeOverride === 'string' && codeOverride.trim().length > 0;
      const raw = (codeOverride ?? refInput).trim();
      if (!raw) {
        setLookupError('Vui lòng nhập Số điện thoại người đăng ký (ví dụ: 0901234567).');
        setLookupResults([]);
        return;
      }
      if (!isSystemOverride && !isPhoneLookupQuery(raw)) {
        setLookupError('Vui lòng nhập đúng Số điện thoại người đăng ký (tối thiểu 8 chữ số).');
        setLookupResults([]);
        return;
      }

      setLookupLoading(true);
      setLookupError(null);
      const found = await executeLookupQuery(raw);
      if (found.length > 0) {
        setLookupResults(found);
      } else {
        setLookupResults([]);
        setLookupError(
          `Chưa tìm thấy hồ sơ khớp với SĐT "${raw}". Vui lòng kiểm tra lại số điện thoại đã dùng khi đăng ký.`
        );
      }
      setLookupLoading(false);
    },
    [refInput, executeLookupQuery]
  );

  useEffect(() => {
    if (!initialRef) return;
    const t = setTimeout(() => {
      handleLookup(initialRef);
    }, 0);
    return () => clearTimeout(t);
  }, [initialRef, handleLookup]);

  const runInlineLookup = useCallback(
    async (queryOverride?: string) => {
      const raw = (queryOverride ?? searchText).trim();
      if (!raw) {
        setInlineLookupOpen(false);
        setInlineLookupResults([]);
        setInlineLookupError(null);
        return;
      }
      setInlineLookupOpen(true);
      setInlineLookupLoading(true);
      setInlineLookupError(null);
      const found = await executeLookupQuery(raw);
      setInlineLookupResults(found);
      if (found.length === 0) {
        setInlineLookupError(
          isPhoneLookupQuery(raw)
            ? `Chưa tìm thấy hồ sơ khớp với SĐT "${raw}". Quý đơn vị có thể thử tìm theo Tên đơn vị hoặc liên hệ ICC (028) 38940 390.`
            : `Không tìm thấy hồ sơ khớp với "${raw}". Hãy kiểm tra lại SĐT người đăng ký, Tên đơn vị hoặc Mã hồ sơ.`
        );
      }
      setInlineLookupLoading(false);
    },
    [searchText, executeLookupQuery]
  );

  // Tự động tra cứu mượt mà khi người dùng nhập SĐT (>= 9 số) hoặc gõ đúng mẫu mã hồ sơ ngay tại thanh tìm kiếm
  useEffect(() => {
    const trimmed = searchText.trim();
    if (!trimmed) {
      const rafId = requestAnimationFrame(() => {
        setInlineLookupOpen(false);
        setInlineLookupResults([]);
        setInlineLookupError(null);
      });
      return () => cancelAnimationFrame(rafId);
    }

    const upper = trimmed.toUpperCase();
    const looksLikeRefCode =
      /^SK-?\d{4,}$/i.test(upper) ||
      /^ICC-SK-/i.test(upper) ||
      /^GS-\d+/i.test(upper);
    const digitsCount = trimmed.replace(/\D/g, '').length;
    const looksLikeFullPhone = isPhoneLookupQuery(trimmed) && digitsCount >= 9;

    if (!looksLikeRefCode && !looksLikeFullPhone) return;

    const timer = window.setTimeout(() => {
      runInlineLookup(trimmed);
    }, 220);
    return () => window.clearTimeout(timer);
  }, [searchText, runInlineLookup]);

  // Các hồ sơ khớp nhanh cục bộ cho dòng gợi ý gọn dưới thanh tìm kiếm
  const localMatchedRecords = useMemo(() => {
    const trimmed = searchText.trim();
    if (trimmed.length < 2) return [];
    return dedupeSortRecords(slots.filter((rec) => !rec.isHolidayBlock && matchesEventQuery(rec, trimmed)));
  }, [slots, searchText]);

  const upcomingList = useMemo(() => {
    const q = searchText.trim();
    const minDate = addDaysIso(todayIso, -7);
    return slots
      .filter((rec) => {
        if (rec.status === 'rejected' || rec.status === 'cancelled') return false;
        if (rec.spaceCategory !== spaceCategory && viewType === 'list' && !q) {
          return false;
        }
        const lastDate =
          rec.timeSlots?.length > 0
            ? [...rec.timeSlots].map((s) => s.date).sort().slice(-1)[0]
            : rec.date;
        if (lastDate < minDate) return false;
        if (!q) return true;
        return matchesEventQuery(rec, q);
      })
      .sort((a, b) => a.date.localeCompare(b.date));
  }, [slots, spaceCategory, viewType, searchText, todayIso]);

  const earliestStandardDate = useMemo(
    () => getEarliestStandardDateIso(todayIso, 10),
    [todayIso]
  );

  const periodLabel = useMemo(
    () => formatMatrixPeriodLabel(anchorDate, periodMode),
    [anchorDate, periodMode]
  );

  const hasActiveFilters = Boolean(searchText.trim() || onlyBookedDays);

  const resetFilters = () => {
    setSearchText('');
    setOnlyBookedDays(false);
    setViewType('matrix');
    setPeriodMode('month');
    setInlineLookupOpen(false);
    setInlineLookupResults([]);
    setInlineLookupError(null);
    pushToast('Đã đặt lại tìm kiếm và trở về Lịch tháng mặc định.', 'info');
  };

  const openCalendarView = () => {
    setMapOpen(false);
    setActiveTab('calendar');
    if (initialRef || initialTab) {
      router.replace('/su-kien/', { scroll: false });
    }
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
          <div className="ev-ws-head">
            <div className="ev-ws-titlebar">
              <div className="ev-ws-doc-id">
                <span className="ev-ws-doc-icon" aria-hidden="true">
                  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1">
                    <rect x="3" y="3" width="18" height="18" rx="2" />
                    <line x1="3" y1="9" x2="21" y2="9" />
                    <line x1="9" y1="21" x2="9" y2="9" />
                  </svg>
                </span>
                <div>
                  <h1 className="ev-page-title">Lịch Mặt bằng Sự kiện</h1>
                  <p className="ev-page-sub">
                    22 vị trí đặt Bàn, Booth &amp; Backdrop tại IUH
                  </p>
                </div>
              </div>

              <Link href="/su-kien/dang-ky/" className="ev-cmd-cta-gold">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
                  <line x1="12" y1="5" x2="12" y2="19" />
                  <line x1="5" y1="12" x2="19" y2="12" />
                </svg>
                <span>Đăng ký mặt bằng</span>
              </Link>
            </div>

            <nav className="ev-ws-ribbon-tabs" role="tablist" aria-label="Các chức năng Cổng Sự kiện">
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'calendar' && !mapOpen}
                className={`ev-ws-ribbon-tab ${activeTab === 'calendar' && !mapOpen ? 'is-active' : ''}`}
                onClick={openCalendarView}
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" aria-hidden="true">
                  <rect x="3" y="4" width="18" height="18" rx="2" />
                  <line x1="3" y1="10" x2="21" y2="10" />
                  <line x1="9" y1="4" x2="9" y2="22" />
                </svg>
                <span>Lịch mặt bằng</span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'lookup' && !mapOpen}
                className={`ev-ws-ribbon-tab ${activeTab === 'lookup' && !mapOpen ? 'is-active' : ''}`}
                onClick={() => {
                  setMapOpen(false);
                  setActiveTab('lookup');
                }}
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
                aria-selected={activeTab === 'rules' && !mapOpen}
                className={`ev-ws-ribbon-tab ${activeTab === 'rules' && !mapOpen ? 'is-active' : ''}`}
                onClick={() => {
                  setMapOpen(false);
                  setActiveTab('rules');
                }}
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" aria-hidden="true">
                  <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                  <polyline points="14 2 14 8 20 8" />
                </svg>
                <span>Quy định &amp; Biểu mẫu</span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={mapOpen}
                className={`ev-ws-ribbon-tab ${mapOpen ? 'is-active' : ''}`}
                onClick={() => setMapOpen(true)}
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" aria-hidden="true">
                  <polygon points="1 6 1 22 8 18 16 22 23 18 23 2 16 6 8 2 1 6" />
                  <line x1="8" y1="2" x2="8" y2="18" />
                  <line x1="16" y1="6" x2="16" y2="22" />
                </svg>
                <span>Sơ đồ 22 vị trí</span>
              </button>
            </nav>
          </div>

          <div className="ev-body">
            {activeTab === 'calendar' && (
              <>
                <div className="ev-ws-toolbar" role="toolbar" aria-label="Thanh công cụ Lịch mặt bằng">
                  <div className="ev-ws-search">
                    <span className="ev-search-icon" aria-hidden="true">
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1">
                        <circle cx="11" cy="11" r="7" />
                        <line x1="21" y1="21" x2="16.65" y2="16.65" />
                      </svg>
                    </span>
                    <input
                      type="search"
                      className={`ev-ws-search-input ${searchText.trim() ? 'has-value' : ''}`}
                      aria-label="Nhập SĐT người đăng ký để tra cứu hồ sơ, hoặc tìm đơn vị, vị trí"
                      placeholder="Tìm SĐT tra cứu, đơn vị, vị trí..."
                      value={searchText}
                      onChange={(e) => setSearchText(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          runInlineLookup();
                        }
                      }}
                    />
                    {searchText.trim() && (
                      <div className="ev-search-inline-end">
                        <button
                          type="button"
                          className="ev-search-trigger-btn"
                          disabled={inlineLookupLoading}
                          onClick={() => runInlineLookup()}
                        >
                          {inlineLookupLoading ? 'Đang tra...' : 'Tra hồ sơ'}
                        </button>
                        <button
                          type="button"
                          className="ev-search-clear-btn"
                          aria-label="Xóa từ khóa tìm kiếm"
                          onClick={() => {
                            setSearchText('');
                            setInlineLookupOpen(false);
                            setInlineLookupResults([]);
                            setInlineLookupError(null);
                          }}
                        >
                          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden="true">
                            <line x1="18" y1="6" x2="6" y2="18" />
                            <line x1="6" y1="6" x2="18" y2="18" />
                          </svg>
                        </button>
                      </div>
                    )}
                  </div>

                  <span className="ev-ws-divider" aria-hidden="true" />

                  <div className="ev-ws-group" aria-label="Điều hướng thời gian">
                    <button
                      type="button"
                      className="ev-ws-tool-btn"
                      onClick={() => {
                        setAnchorDate(todayIso);
                        setScrollToTodaySignal((n) => n + 1);
                      }}
                      title="Quay về hôm nay"
                    >
                      Hôm nay
                    </button>

                    <button
                      type="button"
                      className="ev-ws-step-btn"
                      onClick={() =>
                        setAnchorDate(stepMatrixAnchorDate(anchorDate, periodMode, -1))
                      }
                      aria-label="Kỳ trước"
                      title="Kỳ trước"
                    >
                      &lsaquo;
                    </button>
                    <span className="ev-ws-period-label">{periodLabel}</span>
                    <button
                      type="button"
                      className="ev-ws-step-btn"
                      onClick={() =>
                        setAnchorDate(stepMatrixAnchorDate(anchorDate, periodMode, 1))
                      }
                      aria-label="Kỳ sau"
                      title="Kỳ sau"
                    >
                      &rsaquo;
                    </button>

                    <button
                      type="button"
                      className={`ev-ws-tool-btn ${periodMode === 'month' ? 'is-active' : ''}`}
                      onClick={() => setPeriodMode('month')}
                    >
                      Tháng
                    </button>
                    <button
                      type="button"
                      className={`ev-ws-tool-btn ${periodMode === 'week' ? 'is-active' : ''}`}
                      onClick={() => setPeriodMode('week')}
                    >
                      Tuần
                    </button>
                  </div>

                  <span className="ev-ws-divider" aria-hidden="true" />

                  <div className="ev-ws-group" aria-label="Kiểu hiển thị và lọc">
                    <button
                      type="button"
                      className={`ev-ws-tool-btn ${viewType === 'matrix' ? 'is-active' : ''}`}
                      onClick={() => setViewType('matrix')}
                      title="Xem dạng Bảng lịch"
                    >
                      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" aria-hidden="true">
                        <rect x="3" y="3" width="18" height="18" rx="2" />
                        <line x1="3" y1="9" x2="21" y2="9" />
                        <line x1="3" y1="15" x2="21" y2="15" />
                        <line x1="9" y1="3" x2="9" y2="21" />
                      </svg>
                      <span>Bảng</span>
                    </button>
                    <button
                      type="button"
                      className={`ev-ws-tool-btn ${viewType === 'list' ? 'is-active' : ''}`}
                      onClick={() => setViewType('list')}
                      title="Xem dạng Danh sách sự kiện"
                    >
                      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" aria-hidden="true">
                        <line x1="8" y1="6" x2="21" y2="6" />
                        <line x1="8" y1="12" x2="21" y2="12" />
                        <line x1="8" y1="18" x2="21" y2="18" />
                        <circle cx="4" cy="6" r="1" />
                        <circle cx="4" cy="12" r="1" />
                        <circle cx="4" cy="18" r="1" />
                      </svg>
                      <span>Danh sách ({upcomingList.length})</span>
                    </button>
                    <button
                      type="button"
                      aria-pressed={onlyBookedDays}
                      className={`ev-ws-tool-btn ${onlyBookedDays ? 'is-active' : ''}`}
                      onClick={() => setOnlyBookedDays((prev) => !prev)}
                      title="Ẩn các ngày chưa có lịch để xem nhanh hơn"
                    >
                      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" aria-hidden="true">
                        <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3" />
                      </svg>
                      <span>Chỉ ngày có lịch</span>
                    </button>
                  </div>
                </div>

                {/* Phản hồi thông minh kết hợp Tra cứu hồ sơ ngay dưới thanh công cụ */}
                {inlineLookupOpen ? (
                  <div className="ev-inline-lookup-panel" role="region" aria-label="Kết quả tra cứu hồ sơ" style={{ marginBottom: 12 }}>
                    <div className="ev-inline-lookup-head">
                      <div>
                        <strong>Kết quả tra cứu hồ sơ</strong> cho &ldquo;{searchText.trim()}&rdquo;
                        {inlineLookupResults.length > 0 ? ` (${inlineLookupResults.length} hồ sơ)` : ''}
                      </div>
                      <button
                        type="button"
                        className="ev-banner-dismiss"
                        onClick={() => setInlineLookupOpen(false)}
                      >
                        Đóng kết quả
                      </button>
                    </div>

                    {inlineLookupLoading ? (
                      <div style={{ fontSize: 12.5, color: '#475569' }}>Đang kiểm tra dữ liệu hồ sơ...</div>
                    ) : inlineLookupError ? (
                      <div className="ev-alert ev-alert-warn" style={{ marginBottom: 0 }}>
                        {inlineLookupError}
                      </div>
                    ) : (
                      <div className="ev-inline-lookup-list">
                        {inlineLookupResults.map((rec) => (
                          <LookupProgressCard
                            key={rec.id}
                            record={rec}
                            onCopyRef={(code) => handleCopyText(code, 'Mã hồ sơ')}
                          />
                        ))}
                      </div>
                    )}
                  </div>
                ) : searchText.trim().length >= 2 && localMatchedRecords.length > 0 ? (
                  <div className="ev-inline-lookup-hint" style={{ marginBottom: 12 }}>
                    <span>
                      Khớp <strong>{localMatchedRecords.length} hồ sơ</strong> theo từ khóa &ldquo;{searchText.trim()}&rdquo;.
                    </span>
                    <button
                      type="button"
                      className="ev-inline-link-btn"
                      onClick={() => runInlineLookup()}
                    >
                      Xem chi tiết &amp; tiến độ hồ sơ
                    </button>
                  </div>
                ) : null}

                {dataNotice && (
                  <div className="ev-alert ev-alert-info" role="status">
                    <strong>Đồng bộ dữ liệu:</strong> {dataNotice}
                  </div>
                )}

                {loading ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10, padding: 8 }}>
                    <div className="wp-skeleton" style={{ height: 38, width: '100%' }} />
                    <div className="wp-skeleton" style={{ height: 42, width: '100%' }} />
                    <div className="wp-skeleton" style={{ height: 42, width: '94%' }} />
                    <div className="wp-skeleton" style={{ height: 42, width: '100%' }} />
                  </div>
                ) : (
                  <>
                    {/* Sheet Tabs kiểu Google Sheets gắn trực tiếp vào mép trên bảng */}
                    <div className="ev-ws-sheettabs" role="tablist" aria-label="Sheet khu vực mặt bằng" style={viewType === 'list' ? { marginBottom: 12 } : undefined}>
                      <button
                        type="button"
                        role="tab"
                        aria-selected={spaceCategory === 'ban_booth'}
                        className={`ev-ws-sheettab ${spaceCategory === 'ban_booth' ? 'is-active' : ''}`}
                        onClick={() => setSpaceCategory('ban_booth')}
                      >
                        <span>Bàn / Booth</span>
                        <span className="ev-ws-sheettab-count">(12)</span>
                      </button>
                      <button
                        type="button"
                        role="tab"
                        aria-selected={spaceCategory === 'backdrop'}
                        className={`ev-ws-sheettab ${spaceCategory === 'backdrop' ? 'is-active' : ''}`}
                        onClick={() => setSpaceCategory('backdrop')}
                      >
                        <span>Backdrop</span>
                        <span className="ev-ws-sheettab-count">(10)</span>
                      </button>
                    </div>

                    {viewType === 'matrix' ? (
                      <div className="wp-tab-fade ev-ws-sheet-dock">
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
                          hideToolbar
                          hideBottomLegend
                          scrollToTodaySignal={scrollToTodaySignal}
                          onSelectRecord={(rec) => setSelectedSlot(rec)}
                          onSelectEmptyCell={(iso, locId) =>
                            router.push(`/su-kien/dang-ky/?date=${iso}&loc=${encodeURIComponent(locId)}`)
                          }
                          onSelectEmptyDay={(iso) => setQuickPickDay(iso)}
                        />
                      </div>
                    ) : upcomingList.length === 0 ? (
                      <div className="ev-alert ev-alert-info">
                        Không có sự kiện nào phù hợp từ khóa tìm kiếm.{' '}
                        {hasActiveFilters && (
                          <button
                            type="button"
                            className="ev-inline-link-btn"
                            onClick={resetFilters}
                          >
                            Đặt lại tìm kiếm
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
              </>
            )}

            {activeTab === 'lookup' && (
              <div style={{ maxWidth: 740 }}>
                <div className="ev-section-card">
                  <h2 className="ev-section-title">Tra cứu tiến độ xử lý hồ sơ sự kiện</h2>
                  <p style={{ fontSize: 13, color: '#475569', marginTop: 0 }}>
                    Nhập <strong>Số điện thoại người đăng ký</strong> (ví dụ: <code>0901234567</code>) đã sử dụng khi gửi hồ sơ để theo dõi tiến trình xử lý.
                  </p>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <input
                      type="tel"
                      inputMode="tel"
                      className="ev-input"
                      style={{ flex: 1, minWidth: 220 }}
                      placeholder="Nhập số điện thoại người đăng ký (vd: 0901234567)"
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

                  {lookupError && (
                    <div className="ev-alert ev-alert-danger" style={{ marginTop: 12, marginBottom: 0 }}>
                      {lookupError}
                    </div>
                  )}

                  {lookupResults.length > 0 && (
                    <div className="ev-inline-lookup-list" style={{ marginTop: 14 }}>
                      {lookupResults.map((rec) => (
                        <LookupProgressCard
                          key={rec.id}
                          record={rec}
                          onCopyRef={(code) => handleCopyText(code, 'Mã hồ sơ')}
                        />
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {activeTab === 'rules' && (
              <div className="ev-grid-2">
                <div className="ev-section-card">
                  <h2 className="ev-section-title">Quy trình Đăng ký &amp; Bộ hồ sơ bản scan ICC</h2>
                  <ul className="ev-rule-list">
                    <li>
                      <strong>Bước 1 — Kiểm tra lịch trống:</strong> Tra cứu vị trí trống theo ngày trên Cổng Sự kiện trước khi gửi phiếu (khuyến nghị gửi sớm trước ngày tổ chức, lịch chuẩn từ{' '}
                      <strong>{formatDisplayDate(earliestStandardDate)}</strong>).
                    </li>
                    <li>
                      <strong>Bước 2 — Chuẩn bị hồ sơ bản scan theo loại hình:</strong>
                      <div style={{ marginTop: 4, display: 'flex', flexDirection: 'column', gap: 3 }}>
                        <div>
                          • <strong>Đặt bàn:</strong> Thư ngỏ, Danh sách nhân sự.
                        </div>
                        <div>
                          • <strong>Đặt Booth / Backdrop:</strong> Thư ngỏ, Biên bản phối hợp cho đối tác vào trường, Mẫu cam kết an toàn thi công, Danh sách nhân sự.
                        </div>
                        <div>
                          • <strong>Phát sản phẩm dùng thử:</strong> Hóa mỹ phẩm cần <em>Bản công bố &amp; Kiểm định chất lượng</em>; Đồ ăn / Thức uống cần <em>Bản công bố &amp; Kiểm định an toàn thực phẩm</em>.
                        </div>
                      </div>
                    </li>
                    <li>
                      <strong>Bước 3 — Gửi bản scan &amp; Theo dõi duyệt:</strong> Toàn bộ hồ sơ nộp dưới dạng <strong>bản scan</strong> qua <strong>Link Google Drive công khai</strong> (dán ngay trên phiếu đăng ký) hoặc gửi qua <strong>Email dhcn@iuh.edu.vn</strong>. Hệ thống khóa giữ chỗ theo từng vị trí/khung giờ và cho phép tra cứu tiến độ bằng SĐT đã đăng ký.
                    </li>
                    <li>
                      <strong>Nguyên tắc tuân thủ:</strong> Không bán vé trái phép, không chuyển nhượng bên thứ ba, đảm bảo an toàn trong thời gian thực hiện và hoàn trả nguyên trạng mặt bằng sau sự kiện.
                    </li>
                  </ul>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 12 }}>
                    <a
                      href={ICC_EVENT_DRIVE_FOLDER_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="ev-btn ev-btn-primary"
                    >
                      Mở Kho Hồ sơ, Quy định &amp; Biểu mẫu (Google Drive)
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
                      <li>Sự kiện (A7, E4), NVD (CS Nguyễn Văn Dung) và Trước/Sau Nhà E (Booth 3x3m — Cạnh đầu thang cuốn).</li>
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
                  setLookupResults([target]);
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
