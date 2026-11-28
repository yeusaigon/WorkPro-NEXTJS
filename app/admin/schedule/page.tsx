'use client';

import './schedule.css';
import { onAuthStateChanged } from 'firebase/auth';
import { addDoc, collection, doc, getDocs, query, setDoc, where } from 'firebase/firestore';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { getFirebaseAuth, getFirebaseDb } from '@/lib/firebase';
import {
  DEFAULT_CURRENT_WEEK,
  DEFAULT_GID,
  ICC_WEEKS_CATALOG,
  SHEET_ID,
  parseScheduleCSV,
  type DutyItem,
  type ScheduleEvent,
  type ScheduleMeta,
  type SheetWeekInfo,
} from '@/lib/schedule-parser';
import {
  fetchMonthEventsFromGoogleSheet,
  processPhotoEvents,
  buildPhotoReportParagraph,
  exportPhotoReportDocx,
  type PhotoGroupedItem,
  type PhotoReportConfig,
} from '@/lib/photo-report-exporter';

export default function SchedulePage() {
  const [user, setUser] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [meta, setMeta] = useState<ScheduleMeta | null>(null);
  const [events, setEvents] = useState<ScheduleEvent[]>([]);
  const [duties, setDuties] = useState<DutyItem[]>([]);
  const [people, setPeople] = useState<string[]>([]);

  // Week selection (Default to current week: Week 48 for Nov 2026)
  const [selectedGid, setSelectedGid] = useState<string>(DEFAULT_CURRENT_WEEK.gid);
  const [availableWeeks, setAvailableWeeks] = useState<SheetWeekInfo[]>(ICC_WEEKS_CATALOG);

  // Filters
  const [onlyMine, setOnlyMine] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [periodFilter, setPeriodFilter] = useState<'all' | 'morning' | 'afternoon'>('all');

  // Task integration tracking (IDs of added events)
  const [addedEventIds, setAddedEventIds] = useState<Set<string>>(new Set());
  const [addingId, setAddingId] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  /* ── Photo Report Modal States ── */
  const [openPhotoModal, setOpenPhotoModal] = useState(false);
  const [photoYear, setPhotoYear] = useState<number>(2026);
  const [photoMonth, setPhotoMonth] = useState<number>(new Date().getMonth() + 1); // 1-12
  const [photoStaffOption, setPhotoStaffOption] = useState<'tai' | 'tri' | 'all' | 'custom'>('tai');
  const [photoCustomStaff, setPhotoCustomStaff] = useState<string>('');
  const [photoLoading, setPhotoLoading] = useState(false);
  const [photoGroupedItems, setPhotoGroupedItems] = useState<PhotoGroupedItem[]>([]);
  const [photoParagraph, setPhotoParagraph] = useState<string>('');
  const [activePhotoTab, setActivePhotoTab] = useState<'events' | 'other' | 'plan' | 'meta'>('events');

  // Content fields for Photo Report
  const [photoOtherActivities, setPhotoOtherActivities] = useState<string>(
    '- Chụp ảnh, thiết kế cho tuyến bài Human of IUH.\n- Chụp ảnh quảng bá cho đồng phục mới.'
  );
  const [photoNextMonthPlan, setPhotoNextMonthPlan] = useState<string>(
    '- Cải tổ, định hướng xây dựng team Sáng tạo theo định hướng phát triển mới. Tuyển Cộng tác viên mới theo tiêu chí phù hợp với định hướng. Tuyển mẫu ảnh phục vụ cho các hoạt động quảng bá, chụp ảnh, quay clip cho trường.\n- Tập huấn kỹ năng chụp ảnh, sửa ảnh, thiết kế cho Cộng tác viên Team Sáng tạo.\n- Làm đề xuất sửa chữa thay mới thiết bị chụp ảnh bị hư hỏng, để đảm bảo thiết bị khi công tác và chất lượng hình ảnh.\n- Tiếp tục thực hiện tuyến bài chào mừng 70 năm - Human of IUH.\n- Các công việc thường xuyên khác theo lịch công tác.'
  );
  const [photoSuggestions, setPhotoSuggestions] = useState<string>('');
  const [photoAuthorName, setPhotoAuthorName] = useState<string>('Hà Hữu Tài');
  const [photoAuthorTitle, setPhotoAuthorTitle] = useState<string>('Chuyên viên Nhiếp ảnh');
  const [photoDocDate, setPhotoDocDate] = useState<string>('');
  const [isExportingPhotoWord, setIsExportingPhotoWord] = useState<boolean>(false);

  const auth = useMemo(() => getFirebaseAuth(), []);
  const db = useMemo(() => getFirebaseDb(), []);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  /* ── Auth ── */
  useEffect(() => {
    return onAuthStateChanged(auth, (u) => {
      if (!u) {
        window.location.href = '/login/';
        return;
      }
      setUser(u);
    });
  }, [auth]);

  /* ── Check existing tasks in Firebase to mark already added events ── */
  const checkExistingTasks = useCallback(
    async (userId: string, eventList: ScheduleEvent[]) => {
      try {
        const tasksCol = collection(db, 'users', userId, 'tasks');
        const snap = await getDocs(tasksCol);
        const addedSet = new Set<string>();

        snap.docs.forEach((d) => {
          const data = d.data();
          const title = (data.title || '').trim().toLowerCase();
          const date = (data.endDate || '').slice(0, 10);
          eventList.forEach((e) => {
            if (e.date === date && title.includes(e.title.toLowerCase().slice(0, 20))) {
              addedSet.add(e.id);
            }
          });
        });

        setAddedEventIds(addedSet);
      } catch (err) {
        console.error('Lỗi kiểm tra task:', err);
      }
    },
    [db]
  );

  /* ── Fetch Schedule directly from Google Sheet ── */
  const fetchSchedule = useCallback(
    async (targetGid = selectedGid, force = false) => {
      setLoading(true);
      try {
        const sheetCsvUrl = `https://docs.google.com/spreadsheets/d/${SHEET_ID}/gviz/tq?tqx=out:csv&gid=${targetGid}${force ? `&_t=${Date.now()}` : ''}`;
        const res = await fetch(sheetCsvUrl);
        if (!res.ok) throw new Error('Không thể tải dữ liệu từ Google Sheet.');
        const text = await res.text();
        const data = { success: true, ...parseScheduleCSV(text, targetGid) };

        setMeta(data.meta);
        setEvents(data.events || []);
        setDuties(data.duties || []);
        setPeople(data.people || []);

        if (user) {
          checkExistingTasks(user.uid, data.events || []);
        }
      } catch (err: any) {
        console.error('Lỗi tải lịch công tác:', err);
        showToast('Không thể tải lịch công tác từ Google Sheet.');
      } finally {
        setLoading(false);
      }
    },
    [selectedGid, user, checkExistingTasks]
  );

  useEffect(() => {
    fetchSchedule(selectedGid);
  }, [fetchSchedule, selectedGid]);

  /* ── Week navigation helpers ── */
  const currentWeekGid = DEFAULT_CURRENT_WEEK.gid;
  const currentWeekIdx = availableWeeks.findIndex((w) => w.gid === selectedGid);

  const handleSelectWeek = (newGid: string) => {
    setSelectedGid(newGid);
    fetchSchedule(newGid, false);
  };

  const handlePrevWeek = () => {
    if (currentWeekIdx < availableWeeks.length - 1) {
      const prevGid = availableWeeks[currentWeekIdx + 1].gid;
      handleSelectWeek(prevGid);
    }
  };

  const handleNextWeek = () => {
    if (currentWeekIdx > 0) {
      const nextGid = availableWeeks[currentWeekIdx - 1].gid;
      handleSelectWeek(nextGid);
    }
  };

  const handleJumpThisWeek = () => {
    handleSelectWeek(currentWeekGid);
  };

  /* ── Check URL parameter or Hash (import_icc) ── */
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      let rawImport = params.get('import_icc');
      if (!rawImport && window.location.hash) {
        const hashClean = window.location.hash.replace(/^#/, '');
        const hashParams = new URLSearchParams(hashClean);
        rawImport = hashParams.get('import_icc') || hashParams.get('import_data');
      }
      if (rawImport) {
        window.location.href = `/admin/#import_icc=${encodeURIComponent(rawImport)}`;
      }
    }
  }, []);

  /* ── 1-Click thêm Event vào Công việc & Báo cáo tháng ── */
  const handleAddToTasks = async (event: ScheduleEvent) => {
    if (!user) return;
    setAddingId(event.id);
    try {
      const otherAssigned = event.assigned.filter(
        (n) => !n.toLowerCase().includes('trí') && !n.toLowerCase().includes('tri')
      );

      const taskPayload = {
        title: `Chụp hình: ${event.title}`,
        category: 'chup_hinh', // Nhóm việc chuẩn ICC
        priority: 'Quan trọng',
        endDate: event.date,
        location: event.location,
        collaborator: otherAssigned.join(', '),
        description: `Tác nghiệp chụp ảnh sự kiện theo phân công ICC. ${event.notes ? `Ghi chú: ${event.notes}` : ''}`.trim(),
        status: 'doing',
        isRecurring: false,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      const tasksCol = collection(db, 'users', user.uid, 'tasks');
      await addDoc(tasksCol, taskPayload);

      setAddedEventIds((prev) => new Set([...prev, event.id]));
      showToast('Đã nạp thành công vào Công việc & Báo cáo tháng!');
    } catch (err: any) {
      console.error('Lỗi thêm công việc:', err);
      showToast('Không thể nạp công việc. Vui lòng thử lại!');
    } finally {
      setAddingId(null);
    }
  };

  /* ── Tải file lịch .ics cho Google Calendar / Apple Calendar ── */
  const handleDownloadICS = () => {
    if (events.length === 0) return;
    const lines = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//WorkPro ICC//Lich Nhiep Anh//VI',
      'CALSCALE:GREGORIAN',
      'METHOD:PUBLISH',
      'X-WR-CALNAME:Lịch công tác ICC',
      'X-WR-TIMEZONE:Asia/Ho_Chi_Minh',
    ];

    events.forEach((ev) => {
      const dateCompact = ev.date.replace(/-/g, '');
      const startDt = ev.start ? `${dateCompact}T${ev.start.replace(':', '')}00` : dateCompact;
      const endDt = ev.end ? `${dateCompact}T${ev.end.replace(':', '')}00` : dateCompact;

      lines.push(
        'BEGIN:VEVENT',
        `UID:${ev.id}@workpro-icc`,
        `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').slice(0, 15)}Z`,
        ev.allDay ? `DTSTART;VALUE=DATE:${dateCompact}` : `DTSTART:${startDt}`,
        ev.allDay ? `DTEND;VALUE=DATE:${dateCompact}` : `DTEND:${endDt}`,
        `SUMMARY:${ev.title}`,
        ev.location ? `LOCATION:${ev.location}` : 'LOCATION:Trường ĐH Công nghiệp TP.HCM',
        `DESCRIPTION:Phân công: ${ev.assigned.join(', ')}. CTV: ${ev.registered.join(', ')}`,
        'END:VEVENT'
      );
    });

    lines.push('END:VCALENDAR');
    const blob = new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Lich_ICC_Tuan_${meta?.week || 'hientai'}.ics`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Đã tải file .ics đồng bộ Google Calendar!');
  };

  /* ── Handler Quét dữ liệu Báo cáo Nhiếp ảnh đặc thù cả tháng từ Google Sheet ── */
  const handleScanPhotoMonth = useCallback(
    async (
      targetMonth = photoMonth,
      targetYear = photoYear,
      staffOpt = photoStaffOption,
      customStaff = photoCustomStaff
    ) => {
      setPhotoLoading(true);
      try {
        const staffKeyword =
          staffOpt === 'tai'
            ? 'Tài'
            : staffOpt === 'tri'
            ? 'Trí'
            : staffOpt === 'all'
            ? 'all'
            : customStaff;
        const rawEvents = await fetchMonthEventsFromGoogleSheet(targetYear, targetMonth);
        const items = processPhotoEvents(rawEvents, targetYear, targetMonth, staffKeyword);
        setPhotoGroupedItems(items);
        const para = buildPhotoReportParagraph(items, targetMonth, targetYear);
        setPhotoParagraph(para);

        const nextM = targetMonth + 1 > 12 ? 1 : targetMonth + 1;
        const nextY = targetMonth + 1 > 12 ? targetYear + 1 : targetYear;
        setPhotoDocDate(`TP. Hồ Chí Minh, ngày 02 tháng ${String(nextM).padStart(2, '0')} năm ${nextY}`);

        if (staffOpt === 'tai') {
          setPhotoAuthorName('Hà Hữu Tài');
          setPhotoAuthorTitle('Chuyên viên Nhiếp ảnh');
        } else if (staffOpt === 'tri') {
          setPhotoAuthorName('Phan Minh Trí');
          setPhotoAuthorTitle('Chuyên viên Truyền thông & Media');
        }

        showToast(`Đã nhận diện ${items.length} đầu việc chụp hình trong Tháng ${targetMonth}/${targetYear}!`);
      } catch (err) {
        console.error('Lỗi quét lịch chụp ảnh Google Sheet:', err);
        showToast('Không thể quét lịch từ Google Sheet. Vui lòng thử lại!');
      } finally {
        setPhotoLoading(false);
      }
    },
    [photoMonth, photoYear, photoStaffOption, photoCustomStaff]
  );

  // Tự động quét khi mở modal lần đầu
  useEffect(() => {
    if (openPhotoModal && photoGroupedItems.length === 0) {
      handleScanPhotoMonth(photoMonth, photoYear, photoStaffOption, photoCustomStaff);
    }
  }, [openPhotoModal, photoGroupedItems.length, handleScanPhotoMonth, photoMonth, photoYear, photoStaffOption, photoCustomStaff]);

  // Toggle single item
  const handleTogglePhotoItem = (id: string) => {
    setPhotoGroupedItems((prev) => {
      const updated = prev.map((it) => (it.id === id ? { ...it, selected: !it.selected } : it));
      const newPara = buildPhotoReportParagraph(updated, photoMonth, photoYear);
      setPhotoParagraph(newPara);
      return updated;
    });
  };

  // Toggle all items
  const handleToggleAllPhotoItems = (selectAll: boolean) => {
    setPhotoGroupedItems((prev) => {
      const updated = prev.map((it) => ({ ...it, selected: selectAll }));
      const newPara = buildPhotoReportParagraph(updated, photoMonth, photoYear);
      setPhotoParagraph(newPara);
      return updated;
    });
  };

  // Copy paragraph to clipboard
  const handleCopyPhotoParagraph = () => {
    if (!photoParagraph) return;
    navigator.clipboard.writeText(photoParagraph);
    showToast('Đã sao chép đoạn văn chụp hình vào bộ nhớ tạm!');
  };

  // Export DOCX
  const handleExportPhotoDocx = async () => {
    setIsExportingPhotoWord(true);
    try {
      const blob = await exportPhotoReportDocx({
        month: photoMonth,
        year: photoYear,
        photoParagraph,
        config: {
          year: photoYear,
          month: photoMonth,
          staffKeyword: photoStaffOption,
          authorName: photoAuthorName,
          authorTitle: photoAuthorTitle,
          docDate: photoDocDate,
          includeOtherActivities: photoOtherActivities
            .split('\n')
            .map((l) => l.trim())
            .filter(Boolean),
          nextMonthPlan: photoNextMonthPlan
            .split('\n')
            .map((l) => l.trim())
            .filter(Boolean),
          suggestions: photoSuggestions,
        },
      });

      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const mStr = String(photoMonth).padStart(2, '0');
      const authorSlug = (photoAuthorName || 'Chuyen_Vien_Nhiep_Anh').replace(/\s+/g, '_');
      a.download = `Bao_Cao_Nhiep_Anh_Thang_${mStr}_${photoYear}_${authorSlug}.docx`;
      a.click();
      URL.revokeObjectURL(url);
      showToast('Đã xuất file Word Báo cáo Nhiếp ảnh đặc thù thành công!');
    } catch (err) {
      console.error('Lỗi xuất file Word:', err);
      showToast('Đã xảy ra lỗi khi tạo file Word. Vui lòng thử lại!');
    } finally {
      setIsExportingPhotoWord(false);
    }
  };

  // Import photo items into user Firebase tasks
  const handleImportPhotoItemsToTasks = async () => {
    if (!user) {
      showToast('Vui lòng đăng nhập để nạp vào danh sách công việc cá nhân!');
      return;
    }
    const selected = photoGroupedItems.filter((it) => it.selected);
    if (selected.length === 0) {
      showToast('Vui lòng chọn ít nhất một sự kiện để nạp!');
      return;
    }

    try {
      const tasksCol = collection(db, 'users', user.uid, 'tasks');
      let count = 0;
      for (const it of selected) {
        const firstDate = it.dates[0] || `${photoYear}-${String(photoMonth).padStart(2, '0')}-01`;
        await addDoc(tasksCol, {
          title: `Chụp hình: ${it.title}`,
          category: 'chup_hinh',
          priority: 'Quan trọng',
          endDate: firstDate,
          description: `Tác nghiệp chụp ảnh sự kiện theo lịch công tác ICC. Ngày: ${it.dateDisplay}. Phân công: ${it.assignedText || ''}`.trim(),
          status: 'done',
          isRecurring: false,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        });
        count++;
      }
      showToast(`Đã nạp ${count} công việc chụp hình vào danh sách cá nhân thành công!`);
    } catch (err) {
      console.error('Lỗi nạp công việc:', err);
      showToast('Lỗi khi nạp công việc. Vui lòng thử lại!');
    }
  };

  /* ── Lọc danh sách sự kiện ── */
  const filteredEvents = useMemo(() => {
    let list = [...events];

    if (onlyMine) {
      list = list.filter((e) => e.isMyEvent);
    }

    if (periodFilter === 'morning') {
      list = list.filter((e) => !e.start || parseInt(e.start.split(':')[0], 10) < 12);
    } else if (periodFilter === 'afternoon') {
      list = list.filter((e) => e.start && parseInt(e.start.split(':')[0], 10) >= 12);
    }

    if (searchTerm.trim()) {
      const term = searchTerm.toLowerCase();
      list = list.filter(
        (e) =>
          e.title.toLowerCase().includes(term) ||
          e.location.toLowerCase().includes(term) ||
          e.assigned.some((p) => p.toLowerCase().includes(term))
      );
    }

    return list;
  }, [events, onlyMine, periodFilter, searchTerm]);

  /* ── Gom nhóm sự kiện theo ngày (Thứ 2 đến Chủ nhật) ── */
  const groupedByDay = useMemo(() => {
    const todayISO = new Date().toISOString().slice(0, 10);
    const dayMap = new Map<string, { weekday: string; date: string; isToday: boolean; events: ScheduleEvent[]; duties: DutyItem[] }>();

    // Tạo sẵn 7 ngày trong tuần nếu có meta
    filteredEvents.forEach((ev) => {
      if (!dayMap.has(ev.date)) {
        dayMap.set(ev.date, {
          weekday: ev.weekday,
          date: ev.date,
          isToday: ev.date === todayISO,
          events: [],
          duties: [],
        });
      }
      dayMap.get(ev.date)!.events.push(ev);
    });

    // Bổ sung ca trực
    duties.forEach((d) => {
      if (dayMap.has(d.date)) {
        dayMap.get(d.date)!.duties.push(d);
      }
    });

    return Array.from(dayMap.values()).sort((a, b) => a.date.localeCompare(b.date));
  }, [filteredEvents, duties]);

  return (
    <section className="sched-container">
      {/* Toast Notification */}
      {toastMessage && (
        <div style={{ position: 'fixed', top: 20, right: 20, zIndex: 9999, background: '#0284c7', color: '#fff', padding: '10px 18px', borderRadius: 10, fontWeight: 700, boxShadow: '0 4px 14px rgba(2, 132, 199, 0.4)' }}>
          {toastMessage}
        </div>
      )}

      {/* ─── 1. Header ─── */}
      <header className="sched-header">
        <div className="sched-header-title">
          <h1>Team Nhiếp ảnh</h1>
          <span className="sched-badge-unit">ICC - IUH</span>
        </div>

        <div className="sched-header-tools">
          <Link
            href="/admin/?paste=1"
            className="sched-tool-btn"
            title="Chuyển sang trang Tổng quan để Dán lịch ICC"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" />
              <rect x="8" y="2" width="8" height="4" rx="1" ry="1" />
            </svg>
            Dán lịch ICC (Tổng quan)
          </Link>
          <button
            type="button"
            className="sched-tool-btn sched-tool-btn-photo"
            onClick={() => setOpenPhotoModal(true)}
            title="Xuất Báo cáo Nhiếp ảnh đặc thù chuẩn file Word (.docx) từ Google Sheet"
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z"/>
              <polyline points="14 2 14 8 20 8"/>
              <circle cx="12" cy="14" r="3"/>
            </svg>
            Báo cáo Nhiếp ảnh đặc thù (.docx)
          </button>
          <button
            type="button"
            className="sched-tool-btn"
            onClick={handleDownloadICS}
            title="Tải file .ics để nạp vào Google Calendar"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
              <line x1="16" y1="2" x2="16" y2="6" />
              <line x1="8" y1="2" x2="8" y2="6" />
              <line x1="3" y1="10" x2="21" y2="10" />
            </svg>
            Tải .ics
          </button>
          <button
            type="button"
            className="sched-tool-btn sched-tool-btn-primary"
            onClick={() => fetchSchedule(selectedGid, true)}
            disabled={loading}
            title="Cập nhật dữ liệu mới nhất từ Google Sheet"
          >
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              style={{ animation: loading ? 'spin 1s linear infinite' : 'none' }}
            >
              <path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
              <path d="M3 3v5h5" />
              <path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16" />
              <path d="M16 16h5v5" />
            </svg>
            Làm mới
          </button>
        </div>
      </header>

      {/* ─── 2. Google-Style Unified Control Bar ─── */}
      <div className="sched-control-bar">
        <div className="sched-control-left">
          {/* Week Navigator */}
          <div className="sched-week-nav-group">
            <button
              type="button"
              className="sched-week-nav-btn"
              onClick={handlePrevWeek}
              disabled={currentWeekIdx >= availableWeeks.length - 1 || loading}
              title="Xem tuần trước"
              aria-label="Tuần trước"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <path d="m15 18-6-6 6-6" />
              </svg>
            </button>

            <select
              className="sched-week-select"
              value={selectedGid}
              disabled={loading}
              onChange={(e) => handleSelectWeek(e.target.value)}
              title="Chọn tuần công tác ICC"
            >
              {availableWeeks.map((w) => (
                <option key={w.gid} value={w.gid}>
                  {w.name} {w.gid === currentWeekGid ? '(Tuần này)' : ''}
                </option>
              ))}
            </select>

            <button
              type="button"
              className="sched-week-nav-btn"
              onClick={handleNextWeek}
              disabled={currentWeekIdx <= 0 || loading}
              title="Xem tuần tiếp theo"
              aria-label="Tuần tiếp theo"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <path d="m9 18 6-6-6-6" />
              </svg>
            </button>

            {selectedGid !== currentWeekGid && (
              <button
                type="button"
                className="sched-btn-this-week"
                onClick={handleJumpThisWeek}
                title="Quay lại tuần hiện tại"
              >
                Về tuần này
              </button>
            )}
          </div>

          <span style={{ fontSize: 12, color: '#64748b' }}>
            {events.length} sự kiện
            {onlyMine ? ' (đang lọc lịch của bạn)' : ''}
          </span>
        </div>

        <div className="sched-control-right">
          {/* Segmented Switcher */}
          <div className="sched-segmented">
            <button
              type="button"
              className={`sched-segmented-btn ${!onlyMine ? 'active' : ''}`}
              onClick={() => setOnlyMine(false)}
            >
              Tất cả nhân sự
            </button>
            <button
              type="button"
              className={`sched-segmented-btn ${onlyMine ? 'active' : ''}`}
              onClick={() => setOnlyMine(true)}
            >
              Lịch của tôi
            </button>
          </div>

          {/* Session filter */}
          <select
            className="sched-filter-select"
            value={periodFilter}
            onChange={(e: any) => setPeriodFilter(e.target.value)}
          >
            <option value="all">Cả ngày</option>
            <option value="morning">Buổi sáng</option>
            <option value="afternoon">Buổi chiều</option>
          </select>

          {/* Search box */}
          <input
            type="search"
            className="sched-filter-input"
            placeholder="Tìm sự kiện, địa điểm, nhân sự..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>
      </div>

      {/* ─── 3. Google Calendar Agenda Surface ─── */}
      {loading ? (
        <div style={{ textAlign: 'center', padding: '60px 0', background: '#fff', borderRadius: 14, border: '1px solid #e2e8f0', color: '#64748b', fontSize: 14 }}>
          Đang tải dữ liệu lịch công tác từ Google Sheet ICC...
        </div>
      ) : groupedByDay.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '50px 20px', background: '#fff', borderRadius: 14, border: '1px solid #e2e8f0' }}>
          <p style={{ margin: 0, color: '#64748b', fontSize: 14 }}>
            Không tìm thấy sự kiện nào phù hợp với bộ lọc hiện tại.
          </p>
          {onlyMine && (
            <button
              type="button"
              className="sched-tool-btn sched-tool-btn-primary"
              style={{ marginTop: 14 }}
              onClick={() => setOnlyMine(false)}
            >
              Xem tất cả sự kiện trong tuần
            </button>
          )}
        </div>
      ) : (
        <div className="sched-agenda-card">
          {groupedByDay.map((group) => {
            const dayNum = group.date.split('-')[2] || '';

            return (
              <div
                key={group.date}
                className={`sched-day-block ${group.isToday ? 'today' : ''}`}
                id={group.isToday ? 'today-section' : undefined}
              >
                {/* Day Header Bar */}
                <div className={`sched-day-bar ${group.isToday ? 'today' : ''}`}>
                  <div className="sched-day-date-wrap">
                    <div className={`sched-date-circle ${group.isToday ? 'today' : ''}`}>
                      {dayNum}
                    </div>
                    <div>
                      <span className="sched-weekday-name">{group.weekday}</span>
                      <span className="sched-date-sub"> ({group.date.split('-').reverse().join('/')})</span>
                      {group.isToday && (
                        <span className="sched-today-pill" style={{ marginLeft: 8 }}>
                          Hôm nay
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Duty shift if any */}
                  {group.duties.length > 0 && (
                    <div className="sched-duty-text" title="Phân công trực cơ quan ICC">
                      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                        <rect x="4" y="2" width="16" height="20" rx="2" ry="2" />
                        <path d="M9 22v-4h6v4M8 6h.01M16 6h.01M12 6h.01M12 10h.01M12 14h.01M16 10h.01M16 14h.01M8 10h.01M8 14h.01" />
                      </svg>
                      <span>
                        <b>Trực cơ quan:</b>{' '}
                        {group.duties
                          .map((d) => `${d.period}: ${[...d.assigned, ...d.registered].join(', ')}`)
                          .join(' | ')}
                      </span>
                    </div>
                  )}
                </div>

                {/* Events list */}
                <div className="sched-events-group">
                  {group.events.length === 0 ? (
                    <div className="sched-empty-day-notice">Không có lịch tác nghiệp trong ngày này.</div>
                  ) : (
                    group.events.map((ev) => {
                      const isAdded = addedEventIds.has(ev.id);
                      const isAdding = addingId === ev.id;

                      return (
                        <div key={ev.id} className={`sched-event-row ${ev.isMyEvent ? 'mine' : ''}`}>
                          {/* Time */}
                          <div className="sched-event-time-col">
                            <span className="sched-event-time">
                              {ev.start ? ev.start : 'Cả ngày'}
                              {ev.end ? ` - ${ev.end}` : ''}
                            </span>
                          </div>

                          {/* Details */}
                          <div className="sched-event-details">
                            <div className="sched-event-title-line">
                              <h3 className="sched-event-title">{ev.title}</h3>
                              {ev.isMyEvent && (
                                <span className="sched-tag-mine">Lịch của bạn</span>
                              )}
                            </div>

                            <div className="sched-event-meta-line">
                              {ev.location && (
                                <span className="sched-meta-item">
                                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" style={{ color: '#0284c7' }}>
                                    <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" />
                                    <circle cx="12" cy="10" r="3" />
                                  </svg>
                                  <b>{ev.location}</b>
                                </span>
                              )}

                              <span className="sched-meta-item">
                                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" style={{ color: '#64748b' }}>
                                  <path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" />
                                  <circle cx="12" cy="7" r="4" />
                                </svg>
                                <span>
                                  Tác nghiệp:{' '}
                                  {ev.assigned.map((p, idx) => (
                                    <span
                                      key={idx}
                                      style={{
                                        fontWeight: p.toLowerCase().includes('trí') || p.toLowerCase().includes('tri') ? 700 : 500,
                                        color: p.toLowerCase().includes('trí') || p.toLowerCase().includes('tri') ? '#0284c7' : 'inherit',
                                      }}
                                    >
                                      {idx > 0 ? ', ' : ''}
                                      {p}
                                    </span>
                                  ))}
                                  {ev.registered.length > 0 && (
                                    <span style={{ color: '#64748b' }}> (CTV: {ev.registered.join(', ')})</span>
                                  )}
                                </span>
                              </span>

                              {ev.notes && (
                                <span className="sched-meta-notes">Ghi chú: {ev.notes}</span>
                              )}
                            </div>
                          </div>

                          {/* Action */}
                          <div className="sched-event-action-col">
                            {isAdded ? (
                              <span className="sched-badge-claimed">
                                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                                  <path d="M20 6 9 17l-5-5" />
                                </svg>
                                Đã vào báo cáo
                              </span>
                            ) : (
                              <button
                                type="button"
                                className="sched-btn-claim"
                                disabled={isAdding}
                                onClick={() => handleAddToTasks(ev)}
                                title="Đưa sự kiện này vào Công việc và Báo cáo tháng chuẩn ICC"
                              >
                                {isAdding ? 'Đang nạp...' : '+ Nhận việc & Báo cáo'}
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ─── Photo Report Modal (Báo cáo Nhiếp ảnh đặc thù ICC) ─── */}
      {openPhotoModal && (
        <div className="photo-modal-overlay" onClick={() => setOpenPhotoModal(false)}>
          <div className="photo-modal-card" onClick={(e) => e.stopPropagation()}>
            {/* Header */}
            <div className="photo-modal-header">
              <div className="photo-modal-header-info">
                <h2>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" style={{ color: '#4f46e5' }}>
                    <path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z"/>
                    <polyline points="14 2 14 8 20 8"/>
                    <circle cx="12" cy="14" r="3"/>
                  </svg>
                  Xuất dữ liệu & Báo cáo Nhiếp ảnh đặc thù (.docx)
                </h2>
                <p>Tự động quét toàn bộ Google Sheet cả tháng, gom dải ngày thông minh và xuất file Word chuẩn mẫu chuyên viên Nhiếp ảnh ICC</p>
              </div>
              <button
                type="button"
                className="photo-modal-close-btn"
                onClick={() => setOpenPhotoModal(false)}
                title="Đóng cửa sổ"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <line x1="18" y1="6" x2="6" y2="18"/>
                  <line x1="6" y1="6" x2="18" y2="18"/>
                </svg>
              </button>
            </div>

            {/* Quick Config Bar */}
            <div className="photo-config-bar">
              <div className="photo-config-group">
                <span className="photo-config-label">Tháng báo cáo:</span>
                <select
                  className="photo-select"
                  value={photoMonth}
                  onChange={(e) => {
                    const m = Number(e.target.value);
                    setPhotoMonth(m);
                    handleScanPhotoMonth(m, photoYear, photoStaffOption, photoCustomStaff);
                  }}
                >
                  {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                    <option key={m} value={m}>
                      Tháng {m < 10 ? `0${m}` : m}
                    </option>
                  ))}
                </select>

                <select
                  className="photo-select"
                  value={photoYear}
                  onChange={(e) => {
                    const y = Number(e.target.value);
                    setPhotoYear(y);
                    handleScanPhotoMonth(photoMonth, y, photoStaffOption, photoCustomStaff);
                  }}
                >
                  <option value={2026}>Năm 2026</option>
                  <option value={2027}>Năm 2027</option>
                </select>

                <span className="photo-config-label" style={{ marginLeft: 6 }}>Chuyên viên:</span>
                <select
                  className="photo-select"
                  value={photoStaffOption}
                  onChange={(e) => {
                    const opt = e.target.value as any;
                    setPhotoStaffOption(opt);
                    handleScanPhotoMonth(photoMonth, photoYear, opt, photoCustomStaff);
                  }}
                >
                  <option value="tai">Thái Tài (Hà Hữu Tài - Nhiếp ảnh)</option>
                  <option value="tri">Phan Minh Trí (Media & TT)</option>
                  <option value="all">Toàn bộ sự kiện trong tháng (Tất cả)</option>
                  <option value="custom">Nhập tên tùy chọn...</option>
                </select>

                {photoStaffOption === 'custom' && (
                  <input
                    type="text"
                    className="photo-select"
                    placeholder="Nhập tên nhân sự..."
                    value={photoCustomStaff}
                    onChange={(e) => setPhotoCustomStaff(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        handleScanPhotoMonth(photoMonth, photoYear, 'custom', photoCustomStaff);
                      }
                    }}
                    style={{ width: 140 }}
                  />
                )}
              </div>

              <button
                type="button"
                className="photo-scan-btn"
                onClick={() => handleScanPhotoMonth(photoMonth, photoYear, photoStaffOption, photoCustomStaff)}
                disabled={photoLoading}
                title="Quét lại Google Sheet của tháng này"
              >
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  style={{ animation: photoLoading ? 'spin 1s linear infinite' : 'none' }}
                >
                  <path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
                  <path d="M3 3v5h5" />
                  <path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16" />
                  <path d="M16 16h5v5" />
                </svg>
                {photoLoading ? 'Đang quét...' : 'Quét Google Sheet'}
              </button>
            </div>

            {/* Navigation Tabs */}
            <div className="photo-tabs-bar">
              <button
                type="button"
                className={`photo-tab-btn ${activePhotoTab === 'events' ? 'active' : ''}`}
                onClick={() => setActivePhotoTab('events')}
              >
                1. Chụp hình tháng ({photoGroupedItems.filter((i) => i.selected).length}/{photoGroupedItems.length})
              </button>
              <button
                type="button"
                className={`photo-tab-btn ${activePhotoTab === 'other' ? 'active' : ''}`}
                onClick={() => setActivePhotoTab('other')}
              >
                2. Các hoạt động khác (Mục I.5)
              </button>
              <button
                type="button"
                className={`photo-tab-btn ${activePhotoTab === 'plan' ? 'active' : ''}`}
                onClick={() => setActivePhotoTab('plan')}
              >
                3. Kế hoạch tháng tới (Mục II)
              </button>
              <button
                type="button"
                className={`photo-tab-btn ${activePhotoTab === 'meta' ? 'active' : ''}`}
                onClick={() => setActivePhotoTab('meta')}
              >
                4. Kiến nghị & Ký duyệt (Mục III)
              </button>
            </div>

            {/* Tab Body */}
            <div className="photo-modal-body">
              {activePhotoTab === 'events' && (
                <>
                  {/* Live Paragraph Preview */}
                  <div className="photo-preview-box">
                    <div className="photo-preview-header">
                      <span>Đoạn văn tổng hợp xuất hiện tại Mục I.1 (Báo cáo tháng):</span>
                      <button
                        type="button"
                        onClick={handleCopyPhotoParagraph}
                        style={{ border: 'none', background: 'none', color: '#4f46e5', fontWeight: 600, fontSize: 12, cursor: 'pointer' }}
                      >
                        Sao chép đoạn văn
                      </button>
                    </div>
                    <textarea
                      className="photo-preview-textarea"
                      value={photoParagraph}
                      onChange={(e) => setPhotoParagraph(e.target.value)}
                      placeholder="Nội dung chuỗi chụp hình tổng hợp..."
                      rows={4}
                    />
                  </div>

                  {/* Events Checklist */}
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                      <span style={{ fontSize: 13, fontWeight: 700, color: '#1e293b' }}>
                        Danh sách sự kiện đã quét từ Google Sheet ({photoGroupedItems.length}):
                      </span>
                      <div style={{ display: 'flex', gap: 8 }}>
                        <button
                          type="button"
                          onClick={() => handleToggleAllPhotoItems(true)}
                          style={{ border: 'none', background: 'none', color: '#0284c7', fontSize: 12, cursor: 'pointer', fontWeight: 600 }}
                        >
                          Chọn tất cả
                        </button>
                        <span style={{ color: '#cbd5e1' }}>|</span>
                        <button
                          type="button"
                          onClick={() => handleToggleAllPhotoItems(false)}
                          style={{ border: 'none', background: 'none', color: '#64748b', fontSize: 12, cursor: 'pointer', fontWeight: 600 }}
                        >
                          Bỏ chọn tất cả
                        </button>
                      </div>
                    </div>

                    {photoLoading ? (
                      <div style={{ textAlign: 'center', padding: '30px', color: '#64748b', fontSize: 13 }}>
                        Đang quét và phân tích dữ liệu Google Sheet của cả tháng...
                      </div>
                    ) : photoGroupedItems.length === 0 ? (
                      <div style={{ textAlign: 'center', padding: '30px', color: '#64748b', fontSize: 13, background: '#f8fafc', borderRadius: 8 }}>
                        Chưa tìm thấy sự kiện nào cho nhân sự đã chọn. Bạn có thể chọn "Toàn bộ sự kiện trong tháng" hoặc bấm "Quét Google Sheet" lại.
                      </div>
                    ) : (
                      <div className="photo-events-list">
                        {photoGroupedItems.map((item) => (
                          <label key={item.id} className="photo-event-item">
                            <input
                              type="checkbox"
                              checked={item.selected}
                              onChange={() => handleTogglePhotoItem(item.id)}
                            />
                            <span className="photo-date-badge">{item.dateDisplay}</span>
                            <span className="photo-event-title">{item.title}</span>
                            {item.assignedText && (
                              <span className="photo-assigned-text" title={item.assignedText}>
                                {item.assignedText}
                              </span>
                            )}
                          </label>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              )}

              {activePhotoTab === 'other' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <label style={{ fontSize: 13, fontWeight: 700, color: '#1e293b' }}>
                    Mục I.5: Các hoạt động khác trong tháng (mỗi dòng một việc):
                  </label>
                  <p style={{ margin: 0, fontSize: 12, color: '#64748b' }}>
                    Chuẩn mẫu chuyên viên Nhiếp ảnh ICC thường bao gồm: chụp ảnh cho tuyến bài Human of IUH, chụp quảng bá đồng phục mới, thiết kế media...
                  </p>
                  <textarea
                    className="photo-preview-textarea"
                    rows={6}
                    value={photoOtherActivities}
                    onChange={(e) => setPhotoOtherActivities(e.target.value)}
                    placeholder="- Chụp ảnh, thiết kế cho tuyến bài Human of IUH.&#10;- Chụp ảnh quảng bá cho đồng phục mới."
                  />
                </div>
              )}

              {activePhotoTab === 'plan' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <label style={{ fontSize: 13, fontWeight: 700, color: '#1e293b' }}>
                    Mục II: Kế hoạch công tác tháng tới (các công việc thuộc Mục II.5):
                  </label>
                  <p style={{ margin: 0, fontSize: 12, color: '#64748b' }}>
                    File Word xuất ra sẽ tự động chứa đầy đủ các đầu mục chuẩn: 1. VR Tour; 2. Nhận diện thương hiệu; 3. Tập huấn nghiệp vụ; 4. Tuyển sinh; 5. Các hoạt động khác:
                  </p>
                  <textarea
                    className="photo-preview-textarea"
                    rows={8}
                    value={photoNextMonthPlan}
                    onChange={(e) => setPhotoNextMonthPlan(e.target.value)}
                    placeholder="Nhập kế hoạch chi tiết cho tháng tới..."
                  />
                </div>
              )}

              {activePhotoTab === 'meta' && (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 16 }}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    <label style={{ fontSize: 12.5, fontWeight: 600, color: '#334155' }}>
                      Họ và tên người làm báo cáo:
                    </label>
                    <input
                      type="text"
                      className="photo-select"
                      value={photoAuthorName}
                      onChange={(e) => setPhotoAuthorName(e.target.value)}
                      placeholder="Ví dụ: Hà Hữu Tài"
                    />
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    <label style={{ fontSize: 12.5, fontWeight: 600, color: '#334155' }}>
                      Chức danh người báo cáo:
                    </label>
                    <input
                      type="text"
                      className="photo-select"
                      value={photoAuthorTitle}
                      onChange={(e) => setPhotoAuthorTitle(e.target.value)}
                      placeholder="Chuyên viên Nhiếp ảnh"
                    />
                  </div>

                  <div style={{ gridColumn: 'span 2', display: 'flex', flexDirection: 'column', gap: 6 }}>
                    <label style={{ fontSize: 12.5, fontWeight: 600, color: '#334155' }}>
                      Dòng ngày tháng ký báo cáo (trên cùng bên phải):
                    </label>
                    <input
                      type="text"
                      className="photo-select"
                      value={photoDocDate}
                      onChange={(e) => setPhotoDocDate(e.target.value)}
                      placeholder="TP. Hồ Chí Minh, ngày 02 tháng 07 năm 2026"
                    />
                  </div>

                  <div style={{ gridColumn: 'span 2', display: 'flex', flexDirection: 'column', gap: 6 }}>
                    <label style={{ fontSize: 12.5, fontWeight: 600, color: '#334155' }}>
                      Mục III: Một số kiến nghị - đề xuất (để trống nếu không có):
                    </label>
                    <textarea
                      className="photo-preview-textarea"
                      rows={4}
                      value={photoSuggestions}
                      onChange={(e) => setPhotoSuggestions(e.target.value)}
                      placeholder="- Đề xuất kiểm tra, bảo dưỡng định kỳ các ống kính và thân máy ảnh canon/sony.&#10;- Đề xuất trang bị thêm thẻ nhớ tốc độ cao..."
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="photo-modal-footer">
              <div className="photo-footer-left">
                <span>
                  Đã chọn <b>{photoGroupedItems.filter((i) => i.selected).length}</b> sự kiện tác nghiệp chụp hình
                </span>
              </div>

              <div className="photo-footer-actions">
                <button
                  type="button"
                  className="photo-btn-secondary"
                  onClick={handleCopyPhotoParagraph}
                  title="Sao chép chuỗi - Chụp hình tháng..."
                >
                  Sao chép đoạn văn
                </button>

                <button
                  type="button"
                  className="photo-btn-secondary"
                  onClick={handleImportPhotoItemsToTasks}
                  title="Nạp tất cả các sự kiện này vào danh sách Công việc cá nhân trên hệ thống"
                >
                  Nạp vào Công việc
                </button>

                <button
                  type="button"
                  className="photo-btn-primary"
                  onClick={handleExportPhotoDocx}
                  disabled={isExportingPhotoWord}
                  title="Tải file Word (.docx) chuẩn mẫu của chuyên viên Nhiếp ảnh ICC"
                >
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                    <polyline points="7 10 12 15 17 10" />
                    <line x1="12" y1="15" x2="12" y2="3" />
                  </svg>
                  {isExportingPhotoWord ? 'Đang tạo Word...' : 'Tải file Word (.docx) chuẩn mẫu'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
