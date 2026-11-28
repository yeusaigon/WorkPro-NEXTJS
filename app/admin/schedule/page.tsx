'use client';

import './schedule.css';
import { onAuthStateChanged } from 'firebase/auth';
import { addDoc, collection, doc, getDocs, query, setDoc, where } from 'firebase/firestore';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { getFirebaseAuth, getFirebaseDb } from '@/lib/firebase';
import { detectICCCategory, getICCCategoryShortLabel } from '@/lib/icc';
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

const SAMPLE_ICC_EVENTS = [
  {
    date: '23/11/2026',
    day: 'Thứ Hai',
    time: '09:00',
    title: 'Chụp hình khoảnh khắc (vinh danh, cảm xúc, dấu ấn) tại Lễ Bế giảng và Trao bằng Tốt nghiệp IUH năm 2026 Khoa Luật và Khoa học Chính trị',
    loc: 'Sân trường',
    assignee: 'Phan Minh Trí',
  },
  {
    date: '23/11/2026',
    day: 'Thứ Hai',
    time: '14:00',
    title: 'Chụp hình khoảnh khắc (vinh danh, cảm xúc, dấu ấn) tại Lễ Bế giảng và Trao bằng Tốt nghiệp IUH năm 2026 Khoa Công nghệ Hoá học',
    loc: 'Sân trường',
    assignee: 'Phan Minh Trí',
  },
  {
    date: '24/11/2026',
    day: 'Thứ Ba',
    time: 'Cả ngày',
    title: 'Nghỉ lễ ngày Văn hóa Việt Nam 24/11',
    loc: '',
    assignee: 'Phan Minh Trí',
  },
  {
    date: '24/11/2026',
    day: 'Thứ Ba',
    time: '08:00',
    title: 'Thực hiện cập nhật mua sắm thiết bị, tài sản năm 2027 cá nhân',
    loc: 'Văn phòng',
    assignee: 'Phan Minh Trí',
  },
  {
    date: '24/11/2026',
    day: 'Thứ Ba',
    time: '09:00',
    title: 'Chụp hình khoảnh khắc (vinh danh, cảm xúc, dấu ấn) tại Lễ Bế giảng và Trao bằng Tốt nghiệp IUH năm 2026',
    loc: 'Sân trường',
    assignee: 'Phan Minh Trí',
  },
];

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

  // Sync / Modal states
  const [syncModalOpen, setSyncModalOpen] = useState(false);
  const [bookmarkletModalOpen, setBookmarkletModalOpen] = useState(false);
  const [pasteModalOpen, setPasteModalOpen] = useState(false);
  const [pasteInputText, setPasteInputText] = useState('');
  const [portalUsername, setPortalUsername] = useState(() => {
    if (typeof window !== 'undefined') return localStorage.getItem('icc_portal_user') || '';
    return '';
  });
  const [portalPassword, setPortalPassword] = useState('');
  const [isSyncingPortal, setIsSyncingPortal] = useState(false);
  const [portalSyncError, setPortalSyncError] = useState<string | null>(null);
  const [portalEvents, setPortalEvents] = useState<any[]>([]);

  // Task integration tracking (IDs of added events)
  const [addedEventIds, setAddedEventIds] = useState<Set<string>>(new Set());
  const [addingId, setAddingId] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // URL import from Bookmarklet
  const [bookmarkletImportEvents, setBookmarkletImportEvents] = useState<any[] | null>(null);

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

  /* ── Fetch Schedule from API ── */
  const fetchSchedule = useCallback(
    async (targetGid = selectedGid, force = false) => {
      setLoading(true);
      try {
        let data: any = null;
        try {
          const res = await fetch(`/api/icc-schedule/?gid=${targetGid}${force ? '&force=true' : ''}`);
          if (res.ok) {
            data = await res.json();
          }
        } catch {
          /* fallback to direct sheet fetch */
        }

        // Fallback trực tiếp tới Google Sheet nếu API nội bộ chưa sẵn sàng
        if (!data || !data.success) {
          const sheetCsvUrl = `https://docs.google.com/spreadsheets/d/${SHEET_ID}/gviz/tq?tqx=out:csv&gid=${targetGid}`;
          const res = await fetch(sheetCsvUrl);
          if (!res.ok) throw new Error('Không thể tải dữ liệu từ Google Sheet.');
          const text = await res.text();
          data = { success: true, ...parseScheduleCSV(text, targetGid) };
        }

        if (data.success) {
          setMeta(data.meta);
          setEvents(data.events || []);
          setDuties(data.duties || []);
          setPeople(data.people || []);
          if (data.availableWeeks) {
            setAvailableWeeks(data.availableWeeks);
          }

          if (user) {
            checkExistingTasks(user.uid, data.events || []);
          }
        } else {
          showToast(`Lỗi: ${data.error}`);
        }
      } catch (err: any) {
        showToast('Không thể tải lịch công tác.');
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

  /* ── Check if URL has Bookmarklet import payload ── */
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const rawImport = params.get('import_icc');
      if (rawImport) {
        try {
          const parsed = JSON.parse(decodeURIComponent(rawImport));
          if (Array.isArray(parsed) && parsed.length > 0) {
            setBookmarkletImportEvents(parsed);
          }
          // Clean URL
          window.history.replaceState(null, '', window.location.pathname);
        } catch (e) {
          console.error('Lỗi đọc dữ liệu Bookmarklet:', e);
        }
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

  /* ── Xử lý nạp sự kiện từ Bookmarklet ── */
  const handleSaveBookmarkletEvents = async () => {
    if (!user || !bookmarkletImportEvents) return;
    try {
      const tasksCol = collection(db, 'users', user.uid, 'tasks');
      for (const ev of bookmarkletImportEvents) {
        // Chuyển ngày DD/MM/YYYY sang YYYY-MM-DD
        let formattedDate = new Date().toISOString().slice(0, 10);
        if (ev.date && ev.date.includes('/')) {
          const [d, m, y] = ev.date.split('/');
          formattedDate = `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
        }

        const autoCategory = detectICCCategory(ev.title);

        await addDoc(tasksCol, {
          title: ev.title,
          category: autoCategory,
          priority: 'Quan trọng',
          endDate: formattedDate,
          location: ev.loc || '',
          collaborator: ev.assignee || '',
          description: `Đồng bộ từ Lịch công tác cá nhân ICC Online (${ev.time || 'Cả ngày'})`,
          status: 'doing',
          isRecurring: false,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        });
      }

      showToast(`Đã nạp thành công ${bookmarkletImportEvents.length} sự kiện vào Báo cáo tháng!`);
      setBookmarkletImportEvents(null);
      fetchSchedule();
    } catch (err: any) {
      showToast('Lỗi khi lưu danh sách sự kiện.');
    }
  };

  /* ── Đồng bộ ngầm qua API Portal ── */
  const handleSyncPortal = async () => {
    if (!portalUsername.trim() || !portalPassword) {
      setPortalSyncError('Vui lòng nhập đầy đủ mã nhân sự và mật khẩu.');
      return;
    }

    setIsSyncingPortal(true);
    setPortalSyncError(null);

    try {
      localStorage.setItem('icc_portal_user', portalUsername.trim());
      const res = await fetch('/api/sync-icc-portal', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: portalUsername.trim(),
          password: portalPassword,
        }),
      });

      const data = await res.json();
      if (data.success) {
        setPortalEvents(data.events || []);
        showToast(`Tìm thấy ${data.count} sự kiện trên ICC Online!`);
      } else {
        setPortalSyncError(data.error || 'Đăng nhập không thành công.');
      }
    } catch (err: any) {
      setPortalSyncError('Lỗi kết nối máy chủ ICC. Vui lòng thử lại.');
    } finally {
      setIsSyncingPortal(false);
    }
  };

  /* ── Phân tích dữ liệu lịch từ Clipboard / Text dán vào ── */
  const parseClipboardSchedule = (rawText: string) => {
    const text = rawText.trim();
    if (!text) return [];

    // 1. Thử parse nếu là JSON
    if (text.startsWith('[') && text.endsWith(']')) {
      try {
        const parsed = JSON.parse(text);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      } catch (e) {}
    }

    // 2. Parse text bảng sao chép trực tiếp từ web ICC
    const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
    const result: any[] = [];
    let curDate = '';
    let curDay = '';

    for (const line of lines) {
      if (
        line.toUpperCase().includes('THỜI GIAN') &&
        line.toUpperCase().includes('NỘI DUNG')
      ) {
        continue;
      }

      const dateMatch = line.match(/(\d{1,2}\/\d{1,2}\/\d{4})/);
      if (dateMatch) {
        curDate = dateMatch[1];
        const dayMatch = line.match(/(Thứ\s*[^\(\n\+]+|CN|Chủ\s*nhật)/i);
        if (dayMatch) curDay = dayMatch[1].trim();
      }

      const timeMatch = line.match(/(\b\d{1,2}:\d{2}\b|Cả ngày)/i);
      const timeStr = timeMatch ? timeMatch[1] : '';

      const parts = line.split(/\t+|\s{3,}/).map((p) => p.trim()).filter(Boolean);
      let title = '';
      let loc = '';

      for (const p of parts) {
        if (p === curDate || p === curDay || p === timeStr || p === `(${curDate})`) continue;
        if (['(null)', 'Sân trường', 'Văn phòng', 'Hội trường A', 'Hội trường E'].includes(p)) {
          loc = p === '(null)' ? '' : p;
        } else if (p.length > title.length && !p.match(/^\d{1,2}:\d{2}$/)) {
          title = p;
        }
      }

      if (title && title.length > 3 && title.toUpperCase() !== 'NỘI DUNG') {
        result.push({
          date: curDate,
          day: curDay,
          time: timeStr || 'Cả ngày',
          title,
          loc,
          assignee: 'Phan Minh Trí',
        });
      }
    }

    return result;
  };

  const handleReadClipboard = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) {
        setPasteInputText(text);
        const parsed = parseClipboardSchedule(text);
        if (parsed.length > 0) {
          setBookmarkletImportEvents(parsed);
          setPasteModalOpen(false);
          showToast(`Đã nhận diện thành công ${parsed.length} sự kiện từ bộ nhớ tạm!`);
        } else {
          showToast('Chưa tìm thấy dòng sự kiện nào trong bộ nhớ tạm.');
        }
      }
    } catch (err) {
      showToast('Vui lòng dán trực tiếp nội dung vào ô bên dưới.');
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

  const bookmarkletCode = `javascript:(function(){try{var allTables=[document];document.querySelectorAll('iframe').forEach(function(f){try{if(f.contentDocument)allTables.push(f.contentDocument);}catch(e){}});var events=[];var curDay='',curDate='';allTables.forEach(function(d){d.querySelectorAll('table tr').forEach(function(r){var tds=Array.from(r.querySelectorAll('td'));if(!tds.length)return;var time='',title='',loc='',assignee='';var firstText=tds[0].innerText.trim();var dateMatch=firstText.match(/(\\d{1,2}\\/\\d{1,2}\\/\\d{4})/);if(dateMatch){curDate=dateMatch[1];var dm=firstText.match(/(Th\\u1ee9\\s*[^\\(\\n\\+]+|CN|Ch\\u1ee7\\s*nh\\u1eadt)/i);if(dm)curDay=dm[1].trim();time=(tds[1]?tds[1].innerText:'').trim();title=(tds[2]?tds[2].innerText:'').trim();loc=(tds[3]?tds[3].innerText:'').trim().replace(/\\(null\\)/gi,'').trim();assignee=(tds[4]?tds[4].innerText:'').trim();}else{time=firstText;title=(tds[1]?tds[1].innerText:'').trim();loc=(tds[2]?tds[2].innerText:'').trim().replace(/\\(null\\)/gi,'').trim();assignee=(tds[3]?tds[3].innerText:'').trim();}if(!title||title.toUpperCase()==='N\\u1ed8I DUNG'||title==='---'||title.length<3)return;events.push({date:curDate,day:curDay,time:time||'C\\u1ea3 ng\\u00e0y',title:title,loc:loc,assignee:assignee||'Phan Minh Tr\\u00ed'});});});if(!events.length){alert('Kh\\u00f4ng t\\u00ecm th\\u1ea5y b\\u1ea3ng l\\u1ecbch c\\u00f4ng t\\u00e1c n\\u00e0o tr\\u00ean trang n\\u00e0y!');return;}var jsonStr=JSON.stringify(events);try{navigator.clipboard.writeText(jsonStr);}catch(e){}var old=document.getElementById('wp-hud');if(old)old.remove();var box=document.createElement('div');box.id='wp-hud';box.style.cssText='position:fixed;bottom:20px;right:20px;z-index:9999999;width:360px;background:#fff;border:2px solid #0284c7;border-radius:14px;box-shadow:0 10px 30px rgba(0,0,0,0.25);font-family:sans-serif;padding:16px;color:#0f172a;';box.innerHTML='<div style=\"display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;\"><b style=\"color:#0369a1;font-size:15px;\">WorkPro: \u0110\u00e3 b\u00f3c t\u00e1ch '+events.length+' l\u1ecbch!</b><button id=\"wp-x\" style=\"border:none;background:#f1f5f9;border-radius:50%;width:22px;height:22px;cursor:pointer;\">\u2715</button></div><p style=\"font-size:12px;color:#475569;margin:0 0 10px;\">\u0110\u00e3 t\u1ef1 \u0111\u1ed9ng sao ch\u00e9p v\u00e0o b\u1ed9 nh\u1edb t\u1ea1m. B\u1ea1n h\u00e3y b\u1ea5m n\u00fat b\u00ean d\u01b0\u1edbi \u0111\u1ec3 n\u1ea1p:</p><div style=\"display:flex;gap:6px;\"><button id=\"wp-go\" style=\"flex:1;padding:8px;background:#0284c7;color:#fff;border:none;border-radius:6px;font-weight:700;font-size:12px;cursor:pointer;\">M\u1edf WorkPro \u0111\u1ec3 n\u1ea1p</button><button id=\"wp-cp\" style=\"flex:1;padding:8px;background:#f8fafc;color:#0369a1;border:1px solid #bae6fd;border-radius:6px;font-weight:600;font-size:12px;cursor:pointer;\">Sao ch\u00e9p JSON</button></div>';document.body.appendChild(box);document.getElementById('wp-x').onclick=function(){box.remove();};document.getElementById('wp-cp').onclick=function(){navigator.clipboard.writeText(jsonStr);alert('\u0110\u00e3 sao ch\u00e9p JSON! V\u00e0o WorkPro b\u1ea5m D\u00e1n d\u1eef li\u1ec7u.');};document.getElementById('wp-go').onclick=function(){window.open('http://localhost:3000/admin/schedule/?import_icc='+encodeURIComponent(jsonStr),'_blank');};try{window.open('http://localhost:3000/admin/schedule/?import_icc='+encodeURIComponent(jsonStr),'_blank');}catch(e){}}catch(e){alert('L\\u1ed7i b\\u00f3c t\\u00e1ch: '+e.message);}})();`;

  return (
    <section className="sched-container">
      {/* Toast Notification */}
      {toastMessage && (
        <div style={{ position: 'fixed', top: 20, right: 20, zIndex: 9999, background: '#0284c7', color: '#fff', padding: '10px 18px', borderRadius: 10, fontWeight: 700, boxShadow: '0 4px 14px rgba(2, 132, 199, 0.4)' }}>
          {toastMessage}
        </div>
      )}

      {/* Banner Import từ Bookmarklet */}
      {bookmarkletImportEvents && (
        <div style={{ padding: '16px 20px', background: '#eff6ff', border: '1px solid #bfdbfe', borderRadius: 14, display: 'flex', flexDirection: 'column', gap: 14, marginBottom: 20 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
            <div>
              <h4 style={{ margin: 0, color: '#1e3a8a', fontSize: 16, fontWeight: 700 }}>
                Phát hiện {bookmarkletImportEvents.length} sự kiện từ Lịch ICC Online!
              </h4>
              <p style={{ margin: '4px 0 0', color: '#3b82f6', fontSize: 13 }}>
                Đã tự động nhận diện và phân loại nhóm việc ICC chuẩn cho từng mục.
              </p>
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" className="sched-btn" onClick={() => setBookmarkletImportEvents(null)}>
                Bỏ qua
              </button>
              <button type="button" className="sched-btn sched-btn-primary" onClick={handleSaveBookmarkletEvents}>
                Nạp tất cả {bookmarkletImportEvents.length} mục vào Báo cáo tháng
              </button>
            </div>
          </div>

          {/* Danh sách xem trước chi tiết */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 240, overflowY: 'auto' }}>
            {bookmarkletImportEvents.map((ev, idx) => {
              const catKey = detectICCCategory(ev.title);
              const catLabel = getICCCategoryShortLabel(catKey);
              return (
                <div
                  key={idx}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 12,
                    padding: '8px 14px',
                    background: '#ffffff',
                    borderRadius: 10,
                    border: '1px solid #dbeafe',
                    fontSize: 13,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, flex: 1, minWidth: 0 }}>
                    <span style={{ fontWeight: 700, color: '#1d4ed8', whiteSpace: 'nowrap' }}>
                      {ev.day ? `${ev.day} ` : ''}({ev.date})
                    </span>
                    <span style={{ padding: '2px 8px', borderRadius: 6, background: '#f1f5f9', fontWeight: 600, fontSize: 12, whiteSpace: 'nowrap' }}>
                      {ev.time}
                    </span>
                    <span style={{ color: '#1e293b', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', flex: 1 }}>
                      {ev.title}
                    </span>
                    {ev.loc && (
                      <span style={{ color: '#64748b', fontSize: 12, whiteSpace: 'nowrap' }}>
                        [{ev.loc}]
                      </span>
                    )}
                  </div>
                  <span
                    style={{
                      padding: '3px 10px',
                      borderRadius: 12,
                      background: '#e0f2fe',
                      color: '#0369a1',
                      fontWeight: 600,
                      fontSize: 11,
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {catLabel}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ─── 1. Header ─── */}
      <header className="sched-header">
        <div className="sched-header-title">
          <h1>Lịch tác nghiệp &amp; Nhiếp ảnh</h1>
          <span className="sched-badge-unit">ICC - IUH</span>
        </div>

        <div className="sched-header-tools">
          <button
            type="button"
            className="sched-tool-btn"
            onClick={() => setSyncModalOpen(true)}
            title="Đồng bộ trực tiếp từ website ICC Online"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
              <path d="M3 3v5h5" />
              <path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16" />
              <path d="M16 16h5v5" />
            </svg>
            Đồng bộ ICC Online
          </button>
          <button
            type="button"
            className="sched-tool-btn"
            onClick={() => setBookmarkletModalOpen(true)}
            title="Sử dụng tiện ích Bookmarklet trên trình duyệt"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z" />
            </svg>
            Bookmarklet
          </button>
          <button
            type="button"
            className="sched-tool-btn"
            onClick={() => setPasteModalOpen(true)}
            title="Dán dữ liệu từ ICC (Clipboard hoặc Text)"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" />
              <rect x="8" y="2" width="8" height="4" rx="1" ry="1" />
            </svg>
            Dán dữ liệu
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

      {/* ═══ MODAL ĐỒNG BỘ TỪ ICC ONLINE (GIẢI PHÁP 1) ═══ */}
      {syncModalOpen && (
        <div className="dialog-backdrop" onClick={(e) => e.target === e.currentTarget && setSyncModalOpen(false)}>
          <div className="dialog-card" style={{ maxWidth: 540 }}>
            <div className="dialog-head">
              <h3 className="dialog-title">Đồng bộ từ ICC Online (icc.iuh.edu.vn)</h3>
              <button type="button" className="btn btn-secondary" onClick={() => setSyncModalOpen(false)}>
                Đóng
              </button>
            </div>

            <p style={{ margin: '0 0 16px', fontSize: 13, color: '#64748b' }}>
              Nhập tài khoản cổng thông tin nội bộ của bạn để trích xuất lịch trực tiếp từ hệ thống trường.
            </p>

            {portalSyncError && (
              <div style={{ padding: '8px 12px', background: '#fee2e2', color: '#b91c1c', borderRadius: 8, fontSize: 13, fontWeight: 600, marginBottom: 12 }}>
                {portalSyncError}
              </div>
            )}

            <div className="dialog-grid">
              <input
                className="input"
                placeholder="Mã số nhân sự (username)"
                value={portalUsername}
                onChange={(e) => setPortalUsername(e.target.value)}
              />
              <input
                className="input"
                type="password"
                placeholder="Mật khẩu"
                value={portalPassword}
                onChange={(e) => setPortalPassword(e.target.value)}
              />

              <button
                type="button"
                className="btn btn-primary"
                disabled={isSyncingPortal}
                onClick={handleSyncPortal}
                style={{ width: '100%', justifyContent: 'center' }}
              >
                {isSyncingPortal ? 'Đang kết nối ICC Online...' : 'Đăng nhập & Trích xuất lịch'}
              </button>

              {portalEvents.length > 0 && (
                <div style={{ marginTop: 14, padding: 12, background: '#f8fafc', borderRadius: 10, border: '1px solid #e2e8f0' }}>
                  <div style={{ fontWeight: 700, fontSize: 14, color: '#0f172a', marginBottom: 8 }}>
                    Tìm thấy {portalEvents.length} sự kiện:
                  </div>
                  <div style={{ maxHeight: 200, overflow: 'auto', display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {portalEvents.map((ev, i) => (
                      <div key={i} style={{ fontSize: 12, padding: '4px 8px', background: '#fff', borderRadius: 6, border: '1px solid #e2e8f0' }}>
                        <b>{ev.time} {ev.weekday} ({ev.date}):</b> {ev.title} {ev.location ? `[${ev.location}]` : ''}
                      </div>
                    ))}
                  </div>
                  <button
                    type="button"
                    className="btn btn-primary"
                    style={{ width: '100%', marginTop: 12, justifyContent: 'center' }}
                    onClick={async () => {
                      setBookmarkletImportEvents(portalEvents);
                      setSyncModalOpen(false);
                    }}
                  >
                    Nạp danh sách này vào Báo cáo tháng
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ═══ MODAL BOOKMARKLET 1-CLICK (GIẢI PHÁP 2) ═══ */}
      {bookmarkletModalOpen && (
        <div className="dialog-backdrop" onClick={(e) => e.target === e.currentTarget && setBookmarkletModalOpen(false)}>
          <div className="dialog-card" style={{ maxWidth: 580 }}>
            <div className="dialog-head">
              <h3 className="dialog-title">Tiện ích Bookmarklet 1-Click</h3>
              <button type="button" className="btn btn-secondary" onClick={() => setBookmarkletModalOpen(false)}>
                Đóng
              </button>
            </div>

            <div style={{ fontSize: 14, color: '#334155', lineHeight: 1.6, display: 'flex', flexDirection: 'column', gap: 12 }}>
              <p style={{ margin: 0 }}>
                <b>Không cần nhập mật khẩu:</b> Giải pháp này cho phép bạn xuất dữ liệu ngay lập tức khi đang xem trang lịch trên trình duyệt!
              </p>

              <div style={{ padding: '16px', background: '#eff6ff', borderRadius: 12, border: '2px dashed #93c5fd', textAlign: 'center' }}>
                <p style={{ margin: '0 0 10px', fontSize: 13, color: '#1e40af', fontWeight: 600 }}>
                  Kéo nút màu xanh này thả lên <b>Thanh Dấu trang (Bookmarks bar)</b> của Chrome:
                </p>
                <a
                  href={bookmarkletCode}
                  className="btn btn-primary"
                  onClick={(e) => e.preventDefault()}
                  style={{ display: 'inline-flex', padding: '10px 20px', fontSize: 14, fontWeight: 700, cursor: 'grab', boxShadow: '0 4px 12px rgba(2, 132, 199, 0.3)' }}
                >
                  Đẩy sang WorkPro
                </a>
              </div>

              <div style={{ background: '#f8fafc', padding: '12px 16px', borderRadius: 10, border: '1px solid #e2e8f0', fontSize: 13 }}>
                <b>Cách dùng:</b>
                <ol style={{ margin: '6px 0 0', paddingLeft: 20 }}>
                  <li>Mở trang <code>https://icc.iuh.edu.vn/online/modules/lichcongtac/</code> trên trình duyệt.</li>
                  <li>Click vào nút bookmark <b>`Đẩy sang WorkPro`</b> trên thanh dấu trang.</li>
                  <li>Toàn bộ lịch trên màn hình sẽ tự động chuyển thẳng sang WorkPro để làm báo cáo!</li>
                </ol>
              </div>

              <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  style={{ flex: 1, justifyContent: 'center' }}
                  onClick={() => {
                    navigator.clipboard.writeText(bookmarkletCode);
                    showToast('Đã sao chép mã Bookmarklet vào bộ nhớ tạm!');
                  }}
                >
                  Sao chép mã JavaScript
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  style={{ flex: 1, justifyContent: 'center', borderColor: '#bfdbfe', background: '#eff6ff', color: '#1e40af' }}
                  onClick={() => {
                    setBookmarkletImportEvents(SAMPLE_ICC_EVENTS);
                    setBookmarkletModalOpen(false);
                    showToast('Đã nạp 5 lịch mẫu (Tuần 48) để bạn kiểm tra!');
                  }}
                >
                  Thử nạp 5 lịch mẫu (Tuần 48)
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ═══ MODAL DÁN DỮ LIỆU LỊCH NHANH (GIẢI PHÁP 3) ═══ */}
      {pasteModalOpen && (
        <div className="dialog-backdrop" onClick={(e) => e.target === e.currentTarget && setPasteModalOpen(false)}>
          <div className="dialog-card" style={{ maxWidth: 620 }}>
            <div className="dialog-head">
              <h3 className="dialog-title">Dán dữ liệu lịch từ ICC (Nhập nhanh)</h3>
              <button type="button" className="btn btn-secondary" onClick={() => setPasteModalOpen(false)}>
                Đóng
              </button>
            </div>

            <div style={{ fontSize: 14, color: '#334155', lineHeight: 1.6, display: 'flex', flexDirection: 'column', gap: 12 }}>
              <p style={{ margin: 0 }}>
                Bạn chỉ cần bôi đen bảng lịch trên trang ICC rồi bấm <b>Ctrl+C (hoặc Cmd+C)</b>, sau đó bấm nút bên dưới hoặc dán vào ô nhập:
              </p>

              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={handleReadClipboard}
                  style={{ flex: 1, justifyContent: 'center' }}
                >
                  Dán nhanh từ Bộ nhớ tạm (Clipboard)
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => {
                    setBookmarkletImportEvents(SAMPLE_ICC_EVENTS);
                    setPasteModalOpen(false);
                    showToast('Đã nạp 5 lịch mẫu (Tuần 48) từ ảnh chụp ICC!');
                  }}
                  style={{ borderColor: '#bfdbfe', background: '#eff6ff', color: '#1e40af' }}
                >
                  Dán 5 lịch mẫu (Tuần 48)
                </button>
              </div>

              <textarea
                className="input"
                rows={6}
                placeholder="Hoặc dán trực tiếp (Ctrl+V) nội dung bảng hoặc chuỗi JSON từ ICC vào đây..."
                value={pasteInputText}
                onChange={(e) => setPasteInputText(e.target.value)}
                style={{ width: '100%', fontFamily: 'monospace', fontSize: 12, padding: 10 }}
              />

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setPasteModalOpen(false)}
                >
                  Hủy
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={!pasteInputText.trim()}
                  onClick={() => {
                    const parsed = parseClipboardSchedule(pasteInputText);
                    if (parsed.length > 0) {
                      setBookmarkletImportEvents(parsed);
                      setPasteModalOpen(false);
                      showToast(`Đã nhận diện thành công ${parsed.length} sự kiện!`);
                    } else {
                      showToast('Không tìm thấy sự kiện nào trong nội dung đã dán.');
                    }
                  }}
                >
                  Nhận diện &amp; Nạp vào Báo cáo
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
