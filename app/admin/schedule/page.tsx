'use client';

import '../business/business.css';
import './schedule.css';
import Link from 'next/link';
import { onAuthStateChanged } from 'firebase/auth';
import { addDoc, collection, doc, getDocs, query, setDoc, where, writeBatch } from 'firebase/firestore';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { sanitizePublicHttpUrl } from '@/lib/event-booking-constants';
import { getFirebaseAuth, getFirebaseDb } from '@/lib/firebase';
import { clearScheduleCache, readScheduleCache, writeScheduleCache } from '@/lib/schedule-cache';
import { fetchLiveIccAlbums, fetchLiveSheetWeeks } from '@/lib/live-data-fetcher';
import { getSitePortalConfig } from '@/lib/site-config-service';
import {
  DEFAULT_CURRENT_WEEK,
  ICC_WEEKS_CATALOG,
  SHEET_ID,
  findWeekByDate,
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
  type PhotoGroupedItem,
} from '@/lib/photo-sheet-fetcher';
import {
  type ICCPhotoAlbum,
  buildPhotoMatchMap,
  findMatchingAlbum,
} from '@/lib/photo-matcher';

export default function SchedulePage() {
  const [user, setUser] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [meta, setMeta] = useState<ScheduleMeta | null>(null);
  const [events, setEvents] = useState<ScheduleEvent[]>([]);
  const [duties, setDuties] = useState<DutyItem[]>([]);

  // Kho hình ảnh ICC & Ghép nối Album thông minh
  const [photoAlbums, setPhotoAlbums] = useState<ICCPhotoAlbum[]>([]);
  const [openPhotoLibraryModal, setOpenPhotoLibraryModal] = useState<boolean>(false);
  const [librarySearch, setLibrarySearch] = useState<string>('');
  const [libraryYear, setLibraryYear] = useState<string>('');
  const [libraryCategory, setLibraryCategory] = useState<string>('');

  // Ghim thủ công & Điều chỉnh liên kết ảnh cho từng sự kiện
  const [manualPins, setManualPins] = useState<Record<string, string>>({});
  const [activePickerEvent, setActivePickerEvent] = useState<ScheduleEvent | null>(null);
  const [pickerCustomUrl, setPickerCustomUrl] = useState<string>('');
  const [isLiveSyncing, setIsLiveSyncing] = useState<boolean>(false);
  const [lastSyncedTime, setLastSyncedTime] = useState<string>('');

  // Week selection (Default to current week: Week 48 for Nov 2026)
  const [selectedGid, setSelectedGid] = useState<string>(DEFAULT_CURRENT_WEEK.gid);
  const [availableWeeks, setAvailableWeeks] = useState<SheetWeekInfo[]>(ICC_WEEKS_CATALOG);

  // Filters
  const [searchTerm, setSearchTerm] = useState('');
  const [scopeFilter, setScopeFilter] = useState<'all' | 'mine' | 'matched' | 'unmatched'>('all');

  // Task integration tracking (IDs of added events)
  const [addedEventIds, setAddedEventIds] = useState<Set<string>>(new Set());
  const [addingId, setAddingId] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  /* ── Photo Report Modal States ── */
  const [openPhotoModal, setOpenPhotoModal] = useState(false);
  const [photoYear, setPhotoYear] = useState<number>(() => new Date().getFullYear());
  const [photoMonth, setPhotoMonth] = useState<number>(() => new Date().getMonth() + 1); // 1-12
  const photoYearOptions = useMemo(() => {
    const maxYear = Math.max(2027, new Date().getFullYear() + 1);
    return Array.from({ length: maxYear - 2022 + 1 }, (_, idx) => maxYear - idx);
  }, []);
  const [photoStaffOption, setPhotoStaffOption] = useState<'tai' | 'tri' | 'all' | 'custom'>('all');
  const [photoCustomStaff, setPhotoCustomStaff] = useState<string>('');
  const [photoLoading, setPhotoLoading] = useState(false);
  const [photoGroupedItems, setPhotoGroupedItems] = useState<PhotoGroupedItem[]>([]);
  const [photoParagraph, setPhotoParagraph] = useState<string>('');
  const [activePhotoTab, setActivePhotoTab] = useState<'events' | 'other' | 'plan' | 'meta'>('events');
  const [photoReportIncludeLinks, setPhotoReportIncludeLinks] = useState<boolean>(true);

  // Content fields for Photo Report (Mặc định để trống theo yêu cầu người dùng, không gán lại nội dung cũ của tháng khác)
  const [photoOtherActivities, setPhotoOtherActivities] = useState<string>('');
  const [photoNextMonthPlan, setPhotoNextMonthPlan] = useState<string>('');
  const [photoSuggestions, setPhotoSuggestions] = useState<string>('');
  const [photoAuthorName, setPhotoAuthorName] = useState<string>('Hà Hữu Tài');
  const [photoAuthorTitle, setPhotoAuthorTitle] = useState<string>('Chuyên viên Nhiếp ảnh');
  const [photoDocDate, setPhotoDocDate] = useState<string>('');
  const [isExportingPhotoWord, setIsExportingPhotoWord] = useState<boolean>(false);

  const auth = useMemo(() => getFirebaseAuth(), []);
  const db = useMemo(() => getFirebaseDb(), []);

  // Tránh fetch lại lịch khi Auth trả về user: đọc user qua ref trong lúc tải lịch.
  const userRef = useRef<any>(null);
  const scheduleAbortRef = useRef<AbortController | null>(null);
  const scheduleRequestIdRef = useRef(0);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  /* ── Auth ── */
  useEffect(() => {
    return onAuthStateChanged(auth, (u) => {
      if (!u) {
        window.location.href = '/';
        return;
      }
      userRef.current = u;
      setUser(u);
    });
  }, [auth]);

  /* ── Nạp cấu hình Ghim thủ công từ localStorage ── */
  useEffect(() => {
    try {
      const saved = localStorage.getItem('icc_manual_photo_pins');
      if (saved) setManualPins(JSON.parse(saved));
    } catch (e) {
      console.warn('Lỗi đọc icc_manual_photo_pins:', e);
    }
  }, []);

  /* ── Tự động đồng bộ Album mới nhất từ WordPress REST API (icc.iuh.edu.vn) ── */
  const syncLiveIccPhotos = useCallback(async (notify = false) => {
    setIsLiveSyncing(true);
    try {
      const resp = await fetch('https://icc.iuh.edu.vn/web/wp-json/wp/v2/posts?categories=68&per_page=20&_embed=1');
      if (!resp.ok) throw new Error('Không thể kết nối đến cổng ICC');
      const posts = await resp.json();

      const newAlbums: ICCPhotoAlbum[] = [];
      posts.forEach((p: any) => {
        const rawTitle = (p.title?.rendered || '').replace(/<.*?>/g, '').trim();
        const content = p.content?.rendered || '';
        const photoMatch =
          content.match(/href=["'](https:\/\/photos\.app\.goo\.gl\/[a-zA-Z0-9_-]+)["']/i) ||
          content.match(/https?:\/\/photos\.app\.goo\.gl\/[a-zA-Z0-9_-]+/);
        const photoLink = photoMatch ? (photoMatch[1] || photoMatch[0]) : '';
        if (!photoLink) return;

        let date = '';
        let displayDate = '';
        const dateMatch = rawTitle.match(/\[(\d{1,2})[-/](\d{1,2})[-/](\d{4})\]/);
        if (dateMatch) {
          const d = dateMatch[1].padStart(2, '0');
          const m = dateMatch[2].padStart(2, '0');
          const y = dateMatch[3];
          date = `${y}-${m}-${d}`;
          displayDate = `${d}/${m}/${y}`;
        } else if (p.date) {
          const pDate = p.date.slice(0, 10);
          date = pDate;
          const [y, m, d] = pDate.split('-');
          displayDate = `${d}/${m}/${y}`;
        }

        const cleanTitle = rawTitle.replace(/\[\d{1,2}[-/]\d{1,2}[-/]\d{4}\]\s*/, '').trim() || rawTitle;

        let thumbnail = '';
        if (p._embedded && p._embedded['wp:featuredmedia'] && p._embedded['wp:featuredmedia'][0]) {
          thumbnail = p._embedded['wp:featuredmedia'][0].source_url || '';
        }

        newAlbums.push({
          id: p.id,
          title: cleanTitle,
          raw_title: rawTitle,
          date,
          display_date: displayDate,
          category: 'Hình ảnh sự kiện',
          photo_link: photoLink,
          web_link: p.link || '',
          thumbnail,
        });
      });

      setPhotoAlbums((prev) => {
        const existingLinks = new Set(prev.map((a) => a.photo_link));
        const added = newAlbums.filter((a) => !existingLinks.has(a.photo_link));
        if (added.length > 0) {
          if (notify) showToast(`Đã tự động cập nhật thêm ${added.length} album mới nhất từ cổng ICC!`);
          return [...added, ...prev];
        } else if (notify) {
          showToast('Dữ liệu kho hình ảnh ICC đã là mới nhất!');
        }
        return prev;
      });

      const now = new Date();
      const timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
      setLastSyncedTime(timeStr);
    } catch (err) {
      console.warn('Tự động đồng bộ ảnh ICC thất bại:', err);
      if (notify) showToast('Không thể kết nối trực tiếp đến ICC để kiểm tra ảnh mới.');
    } finally {
      setIsLiveSyncing(false);
    }
  }, []);

  /* ── Tải danh mục Album ảnh (Live GitHub Raw + WordPress API trực tiếp từ icc.iuh.edu.vn) ── */
  useEffect(() => {
    fetchLiveIccAlbums()
      .then(({ albums, syncedLive }) => {
        if (Array.isArray(albums) && albums.length > 0) {
          setPhotoAlbums(albums);
          if (syncedLive) {
            const now = new Date();
            setLastSyncedTime(`${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`);
          } else {
            setTimeout(() => syncLiveIccPhotos(false), 1200);
          }
        }
      })
      .catch((err) => {
        console.warn('Lỗi tải danh mục hình ảnh ICC:', err);
      });
  }, [syncLiveIccPhotos]);

  /* ── Tự động cập nhật danh mục tuần Google Sheet (khám phá các tuần mới tạo) ── */
  useEffect(() => {
    fetchLiveSheetWeeks()
      .then((weeks) => {
        if (Array.isArray(weeks) && weeks.length > 0) {
          setAvailableWeeks(weeks);
          const matchedWeek = findWeekByDate(new Date(), weeks);
          if (matchedWeek && matchedWeek.gid !== selectedGid) {
            setSelectedGid((prev) => (prev === DEFAULT_CURRENT_WEEK.gid ? matchedWeek.gid : prev));
          }
        }
      })
      .catch(() => {});
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  /* ── Handler Ghim / Điều chỉnh album thủ công cho sự kiện ── */
  const handlePinAlbum = (eventId: string, link: string) => {
    const safeLink = sanitizePublicHttpUrl(link);
    if (!safeLink) {
      showToast('Liên kết Album phải hợp lệ (bắt đầu bằng https:// hoặc http://).');
      return;
    }
    setManualPins((prev) => {
      const updated = { ...prev, [eventId]: safeLink };
      try {
        localStorage.setItem('icc_manual_photo_pins', JSON.stringify(updated));
      } catch {}
      return updated;
    });
    setActivePickerEvent(null);
    setPickerCustomUrl('');
    showToast('Đã ghim album chính xác cho sự kiện này!');
  };

  const handleUnpinAlbum = (eventId: string) => {
    setManualPins((prev) => {
      const updated = { ...prev };
      delete updated[eventId];
      try {
        localStorage.setItem('icc_manual_photo_pins', JSON.stringify(updated));
      } catch (e) {}
      return updated;
    });
    setActivePickerEvent(null);
    showToast('Đã khôi phục khớp nối tự động cho sự kiện!');
  };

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

  /* ── Fetch Schedule từ Google Sheet: cache client, revalidate ngầm, chống request chồng chéo ── */
  const fetchSchedule = useCallback(
    async (targetGid = DEFAULT_CURRENT_WEEK.gid, force = false) => {
      // Request mới nhất thắng; hủy request của tuần trước nếu người dùng đổi tuần nhanh.
      const requestId = ++scheduleRequestIdRef.current;
      scheduleAbortRef.current?.abort();

      const cached = readScheduleCache(targetGid);
      if (force) clearScheduleCache(targetGid);

      if (cached && !force) {
        setMeta(cached.data.meta);
        setEvents(cached.data.events || []);
        setDuties(cached.data.duties || []);
        setLoading(false);
        if (cached.fresh) return; // Còn hạn: không cần chạm mạng.
      } else if (!cached) {
        setLoading(true);
      }

      // Cache hết hạn: giữ danh sách cũ trên màn hình rồi cập nhật nền.
      const controller = new AbortController();
      scheduleAbortRef.current = controller;

      try {
        const portalCfg = await getSitePortalConfig().catch(() => null);
        const activeSheetId = portalCfg?.dataSources?.scheduleSheetId || SHEET_ID;
        const sheetCsvUrl = `https://docs.google.com/spreadsheets/d/${activeSheetId}/gviz/tq?tqx=out:csv&gid=${targetGid}${force ? `&_t=${Date.now()}` : ''}`;
        const res = await fetch(sheetCsvUrl, { signal: controller.signal });
        if (!res.ok) throw new Error('Không thể tải dữ liệu từ Google Sheet.');
        const text = await res.text();
        if (requestId !== scheduleRequestIdRef.current) return;

        const data = { success: true, ...parseScheduleCSV(text, targetGid) };
        const cachedData = {
          meta: data.meta,
          events: data.events || [],
          duties: data.duties || [],
          people: data.people || [],
        };
        writeScheduleCache(targetGid, cachedData);

        setMeta(cachedData.meta);
        setEvents(cachedData.events);
        setDuties(cachedData.duties);
      } catch (err: any) {
        if (err?.name === 'AbortError' || requestId !== scheduleRequestIdRef.current) return;
        console.error('Lỗi tải lịch công tác:', err);
        showToast('Không thể tải lịch công tác từ Google Sheet.');
      } finally {
        if (requestId === scheduleRequestIdRef.current) setLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    fetchSchedule(selectedGid);
  }, [fetchSchedule, selectedGid]);

  // Đối chiếu task Firebase khi Auth trả về user hoặc danh sách sự kiện đổi.
  // Tách khỏi fetchSchedule để không phải tải lại Google Sheet chỉ vì user thay đổi.
  useEffect(() => {
    if (user && events.length > 0) {
      checkExistingTasks(user.uid, events);
    }
  }, [user, events, checkExistingTasks]);

  /* ── Week navigation helpers ── */
  const currentWeekGid = DEFAULT_CURRENT_WEEK.gid;
  const currentWeekIdx = availableWeeks.findIndex((w) => w.gid === selectedGid);

  const handleSelectWeek = (newGid: string) => {
    if (newGid === selectedGid) {
      fetchSchedule(newGid);
      return;
    }
    setSelectedGid(newGid);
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
      'PRODID:-//ICC WorkFlow//Lich Nhiep Anh//VI',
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

        // Khớp nối album ảnh ICC cho từng mục báo cáo
        items.forEach((it) => {
          const firstDate = it.dates[0] || `${targetYear}-${String(targetMonth).padStart(2, '0')}-01`;
          const match = findMatchingAlbum(it.title, firstDate, photoAlbums);
          if (match.matchedAlbum) {
            it.photo_link = match.matchedAlbum.photo_link;
            it.web_link = match.matchedAlbum.web_link;
            it.photo_count = match.matchedAlbum.photo_count;
            it.matched_album_title = match.matchedAlbum.title;
          }
        });

        setPhotoGroupedItems(items);
        const para = buildPhotoReportParagraph(items, targetMonth, targetYear, photoReportIncludeLinks);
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
    [photoMonth, photoYear, photoStaffOption, photoCustomStaff, photoAlbums, photoReportIncludeLinks]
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
      const newPara = buildPhotoReportParagraph(updated, photoMonth, photoYear, photoReportIncludeLinks);
      setPhotoParagraph(newPara);
      return updated;
    });
  };

  // Toggle all items
  const handleToggleAllPhotoItems = (selectAll: boolean) => {
    setPhotoGroupedItems((prev) => {
      const updated = prev.map((it) => ({ ...it, selected: selectAll }));
      const newPara = buildPhotoReportParagraph(updated, photoMonth, photoYear, photoReportIncludeLinks);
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
      const { exportPhotoReportDocx } = await import('@/lib/photo-report-exporter');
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
      const existingSnap = await getDocs(query(tasksCol, where('status', 'in', ['done', 'completed'])));
      const existingKeys = new Set(
        existingSnap.docs.map((d) => {
          const data = d.data();
          return `${String(data.endDate || '').slice(0, 10)}::${String(data.title || '').trim().toLowerCase()}`;
        })
      );

      const nowIso = new Date().toISOString();
      const batch = writeBatch(db);
      let count = 0;
      for (const it of selected) {
        const firstDate = it.dates[0] || `${photoYear}-${String(photoMonth).padStart(2, '0')}-01`;
        const taskTitle = `Chụp hình: ${it.title}`;
        const dupKey = `${firstDate.slice(0, 10)}::${taskTitle.trim().toLowerCase()}`;
        if (existingKeys.has(dupKey)) continue;
        existingKeys.add(dupKey);
        batch.set(doc(tasksCol), {
          title: taskTitle,
          category: 'chup_hinh',
          priority: 'Quan trọng',
          endDate: firstDate,
          description: `Tác nghiệp chụp ảnh sự kiện theo lịch công tác ICC. Ngày: ${it.dateDisplay}. Phân công: ${it.assignedText || ''}`.trim(),
          status: 'done',
          isRecurring: false,
          createdAt: nowIso,
          updatedAt: nowIso,
        });
        count++;
      }
      if (count > 0) {
        await batch.commit();
        showToast(`Đã nạp ${count} công việc mới (bỏ qua ${selected.length - count} việc đã có)!`);
      } else {
        showToast('Tất cả công việc chụp hình đã chọn đều đã có trong hệ thống.');
      }
    } catch (err) {
      console.error('Lỗi nạp công việc:', err);
      showToast('Lỗi khi nạp công việc. Vui lòng thử lại!');
    }
  };

  /* ── Khớp nối album ảnh ICC cho các sự kiện trong tuần ── */
  const photoMatchMap = useMemo(() => {
    return buildPhotoMatchMap(events, photoAlbums, manualPins);
  }, [events, photoAlbums, manualPins]);

  const scheduleCounts = useMemo(() => {
    let mine = 0;
    let matched = 0;
    let unmatched = 0;
    let tracked = 0;
    for (const ev of events) {
      if (ev.isMyEvent) mine += 1;
      if (photoMatchMap.has(ev.id)) matched += 1;
      else unmatched += 1;
      if (addedEventIds.has(ev.id)) tracked += 1;
    }
    const total = events.length;
    return {
      total,
      mine,
      matched,
      unmatched,
      tracked,
      matchedPct: total > 0 ? Math.round((matched / total) * 100) : 0,
      trackedPct: total > 0 ? Math.round((tracked / total) * 100) : 0,
    };
  }, [events, photoMatchMap, addedEventIds]);

  /* ── Lọc danh sách sự kiện ── */
  const filteredEvents = useMemo(() => {
    let list = [...events];

    if (scopeFilter === 'mine') {
      list = list.filter((e) => e.isMyEvent);
    } else if (scopeFilter === 'matched') {
      list = list.filter((e) => photoMatchMap.has(e.id));
    } else if (scopeFilter === 'unmatched') {
      list = list.filter((e) => !photoMatchMap.has(e.id));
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
  }, [events, searchTerm, scopeFilter, photoMatchMap]);

  /* ── Lọc danh sách Kho hình ảnh ICC phục vụ tra cứu ── */
  const filteredLibraryAlbums = useMemo(() => {
    let list = photoAlbums;
    if (librarySearch.trim()) {
      const term = librarySearch.toLowerCase().trim();
      list = list.filter(
        (a) =>
          a.title.toLowerCase().includes(term) ||
          (a.raw_title && a.raw_title.toLowerCase().includes(term)) ||
          a.date.includes(term)
      );
    }
    if (libraryYear) {
      list = list.filter((a) => a.date.startsWith(libraryYear));
    }
    if (libraryCategory) {
      list = list.filter((a) => a.category === libraryCategory);
    }
    return list;
  }, [photoAlbums, librarySearch, libraryYear, libraryCategory]);

  /* ── Gom nhóm sự kiện theo ngày (Thứ 2 đến Chủ nhật) ── */
  const groupedByDay = useMemo(() => {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    const todayISO = `${y}-${m}-${d}`;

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

  /* ── Tự động cuộn đến ngày hiện tại khi tải xong dữ liệu để người dùng không bị lạc ── */
  useEffect(() => {
    if (loading || groupedByDay.length === 0) return;

    const timer = setTimeout(() => {
      const todayEl = document.getElementById('today-section');
      if (todayEl) {
        todayEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }, 280);

    return () => clearTimeout(timer);
  }, [loading, selectedGid, groupedByDay.length]);

  const handleScrollToToday = () => {
    if (selectedGid !== currentWeekGid) {
      handleJumpThisWeek();
    } else {
      const todayEl = document.getElementById('today-section');
      if (todayEl) {
        todayEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
      } else {
        showToast('Ngày hôm nay không nằm trong lịch tuần này.');
      }
    }
  };

  return (
    <div className="biz-wrap">
      {toastMessage && <div className="biz-toast">{toastMessage}</div>}

      <header className="biz-header biz-header-title-hide">
        <div className="biz-title-group">
          <h1>Nhiếp ảnh sự kiện</h1>
        </div>
      </header>

      <section className="biz-panel">
        <div className="biz-panel-top">
          <div className="biz-tabs" role="tablist">
            <button type="button" className="biz-tab active">
              Lịch tác nghiệp tuần ({filteredEvents.length})
            </button>
            <Link
              href="/admin/report/photo/"
              className="biz-tab"
              style={{ textDecoration: 'none' }}
              title="Mở Báo cáo & Thống kê Nhiếp ảnh Sự kiện"
            >
              Báo cáo &amp; Thống kê &rarr;
            </Link>
          </div>

          <div className="biz-stat-strip" aria-label="Bộ lọc sự kiện tác nghiệp">
            <button
              type="button"
              className={`biz-stat-pill ${scopeFilter === 'all' ? 'active' : ''}`}
              onClick={() => setScopeFilter('all')}
            >
              <span>Tất cả:</span>
              <strong>{scheduleCounts.total}</strong>
            </button>
            <button
              type="button"
              className={`biz-stat-pill ${scopeFilter === 'mine' ? 'active' : ''}`}
              onClick={() => setScopeFilter('mine')}
            >
              <span>Lịch của tôi:</span>
              <strong style={{ color: '#21409a' }}>{scheduleCounts.mine}</strong>
            </button>
            <button
              type="button"
              className={`biz-stat-pill ${scopeFilter === 'matched' ? 'active' : ''}`}
              onClick={() => setScopeFilter('matched')}
            >
              <span>Đã khớp album:</span>
              <strong style={{ color: '#166534' }}>{scheduleCounts.matched}</strong>
            </button>
            <button
              type="button"
              className={`biz-stat-pill ${scopeFilter === 'unmatched' ? 'active' : ''}`}
              onClick={() => setScopeFilter('unmatched')}
            >
              <span>Chưa có album:</span>
              <strong style={{ color: '#b45309' }}>{scheduleCounts.unmatched}</strong>
            </button>
          </div>
        </div>

        <div className="biz-panel-body">
          {/* Control & Filters Row matching Business / LED */}
          <div className="biz-filters">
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

              <button
                type="button"
                className="sched-btn-this-week"
                onClick={handleScrollToToday}
                title="Cuộn ngay đến ngày hôm nay"
              >
                Hôm nay
              </button>
            </div>

            <input
              type="search"
              className="biz-input biz-search"
              placeholder="Tìm sự kiện, địa điểm, nhân sự..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />

            <button
              type="button"
              className="biz-btn"
              onClick={() => fetchSchedule(selectedGid, true)}
              disabled={loading}
              title="Tải lại lịch công tác từ Google Sheet ICC"
            >
              {loading ? 'Đang tải...' : 'Làm mới lịch'}
            </button>

            <button
              type="button"
              className="biz-btn"
              onClick={() => syncLiveIccPhotos(true)}
              disabled={isLiveSyncing}
              title={lastSyncedTime ? `Đã đồng bộ lúc ${lastSyncedTime}` : 'Kiểm tra album mới từ cổng ICC'}
            >
              {isLiveSyncing ? 'Đang đồng bộ ảnh...' : 'Đồng bộ ảnh ICC'}
            </button>

            <button
              type="button"
              className="biz-btn biz-btn-primary"
              onClick={() => setOpenPhotoModal(true)}
            >
              Xuất báo cáo Word
            </button>
          </div>

          {!loading && scheduleCounts.total > 0 && (
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: 5,
                marginBottom: 12,
                padding: '7px 10px',
                background: '#f8fafc',
                border: '1px solid #e2e8f0',
                borderRadius: 6,
              }}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: 8,
                  fontSize: 12,
                  color: '#334155',
                }}
              >
                <span>
                  <strong>Tiến độ tuần:</strong> Đã khớp album ảnh{' '}
                  <strong style={{ color: '#166534' }}>
                    {scheduleCounts.matched}/{scheduleCounts.total}
                  </strong>{' '}
                  ({scheduleCounts.matchedPct}%)
                </span>
                <span>
                  Đã nạp theo dõi việc:{' '}
                  <strong style={{ color: '#21409a' }}>
                    {scheduleCounts.tracked}/{scheduleCounts.total}
                  </strong>{' '}
                  ({scheduleCounts.trackedPct}%)
                </span>
              </div>
              <div
                style={{
                  height: 5,
                  width: '100%',
                  borderRadius: 999,
                  background: '#e2e8f0',
                  overflow: 'hidden',
                }}
                aria-hidden="true"
              >
                <div
                  style={{
                    height: '100%',
                    width: `${scheduleCounts.matchedPct}%`,
                    background: scheduleCounts.matchedPct >= 80 ? '#16a34a' : '#21409a',
                    transition: 'width 0.25s ease',
                  }}
                />
              </div>
            </div>
          )}

          {/* ─── Agenda Surface inside unified panel ─── */}
          {loading ? (
            <div style={{ textAlign: 'center', padding: '48px 0', color: '#64748b', fontSize: 13 }}>
              Đang tải dữ liệu lịch công tác từ Google Sheet ICC...
            </div>
          ) : groupedByDay.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '40px 20px', border: '1px dashed #cbd5e1', borderRadius: 8 }}>
              <p style={{ margin: 0, color: '#64748b', fontSize: 13 }}>
                Không tìm thấy sự kiện nào phù hợp với bộ lọc hiện tại.
              </p>
            </div>
          ) : (
            <div className="sched-agenda-card">
          {groupedByDay.map((group, dayIdx) => {
            const dayNum = group.date.split('-')[2] || '';
            const dayClass = `sched-day-${dayIdx % 7}`;

            return (
              <div
                key={group.date}
                className={`sched-day-block ${dayClass} ${group.isToday ? 'today' : ''}`}
                id={group.isToday ? 'today-section' : undefined}
              >
                {/* Day Header Bar */}
                <div className={`sched-day-bar ${group.isToday ? 'today' : ''}`}>
                  <div className="sched-day-date-wrap">
                    <span className="sched-weekday-name">{group.weekday}</span>
                    <span className="sched-date-sub"> ({group.date.split('-').reverse().join('/')})</span>
                    {group.isToday && (
                      <span className="sched-today-pill" style={{ marginLeft: 8 }}>
                        Hôm nay
                      </span>
                    )}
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
                      const matchData = photoMatchMap.get(ev.id);
                      const matchedAlbum = matchData?.album;
                      const confidence = matchData?.confidence;
                      const isManual = matchData?.isManual;

                      // Tính khoảng cách ngày so với hôm nay
                      const todayMs = new Date().setHours(0, 0, 0, 0);
                      const evMs = new Date(ev.date).getTime();
                      const daysDiff = Math.round((todayMs - evMs) / (1000 * 3600 * 24));
                      const isRecent = daysDiff >= 0 && daysDiff <= 3;

                      return (
                        <div key={ev.id} className="sched-event-row">
                          {/* Left Column: Cụm đồng nhất Thời gian -> Đã báo cáo -> Địa điểm */}
                          <div className="sched-event-side-col">
                            {/* 1. Thời gian */}
                            <span className="sched-side-item sched-side-time" title="Thời gian diễn ra">
                              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                                <circle cx="12" cy="12" r="10" />
                                <polyline points="12 6 12 12 16 14" />
                              </svg>
                              <span>
                                {ev.start ? ev.start : 'Cả ngày'}
                                {ev.end ? ` - ${ev.end}` : ''}
                              </span>
                            </span>

                            {/* 2. Đã báo cáo / Nhận việc & Báo cáo */}
                            <div className="sched-side-claim-wrap">
                              {isAdded ? (
                                <span className="sched-side-item sched-side-claimed" title="Đã đưa vào Báo cáo tháng">
                                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                                    <path d="M20 6 9 17l-5-5" />
                                  </svg>
                                  <span>Đã báo cáo</span>
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  className="sched-btn-claim"
                                  disabled={isAdding}
                                  onClick={() => handleAddToTasks(ev)}
                                  title="Đưa sự kiện này vào Công việc và Báo cáo tháng chuẩn ICC"
                                >
                                  {isAdding ? 'Đang nạp...' : '+ Báo cáo'}
                                </button>
                              )}
                            </div>

                            {/* 3. Địa điểm */}
                            {ev.location ? (
                              <span className="sched-side-item sched-side-loc" title={`Địa điểm: ${ev.location}`}>
                                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                                  <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" />
                                  <circle cx="12" cy="10" r="3" />
                                </svg>
                                <span>Địa điểm: {ev.location}</span>
                              </span>
                            ) : null}
                          </div>

                          {/* Main Details */}
                          <div className="sched-event-details">
                            {/* Dòng 1: Tiêu đề sự kiện */}
                            <div className="sched-event-header-line">
                              <h3 className="sched-event-title">{ev.title}</h3>
                            </div>

                            {/* Dòng 2: Nhân sự tác nghiệp */}
                            <div className="sched-event-meta-line">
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
                                      style={{ fontWeight: 600, color: '#334155' }}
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

                            {/* Album Hình ảnh ICC chuẩn xác */}
                            {matchedAlbum ? (
                              <div className="sched-album-badge-card" title={`Album ICC: ${matchedAlbum.title}`}>
                                <div className="sched-album-badge-header">
                                  <span className="sched-album-tag">
                                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                      <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
                                      <circle cx="12" cy="13" r="4" />
                                    </svg>
                                    Kho ảnh ICC
                                  </span>

                                  {typeof matchedAlbum.photo_count === 'number' && matchedAlbum.photo_count > 0 && (
                                    <>
                                      <span style={{ color: '#cbd5e1', fontSize: 11 }}>•</span>
                                      <span className="sched-album-count-pill" title={`Album gồm ${matchedAlbum.photo_count} ảnh`}>
                                        {matchedAlbum.photo_count.toLocaleString('vi-VN')} ảnh
                                      </span>
                                    </>
                                  )}

                                  {isManual ? (
                                    <>
                                      <span style={{ color: '#cbd5e1', fontSize: 11 }}>•</span>
                                      <span className="sched-album-confidence-pill manual" title="Album đã được chuyên viên xác nhận thủ công">
                                        Đã ghim
                                      </span>
                                    </>
                                  ) : confidence === 'exact' ? (
                                    <>
                                      <span style={{ color: '#cbd5e1', fontSize: 11 }}>•</span>
                                      <span className="sched-album-confidence-pill exact" title="Khớp chính xác 100% Ngày + Đơn vị + Buổi tác nghiệp">
                                        Khớp 100%
                                      </span>
                                    </>
                                  ) : confidence === 'high' ? (
                                    <>
                                      <span style={{ color: '#cbd5e1', fontSize: 11 }}>•</span>
                                      <span className="sched-album-confidence-pill high" title="Khớp cao theo Ngày và Đơn vị tổ chức">
                                        Khớp cao
                                      </span>
                                    </>
                                  ) : (
                                    <>
                                      <span style={{ color: '#cbd5e1', fontSize: 11 }}>•</span>
                                      <span className="sched-album-confidence-pill medium" title="Khớp gần đúng theo từ khóa">
                                        Khớp gần đúng
                                      </span>
                                    </>
                                  )}
                                </div>

                                <div className="sched-album-actions">
                                  {matchedAlbum.photo_link && (
                                    <a
                                      href={matchedAlbum.photo_link}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="sched-album-btn-icon sched-album-btn-primary"
                                      title="Mở album trên Google Photos"
                                      aria-label="Google Photos"
                                    >
                                      {/* Official Google Photos Pinwheel Logo */}
                                      <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
                                        <path fill="#EA4335" d="M12 0C8.69 0 6 2.69 6 6v6h6c3.31 0 6-2.69 6-6s-2.69-6-6-6z" />
                                        <path fill="#FBBC04" d="M24 12c0-3.31-2.69-6-6-6h-6v6c0 3.31 2.69 6 6 6s6-2.69 6-6z" />
                                        <path fill="#34A853" d="M12 24c3.31 0 6-2.69 6-6v-6h-6c-3.31 0-6 2.69-6 6s2.69 6 6 6z" />
                                        <path fill="#4285F4" d="M0 12c0 3.31 2.69 6 6 6h6v-6c0-3.31-2.69-6-6-6s-6 2.69-6 6z" />
                                      </svg>
                                    </a>
                                  )}

                                  {matchedAlbum.web_link && (
                                    <a
                                      href={matchedAlbum.web_link}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="sched-album-btn-icon sched-album-btn-secondary"
                                      title="Mở bài viết chi tiết trên cổng ICC"
                                      aria-label="Bài viết ICC"
                                    >
                                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                                        <path d="M4 22h16a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2H8a2 2 0 0 0-2 2v16a2 2 0 0 1-2 2Zm0 0a2 2 0 0 1-2-2v-9c0-1.1.9-2 2-2h2" />
                                        <path d="M18 14h-8" />
                                        <path d="M15 18h-5" />
                                        <path d="M10 6h8v4h-8V6Z" />
                                      </svg>
                                    </a>
                                  )}

                                  {matchedAlbum.photo_link && (
                                    <button
                                      type="button"
                                      className="sched-album-btn-icon sched-album-btn-copy"
                                      onClick={() => {
                                        navigator.clipboard.writeText(matchedAlbum.photo_link);
                                        showToast('Đã sao chép link Google Photos vào bộ nhớ tạm!');
                                      }}
                                      title="Sao chép link Google Photos"
                                      aria-label="Sao chép link"
                                    >
                                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                                        <rect width="14" height="14" x="8" y="8" rx="2" ry="2" />
                                        <path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2" />
                                      </svg>
                                    </button>
                                  )}

                                  <button
                                    type="button"
                                    className="sched-album-btn-icon sched-album-btn-edit"
                                    onClick={() => setActivePickerEvent(ev)}
                                    title="Đổi hoặc chọn album khác cho sự kiện này"
                                    aria-label="Đổi album"
                                  >
                                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                                      <path d="M12 20h9" />
                                      <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" />
                                    </svg>
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <div className="sched-album-unlinked">
                                {isRecent && (
                                  <button
                                    type="button"
                                    className="sched-album-btn-edit"
                                    onClick={() => syncLiveIccPhotos(true)}
                                    disabled={isLiveSyncing}
                                    title="Kiểm tra xem cổng ICC đã đăng album chưa"
                                  >
                                    {isLiveSyncing ? 'Đang kiểm tra...' : 'Kiểm tra ảnh mới'}
                                  </button>
                                )}
                                <button
                                  type="button"
                                  className="sched-album-btn-edit"
                                  onClick={() => setActivePickerEvent(ev)}
                                  title="Gắn link Google Photos cho sự kiện này"
                                >
                                  + Gắn album ảnh
                                </button>
                              </div>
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
        </div>
      </section>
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
                  Xuất dữ liệu nhiếp ảnh (.docx)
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
                  {photoYearOptions
                    .filter((y) => y >= 2024)
                    .map((y) => (
                      <option key={y} value={y}>
                        Năm {y}
                      </option>
                    ))}
                </select>

                <span className="photo-config-label" style={{ marginLeft: 6 }}>Phạm vi:</span>
                <select
                  className="photo-select"
                  value={photoStaffOption}
                  onChange={(e) => {
                    const opt = e.target.value as any;
                    setPhotoStaffOption(opt);
                    handleScanPhotoMonth(photoMonth, photoYear, opt, photoCustomStaff);
                  }}
                >
                  <option value="all">Toàn bộ sự kiện trong tháng (Tất cả tuần - Mặc định)</option>
                  <option value="tai">Lọc riêng: Hà Hữu Tài (Thái Tài - Nhiếp ảnh)</option>
                  <option value="tri">Lọc riêng: Phan Minh Trí (Media & TT)</option>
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

                <label
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    fontSize: 12.5,
                    cursor: 'pointer',
                    color: '#1e293b',
                    fontWeight: 500,
                    background: '#f8fafc',
                    padding: '4px 10px',
                    borderRadius: 6,
                    border: '1px solid #e2e8f0',
                    marginLeft: 6,
                  }}
                >
                  <input
                    type="checkbox"
                    checked={photoReportIncludeLinks}
                    onChange={(e) => {
                      const val = e.target.checked;
                      setPhotoReportIncludeLinks(val);
                      const para = buildPhotoReportParagraph(photoGroupedItems, photoMonth, photoYear, val);
                      setPhotoParagraph(para);
                    }}
                  />
                  Kèm link Google Photos vào báo cáo
                </label>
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
                            {item.photo_link && (
                              <a
                                href={item.photo_link}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={(e) => e.stopPropagation()}
                                style={{
                                  fontSize: 11,
                                  fontWeight: 600,
                                  color: '#0284c7',
                                  background: '#e0f2fe',
                                  padding: '2px 7px',
                                  borderRadius: 4,
                                  textDecoration: 'none',
                                  whiteSpace: 'nowrap',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: 4,
                                }}
                                title="Mở album trên Google Photos"
                              >
                                Google Photos{typeof item.photo_count === 'number' && item.photo_count > 0 ? ` (${item.photo_count} ảnh)` : ''}
                              </a>
                            )}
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
                    Nếu có các công việc khác ngoài chụp hình thì nhập vào đây. Nếu không có thì để trống, file Word sẽ tự động để trống theo mẫu.
                  </p>
                  <textarea
                    className="photo-preview-textarea"
                    rows={6}
                    value={photoOtherActivities}
                    onChange={(e) => setPhotoOtherActivities(e.target.value)}
                    placeholder="Nhập hoạt động khác nếu có (mỗi dòng 1 việc)... Nếu không có thì để trống."
                  />
                </div>
              )}

              {activePhotoTab === 'plan' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <label style={{ fontSize: 13, fontWeight: 700, color: '#1e293b' }}>
                    Mục II: Kế hoạch công tác tháng tới (mỗi dòng một việc):
                  </label>
                  <p style={{ margin: 0, fontSize: 12, color: '#64748b' }}>
                    Nếu có kế hoạch công tác cụ thể thì nhập vào đây. Nếu không có thì để trống, file Word sẽ tự động in các đề mục 1, 2, 3, 4, 5 và để trống nội dung theo đúng thể thức mẫu.
                  </p>
                  <textarea
                    className="photo-preview-textarea"
                    rows={8}
                    value={photoNextMonthPlan}
                    onChange={(e) => setPhotoNextMonthPlan(e.target.value)}
                    placeholder="Nhập kế hoạch chi tiết cho tháng tới nếu có... Nếu không có thì để trống."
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
                      placeholder="Nhập kiến nghị nếu có... Nếu không có thì để trống."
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
      {/* ─── Kho Hình ảnh & Album ICC Modal ─── */}
      {openPhotoLibraryModal && (
        <div className="library-modal-overlay" onClick={() => setOpenPhotoLibraryModal(false)}>
          <div className="library-modal-card" onClick={(e) => e.stopPropagation()}>
            {/* Header */}
            <div className="library-modal-header">
              <h2>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" style={{ color: '#0284c7' }}>
                  <rect width="18" height="18" x="3" y="3" rx="2" ry="2" />
                  <circle cx="9" cy="9" r="2" />
                  <path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21" />
                </svg>
                Kho hình ảnh ICC ({filteredLibraryAlbums.length}/{photoAlbums.length} album)
              </h2>
              <button
                type="button"
                className="library-modal-close-btn"
                onClick={() => setOpenPhotoLibraryModal(false)}
              >
                ✕
              </button>
            </div>

            {/* Filter & Search Bar */}
            <div className="library-modal-controls">
              <input
                type="text"
                className="library-search-input"
                placeholder="Tìm kiếm sự kiện, khoa viện, ngày tháng (vd: tốt nghiệp, hội nghị, 2026-11)..."
                value={librarySearch}
                onChange={(e) => setLibrarySearch(e.target.value)}
              />

              <select
                className="library-filter-select"
                value={libraryYear}
                onChange={(e) => setLibraryYear(e.target.value)}
              >
                <option value="">Tất cả năm</option>
                {photoYearOptions.map((y) => (
                  <option key={y} value={String(y)}>
                    Năm {y}
                  </option>
                ))}
              </select>

              <select
                className="library-filter-select"
                value={libraryCategory}
                onChange={(e) => setLibraryCategory(e.target.value)}
              >
                <option value="">Tất cả danh mục</option>
                <option value="Lễ Khai giảng & Tốt nghiệp">Lễ Khai giảng & Tốt nghiệp</option>
                <option value="Hội nghị & Kết nối Doanh nghiệp">Hội nghị & Kết nối Doanh nghiệp</option>
                <option value="Hội thảo & Khoa học Công nghệ">Hội thảo & KHCN</option>
                <option value="Đảng bộ & Công đoàn">Đảng bộ & Công đoàn</option>
                <option value="Đoàn - Hội & Sinh viên">Đoàn - Hội & Sinh viên</option>
                <option value="Hoạt động Khoa / Viện">Hoạt động Khoa / Viện</option>
                <option value="Sự kiện & Hoạt động chung">Sự kiện chung</option>
              </select>

              {(librarySearch || libraryYear || libraryCategory) && (
                <button
                  type="button"
                  onClick={() => {
                    setLibrarySearch('');
                    setLibraryYear('');
                    setLibraryCategory('');
                  }}
                  style={{
                    border: 'none',
                    background: 'none',
                    color: '#ef4444',
                    fontSize: 12.5,
                    cursor: 'pointer',
                    fontWeight: 600,
                  }}
                >
                  Xóa bộ lọc
                </button>
              )}
            </div>

            {/* Album Grid */}
            <div className="library-grid">
              {filteredLibraryAlbums.length === 0 ? (
                <div style={{ gridColumn: '1 / -1', textAlign: 'center', padding: '40px 20px', color: '#64748b' }}>
                  Không tìm thấy album nào phù hợp với từ khóa tra cứu.
                </div>
              ) : (
                filteredLibraryAlbums.slice(0, 100).map((album) => (
                  <div key={album.id} className="library-album-card">
                    <div className="library-album-thumb-wrap">
                      {album.cover_image || album.thumbnail ? (
                        <img
                          src={album.cover_image || album.thumbnail}
                          alt={album.title}
                          className="library-album-thumb"
                          loading="lazy"
                        />
                      ) : (
                        <div className="library-album-thumb-placeholder">
                          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                            <rect width="18" height="18" x="3" y="3" rx="2" ry="2" />
                            <circle cx="9" cy="9" r="2" />
                            <path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21" />
                          </svg>
                          <span>Album ảnh ICC</span>
                        </div>
                      )}

                      {typeof album.photo_count === 'number' && album.photo_count > 0 && (
                        <span className="library-album-count-badge">
                          {album.photo_count.toLocaleString('vi-VN')} ảnh
                        </span>
                      )}
                    </div>

                    <div className="library-album-content">
                      <div className="library-album-date">
                        {album.display_date || album.date} • {album.category}
                      </div>
                      <h4 className="library-album-name" title={album.title}>
                        {album.title}
                      </h4>

                      <div className="library-album-actions">
                        {album.photo_link && (
                          <a
                            href={album.photo_link}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="library-btn-photos"
                            title="Xem album trên Google Photos"
                          >
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" style={{ marginRight: 4 }}>
                              <path fill="#EA4335" d="M12 0C8.69 0 6 2.69 6 6v6h6c3.31 0 6-2.69 6-6s-2.69-6-6-6z" />
                              <path fill="#FBBC04" d="M24 12c0-3.31-2.69-6-6-6h-6v6c0 3.31 2.69 6 6 6s6-2.69 6-6z" />
                              <path fill="#34A853" d="M12 24c3.31 0 6-2.69 6-6v-6h-6c-3.31 0-6 2.69-6 6s2.69 6 6 6z" />
                              <path fill="#4285F4" d="M0 12c0 3.31 2.69 6 6 6h6v-6c0-3.31-2.69-6-6-6s-6 2.69-6 6z" />
                            </svg>
                            Google Photos
                          </a>
                        )}

                        {album.web_link && (
                          <a
                            href={album.web_link}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="library-btn-link"
                            title="Mở bài viết chi tiết trên cổng ICC"
                            aria-label="Bài viết ICC"
                          >
                            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ marginRight: 3 }}>
                              <path d="M4 22h16a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2H8a2 2 0 0 0-2 2v16a2 2 0 0 1-2 2Zm0 0a2 2 0 0 1-2-2v-9c0-1.1.9-2 2-2h2" />
                              <path d="M18 14h-8" />
                              <path d="M15 18h-5" />
                              <path d="M10 6h8v4h-8V6Z" />
                            </svg>
                            Bài viết
                          </a>
                        )}

                        {album.photo_link && (
                          <button
                            type="button"
                            className="library-btn-link"
                            onClick={() => {
                              navigator.clipboard.writeText(album.photo_link);
                              showToast('Đã sao chép link Google Photos!');
                            }}
                            title="Sao chép link Google Photos"
                            aria-label="Sao chép link"
                          >
                            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ marginRight: 3 }}>
                              <rect width="14" height="14" x="8" y="8" rx="2" ry="2" />
                              <path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2" />
                            </svg>
                            Copy
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* ─── Album Picker & Confirm Modal (Ghim / Điều chỉnh album chính xác) ─── */}
      {activePickerEvent && (
        <div className="picker-modal-overlay" onClick={() => setActivePickerEvent(null)}>
          <div className="picker-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="picker-modal-header">
              <h3>Chọn & Ghép nối Album ảnh cho Sự kiện</h3>
              <button
                type="button"
                className="library-modal-close-btn"
                onClick={() => setActivePickerEvent(null)}
              >
                ✕
              </button>
            </div>

            <div className="picker-modal-body">
              {/* Thông tin sự kiện */}
              <div className="picker-event-info">
                <div style={{ fontWeight: 700, color: '#0f172a', marginBottom: 4, fontSize: 13.5 }}>
                  {activePickerEvent.title}
                </div>
                <div style={{ color: '#475569', fontSize: 12 }}>
                  Ngày: <b>{activePickerEvent.date.split('-').reverse().join('/')}</b> ({activePickerEvent.weekday})
                  {activePickerEvent.start && ` • Giờ: ${activePickerEvent.start} - ${activePickerEvent.end || ''}`}
                  {activePickerEvent.location && ` • Địa điểm: ${activePickerEvent.location}`}
                </div>
                {manualPins[activePickerEvent.id] && (
                  <div style={{ marginTop: 8, padding: '6px 10px', background: '#faf5ff', border: '1px solid #d8b4fe', borderRadius: 6, display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 11.5 }}>
                    <span style={{ color: '#7e22ce', fontWeight: 600 }}>
                      Đang ghim link: {manualPins[activePickerEvent.id]}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleUnpinAlbum(activePickerEvent.id)}
                      style={{ border: 'none', background: 'none', color: '#dc2626', fontWeight: 600, cursor: 'pointer', fontSize: 11.5 }}
                    >
                      Khôi phục tự động
                    </button>
                  </div>
                )}
              </div>

              {/* Danh sách album đề xuất */}
              <div>
                <div style={{ fontWeight: 700, fontSize: 13, color: '#1e293b', marginBottom: 8 }}>
                  1. Các album ICC cùng ngày hoặc gần ngày:
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 260, overflowY: 'auto' }}>
                  {photoAlbums
                    .filter((a) => {
                      const evD = new Date(activePickerEvent.date).getTime();
                      const alD = new Date(a.date).getTime();
                      return Math.abs(evD - alD) <= 24 * 3600 * 1000 * 2;
                    })
                    .slice(0, 10)
                    .map((candidate) => {
                      const isCurrent = manualPins[activePickerEvent.id] === candidate.photo_link ||
                                        photoMatchMap.get(activePickerEvent.id)?.album?.photo_link === candidate.photo_link;

                      return (
                        <div
                          key={candidate.id}
                          className={`picker-candidate-card ${isCurrent ? 'active' : ''}`}
                        >
                          <div style={{ minWidth: 0, flex: 1 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 2 }}>
                              <span style={{ fontSize: 11, fontWeight: 700, color: '#0284c7' }}>
                                {candidate.display_date || candidate.date}
                              </span>
                              {candidate.category && (
                                <span style={{ fontSize: 10.5, color: '#64748b' }}>• {candidate.category}</span>
                              )}
                              {typeof candidate.photo_count === 'number' && candidate.photo_count > 0 && (
                                <span className="sched-album-count-pill" style={{ marginLeft: 'auto' }}>
                                  {candidate.photo_count} ảnh
                                </span>
                              )}
                            </div>
                            <div style={{ fontSize: 12.5, fontWeight: 600, color: '#0f172a', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                              {candidate.title}
                            </div>
                          </div>

                          <button
                            type="button"
                            className="photo-btn-primary"
                            style={{ height: 28, fontSize: 11.5, padding: '0 10px', flexShrink: 0 }}
                            onClick={() => handlePinAlbum(activePickerEvent.id, candidate.photo_link)}
                          >
                            {isCurrent ? 'Đang chọn' : 'Chọn album này'}
                          </button>
                        </div>
                      );
                    })}

                  {photoAlbums.filter((a) => {
                    const evD = new Date(activePickerEvent.date).getTime();
                    const alD = new Date(a.date).getTime();
                    return Math.abs(evD - alD) <= 24 * 3600 * 1000 * 2;
                  }).length === 0 && (
                    <div style={{ textAlign: 'center', padding: '16px', color: '#64748b', fontSize: 12, background: '#f8fafc', borderRadius: 6 }}>
                      Chưa có album nào của ICC trong khoảng ngày này. Bạn có thể dán đường link trực tiếp bên dưới.
                    </div>
                  )}
                </div>
              </div>

              {/* Dán link trực tiếp */}
              <div style={{ borderTop: '1px solid #f1f5f9', paddingTop: 12 }}>
                <div style={{ fontWeight: 700, fontSize: 13, color: '#1e293b', marginBottom: 6 }}>
                  2. Hoặc Dán link Google Photos công khai trực tiếp:
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <input
                    type="text"
                    className="library-search-input"
                    placeholder="https://photos.app.goo.gl/..."
                    value={pickerCustomUrl}
                    onChange={(e) => setPickerCustomUrl(e.target.value)}
                  />
                  <button
                    type="button"
                    className="photo-btn-primary"
                    style={{ flexShrink: 0 }}
                    onClick={() => handlePinAlbum(activePickerEvent.id, pickerCustomUrl)}
                    disabled={!pickerCustomUrl.trim()}
                  >
                    Lưu liên kết
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
