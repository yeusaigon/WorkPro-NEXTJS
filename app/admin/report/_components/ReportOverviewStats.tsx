"use client";

import "../report.css";
import { useCallback, useEffect, useMemo, useState } from "react";
import { collection, getDocs, query, where } from "firebase/firestore";
import { getFirebaseDb } from "@/lib/firebase";
import { EVENT_REGISTRATIONS_COLLECTION } from "@/lib/event-booking-constants";
import { LED_BOOKINGS_COLLECTION } from "@/lib/led-booking-constants";
import { fetchMonthEventsFromGoogleSheet, processPhotoEvents } from "@/lib/photo-report-exporter";
import { fetchLiveJsonData } from "@/lib/live-data-fetcher";
import type { IUHNewsItem } from "./NewsWebsiteReport";
import type { UnionActivityItem, UnionMember } from "@/lib/union-report-exporter";

type OverviewTargetTab = "personal" | "business" | "led" | "photo" | "news" | "union";

interface ReportOverviewStatsProps {
  user: any;
  selMonth: number; // 0-11
  setSelMonth: (m: number) => void;
  selYear: number;
  setSelYear: (y: number) => void;
  onNavigateTab: (tabId: OverviewTargetTab) => void;
  showToast: (message: string, type?: "success" | "error" | "warning" | "info") => void;
}

const MONTH_LABELS = [
  "Tháng 1", "Tháng 2", "Tháng 3", "Tháng 4", "Tháng 5", "Tháng 6",
  "Tháng 7", "Tháng 8", "Tháng 9", "Tháng 10", "Tháng 11", "Tháng 12"
];

