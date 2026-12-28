'use client';

import './su-kien.css';
import Link from 'next/link';
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import EventScheduleMatrix, {
  formatMatrixPeriodLabel,
  stepMatrixAnchorDate,
  type MatrixPeriodMode,
} from '@/app/components/EventScheduleMatrix';
import {
  CampusVenueMapPanel,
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
  isPhoneLookupQuery,
  isPubliclyVisibleSlot,
} from '@/lib/event-booking-constants';
import { useClientTodayIso } from '@/app/hooks/useClientTodayIso';
import {
  DEFAULT_SITE_PORTAL_CONFIG,
  subscribeSitePortalConfig,
  type SitePortalConfig,
} from '@/lib/site-config-service';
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

type PublicTab = 'calendar' | 'rules';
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
  const todayIso = useClientTodayIso();

  const [activeTab, setActiveTab] = useState<PublicTab>(
    initialTab === 'map' || initialTab === 'rules' ? 'rules' : 'calendar'
  );
  const [showRulesModal, setShowRulesModal] = useState(false);
  const [spaceCategory, setSpaceCategory] = useState<EventSpaceCategory>('ban_booth');
  // Mặc định hiển thị lịch theo tháng, có nút chuyển nhanh sang tuần ngay bên ngoài
  const [periodMode, setPeriodMode] = useState<MatrixPeriodMode>('month');
  const [anchorOverride, setAnchorOverride] = useState<string | null>(null);
  const anchorDate = anchorOverride || todayIso;
  const setAnchorDate = setAnchorOverride;
  const [showPastDays, setShowPastDays] = useState(false);
  const [viewType, setViewType] = useState<ViewType>('matrix');
  const [searchText, setSearchText] = useState('');
  const [scrollToTodaySignal, setScrollToTodaySignal] = useState(0);

  const [slots, setSlots] = useState<EventPublicSlotRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [dataNotice, setDataNotice] = useState<string | null>(null);
  const [portalConfig, setPortalConfig] = useState<SitePortalConfig>(DEFAULT_SITE_PORTAL_CONFIG);
  const hotlinePhone = portalConfig.eventPortal.hotlinePhone || portalConfig.footer.phoneDisplay;

  // Modals chi tiết lịch & chọn nhanh ngày Mobile
  const [selectedSlot, setSelectedSlot] = useState<EventPublicSlotRecord | null>(null);
  const [quickPickDay, setQuickPickDay] = useState<string | null>(null);

  // Kết quả tra cứu kết hợp ngay trên thanh tìm kiếm hoặc mở thẳng từ ?ref=...
  const searchInputRef = useRef<HTMLInputElement>(null);
  const lastAutoRefRef = useRef('');
  const prevSearchTrimmedRef = useRef('');
  const slotsRef = useRef<EventPublicSlotRecord[]>([]);
  useEffect(() => {
    slotsRef.current = slots;
  }, [slots]);
  const [lookupHighlight, setLookupHighlight] = useState(false);
  const [inlineLookupOpen, setInlineLookupOpen] = useState(false);
  const [inlineLookupLoading, setInlineLookupLoading] = useState(false);
  const [inlineLookupQuery, setInlineLookupQuery] = useState('');
  const [inlineLookupResults, setInlineLookupResults] = useState<EventPublicSlotRecord[]>([]);
  const [inlineLookupError, setInlineLookupError] = useState<string | null>(null);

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
    const unsubCfg = subscribeSitePortalConfig(setPortalConfig);
    const unsubSlots = subscribePublicEventSlotsWithFallback((items, notice) => {
      setSlots(items);
      setLoading(false);
      setDataNotice(notice);
    });
    return () => {
      unsubCfg();
      unsubSlots();
    };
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

      const currentSlots = slotsRef.current;

      // 1. Tra cứu theo Số điện thoại người đăng ký (token băm SHA-256 + truy vấn live)
      if (isPhoneLookupQuery(raw)) {
        const token = buildPhoneLookupToken(raw);
        const localPhoneMatches = token
          ? currentSlots.filter((s) => !s.isHolidayBlock && s.lookupPhoneHashes?.includes(token))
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
      const exactLocal = currentSlots.filter(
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
        if (found && !found.isHolidayBlock) return [found];
      } catch {
        // Bỏ qua lỗi mạng tạm thời, chuyển sang tìm mờ
      }

      // 4. Tìm khớp mờ theo phần số mã, tên đơn vị, tên sự kiện hoặc vị trí
      const fuzzy = currentSlots.filter((s) => !s.isHolidayBlock && matchesEventQuery(s, raw));
      return dedupeSortRecords(fuzzy).slice(0, 8);
    },
    []
  );

  // Đồng bộ URL (?tab=rules | ?tab=map | ?tab=lookup)
  useEffect(() => {
    const target: PublicTab =
      initialTab === 'map' || initialTab === 'rules' ? 'rules' : 'calendar';
    const rafId = requestAnimationFrame(() => {
      setActiveTab(target);
      if (initialTab === 'lookup') {
        setLookupHighlight(true);
        searchInputRef.current?.focus();
      }
    });
    const mapScrollTimer =
      initialTab === 'map'
        ? window.setTimeout(() => {
            document
              .getElementById('so-do-22-vi-tri')
              ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }, 80)
        : null;
    const highlightTimer =
      initialTab === 'lookup'
        ? window.setTimeout(() => setLookupHighlight(false), 1800)
        : null;
    return () => {
      cancelAnimationFrame(rafId);
      if (mapScrollTimer !== null) clearTimeout(mapScrollTimer);
      if (highlightTimer !== null) clearTimeout(highlightTimer);
    };
    return () => {
      cancelAnimationFrame(rafId);
      if (highlightTimer) window.clearTimeout(highlightTimer);
    };
  }, [initialTab]);

  const runInlineLookup = useCallback(
    async (queryOverride?: string) => {
      const raw = (queryOverride ?? searchText).trim();
      if (!raw) {
        setInlineLookupOpen(false);
        setInlineLookupQuery('');
        setInlineLookupResults([]);
        setInlineLookupError(null);
        return;
      }
      setInlineLookupOpen(true);
      setInlineLookupQuery(raw);
      setInlineLookupLoading(true);
      setInlineLookupError(null);
      const found = await executeLookupQuery(raw);
      setInlineLookupResults(found);
      if (found.length === 0) {
        setInlineLookupError(
          isPhoneLookupQuery(raw)
            ? `Chưa tìm thấy hồ sơ khớp với SĐT "${raw}". Quý đơn vị có thể thử tìm theo Tên đơn vị hoặc liên hệ ICC (${hotlinePhone}).`
            : `Không tìm thấy hồ sơ khớp với "${raw}". Hãy kiểm tra lại SĐT người đăng ký, Tên đơn vị hoặc Mã phiếu.`
        );
      }
      setInlineLookupLoading(false);
    },
    [searchText, executeLookupQuery, hotlinePhone]
  );

  // Khi mở qua link 1 chạm ?ref=SK-..., mở thẳng thẻ kết quả mà không lọc mất bảng lịch bên dưới
  useEffect(() => {
    if (!initialRef) {
      lastAutoRefRef.current = '';
      return;
    }
    if (lastAutoRefRef.current === initialRef) return;
    const rafId = requestAnimationFrame(() => {
      lastAutoRefRef.current = initialRef;
      void runInlineLookup(initialRef);
    });
    return () => cancelAnimationFrame(rafId);
  }, [initialRef, runInlineLookup]);

  // Tự động tra cứu mượt mà khi người dùng nhập SĐT (>= 8 số) hoặc gõ đúng mẫu mã hồ sơ ngay tại thanh tìm kiếm
  useEffect(() => {
    const trimmed = searchText.trim();
    const hadText = prevSearchTrimmedRef.current.length > 0;
    prevSearchTrimmedRef.current = trimmed;

    if (!trimmed) {
      if (!hadText) return;
      const rafId = requestAnimationFrame(() => {
        setInlineLookupOpen(false);
        setInlineLookupQuery('');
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
    const looksLikeFullPhone = isPhoneLookupQuery(trimmed) && digitsCount >= 8;

    if (!looksLikeRefCode && !looksLikeFullPhone) return;

    const timer = window.setTimeout(() => {
      runInlineLookup(trimmed);
    }, 220);
    return () => window.clearTimeout(timer);
  }, [searchText, runInlineLookup]);

  // Danh sách công khai (Trang chủ / Danh sách) chỉ hiện lịch đã duyệt/hoàn tất hoặc lịch trường
  const publicApprovedSlots = useMemo(
    () => slots.filter((rec) => isPubliclyVisibleSlot(rec)),
    [slots]
  );

  // Lịch trên Ma trận giữ chỗ: bao gồm cả hồ sơ chờ duyệt để khóa ô (+) và chống trùng lịch
  const activeCalendarSlots = useMemo(
    () => slots.filter((rec) => rec.status !== 'rejected' && rec.status !== 'cancelled'),
    [slots]
  );

  // Các hồ sơ khớp nhanh cục bộ cho dòng gợi ý gọn dưới thanh tìm kiếm
  const localMatchedRecords = useMemo(() => {
    const trimmed = searchText.trim();
    if (trimmed.length < 2) return [];
    return dedupeSortRecords(
      publicApprovedSlots.filter((rec) => !rec.isHolidayBlock && matchesEventQuery(rec, trimmed))
    );
  }, [publicApprovedSlots, searchText]);

  const upcomingList = useMemo(() => {
    if (!todayIso) return [];
    const q = searchText.trim();
    const minDate = showPastDays ? addDaysIso(todayIso, -7) : todayIso;
    return publicApprovedSlots
      .filter((rec) => {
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
  }, [publicApprovedSlots, spaceCategory, viewType, searchText, todayIso, showPastDays]);

  const earliestStandardDate = useMemo(
    () => (todayIso ? getEarliestStandardDateIso(todayIso, 10) : ''),
    [todayIso]
  );

  const periodLabel = useMemo(
    () => (anchorDate ? formatMatrixPeriodLabel(anchorDate, periodMode) : 'Đang tải lịch...'),
    [anchorDate, periodMode]
  );

  const hasActiveFilters = Boolean(searchText.trim());

  const resetFilters = () => {
    setSearchText('');
    setShowPastDays(false);
    setViewType('matrix');
    setPeriodMode('month');
    setInlineLookupOpen(false);
    setInlineLookupResults([]);
    setInlineLookupError(null);
    pushToast('Đã đặt lại tìm kiếm và trở về Lịch tháng mặc định.', 'info');
  };

  const selectWorkspaceTab = useCallback(
    (nextTab: PublicTab) => {
      setActiveTab(nextTab);
      const nextUrl = nextTab === 'calendar' ? '/su-kien/' : `/su-kien/?tab=${nextTab}`;
      router.replace(nextUrl, { scroll: false });
    },
    [router]
  );

  // Danh sách vị trí cho modal chọn nhanh theo ngày (Mobile — giữ chỗ cả hồ sơ chờ duyệt nhưng ẩn tên)
  const quickPickLocations = useMemo(() => {
    if (!quickPickDay) return [];
    const occupiedMap = new Map<string, { label: string; isPendingMask: boolean }>();
    for (const rec of activeCalendarSlots) {
      if (!rec.isHolidayBlock && rec.spaceCategory !== spaceCategory) continue;
      const datesToCheck =
        rec.timeSlots?.length > 0 ? rec.timeSlots.map((s) => s.date) : [rec.date];
      if (!datesToCheck.includes(quickPickDay)) continue;
      const visible = isPubliclyVisibleSlot(rec);
      for (const id of rec.locationIds) {
        occupiedMap.set(id, {
          label: visible ? rec.companyName : 'Đã có đơn vị đăng ký trước (chờ duyệt)',
          isPendingMask: !visible,
        });
      }
    }
    return EVENT_LOCATIONS.filter((l) => l.spaceCategory === spaceCategory).map((loc) => ({
      ...loc,
      occupiedInfo: occupiedMap.get(loc.id) || null,
    }));
  }, [quickPickDay, activeCalendarSlots, spaceCategory]);

  const isSelectedMaskedPending = selectedSlot
    ? !isPubliclyVisibleSlot(selectedSlot)
    : false;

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
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <Link href="/su-kien/dang-ky/" className="ev-cmd-cta-gold">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
                    <line x1="12" y1="5" x2="12" y2="19" />
                    <line x1="5" y1="12" x2="19" y2="12" />
                  </svg>
                  <span>Đăng ký mặt bằng</span>
                </Link>
              </div>
            </div>

            <nav className="ev-ws-ribbon-tabs" role="tablist" aria-label="Các chức năng Cổng Sự kiện">
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'calendar'}
                className={`ev-ws-ribbon-tab ${activeTab === 'calendar' ? 'is-active' : ''}`}
                onClick={() => selectWorkspaceTab('calendar')}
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
                aria-selected={activeTab === 'rules'}
                className={`ev-ws-ribbon-tab ${activeTab === 'rules' ? 'is-active' : ''}`}
                onClick={() => selectWorkspaceTab('rules')}
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" aria-hidden="true">
                  <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                  <polyline points="14 2 14 8 20 8" />
                </svg>
                <span>Quy định &amp; Sơ đồ 22 vị trí</span>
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
                      ref={searchInputRef}
                      type="search"
                      className={`ev-ws-search-input ${searchText.trim() ? 'has-value' : ''} ${
                        lookupHighlight ? 'is-lookup-highlight' : ''
                      }`}
                      aria-label="Nhập SĐT, Tên đơn vị hoặc Mã phiếu để tra cứu hồ sơ"
                      placeholder="Nhập SĐT, Tên đơn vị hoặc Mã phiếu..."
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
                      onClick={() => {
                        if (!anchorDate) return;
                        setAnchorDate(stepMatrixAnchorDate(anchorDate, periodMode, -1));
                      }}
                      aria-label="Kỳ trước"
                      title="Kỳ trước"
                    >
                      &lsaquo;
                    </button>
                    <span className="ev-ws-period-label">{periodLabel}</span>
                    <button
                      type="button"
                      className="ev-ws-step-btn"
                      onClick={() => {
                        if (!anchorDate) return;
                        setAnchorDate(stepMatrixAnchorDate(anchorDate, periodMode, 1));
                      }}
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
                      aria-pressed={showPastDays}
                      className={`ev-ws-tool-btn ${showPastDays ? 'is-active' : ''}`}
                      onClick={() => setShowPastDays((prev) => !prev)}
                      title="Bật hoặc ẩn các ngày đã qua trong quá khứ"
                    >
                      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" aria-hidden="true">
                        <circle cx="12" cy="12" r="9" />
                        <polyline points="12 7 12 12 15 15" />
                      </svg>
                      <span>Hiện ngày đã qua</span>
                    </button>
                  </div>
                </div>

                {/* Phản hồi thông minh kết hợp Tra cứu hồ sơ ngay dưới thanh công cụ */}
                {inlineLookupOpen ? (
                  <div className="ev-inline-lookup-panel" role="region" aria-label="Kết quả tra cứu hồ sơ" style={{ marginBottom: 12 }}>
                    <div className="ev-inline-lookup-head">
                      <div>
                        <strong>Kết quả tra cứu hồ sơ</strong>
                        {inlineLookupQuery ? ` cho "${inlineLookupQuery}"` : ''}
                        {inlineLookupResults.length > 0 ? ` (${inlineLookupResults.length} hồ sơ)` : ''}
                      </div>
                      <button
                        type="button"
                        className="ev-banner-dismiss"
                        onClick={() => {
                          setInlineLookupOpen(false);
                          if (initialRef) {
                            router.replace('/su-kien/', { scroll: false });
                          }
                        }}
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
                            hotlinePhone={hotlinePhone}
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
                          records={activeCalendarSlots}
                          spaceCategory={spaceCategory}
                          onSpaceCategoryChange={setSpaceCategory}
                          periodMode={periodMode}
                          onPeriodModeChange={setPeriodMode}
                          anchorDate={anchorDate}
                          onAnchorDateChange={setAnchorDate}
                          onlyBookedDays={false}
                          onOnlyBookedDaysChange={() => undefined}
                          showPastDays={showPastDays}
                          onShowPastDaysChange={setShowPastDays}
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
                        </button>
                      );
                    })}
                  </div>
                    )}
                  </>
                )}
              </>
            )}

            {activeTab === 'rules' && (
              <div className="wp-tab-fade ev-rules-stage">
                <div className="ev-rules-topbar">
                  <p className="ev-rules-topbar-summary">
                    Lịch chuẩn từ{' '}
                    <strong>{earliestStandardDate ? formatDisplayDate(earliestStandardDate) : '...'}</strong>
                    {' · '}Nộp toàn bộ hồ sơ bản scan qua <strong>Link Google Drive công khai</strong> trên phiếu đăng ký.
                  </p>
                  <div className="ev-rules-strip-actions">
                    <button
                      type="button"
                      className="ev-btn"
                      onClick={() => setShowRulesModal(true)}
                    >
                      Quy định &amp; Danh mục hồ sơ
                    </button>
                    <a
                      href={portalConfig.eventPortal.driveFolderUrl || ICC_EVENT_DRIVE_FOLDER_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="ev-btn ev-btn-primary"
                    >
                      Kho Biểu mẫu (Drive)
                    </a>
                  </div>
                </div>

                <div id="so-do-22-vi-tri" className="ev-rules-map-col">
                  <CampusVenueMapPanel
                    activeCategory={spaceCategory}
                    variant="inline"
                    onFilterByBuilding={(keyword, cat) => {
                      setSpaceCategory(cat);
                      setSearchText(keyword);
                      selectWorkspaceTab('calendar');
                      pushToast(`Đang lọc lịch khu vực ${keyword}.`, 'info');
                    }}
                    onBookLocation={(locId) =>
                      router.push(`/su-kien/dang-ky/?loc=${encodeURIComponent(locId)}`)
                    }
                  />
                </div>

                <p className="ev-rules-foot-note">
                  <strong>Nguyên tắc tuân thủ:</strong> Không bán vé trái phép, không chuyển nhượng bên thứ ba, đảm bảo an toàn thi công và hoàn trả nguyên trạng mặt bằng sau sự kiện.
                </p>

                {showRulesModal && (
                  <div
                    className="ev-modal-backdrop"
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="ev-rules-modal-title"
                    onClick={() => setShowRulesModal(false)}
                  >
                    <div
                      className="ev-modal ev-modal-wide ev-rules-dossier-modal"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="ev-modal-head ev-dossier-head">
                        <div>
                          <div className="ev-dossier-kicker">QUY CHUẨN TIẾP NHẬN HỒ SƠ · ICC IUH</div>
                          <h3 id="ev-rules-modal-title" className="ev-modal-title">
                            Quy trình đăng ký &amp; Danh mục hồ sơ bản scan
                          </h3>
                        </div>
                        <button
                          type="button"
                          className="ev-modal-icon-close"
                          aria-label="Đóng"
                          onClick={() => setShowRulesModal(false)}
                        >
                          &times;
                        </button>
                      </div>

                      <div className="ev-modal-body ev-dossier-body">
                        <div className="ev-dossier-steps" role="list" aria-label="Quy trình 3 bước">
                          <div className="ev-dossier-step" role="listitem">
                            <span className="ev-dossier-step-num" aria-hidden="true">01</span>
                            <div>
                              <strong className="ev-dossier-step-title">Kiểm tra lịch trống</strong>
                              <p className="ev-dossier-step-desc">
                                Chọn vị trí trên sơ đồ (lịch chuẩn từ{' '}
                                <strong>{earliestStandardDate ? formatDisplayDate(earliestStandardDate) : '...'}</strong>).
                              </p>
                            </div>
                          </div>

                          <div className="ev-dossier-step" role="listitem">
                            <span className="ev-dossier-step-num" aria-hidden="true">02</span>
                            <div>
                              <strong className="ev-dossier-step-title">Chuẩn bị đủ bản scan</strong>
                              <p className="ev-dossier-step-desc">
                                Đối chiếu đúng cột loại hình trong bảng danh mục bên dưới.
                              </p>
                            </div>
                          </div>

                          <div className="ev-dossier-step" role="listitem">
                            <span className="ev-dossier-step-num" aria-hidden="true">03</span>
                            <div>
                              <strong className="ev-dossier-step-title">Nộp link Drive &amp; theo dõi</strong>
                              <p className="ev-dossier-step-desc">
                                Dán <strong>Link Google Drive công khai</strong> trên phiếu; tra cứu bằng SĐT.
                              </p>
                            </div>
                          </div>
                        </div>

                        <div>
                          <div className="ev-dossier-section-title">
                            Bảng đối chiếu hồ sơ bản scan theo loại hình đăng ký
                          </div>
                          <div className="ev-dossier-matrix">
                            <div className="ev-dossier-col is-table">
                              <div className="ev-dossier-col-head">
                                <span className="ev-dossier-col-title">Đặt bàn</span>
                                <span className="ev-dossier-col-sub">2 giấy tờ</span>
                              </div>
                              <ul className="ev-dossier-checklist">
                                <li>Thư ngỏ</li>
                                <li>Danh sách nhân sự</li>
                              </ul>
                            </div>

                            <div className="ev-dossier-col is-booth">
                              <div className="ev-dossier-col-head">
                                <span className="ev-dossier-col-title">Đặt Booth / Backdrop</span>
                                <span className="ev-dossier-col-sub">4 giấy tờ</span>
                              </div>
                              <ul className="ev-dossier-checklist">
                                <li>Thư ngỏ</li>
                                <li>Biên bản phối hợp</li>
                                <li>Cam kết an toàn thi công</li>
                                <li>Danh sách nhân sự</li>
                              </ul>
                            </div>

                            <div className="ev-dossier-col is-sample">
                              <div className="ev-dossier-col-head">
                                <span className="ev-dossier-col-title">Phát sản phẩm dùng thử</span>
                                <span className="ev-dossier-col-sub">Bổ sung theo hàng</span>
                              </div>
                              <ul className="ev-dossier-checklist">
                                <li>
                                  <strong>Hóa mỹ phẩm:</strong> Công bố &amp; kiểm định chất lượng
                                </li>
                                <li>
                                  <strong>Đồ ăn / Thức uống:</strong> Công bố &amp; kiểm định ATTP
                                </li>
                              </ul>
                            </div>
                          </div>
                        </div>

                        <div className="ev-dossier-principle">
                          <span className="ev-dossier-principle-tag">Nguyên tắc bắt buộc</span>
                          <span>
                            Không bán vé trái phép, không chuyển nhượng bên thứ ba, đảm bảo an toàn trong suốt thời gian thực hiện và hoàn trả nguyên trạng mặt bằng sau sự kiện.
                          </span>
                        </div>
                      </div>

                      <div className="ev-modal-foot">
                        <button
                          type="button"
                          className="ev-btn"
                          onClick={() => setShowRulesModal(false)}
                        >
                          Đóng
                        </button>
                        <a
                          href={portalConfig.eventPortal.driveFolderUrl || ICC_EVENT_DRIVE_FOLDER_URL}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="ev-btn ev-btn-primary"
                        >
                          Mở Kho Hồ sơ &amp; Biểu mẫu (Drive)
                        </a>
                      </div>
                    </div>
                  </div>
                )}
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
                {isSelectedMaskedPending
                  ? 'Khung giờ đã có đơn vị đăng ký trước'
                  : 'Chi tiết lịch giữ chỗ mặt bằng'}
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
            {isSelectedMaskedPending ? (
              <>
                <div className="ev-modal-body">
                  <div className="ev-alert ev-alert-warn" style={{ marginBottom: 12 }}>
                    <strong>Đã có đơn vị đăng ký · Đang chờ ICC xét duyệt</strong>
                    <div style={{ marginTop: 4 }}>
                      Khung giờ và vị trí này đã được khóa giữ chỗ tạm thời cho hồ sơ nộp trước để tránh đăng ký trùng.
                    </div>
                  </div>
                  <p><strong>Vị trí:</strong> {selectedSlot.locationIds.map(getLocationName).join(', ')}</p>
                  <p>
                    <strong>Thời gian:</strong>{' '}
                    {(selectedSlot.timeSlots || []).map((s) => `${formatDisplayDate(s.date)} (${s.prepStart}–${s.teardownEnd})`).join('; ')}
                  </p>
                  <p style={{ fontSize: 12.5, color: '#475569', marginBottom: 0 }}>
                    Vui lòng chọn ngày hoặc vị trí trống khác (+). Nếu đây là hồ sơ của Quý đơn vị, hãy nhập SĐT đã đăng ký vào ô tìm kiếm để xem chi tiết và tiến độ xử lý.
                  </p>
                </div>
                <div className="ev-modal-foot">
                  <button
                    type="button"
                    className="ev-btn"
                    onClick={() => setSelectedSlot(null)}
                  >
                    Đóng
                  </button>
                  <button
                    type="button"
                    className="ev-btn ev-btn-primary"
                    onClick={() => {
                      setSelectedSlot(null);
                      selectWorkspaceTab('calendar');
                      setLookupHighlight(true);
                      searchInputRef.current?.focus();
                    }}
                  >
                    Tra cứu bằng SĐT của tôi
                  </button>
                </div>
              </>
            ) : (
              <>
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
                    onClick={() => handleCopyText(selectedSlot.refCode, 'Mã phiếu')}
                  >
                    Sao chép mã
                  </button>
                  <button
                    type="button"
                    className="ev-btn ev-btn-primary"
                    onClick={() => {
                      const target = selectedSlot;
                      setSelectedSlot(null);
                      selectWorkspaceTab('calendar');
                      runInlineLookup(target.refCode);
                    }}
                  >
                    Theo dõi tiến độ hồ sơ
                  </button>
                </div>
              </>
            )}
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
                    disabled={Boolean(loc.occupiedInfo)}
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
                        {loc.occupiedInfo
                          ? loc.occupiedInfo.isPendingMask
                            ? loc.occupiedInfo.label
                            : `Đã giữ chỗ: ${loc.occupiedInfo.label}`
                          : loc.capacityRule}
                      </div>
                    </div>
                    <span
                      className="ev-badge"
                      style={
                        loc.occupiedInfo
                          ? loc.occupiedInfo.isPendingMask
                            ? { background: '#fffbeb', color: '#92400e', borderColor: '#fde68a' }
                            : { background: '#fef2f2', color: '#991b1b', borderColor: '#fecaca' }
                          : { background: '#eff6ff', color: '#1d4ed8', borderColor: '#bfdbfe' }
                      }
                    >
                      {loc.occupiedInfo
                        ? loc.occupiedInfo.isPendingMask
                          ? 'Chờ duyệt'
                          : 'Đã có lịch'
                        : 'Đặt chỗ'}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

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
