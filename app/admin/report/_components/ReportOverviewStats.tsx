"use client";

import "../report.css";
import { useCallback, useEffect, useMemo, useState } from "react";
import { collection, getDocs } from "firebase/firestore";
import { getFirebaseDb } from "@/lib/firebase";
import { fetchMonthEventsFromGoogleSheet, processPhotoEvents } from "@/lib/photo-report-exporter";
import type { IUHNewsItem } from "./NewsWebsiteReport";
import type { UnionActivityItem, UnionMember } from "@/lib/union-report-exporter";

interface ReportOverviewStatsProps {
  user: any;
  selMonth: number; // 0-11
  setSelMonth: (m: number) => void;
  selYear: number;
  setSelYear: (y: number) => void;
  onNavigateTab: (tabId: "personal" | "photo" | "news" | "union") => void;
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
  const [newsCount, setNewsCount] = useState({ total: 0, news: 0, notify: 0 });
  const [unionCount, setUnionCount] = useState({ total: 0, cost: 0, members: 0 });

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

      // 3. News Stats from JSON
      try {
        const res = await fetch("/data/iuh_news.json?_t=" + Date.now());
        if (res.ok) {
          const allNews: IUHNewsItem[] = await res.json();
          const mStr = String(mNum).padStart(2, "0");
          const yStr = String(yNum);
          const filtered = allNews.filter((i) => i.date?.startsWith(`${yStr}-${mStr}`));
          setNewsCount({
            total: filtered.length,
            news: filtered.filter((i) => i.type === "tin_tuc").length,
            notify: filtered.filter((i) => i.type === "thong_bao").length,
          });
        }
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
    } catch (err) {
      console.error("Lỗi tổng hợp số liệu:", err);
    } finally {
      setLoading(false);
    }
  }, [db, user, mNum, yNum]);

  useEffect(() => {
    loadAllStats();
  }, [loadAllStats]);

  return (
    <div className="rp-sub-module">
      {/* ── Control Bar ── */}
      <div className="rp-sub-toolbar">
        <div className="rp-sub-toolbar-left">
          <div className="rp-select-group">
            <span className="rp-select-label">Tháng:</span>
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
          <span className="rp-text-muted" style={{ fontSize: "12.5px" }}>
            Dữ liệu tổng hợp thời gian thực cho kỳ báo cáo Tháng {mNum}/{yNum}
          </span>
        </div>
      </div>

      {/* ── Main Dashboard Body ── */}
      <div className="rp-sub-body" style={{ padding: "20px" }}>
        {/* Top KPI Cards Grid */}
        <div className="rp-kpi-grid">
          {/* Card 1: Báo cáo cá nhân */}
          <div className="rp-kpi-card" onClick={() => onNavigateTab("personal")} role="button" tabIndex={0}>
            <div className="rp-kpi-header">
              <span className="rp-kpi-badge kpi-blue">Cá nhân</span>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#2563eb" strokeWidth="2.2">
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                <polyline points="14 2 14 8 20 8" />
              </svg>
            </div>
            <div className="rp-kpi-value">{personalTasksCount.completed}</div>
            <div className="rp-kpi-label">Công việc hoàn thành trong tháng</div>
            <div className="rp-kpi-footer">
              <span>Tổng số nhiệm vụ ghi nhận: <strong>{personalTasksCount.total}</strong></span>
              <span className="rp-kpi-link">&rarr; Vào lập báo cáo</span>
            </div>
          </div>

          {/* Card 2: Tác nghiệp Nhiếp ảnh */}
          <div className="rp-kpi-card" onClick={() => onNavigateTab("photo")} role="button" tabIndex={0}>
            <div className="rp-kpi-header">
              <span className="rp-kpi-badge kpi-purple">Nhiếp ảnh</span>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#7c3aed" strokeWidth="2.2">
                <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
                <circle cx="12" cy="13" r="4" />
              </svg>
            </div>
            <div className="rp-kpi-value">{photoEventsCount.total}</div>
            <div className="rp-kpi-label">Sự kiện chụp hình đã gộp ngày</div>
            <div className="rp-kpi-footer">
              <span>Tổng buổi tác nghiệp Google Sheet: <strong>{photoEventsCount.sessions}</strong></span>
              <span className="rp-kpi-link">&rarr; Vào xuất Word</span>
            </div>
          </div>

          {/* Card 3: Tin tức Cổng thông tin */}
          <div className="rp-kpi-card" onClick={() => onNavigateTab("news")} role="button" tabIndex={0}>
            <div className="rp-kpi-header">
              <span className="rp-kpi-badge kpi-emerald">Website IUH</span>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#059669" strokeWidth="2.2">
                <path d="M4 22h16a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2H8a2 2 0 0 0-2 2v16a2 2 0 0 1-2 2Zm0 0a2 2 0 0 1-2-2v-9c0-1.1.9-2 2-2h2" />
                <path d="M18 14h-8M18 18h-8M18 10h-8" />
              </svg>
            </div>
            <div className="rp-kpi-value">{newsCount.total}</div>
            <div className="rp-kpi-label">Bài viết xuất bản trên iuh.edu.vn</div>
            <div className="rp-kpi-footer">
              <span>{newsCount.news} Tin tức &bull; {newsCount.notify} Thông báo</span>
              <span className="rp-kpi-link">&rarr; Nạp vào Mục I.1</span>
            </div>
          </div>

          {/* Card 4: Tổ Công đoàn */}
          <div className="rp-kpi-card" onClick={() => onNavigateTab("union")} role="button" tabIndex={0}>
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
            <div className="rp-kpi-label">Hoạt động Công đoàn trong tháng</div>
            <div className="rp-kpi-footer">
              <span>Đoàn viên: <strong>{unionCount.members}</strong> &bull; {unionCount.cost ? `${unionCount.cost.toLocaleString("vi-VN")} đ` : "Đạt định mức"}</span>
              <span className="rp-kpi-link">&rarr; Nạp vào Mục I.5</span>
            </div>
          </div>
        </div>

        {/* Action Guide & Quick Access Banner */}
        <div className="rp-overview-banner">
          <div className="rp-overview-banner-content">
            <h3 className="rp-overview-banner-title">Trung tâm Quản trị Báo cáo số ICC (ICC Report Hub)</h3>
            <p className="rp-overview-banner-desc">
              Hệ thống đã chuẩn hóa toàn bộ các loại báo cáo chuyên môn của Trung tâm Thông tin và Truyền thông vào một điểm quản trị tập trung. 
              Bạn có thể dễ dàng chuyển đổi giữa các loại báo cáo bên trên để trích xuất dữ liệu, nạp chéo giữa các mục và xuất bản văn bản chuẩn mẫu Nghị định 30/2020/NĐ-CP.
            </p>
            <div className="rp-overview-banner-btns">
              <button
                type="button"
                className="rp-btn-preset-primary"
                onClick={() => onNavigateTab("personal")}
              >
                Lập Báo cáo Tháng cá nhân (A4 & .docx)
              </button>
              <button
                type="button"
                className="rp-btn-action"
                style={{ background: "#fff" }}
                onClick={() => onNavigateTab("photo")}
              >
                Báo cáo Chụp hình Sự kiện (.docx)
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
