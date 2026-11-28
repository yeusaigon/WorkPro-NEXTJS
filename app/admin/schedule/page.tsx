'use client';

import './schedule.css';
import { onAuthStateChanged } from 'firebase/auth';
import { addDoc, collection, doc, getDocs, query, setDoc, where } from 'firebase/firestore';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { getFirebaseAuth, getFirebaseDb } from '@/lib/firebase';
import {
  parseScheduleCSV,
  DEFAULT_GID,
  SHEET_ID,
  type DutyItem,
  type ScheduleEvent,
  type ScheduleMeta,
} from '@/lib/schedule-parser';

export default function SchedulePage() {
  const [user, setUser] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [meta, setMeta] = useState<ScheduleMeta | null>(null);
  const [events, setEvents] = useState<ScheduleEvent[]>([]);
  const [duties, setDuties] = useState<DutyItem[]>([]);
  const [people, setPeople] = useState<string[]>([]);

  // Filters
  const [onlyMine, setOnlyMine] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [periodFilter, setPeriodFilter] = useState<'all' | 'morning' | 'afternoon'>('all');

  // Sync / Modal states
  const [syncModalOpen, setSyncModalOpen] = useState(false);
  const [bookmarkletModalOpen, setBookmarkletModalOpen] = useState(false);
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
    async (force = false) => {
      setLoading(true);
      try {
        let data: any = null;
        try {
          const res = await fetch(`/api/icc-schedule${force ? '?force=true' : ''}`);
          if (res.ok) {
            data = await res.json();
          }
        } catch {
          /* fallback to direct sheet fetch */
        }

        // Fallback trực tiếp tới Google Sheet nếu API nội bộ chưa sẵn sàng
        if (!data || !data.success) {
          const sheetCsvUrl = `https://docs.google.com/spreadsheets/d/${SHEET_ID}/gviz/tq?tqx=out:csv&gid=${DEFAULT_GID}`;
          const res = await fetch(sheetCsvUrl);
          if (!res.ok) throw new Error('Không thể tải dữ liệu từ Google Sheet.');
          const text = await res.text();
          data = { success: true, ...parseScheduleCSV(text, DEFAULT_GID) };
        }

        if (data.success) {
          setMeta(data.meta);
          setEvents(data.events || []);
          setDuties(data.duties || []);
          setPeople(data.people || []);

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
    [user, checkExistingTasks]
  );

  useEffect(() => {
    fetchSchedule();
  }, [fetchSchedule]);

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
        category: 'chup_hinh', // 📸 Nhóm việc chuẩn ICC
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

        await addDoc(tasksCol, {
          title: ev.title,
          category: 'chup_hinh',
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

  /* ── Gom nhóm sự kiện theo ngày (Thứ 2 ➔ Chủ nhật) ── */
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

  const bookmarkletCode = `javascript:(function(){try{const rows=document.querySelectorAll('table tr');const events=[];let curDay='',curDate='';rows.forEach(r=>{const tds=r.querySelectorAll('td');if(!tds.length)return;let time='',title='',loc='',assignee='';if(tds.length>=5){const dayText=tds[0].innerText.trim();const m=dayText.match(/(Th\\u1ee9\\s*[^\\(\\n]+|CN|Ch\\u1ee7\\s*nh\\u1eadt).*?(\\d{1,2}\\/\\d{1,2}\\/\\d{4})/i);if(m){curDay=m[1].trim();curDate=m[2].trim();}time=tds[1].innerText.trim();title=tds[2].innerText.trim();loc=tds[3].innerText.trim().replace('(null)','');assignee=tds[4].innerText.trim();}else if(tds.length===4){time=tds[0].innerText.trim();title=tds[1].innerText.trim();loc=tds[2].innerText.trim().replace('(null)','');assignee=tds[3].innerText.trim();}if(title&&title!=='N\\u1ed8I DUNG'){events.push({date:curDate,day:curDay,time,title,loc,assignee});}});if(!events.length){alert('Kh\\u00f4ng t\\u00ecm th\\u1ea5y d\\u00f2ng l\\u1ecbch c\\u00f4ng t\\u00e1c n\\u00e0o!');return;}const jsonStr=encodeURIComponent(JSON.stringify(events));window.open('http://localhost:3000/admin/schedule/?import_icc='+jsonStr,'_blank');}catch(e){alert('L\\u1ed7i b\\u00f3c t\\u00e1ch: '+e.message);}})();`;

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
        <div style={{ padding: '16px 20px', background: '#eff6ff', border: '1px solid #bfdbfe', borderRadius: 14, display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
          <div>
            <h4 style={{ margin: 0, color: '#1e3a8a', fontSize: 16, fontWeight: 700 }}>
              ⚡ Phát hiện {bookmarkletImportEvents.length} sự kiện từ Lịch ICC Online!
            </h4>
            <p style={{ margin: '4px 0 0', color: '#3b82f6', fontSize: 13 }}>
              Dữ liệu được trích xuất trực tiếp từ phiên làm việc trên trình duyệt của bạn.
            </p>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="sched-btn" onClick={() => setBookmarkletImportEvents(null)}>
              Bỏ qua
            </button>
            <button type="button" className="sched-btn sched-btn-primary" onClick={handleSaveBookmarkletEvents}>
              ✓ Nạp tất cả vào Báo cáo tháng
            </button>
          </div>
        </div>
      )}

      {/* ─── Header ─── */}
      <header className="sched-header">
        <div className="sched-title-box">
          <h1>
            <span>📸</span> Lịch nhiếp ảnh & tác nghiệp ICC
          </h1>
          <p>Tự động đồng bộ từ Lịch phân công ICC &bull; 1 chạm đưa vào báo cáo tháng</p>
        </div>

        <div className="sched-header-actions">
          <button
            type="button"
            className="sched-btn"
            onClick={() => setSyncModalOpen(true)}
            title="Đồng bộ trực tiếp từ website ICC Online"
          >
            🔄 Đồng bộ ICC Online
          </button>
          <button
            type="button"
            className="sched-btn"
            onClick={() => setBookmarkletModalOpen(true)}
            title="Sử dụng nút Bookmarklet trên thanh Dấu trang"
          >
            ⚡ Bookmarklet 1-Click
          </button>
          <button
            type="button"
            className="sched-btn"
            onClick={handleDownloadICS}
            title="Tải file .ics để nạp vào Google Calendar"
          >
            📅 Tải file .ics
          </button>
          <button
            type="button"
            className="sched-btn sched-btn-primary"
            onClick={() => fetchSchedule(true)}
            title="Lấy dữ liệu mới nhất từ Google Sheet"
          >
            ⚡ Làm mới lịch
          </button>
        </div>
      </header>

      {/* ─── Week Bar ─── */}
      <div className="sched-week-bar">
        <div className="sched-week-nav">
          <span className="sched-week-title">
            {meta?.week ? `Tuần ${meta.week}` : 'Lịch tuần hiện tại'}
          </span>
          {meta?.start && meta?.end && (
            <span className="sched-week-dates">
              ({meta.start.slice(8, 10)}/{meta.start.slice(5, 7)} - {meta.end.slice(8, 10)}/{meta.end.slice(5, 7)}/{meta.end.slice(0, 4)})
            </span>
          )}
        </div>

        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <span style={{ fontSize: 13, color: '#64748b' }}>
            Tổng: <b>{events.length}</b> sự kiện | Của bạn: <b>{events.filter((e) => e.isMyEvent).length}</b>
          </span>
        </div>
      </div>

      {/* ─── Filter Bar ─── */}
      <div className="sched-filter-bar">
        <button
          type="button"
          className={`sched-btn ${onlyMine ? 'sched-btn-active' : ''}`}
          onClick={() => setOnlyMine(!onlyMine)}
          title="Bật/tắt chỉ xem những sự kiện anh Trí được phân công"
        >
          {onlyMine ? '⭐ Đang xem: Lịch của tôi (A Trí)' : 'Tất cả nhân sự'}
        </button>

        <input
          type="search"
          className="sched-filter-search"
          placeholder="Tìm theo sự kiện, địa điểm (E2, NC3...), nhân sự..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
        />

        <select
          className="sched-filter-select"
          value={periodFilter}
          onChange={(e: any) => setPeriodFilter(e.target.value)}
        >
          <option value="all">Tất cả các buổi</option>
          <option value="morning">Buổi sáng</option>
          <option value="afternoon">Buổi chiều</option>
        </select>
      </div>

      {/* ─── Days Timeline / Grid ─── */}
      {loading ? (
        <div style={{ textAlign: 'center', padding: '40px 0', color: '#64748b', fontSize: 14 }}>
          Đang tải dữ liệu lịch công tác từ Google Sheet ICC...
        </div>
      ) : groupedByDay.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '40px 0', background: '#fff', borderRadius: 14, border: '1px solid #e2e8f0' }}>
          <p style={{ margin: 0, color: '#64748b', fontSize: 14 }}>
            Không tìm thấy sự kiện nào phù hợp với bộ lọc hiện tại.
          </p>
          {onlyMine && (
            <button
              type="button"
              className="sched-btn sched-btn-primary"
              style={{ marginTop: 12 }}
              onClick={() => setOnlyMine(false)}
            >
              Xem tất cả sự kiện trong tuần
            </button>
          )}
        </div>
      ) : (
        <div className="sched-days-wrap">
          {groupedByDay.map((group) => (
            <article key={group.date} className="sched-day-section">
              <div className="sched-day-header">
                <div className="sched-day-title-wrap">
                  <span className="sched-day-name">{group.weekday}</span>
                  <span className="sched-day-date">({group.date.split('-').reverse().join('/')})</span>
                  {group.isToday && <span className="sched-today-badge">Hôm nay</span>}
                </div>
                <span style={{ fontSize: 12, color: '#64748b', fontWeight: 600 }}>
                  {group.events.length} sự kiện
                </span>
              </div>

              {/* Ca trực cơ quan nếu có */}
              {group.duties.length > 0 && (
                <div className="sched-duty-box">
                  <span>🏢</span>
                  <span>
                    <b>Trực cơ quan:</b>{' '}
                    {group.duties
                      .map((d) => `${d.period}: ${[...d.assigned, ...d.registered].join(', ')}`)
                      .join(' | ')}
                  </span>
                </div>
              )}

              {/* Danh sách sự kiện */}
              <div className="sched-events-list">
                {group.events.length === 0 ? (
                  <div className="sched-empty-day">Không có ca chụp nào trong ngày này.</div>
                ) : (
                  group.events.map((ev) => {
                    const isAdded = addedEventIds.has(ev.id);
                    const isAdding = addingId === ev.id;

                    return (
                      <div key={ev.id} className={`sched-card ${ev.isMyEvent ? 'sched-card-mine' : ''}`}>
                        <div className="sched-card-top">
                          <div className="sched-pill-group">
                            <span className="sched-pill sched-pill-time">
                              ⏰ {ev.start ? `${ev.start}${ev.end ? ` - ${ev.end}` : ''}` : 'Cả ngày'}
                            </span>
                            {ev.location && (
                              <span className="sched-pill sched-pill-loc">📍 {ev.location}</span>
                            )}
                            {ev.isMyEvent && (
                              <span className="sched-pill" style={{ background: '#0284c7', color: '#fff' }}>
                                ⭐ Lịch của bạn
                              </span>
                            )}
                          </div>
                        </div>

                        <h3 className="sched-card-title">{ev.title}</h3>

                        {ev.notes && <p className="sched-card-notes">Ghi chú: {ev.notes}</p>}

                        <div className="sched-card-bottom">
                          <div className="sched-people-chips">
                            <span style={{ fontSize: 12, color: '#64748b', fontWeight: 600 }}>Tác nghiệp:</span>
                            {ev.assigned.map((p, idx) => (
                              <span
                                key={idx}
                                className={`sched-chip-person ${p.toLowerCase().includes('trí') || p.toLowerCase().includes('tri') ? 'sched-chip-me' : ''}`}
                              >
                                📸 {p}
                              </span>
                            ))}
                            {ev.registered.map((p, idx) => (
                              <span key={`reg-${idx}`} className="sched-chip-person" style={{ background: '#f1f5f9' }}>
                                🎓 {p}
                              </span>
                            ))}
                          </div>

                          <button
                            type="button"
                            className={`sched-btn-add ${isAdded ? 'sched-btn-added' : ''}`}
                            disabled={isAdded || isAdding}
                            onClick={() => handleAddToTasks(ev)}
                            title="1-Click đưa sự kiện này vào Công việc và Báo cáo tháng chuẩn ICC"
                          >
                            {isAdding ? 'Đang nạp...' : isAdded ? '✓ Đã đưa vào Báo cáo' : '+ Nhận việc & Báo cáo'}
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </article>
          ))}
        </div>
      )}

      {/* ═══ MODAL ĐỒNG BỘ TỪ ICC ONLINE (GIẢI PHÁP 1) ═══ */}
      {syncModalOpen && (
        <div className="dialog-backdrop" onClick={(e) => e.target === e.currentTarget && setSyncModalOpen(false)}>
          <div className="dialog-card" style={{ maxWidth: 540 }}>
            <div className="dialog-head">
              <h3 className="dialog-title">🔄 Đồng bộ từ ICC Online (icc.iuh.edu.vn)</h3>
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
                    ✓ Nạp danh sách này vào Báo cáo tháng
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
              <h3 className="dialog-title">⚡ Tiện ích Bookmarklet 1-Click</h3>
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
                  👉 Kéo nút màu xanh này thả lên <b>Thanh Dấu trang (Bookmarks bar)</b> của Chrome:
                </p>
                <a
                  href={bookmarkletCode}
                  className="btn btn-primary"
                  onClick={(e) => e.preventDefault()}
                  style={{ display: 'inline-flex', padding: '10px 20px', fontSize: 14, fontWeight: 700, cursor: 'grab', boxShadow: '0 4px 12px rgba(2, 132, 199, 0.3)' }}
                >
                  ⚡ Đẩy sang WorkPro
                </a>
              </div>

              <div style={{ background: '#f8fafc', padding: '12px 16px', borderRadius: 10, border: '1px solid #e2e8f0', fontSize: 13 }}>
                <b>Cách dùng:</b>
                <ol style={{ margin: '6px 0 0', paddingLeft: 20 }}>
                  <li>Mở trang <code>https://icc.iuh.edu.vn/online/modules/lichcongtac/</code> trên trình duyệt.</li>
                  <li>Click vào nút bookmark <b>`⚡ Đẩy sang WorkPro`</b> trên thanh dấu trang.</li>
                  <li>Toàn bộ lịch trên màn hình sẽ tự động chuyển thẳng sang WorkPro để làm báo cáo!</li>
                </ol>
              </div>

              <button
                type="button"
                className="btn btn-secondary"
                style={{ justifyContent: 'center' }}
                onClick={() => {
                  navigator.clipboard.writeText(bookmarkletCode);
                  showToast('Đã sao chép mã Bookmarklet vào bộ nhớ tạm!');
                }}
              >
                📋 Sao chép mã JavaScript thủ công
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