export default function ReportOverviewStats({
  user,
  selMonth,
  setSelMonth,
  selYear,
  setSelYear,
  onNavigateTab,
  showToast,
}: ReportOverviewStatsProps) {
  const db = useMemo(() => getFirebaseDb(), []);
  const mNum = selMonth + 1;
  const yNum = selYear;

  const [loading, setLoading] = useState(false);

  // Stats states
  const [personalTasksCount, setPersonalTasksCount] = useState({ total: 0, completed: 0 });
  const [photoEventsCount, setPhotoEventsCount] = useState({ total: 0, sessions: 0 });
  const [newsCount, setNewsCount] = useState({ total: 0, news: 0, notify: 0, research: 0, coop: 0, views: 0 });
  const [unionCount, setUnionCount] = useState({ total: 0, cost: 0, members: 0 });
  const [businessCount, setBusinessCount] = useState({ total: 0, approved: 0 });
  const [ledCount, setLedCount] = useState({ total: 0, approved: 0 });

  const loadAllStats = useCallback(async () => {
    setLoading(true);
    try {
      // 1. Personal Tasks Stats
      if (user) {
        try {
          const tasksCol = collection(db, "users", user.uid, "tasks");
          const snap = await getDocs(tasksCol);
          let total = 0;
          let completed = 0;
          const mStr = String(mNum).padStart(2, "0");
          const yStr = String(yNum);

          snap.docs.forEach((d) => {
            const data = d.data();
            const dateStr = data.endDate || data.startDate || data.dueDate || "";
            if (dateStr.startsWith(`${yStr}-${mStr}`)) {
              total++;
              if (data.status === "done" || data.status === "completed") {
                completed++;
              }
            }
          });
          setPersonalTasksCount({ total, completed });
        } catch (err) {
          console.warn("Lỗi tải personal tasks stats:", err);
        }
      }

      // 2. Photo Events Stats from Google Sheet
      try {
        const rawEvents = await fetchMonthEventsFromGoogleSheet(yNum, mNum);
        const processed = processPhotoEvents(rawEvents, yNum, mNum, "all");
        setPhotoEventsCount({ total: processed.length, sessions: rawEvents.length });
      } catch (err) {
        console.warn("Lỗi tải photo events stats:", err);
      }

      // 3. News Stats from Live JSON
      try {
        const allNews = await fetchLiveJsonData<IUHNewsItem>("iuh_news.json");
        const mStr = String(mNum).padStart(2, "0");
        const yStr = String(yNum);
        const filtered = allNews.filter((i) => i.date?.startsWith(`${yStr}-${mStr}`));
        const totalViews = filtered.reduce((acc, i) => acc + (i.views || 0), 0);
        setNewsCount({
          total: filtered.length,
          news: filtered.filter((i) => i.type === "tin_tuc").length,
          notify: filtered.filter((i) => i.type === "thong_bao").length,
          research: filtered.filter((i) => i.type === "nghien_cuu").length,
          coop: filtered.filter((i) => i.type === "hop_tac").length,
          views: totalViews,
        });
      } catch (err) {
        console.warn("Lỗi tải news stats:", err);
      }

      // 4. Union Activities & Members Stats
      if (user) {
        try {
          const actCol = collection(db, "users", user.uid, "union_activities");
          const actSnap = await getDocs(actCol);
          let uTotal = 0;
          let uCost = 0;
          actSnap.docs.forEach((d) => {
            const data = d.data();
            if (data.year === yNum && data.month === mNum) {
              uTotal++;
              uCost += Number(data.cost || 0);
            }
          });

          const memCol = collection(db, "users", user.uid, "union_members");
          const memSnap = await getDocs(memCol);
          setUnionCount({ total: uTotal, cost: uCost, members: memSnap.docs.length || 7 });
        } catch (err) {
          console.warn("Lỗi tải union stats:", err);
        }
      }

      // 5. Business Events Stats (chỉ đọc hồ sơ trong tháng đang chọn)
      try {
        const mStr = String(mNum).padStart(2, "0");
        const prefix = `${String(yNum)}-${mStr}`;
        const bizSnap = await getDocs(
          query(
            collection(db, EVENT_REGISTRATIONS_COLLECTION),
            where("date", ">=", `${prefix}-01`),
            where("date", "<=", `${prefix}-31`)
          )
        );
        let bTotal = 0;
        let bApproved = 0;
        bizSnap.docs.forEach((d) => {
          const data = d.data();
          if (data.isHolidayBlock) return;
          const dateStr = String(data.date || "");
          if (dateStr.startsWith(prefix)) {
            bTotal++;
            if (data.status === "approved" || data.status === "completed") {
              bApproved++;
            }
          }
        });
        setBusinessCount({ total: bTotal, approved: bApproved });
      } catch (err) {
        console.warn("Lỗi tải business stats:", err);
      }

      // 6. LED Bookings Stats (chỉ đọc lượt đăng ký trong tháng đang chọn)
      try {
        const mStr = String(mNum).padStart(2, "0");
        const prefix = `${String(yNum)}-${mStr}`;
        const ledSnap = await getDocs(
          query(
            collection(db, LED_BOOKINGS_COLLECTION),
            where("date", ">=", `${prefix}-01`),
            where("date", "<=", `${prefix}-31`)
          )
        );
        let lTotal = 0;
        let lApproved = 0;
        ledSnap.docs.forEach((d) => {
          const data = d.data();
          const dateStr = String(data.date || "");
          if (dateStr.startsWith(prefix)) {
            lTotal++;
            if (data.status === "approved") {
              lApproved++;
            }
          }
        });
        setLedCount({ total: lTotal, approved: lApproved });
      } catch (err) {
        console.warn("Lỗi tải led stats:", err);
      }
    } catch (err) {
      console.error("Lỗi tổng hợp số liệu:", err);
    } finally {
      setLoading(false);
    }
  }, [db, user, mNum, yNum]);

  useEffect(() => {
    const rafId = requestAnimationFrame(() => {
      void loadAllStats();
    });
    return () => cancelAnimationFrame(rafId);
  }, [loadAllStats]);

  const handleCardKeyDown = (e: React.KeyboardEvent, tabId: OverviewTargetTab) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      onNavigateTab(tabId);
    }
  };

  return (
    <div className="rp-sub-module">
      {/* ── Control Bar ── */}
      <div className="rp-sub-toolbar">
        <div className="rp-sub-toolbar-left">
          <div className="rp-select-group">
            <select
              className="rp-select"
              value={selMonth}
              onChange={(e) => setSelMonth(Number(e.target.value))}
            >
              {MONTH_LABELS.map((m, idx) => (
                <option key={idx} value={idx}>{m}</option>
              ))}
            </select>
            <select
              className="rp-select"
              value={selYear}
              onChange={(e) => setSelYear(Number(e.target.value))}
            >
              {[2025, 2026, 2027].map((y) => (
                <option key={y} value={y}>{y}</option>
              ))}
            </select>
          </div>

          <div className="rp-toolbar-divider" />

          <button
            type="button"
            className="rp-btn-action"
            onClick={loadAllStats}
            disabled={loading}
            title="Làm mới toàn bộ số liệu thống kê tháng"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
              <path d="M23 4v6h-6M1 20v-6h6" />
              <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15" />
            </svg>
            <span>{loading ? "Đang tổng hợp..." : "Cập nhật số liệu"}</span>
          </button>
        </div>

        <div className="rp-sub-toolbar-right">
          <span style={{ fontSize: 12, color: '#64748b' }}>6 phân hệ đang hoạt động</span>
        </div>
      </div>

      {/* ── Main Dashboard Body ── */}
      <div className="rp-sub-body">
        {/* Top KPI Cards Grid */}
        <div className="rp-kpi-grid rp-kpi-grid-3col">
          {/* Card 1: Báo cáo cá nhân */}
          <div className="rp-kpi-card" onClick={() => onNavigateTab("personal")} onKeyDown={(e) => handleCardKeyDown(e, "personal")} role="button" tabIndex={0}>
            <div className="rp-kpi-header">
              <span className="rp-kpi-badge kpi-blue">Cá nhân</span>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#2563eb" strokeWidth="2.2">
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                <polyline points="14 2 14 8 20 8" />
              </svg>
            </div>
            <div className="rp-kpi-value">{personalTasksCount.completed}</div>
            <div className="rp-kpi-label">Công việc hoàn thành</div>
            <div className="rp-kpi-footer">
              <span>Tổng giao việc: <strong>{personalTasksCount.total}</strong></span>
              <span className="rp-kpi-link">Mở báo cáo &rarr;</span>
            </div>
          </div>

          {/* Card 2: Tác nghiệp Nhiếp ảnh */}
          <div className="rp-kpi-card" onClick={() => onNavigateTab("photo")} onKeyDown={(e) => handleCardKeyDown(e, "photo")} role="button" tabIndex={0}>
            <div className="rp-kpi-header">
              <span className="rp-kpi-badge kpi-purple">Nhiếp ảnh</span>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#7c3aed" strokeWidth="2.2">
                <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
                <circle cx="12" cy="13" r="4" />
              </svg>
            </div>
            <div className="rp-kpi-value">{photoEventsCount.total}</div>
            <div className="rp-kpi-label">Sự kiện chụp ảnh</div>
            <div className="rp-kpi-footer">
              <span>Buổi tác nghiệp sheet: <strong>{photoEventsCount.sessions}</strong></span>
              <span className="rp-kpi-link">Mở báo cáo &rarr;</span>
            </div>
          </div>

          {/* Card 3: Tin tức Cổng thông tin */}
          <div className="rp-kpi-card" onClick={() => onNavigateTab("news")} onKeyDown={(e) => handleCardKeyDown(e, "news")} role="button" tabIndex={0}>
            <div className="rp-kpi-header">
              <span className="rp-kpi-badge kpi-emerald">Website IUH</span>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#059669" strokeWidth="2.2">
                <path d="M4 22h16a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2H8a2 2 0 0 0-2 2v16a2 2 0 0 1-2 2Zm0 0a2 2 0 0 1-2-2v-9c0-1.1.9-2 2-2h2" />
                <path d="M18 14h-8M18 18h-8M18 10h-8" />
              </svg>
            </div>
            <div className="rp-kpi-value">{newsCount.total}</div>
            <div className="rp-kpi-label">Bài viết xuất bản</div>
            <div className="rp-kpi-footer">
              <span>{newsCount.news} Tin &bull; {newsCount.notify} TB &bull; <strong>{newsCount.views.toLocaleString("vi-VN")}</strong> lượt</span>
              <span className="rp-kpi-link">Mở báo cáo &rarr;</span>
            </div>
          </div>

          {/* Card 4: Tổ Công đoàn */}
          <div className="rp-kpi-card" onClick={() => onNavigateTab("union")} onKeyDown={(e) => handleCardKeyDown(e, "union")} role="button" tabIndex={0}>
            <div className="rp-kpi-header">
              <span className="rp-kpi-badge kpi-amber">Công đoàn</span>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#d97706" strokeWidth="2.2">
                <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
                <circle cx="9" cy="7" r="4" />
                <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
                <path d="M16 3.13a4 4 0 0 1 0 7.75" />
              </svg>
            </div>
            <div className="rp-kpi-value">{unionCount.total}</div>
            <div className="rp-kpi-label">Hoạt động Công đoàn</div>
            <div className="rp-kpi-footer">
              <span>Đoàn viên: <strong>{unionCount.members}</strong> &bull; {unionCount.cost ? `${unionCount.cost.toLocaleString("vi-VN")} đ` : "Đạt định mức"}</span>
              <span className="rp-kpi-link">Mở báo cáo &rarr;</span>
            </div>
          </div>

          {/* Card 5: Sự kiện Doanh nghiệp */}
          <div className="rp-kpi-card" onClick={() => onNavigateTab("business")} onKeyDown={(e) => handleCardKeyDown(e, "business")} role="button" tabIndex={0}>
            <div className="rp-kpi-header">
              <span className="rp-kpi-badge kpi-teal" style={{ background: "#f0fdfa", color: "#0f766e" }}>Doanh nghiệp</span>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#0f766e" strokeWidth="2.2">
                <path d="M3 21h18M5 21V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16M9 9h1M9 13h1M9 17h1M14 9h1M14 13h1M14 17h1" />
              </svg>
            </div>
            <div className="rp-kpi-value">{businessCount.total}</div>
            <div className="rp-kpi-label">Hồ sơ mặt bằng</div>
            <div className="rp-kpi-footer">
              <span>Đã duyệt / hoàn tất: <strong>{businessCount.approved}</strong></span>
              <span className="rp-kpi-link">Mở báo cáo &rarr;</span>
            </div>
          </div>

          {/* Card 6: Màn hình LED */}
          <div className="rp-kpi-card" onClick={() => onNavigateTab("led")} onKeyDown={(e) => handleCardKeyDown(e, "led")} role="button" tabIndex={0}>
            <div className="rp-kpi-header">
              <span className="rp-kpi-badge kpi-blue">Màn hình LED</span>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#1d4ed8" strokeWidth="2.2">
                <rect x="2" y="4" width="20" height="12" rx="2" />
                <path d="M8 20h8M12 16v4" strokeLinecap="round" />
              </svg>
            </div>
            <div className="rp-kpi-value">{ledCount.total}</div>
            <div className="rp-kpi-label">Lịch phát Màn hình LED</div>
            <div className="rp-kpi-footer">
              <span>Đã duyệt phát: <strong>{ledCount.approved}</strong></span>
              <span className="rp-kpi-link">Mở báo cáo &rarr;</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
