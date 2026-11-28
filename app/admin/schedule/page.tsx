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

export default function SchedulePage() {
  const [user, setUser] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [meta, setMeta] = useState<ScheduleMeta | null>(null);
  const [events, setEvents] = useState<ScheduleEvent[]>([]);
  const [duties, setDuties] = useState<DutyItem[]>([]);
  const [people, setPeople] = useState<string[]>([]);

  // Active Team (Roadmap for ICC Teams)
  const [activeTeam, setActiveTeam] = useState<'photo' | 'news' | 'video' | 'ctv'>('photo');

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

  /* ── Check URL parameters (team & import) ── */
  useEffect(() => {
    const handleSyncTeam = () => {
      if (typeof window !== 'undefined') {
        const params = new URLSearchParams(window.location.search);
        const teamParam = params.get('team');
        if (teamParam && ['photo', 'news', 'video', 'ctv'].includes(teamParam)) {
          setActiveTeam(teamParam as any);
        } else {
          setActiveTeam('photo');
        }
        const rawImport = params.get('import_icc');
        if (rawImport) {
          window.location.href = `/admin/?import_icc=${encodeURIComponent(rawImport)}`;
          return;
        }
      }
    };

    handleSyncTeam();
    window.addEventListener('popstate', handleSyncTeam);
    return () => {
      window.removeEventListener('popstate', handleSyncTeam);
    };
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
          <h1>
            {activeTeam === 'photo' && 'Team Nhiếp ảnh'}
            {activeTeam === 'news' && 'Team Tin tức - Truyền thông'}
            {activeTeam === 'video' && 'Team Video & Đa phương tiện'}
            {activeTeam === 'ctv' && 'Team Cộng tác viên Media'}
          </h1>
          <span className="sched-badge-unit">ICC - IUH</span>
        </div>

        {activeTeam === 'photo' ? (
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
        ) : (
          <div className="sched-header-tools">
            <Link
              href="/admin/"
              className="sched-tool-btn"
              title="Về Bàn làm việc Tổng quan"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
                <polyline points="9 22 9 12 15 12 15 22" />
              </svg>
              Bàn làm việc Tổng quan
            </Link>
            <Link
              href="/admin/schedule/?team=photo"
              className="sched-tool-btn sched-tool-btn-primary"
              title="Xem lịch công tác của Team Nhiếp ảnh"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M14.5 4h-5L7.7 6.5H4.5A2.5 2.5 0 0 0 2 9v9.5A2.5 2.5 0 0 0 4.5 21h15a2.5 2.5 0 0 0 2.5-2.5V9a2.5 2.5 0 0 0-2.5-2.5h-3.2L14.5 4Z" />
                <circle cx="12" cy="13.5" r="3.75" />
              </svg>
              Xem Team Nhiếp ảnh
            </Link>
          </div>
        )}
      </header>

      {/* ─── Trang Thông báo Đang phát triển & Lộ trình Nghiệp vụ Chuyên biệt ─── */}
      {activeTeam !== 'photo' ? (
        <div className="sched-dev-page">
          {/* Banner thông báo trạng thái */}
          <div className="sched-dev-hero">
            <div className="sched-dev-hero-top">
              <span className="sched-dev-pill-status">
                <span className="sched-dev-pill-dot" />
                Đang phát triển · Lộ trình Quý 1/2027
              </span>
              <span className="sched-dev-pill-phase">Giai đoạn 2: Số hóa Quy trình ICC</span>
            </div>

            <h2 className="sched-dev-hero-title">
              {activeTeam === 'news' && 'Phân hệ Tác nghiệp & Quản lý Tin tức Truyền thông IUH'}
              {activeTeam === 'video' && 'Phân hệ Sản xuất & Hậu kỳ Video Đa phương tiện'}
              {activeTeam === 'ctv' && 'Phân hệ Điều phối & Quản trị Đội ngũ Cộng tác viên Media'}
            </h2>

            <p className="sched-dev-hero-desc">
              {activeTeam === 'news' &&
                'Phân hệ được thiết kế nhằm số hóa toàn diện quy trình tiếp nhận đề cương, phân công biên tập viên, kiểm duyệt tin bài và tự động hóa xuất bản đa kênh cho Cổng thông tin IUH (iuh.edu.vn) cùng Bản tin nội bộ ICC.'}
              {activeTeam === 'video' &&
                'Phân hệ chuyên biệt phục vụ công tác tổ chức ghi hình, điều phối trang thiết bị kỹ thuật số, quản lý tiến độ hậu kỳ dựng phim chất lượng cao và kho lưu trữ dữ liệu truyền thông số của Nhà trường.'}
              {activeTeam === 'ctv' &&
                'Phân hệ xây dựng nền tảng gắn kết và điều phối đội ngũ sinh viên cộng tác viên năng khiếu, số hóa quy trình đăng ký ca trực tác nghiệp sự kiện, chấm công tự động và vinh danh khen thưởng định kỳ.'}
            </p>
          </div>

          {/* Khối gợi ý tính năng tương lai sẽ bổ sung */}
          <div className="sched-dev-section">
            <div className="sched-dev-section-head">
              <h3 className="sched-dev-section-title">Nội dung & Tính năng dự kiến bổ sung</h3>
              <p className="sched-dev-section-sub">
                Được nghiên cứu và hoạch định chi tiết dựa trên quy chuẩn nghiệp vụ thực tế của Trung tâm Thông tin - Truyền thông (ICC - IUH).
              </p>
            </div>

            <div className="sched-dev-features-grid">
              {activeTeam === 'news' && (
                <>
                  <div className="sched-dev-card">
                    <div className="sched-dev-card-index">01</div>
                    <h4 className="sched-dev-card-title">Hộp thư Đề tài & Đặt hàng Tin bài</h4>
                    <p className="sched-dev-card-desc">
                      Cổng tiếp nhận yêu cầu đưa tin hội thảo khoa học, sự kiện phong trào và thành tựu từ các Khoa/Viện/Phòng ban. Tự động gom nhóm theo mức độ ưu tiên và chuyển giao cho biên tập viên phụ trách.
                    </p>
                    <div className="sched-dev-card-tag">Quy trình tiếp nhận đề tài</div>
                  </div>

                  <div className="sched-dev-card">
                    <div className="sched-dev-card-index">02</div>
                    <h4 className="sched-dev-card-title">Quy trình Biên tập & Duyệt bài 3 bước</h4>
                    <p className="sched-dev-card-desc">
                      Luồng duyệt chuyên nghiệp: Phóng viên soạn thảo tin nhanh & liên kết ảnh sự kiện từ Team Nhiếp ảnh -&gt; Biên tập viên hiệu đính -&gt; Lãnh đạo ICC phê duyệt xuất bản điện tử.
                    </p>
                    <div className="sched-dev-card-tag">Kiểm duyệt nội dung</div>
                  </div>

                  <div className="sched-dev-card">
                    <div className="sched-dev-card-index">03</div>
                    <h4 className="sched-dev-card-title">Xuất bản Đa kênh (Omnichannel)</h4>
                    <p className="sched-dev-card-desc">
                      Hỗ trợ định dạng và phát hành tin bài tự động đồng thời lên Cổng thông tin chính thức Trường ĐH Công nghiệp TP.HCM (iuh.edu.vn), Fanpage IUH, Bản tin sinh viên và Zalo OA.
                    </p>
                    <div className="sched-dev-card-tag">Đồng bộ truyền thông</div>
                  </div>

                  <div className="sched-dev-card">
                    <div className="sched-dev-card-index">04</div>
                    <h4 className="sched-dev-card-title">Thư viện Tài liệu Báo chí (Press Kit)</h4>
                    <p className="sched-dev-card-desc">
                      Kho tài nguyên tập trung chứa bộ nhận diện thương hiệu IUH chuẩn, mẫu thông cáo báo chí, hồ sơ sự kiện và tư liệu phát ngôn dành riêng cho các cơ quan thông tấn báo chí.
                    </p>
                    <div className="sched-dev-card-tag">Quan hệ báo chí</div>
                  </div>

                  <div className="sched-dev-card">
                    <div className="sched-dev-card-index">05</div>
                    <h4 className="sched-dev-card-title">Bảng Chỉ số Tương tác & Độc giả</h4>
                    <p className="sched-dev-card-desc">
                      Biểu đồ trực quan thống kê lượt đọc, tỷ lệ tương tác, tần suất phủ sóng truyền thông theo từng tháng để tự động tổng hợp vào Báo cáo công tác tháng của ICC.
                    </p>
                    <div className="sched-dev-card-tag">Phân tích & Đo lường</div>
                  </div>
                </>
              )}

              {activeTeam === 'video' && (
                <>
                  <div className="sched-dev-card">
                    <div className="sched-dev-card-index">01</div>
                    <h4 className="sched-dev-card-title">Lịch Sản xuất & Phân bổ Kíp quay</h4>
                    <p className="sched-dev-card-desc">
                      Điều phối lịch ghi hình các sự kiện quy mô lớn (Khai giảng, Bế giảng, Tọa đàm khoa học); chỉ định cụ thể kíp tác nghiệp gồm Đạo diễn, Quay phim chính, Quay Flycam và Kỹ thuật viên âm thanh.
                    </p>
                    <div className="sched-dev-card-tag">Kế hoạch sản xuất</div>
                  </div>

                  <div className="sched-dev-card">
                    <div className="sched-dev-card-index">02</div>
                    <h4 className="sched-dev-card-title">Kiểm kê & Điều phối Thiết bị Chuyên dụng</h4>
                    <p className="sched-dev-card-desc">
                      Quản lý nhật ký mượn - trả và kiểm tra tình trạng vận hành của máy quay cinema/mirrorless, ống kính prime/zoom, flycam, gimbal chống rung, micro không dây và hệ thống đèn studio.
                    </p>
                    <div className="sched-dev-card-tag">Quản trị tài sản kỹ thuật</div>
                  </div>

                  <div className="sched-dev-card">
                    <div className="sched-dev-card-index">03</div>
                    <h4 className="sched-dev-card-title">Quy trình Hậu kỳ & Phiên bản Video</h4>
                    <p className="sched-dev-card-desc">
                      Theo dõi tiến độ từ giai đoạn Dựng thô (Rough Cut), Chỉnh màu điện ảnh (Color Grading), Đồ họa kỹ xảo (Motion Graphics), Thu âm lồng tiếng đến Phê duyệt bản Master 4K cuối cùng.
                    </p>
                    <div className="sched-dev-card-tag">Quy trình hậu kỳ</div>
                  </div>

                  <div className="sched-dev-card">
                    <div className="sched-dev-card-index">04</div>
                    <h4 className="sched-dev-card-title">Kho Lưu trữ Footage & Master (MAM)</h4>
                    <p className="sched-dev-card-desc">
                      Hệ thống lưu trữ dữ liệu thô (Source Footage) và video thành phẩm phân giải cao phân loại theo năm học, danh mục đề tài, hỗ trợ tìm kiếm nhanh tư liệu lịch sử cho các dịp kỷ niệm lớn.
                    </p>
                    <div className="sched-dev-card-tag">Kho tư liệu số</div>
                  </div>

                  <div className="sched-dev-card">
                    <div className="sched-dev-card-index">05</div>
                    <h4 className="sched-dev-card-title">Kế hoạch Sản xuất Video Ngắn (Shorts/Reels)</h4>
                    <p className="sched-dev-card-desc">
                      Chuyên trang định hướng các nội dung video ngắn bắt nhịp xu hướng nhằm giới thiệu ngành học, đời sống sinh viên năng động và quảng bá tuyển sinh hiệu quả trên TikTok & Reels.
                    </p>
                    <div className="sched-dev-card-tag">Truyền thông số trẻ</div>
                  </div>
                </>
              )}

              {activeTeam === 'ctv' && (
                <>
                  <div className="sched-dev-card">
                    <div className="sched-dev-card-index">01</div>
                    <h4 className="sched-dev-card-title">Hồ sơ & Danh bạ Kỹ năng CTV Sinh viên</h4>
                    <p className="sched-dev-card-desc">
                      Hệ thống quản lý dữ liệu thành viên Câu lạc bộ Truyền thông / CTV ICC, phân loại chuyên môn năng khiếu: Nhiếp ảnh gia, Quay phim, Dựng bài recap, MC dẫn hiện trường, Biên tập viên.
                    </p>
                    <div className="sched-dev-card-tag">Quản trị nhân lực</div>
                  </div>

                  <div className="sched-dev-card">
                    <div className="sched-dev-card-index">02</div>
                    <h4 className="sched-dev-card-title">Phân ca Trực & Đăng ký Tác nghiệp Tự động</h4>
                    <p className="sched-dev-card-desc">
                      Thuật toán khớp thời gian biểu rảnh của sinh viên với lịch công tác sự kiện thực tế của Trường; hỗ trợ sinh viên nhận ca nhanh và quét mã QR xác nhận có mặt tại hiện trường.
                    </p>
                    <div className="sched-dev-card-tag">Điều phối ca trực</div>
                  </div>

                  <div className="sched-dev-card">
                    <div className="sched-dev-card-index">03</div>
                    <h4 className="sched-dev-card-title">Chấm công Tác nghiệp & Đề xuất Thù lao</h4>
                    <p className="sched-dev-card-desc">
                      Tự động tổng hợp số buổi trực, số hình ảnh/sản phẩm đã giao nộp; kết xuất bảng đề xuất thanh toán thù lao hỗ trợ học tập theo đúng quy định tài chính của Nhà trường.
                    </p>
                    <div className="sched-dev-card-tag">Chấm công & Tài chính</div>
                  </div>

                  <div className="sched-dev-card">
                    <div className="sched-dev-card-index">04</div>
                    <h4 className="sched-dev-card-title">Tích lũy Điểm Cống hiến & Vinh danh Khen thưởng</h4>
                    <p className="sched-dev-card-desc">
                      Xếp hạng mức độ cống hiến, cấp giấy chứng nhận CTV xuất sắc phục vụ cộng điểm rèn luyện sinh viên và đề xuất giấy khen của Ban Giám hiệu Nhà trường cuối năm học.
                    </p>
                    <div className="sched-dev-card-tag">Đánh giá & Khen thưởng</div>
                  </div>

                  <div className="sched-dev-card">
                    <div className="sched-dev-card-index">05</div>
                    <h4 className="sched-dev-card-title">Cẩm nang Nghiệp vụ & Khóa Đào tạo Nội bộ</h4>
                    <p className="sched-dev-card-desc">
                      Trung tâm tài nguyên cung cấp cẩm nang tác nghiệp chuẩn ICC IUH, tài liệu đào tạo kỹ năng chụp ảnh báo chí, quay phim sự kiện và lịch các buổi workshop chuyên đề.
                    </p>
                    <div className="sched-dev-card-tag">Đào tạo & Phát triển</div>
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Lộ trình triển khai */}
          <div className="sched-dev-roadmap-card">
            <h4 className="sched-dev-roadmap-title">Lộ trình Phát triển Hệ sinh thái ICC WorkFlow</h4>
            <div className="sched-dev-roadmap-steps">
              <div className="sched-dev-step done">
                <div className="sched-dev-step-dot" />
                <div className="sched-dev-step-content">
                  <span className="sched-dev-step-time">Giai đoạn 1 (Đã hoàn thành)</span>
                  <span className="sched-dev-step-name">Số hóa Bàn làm việc & Team Nhiếp ảnh ICC</span>
                  <span className="sched-dev-step-desc">Đồng bộ lịch công tác từ Google Sheet, Dán lịch ICC nhanh, Quản lý tác nghiệp & Báo cáo tháng.</span>
                </div>
              </div>

              <div className="sched-dev-step current">
                <div className="sched-dev-step-dot" />
                <div className="sched-dev-step-content">
                  <span className="sched-dev-step-time">Giai đoạn 2 (Quý 1/2027 - Đang phát triển)</span>
                  <span className="sched-dev-step-name">
                    {activeTeam === 'news' && 'Triển khai Phân hệ Team Tin tức - Truyền thông'}
                    {activeTeam === 'video' && 'Triển khai Phân hệ Team Video & Đa phương tiện'}
                    {activeTeam === 'ctv' && 'Triển khai Phân hệ Quản trị Cộng tác viên Media'}
                  </span>
                  <span className="sched-dev-step-desc">Thiết kế biểu mẫu dữ liệu, xây dựng quy trình duyệt bài và quản lý thiết bị/ca trực thực tế.</span>
                </div>
              </div>

              <div className="sched-dev-step upcoming">
                <div className="sched-dev-step-dot" />
                <div className="sched-dev-step-content">
                  <span className="sched-dev-step-time">Giai đoạn 3 (Quý 2/2027)</span>
                  <span className="sched-dev-step-name">Tích hợp Toàn diện & Ban hành Cổng Tác nghiệp Nội bộ</span>
                  <span className="sched-dev-step-desc">Đồng bộ liên thông 4 tổ tác nghiệp thành một nền tảng điều phối nghiệp vụ truyền thông duy nhất.</span>
                </div>
              </div>
            </div>
          </div>

          {/* Điều hướng chuyển trang */}
          <div className="sched-dev-actions">
            <Link
              href="/admin/schedule/?team=photo"
              className="sched-tool-btn sched-tool-btn-primary"
            >
              Xem lịch tác nghiệp Team Nhiếp ảnh
            </Link>
            <Link
              href="/admin/"
              className="sched-tool-btn"
            >
              Về Bàn làm việc Tổng quan
            </Link>
          </div>
        </div>
      ) : (
        <>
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
        </>
      )}
    </section>
  );
}
