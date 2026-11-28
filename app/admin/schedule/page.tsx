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

        {activeTeam === 'photo' && (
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
        )}
      </header>

      {/* ─── Roadmap Placeholder for In-Development Teams ─── */}
      {activeTeam !== 'photo' ? (
        <div className="sched-team-dev-card">
          <div className="sched-team-dev-icon">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="10" />
              <polyline points="12 6 12 12 14 14" />
            </svg>
          </div>
          <h3 className="sched-team-dev-title">
            {activeTeam === 'news' && 'Team Tin tức & Truyền thông'}
            {activeTeam === 'video' && 'Team Video & Đa phương tiện'}
            {activeTeam === 'ctv' && 'Team Cộng tác viên Media'}
          </h3>
          <p className="sched-team-dev-desc">
            {activeTeam === 'news' && 'Phân hệ tiếp nhận, biên tập và điều phối xuất bản tin bài truyền thông cho Cổng thông tin IUH (iuh.edu.vn) và các kênh truyền thông chính thống của Nhà trường.'}
            {activeTeam === 'video' && 'Phân hệ quản lý kế hoạch ghi hình, sản xuất video sự kiện, talkshow, recap clip và điều phối trang thiết bị ghi hình chất lượng cao của ICC.'}
            {activeTeam === 'ctv' && 'Phân hệ quản lý danh sách cộng tác viên sinh viên Media ICC, phân ca trực tác nghiệp sự kiện, chấm công và đánh giá hoạt động định kỳ.'}
          </p>

          <div className="sched-team-grid">
            {activeTeam === 'news' && (
              <>
                <div className="sched-team-feature">
                  <div className="sched-team-feature-title">1. Quản lý luồng tin bài</div>
                  <p className="sched-team-feature-desc">Tiếp nhận đề tài sự kiện từ các Khoa/Viện/Phòng ban và phân công phóng viên viết bài.</p>
                </div>
                <div className="sched-team-feature">
                  <div className="sched-team-feature-title">2. Quy trình kiểm duyệt</div>
                  <p className="sched-team-feature-desc">Kiểm duyệt nội dung, hình ảnh và phê duyệt trước khi xuất bản lên cổng thông tin IUH.</p>
                </div>
                <div className="sched-team-feature">
                  <div className="sched-team-feature-title">3. Lịch đăng đa kênh</div>
                  <p className="sched-team-feature-desc">Đồng bộ lịch phát hành nội dung trên Website IUH, Fanpage IUH và ICC Media.</p>
                </div>
                <div className="sched-team-feature">
                  <div className="sched-team-feature-title">4. Đo lường tương tác</div>
                  <p className="sched-team-feature-desc">Báo cáo lượt đọc, lượt tương tác và số lượng tin bài hoàn thành trong tháng.</p>
                </div>
              </>
            )}

            {activeTeam === 'video' && (
              <>
                <div className="sched-team-feature">
                  <div className="sched-team-feature-title">1. Kế hoạch ghi hình</div>
                  <p className="sched-team-feature-desc">Lên lịch quay phóng sự, lễ khai giảng, tốt nghiệp, hội thảo quốc tế và sự kiện trọng điểm.</p>
                </div>
                <div className="sched-team-feature">
                  <div className="sched-team-feature-title">2. Tiến độ hậu kỳ</div>
                  <p className="sched-team-feature-desc">Theo dõi các mốc dựng thô (Rough Cut), chỉnh màu (Color Grading), âm thanh và hiệu ứng.</p>
                </div>
                <div className="sched-team-feature">
                  <div className="sched-team-feature-title">3. Quản lý thiết bị</div>
                  <p className="sched-team-feature-desc">Kiểm soát tình trạng xuất nhập máy quay, flycam, gimbal, micro không dây và đèn chiếu sáng.</p>
                </div>
                <div className="sched-team-feature">
                  <div className="sched-team-feature-title">4. Kho lưu trữ Footage</div>
                  <p className="sched-team-feature-desc">Lưu trữ source video gốc và video thành phẩm phân giải 4K theo từng năm học.</p>
                </div>
              </>
            )}

            {activeTeam === 'ctv' && (
              <>
                <div className="sched-team-feature">
                  <div className="sched-team-feature-title">1. Hồ sơ Cộng tác viên</div>
                  <p className="sched-team-feature-desc">Quản lý danh sách sinh viên năng khiếu thuộc các mảng Nhiếp ảnh, Quay dựng, MC và Viết tin.</p>
                </div>
                <div className="sched-team-feature">
                  <div className="sched-team-feature-title">2. Phân ca trực sự kiện</div>
                  <p className="sched-team-feature-desc">Hệ thống đăng ký nhận ca trực tự động theo thời gian biểu học tập của sinh viên.</p>
                </div>
                <div className="sched-team-feature">
                  <div className="sched-team-feature-title">3. Chấm công & Khen thưởng</div>
                  <p className="sched-team-feature-desc">Tính điểm tích lũy tác nghiệp, chấm công tự động và xuất báo cáo thù lao hàng tháng.</p>
                </div>
                <div className="sched-team-feature">
                  <div className="sched-team-feature-title">4. Đào tạo nghiệp vụ</div>
                  <p className="sched-team-feature-desc">Tổ chức các buổi workshop hướng dẫn kỹ năng tác nghiệp báo chí và truyền thông thực chiến.</p>
                </div>
              </>
            )}
          </div>

          <Link
            href="/admin/schedule/?team=photo"
            className="sched-tool-btn sched-tool-btn-primary"
            style={{ marginTop: 8 }}
          >
            Xem lịch tác nghiệp Team Nhiếp ảnh
          </Link>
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
