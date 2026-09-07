"use client";

import "./report.css";
import { onAuthStateChanged } from "firebase/auth";
import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
} from "firebase/firestore";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { getFirebaseAuth, getFirebaseDb } from "@/lib/firebase";

/* ─── Types ─── */

interface TaskItem {
  id: string;
  title: string;
  description?: string;
  collaborator?: string;
  priority?: string;
  status?: string;
  startDate?: string;
  endDate?: string;
  dueDate?: string;
  isRecurring?: boolean;
  instanceDate?: string;
}

interface ReportItem {
  id: string;
  title: string;
  isGroup: boolean;
  reportInclude: boolean;
  description?: string;
  collaborator?: string;
  startDate?: string;
  endDate?: string;
  status?: string;
}

interface ReportConfig {
  unit: string;
  dept: string;
  recipient: string;
  suffix: string;
  approverTitle: string;
  approverName: string;
  creatorTitle: string;
  creatorName: string;
  showApprover: boolean;
}

/* ─── Constants ─── */

const DEFAULT_CONFIG: ReportConfig = {
  unit: "TRUNG TÂM THƯ VIỆN",
  dept: "BP NGHIỆP VỤ",
  recipient: "Ban Giám đốc",
  suffix: "BC-TV",
  approverTitle: "Trưởng phòng",
  approverName: "",
  creatorTitle: "Nhân viên",
  creatorName: "",
  showApprover: true,
};

const MONTHS = [
  "Tháng 1", "Tháng 2", "Tháng 3", "Tháng 4", "Tháng 5", "Tháng 6",
  "Tháng 7", "Tháng 8", "Tháng 9", "Tháng 10", "Tháng 11", "Tháng 12",
];

/* ─── ReportPage ─── */

export default function ReportPage() {
  const dragIdxRef = useRef<number | null>(null);

  const [user, setUser] = useState<any>(null);
  const [allTasks, setAllTasks] = useState<TaskItem[]>([]);
  const [reportItems, setReportItems] = useState<ReportItem[]>([]);
  const [selMonth, setSelMonth] = useState(new Date().getMonth());
  const [selYear, setSelYear] = useState(new Date().getFullYear());
  const [zoom, setZoom] = useState(1);
  const [suggestions, setSuggestions] = useState("");
  const [configOpen, setConfigOpen] = useState(false);
  const [panelOpen, setPanelOpen] = useState(false);
  const [loading, setLoading] = useState(true);

  const [config, setConfig] = useState<ReportConfig>(() => {
    if (typeof window === "undefined") return DEFAULT_CONFIG;
    try {
      const s = localStorage.getItem("aworkpro_conf");
      if (s) return { ...DEFAULT_CONFIG, ...JSON.parse(s) };
    } catch { /* ignore */ }
    return DEFAULT_CONFIG;
  });

  const auth = useMemo(() => getFirebaseAuth(), []);
  const db = useMemo(() => getFirebaseDb(), []);

  /* ── Auth ── */
  useEffect(() => {
    return onAuthStateChanged(auth, (u) => {
      if (!u) { window.location.href = "/login/"; return; }
      setUser(u);
      if (!config.creatorName && u.displayName) {
        setConfig((prev) => ({ ...prev, creatorName: u.displayName || "" }));
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auth]);

  /* ── Fetch data ── */
  const fetchData = useCallback(
    async (forceRefresh = false) => {
      if (!user) return;
      setLoading(true);
      const tasksCol = collection(db, "users", user.uid, "tasks");
      const snap = await getDocs(tasksCol);
      const tasks: TaskItem[] = snap.docs.map((d) => ({ ...d.data(), id: d.id } as TaskItem));
      setAllTasks(tasks);

      const monthTasks = tasks.filter((t) => {
        if (t.isRecurring && !t.instanceDate) return false;
        const dateStr = t.endDate || t.startDate || t.dueDate || "";
        if (!dateStr) return false;
        const parts = dateStr.slice(0, 10).split("-");
        if (parts.length >= 2) {
          const y = parseInt(parts[0], 10);
          const m = parseInt(parts[1], 10) - 1;
          return m === selMonth && y === selYear;
        }
        const d = new Date(dateStr);
        return !isNaN(d.getTime()) && d.getMonth() === selMonth && d.getFullYear() === selYear;
      });

      const layoutRef = doc(db, "users", user.uid, "report_layouts", `${selYear}-${selMonth}`);
      const layoutSnap = await getDoc(layoutRef);
      let items: ReportItem[];

      if (layoutSnap.exists() && !forceRefresh) {
        const savedItems: ReportItem[] = layoutSnap.data().items || [];
        const seenSaved = new Set<string>();
        const uniqueSaved = savedItems.filter((i) => {
          if (!i.id || seenSaved.has(i.id)) return false;
          seenSaved.add(i.id);
          return true;
        });

        const savedIds = new Set(uniqueSaved.map((i) => i.id));
        items = uniqueSaved.map((i) => {
          if (i.isGroup) return i;
          const t = monthTasks.find((x) => x.id === i.id);
          return t ? { ...i, description: t.description, collaborator: t.collaborator, startDate: t.startDate, endDate: t.endDate, status: t.status, reportInclude: i.reportInclude !== false } : null;
        }).filter(Boolean) as ReportItem[];

        const newTasks = monthTasks.filter((t) => !savedIds.has(t.id));
        if (newTasks.length > 0) {
          const uniqueNewTasks: TaskItem[] = [];
          const seenNew = new Set<string>();
          for (const t of newTasks) {
            if (!seenNew.has(t.id)) {
              seenNew.add(t.id);
              uniqueNewTasks.push(t);
            }
          }
          if (uniqueNewTasks.length > 0) {
            items.push({ id: "grp_new_" + Date.now(), title: "Mới bổ sung", isGroup: true, reportInclude: true });
            items.push(...uniqueNewTasks.map((t) => ({ id: t.id, title: t.title, isGroup: false, reportInclude: true, description: t.description, collaborator: t.collaborator, startDate: t.startDate, endDate: t.endDate, status: t.status })));
          }
        }
      } else {
        const uniqueMonthTasks: TaskItem[] = [];
        const seenMonth = new Set<string>();
        for (const t of monthTasks) {
          if (!seenMonth.has(t.id)) {
            seenMonth.add(t.id);
            uniqueMonthTasks.push(t);
          }
        }
        items = uniqueMonthTasks.sort((a, b) => new Date(a.startDate || "").getTime() - new Date(b.startDate || "").getTime())
          .map((t) => ({ id: t.id, title: t.title, isGroup: false, reportInclude: true, description: t.description, collaborator: t.collaborator, startDate: t.startDate, endDate: t.endDate, status: t.status }));
      }

      // Đảm bảo không còn ID trùng lặp trong items
      const finalItems: ReportItem[] = [];
      const seenFinal = new Set<string>();
      for (const item of items) {
        if (!seenFinal.has(item.id)) {
          seenFinal.add(item.id);
          finalItems.push(item);
        }
      }

      setReportItems(finalItems);
      setLoading(false);
    },
    [user, db, selMonth, selYear],
  );

  useEffect(() => { if (user) fetchData(); }, [user, fetchData]);

  const saveLayout = useCallback(async () => {
    if (!user) return;
    const data = reportItems.map((i) => ({ id: i.id, title: i.title, isGroup: i.isGroup || false, reportInclude: i.reportInclude }));
    await setDoc(doc(db, "users", user.uid, "report_layouts", `${selYear}-${selMonth}`), { items: data });
  }, [user, db, selYear, selMonth, reportItems]);

  const updateConfig = useCallback((key: keyof ReportConfig, value: string | boolean) => {
    setConfig((prev) => { const next = { ...prev, [key]: value }; localStorage.setItem("aworkpro_conf", JSON.stringify(next)); return next; });
  }, []);

  const toggleItem = useCallback((idx: number) => {
    setReportItems((prev) => { const next = [...prev]; next[idx] = { ...next[idx], reportInclude: !next[idx].reportInclude }; return next; });
    setTimeout(() => saveLayout(), 50);
  }, [saveLayout]);

  /* ── Drag & Drop ── */
  const handleDragStart = useCallback((e: React.DragEvent, idx: number) => { dragIdxRef.current = idx; (e.target as HTMLElement).classList.add("dragging"); }, []);
  const handleDragEnd = useCallback((e: React.DragEvent) => { (e.target as HTMLElement).classList.remove("dragging"); document.querySelectorAll(".drag-over").forEach((el) => el.classList.remove("drag-over")); }, []);
  const handleDragOver = useCallback((e: React.DragEvent) => { e.preventDefault(); (e.currentTarget as HTMLElement).classList.add("drag-over"); }, []);
  const handleDragLeave = useCallback((e: React.DragEvent) => { (e.currentTarget as HTMLElement).classList.remove("drag-over"); }, []);
  const handleDrop = useCallback((e: React.DragEvent, dropIdx: number) => {
    e.preventDefault(); (e.currentTarget as HTMLElement).classList.remove("drag-over");
    const fromIdx = dragIdxRef.current; if (fromIdx === null || fromIdx === dropIdx) return;
    setReportItems((prev) => { const next = [...prev]; const [moved] = next.splice(fromIdx, 1); next.splice(dropIdx, 0, moved); return next; });
    dragIdxRef.current = null; setTimeout(() => saveLayout(), 50);
  }, [saveLayout]);

  const addGroup = useCallback(() => {
    const title = prompt("Nhập tên nhóm mới (VD: Công việc phát sinh):"); if (!title) return;
    setReportItems((prev) => [...prev, { id: "grp_" + Date.now(), title, isGroup: true, reportInclude: true }]);
    setTimeout(() => saveLayout(), 50);
  }, [saveLayout]);

  const deleteGroup = useCallback((idx: number) => { setReportItems((prev) => prev.filter((_, i) => i !== idx)); setTimeout(() => saveLayout(), 50); }, [saveLayout]);
  const renameGroup = useCallback((idx: number, oldTitle: string) => {
    const newTitle = prompt("Sửa tên nhóm:", oldTitle); if (!newTitle) return;
    setReportItems((prev) => { const next = [...prev]; next[idx] = { ...next[idx], title: newTitle }; return next; });
    setTimeout(() => saveLayout(), 50);
  }, [saveLayout]);

  const generateSuggestions = useCallback(() => {
    const activeTasks = reportItems.filter((i) => !i.isGroup && i.reportInclude);
    const overdue = activeTasks.filter((t) => t.status === "overdue").length;
    const completed = activeTasks.filter((t) => t.status === "completed").length;
    setSuggestions(`Báo cáo tháng ${selMonth + 1}:\n- Hoàn thành: ${completed} công việc.\n- Tồn đọng/Quá hạn: ${overdue} công việc.\n- Kiến nghị: Đảm bảo tiến độ cho các công việc trọng tâm tháng sau.`);
  }, [reportItems, selMonth]);

  /* ── Print ── */
  const handlePrint = useCallback(() => {
    const monthLabel = selMonth + 1;
    const now = new Date();
    const dateStr = `Tp.HCM, ngày ${now.getDate()} tháng ${now.getMonth() + 1} năm ${now.getFullYear()}`;
    let stt = 1; let tableRowsHtml = "";
    reportItems.forEach((item, idx) => {
      if (item.isGroup) {
        const nextGroupIdx = reportItems.findIndex((x, i) => i > idx && x.isGroup);
        const sliceEnd = nextGroupIdx === -1 ? reportItems.length : nextGroupIdx;
        const children = reportItems.slice(idx + 1, sliceEnd);
        if (children.some((c) => c.reportInclude) || item.reportInclude) {
          tableRowsHtml += `<tr><td colspan="5" class="group-cell">${item.title}</td></tr>`;
        }
      } else if (item.reportInclude) {
        const d1 = item.startDate ? new Date(item.startDate).toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit" }) : "";
        const d2 = item.endDate ? new Date(item.endDate).toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit" }) : "";
        const desc = (item.description || "").replace(/- /g, "• ").replace(/\n/g, "<br>");
        tableRowsHtml += `<tr><td class="col-stt">${stt++}</td><td class="col-desc"><b>${item.title}</b>${desc ? `<div class="desc-text">${desc}</div>` : ""}</td><td class="col-date">${d1}</td><td class="col-date">${d2}</td><td class="col-note">${item.collaborator || ""}</td></tr>`;
      }
    });
    const printHtml = `<!DOCTYPE html><html lang="vi"><head><meta charset="UTF-8"><title>Báo cáo tháng ${monthLabel}/${selYear}</title><style>@page{size:A4;margin:20mm}*{margin:0;padding:0;box-sizing:border-box}body{font-family:'Times New Roman',serif;font-size:12pt;color:#000;padding:0}.header{display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:16px}.header-left{text-align:center}.header-left .unit{font-weight:700;text-transform:uppercase}.header-left .dept{font-weight:700;text-decoration:underline}.header-right{text-align:center}.header-right .country{font-weight:700}.header-right .motto{font-weight:700;text-decoration:underline}.meta{display:flex;justify-content:space-between;font-style:italic;margin-bottom:16px}.title{text-align:center;font-weight:700;font-size:14pt;margin-bottom:8px;text-transform:uppercase}.recipient{text-align:center;font-weight:700;font-size:12pt;margin-bottom:20px}.section-title{font-weight:700;margin-bottom:8px}table{width:100%;border-collapse:collapse;border:1px solid #000;margin-bottom:20px;font-size:11pt}th{border:1px solid #000;padding:6px;background:#f3f4f6;font-weight:700;-webkit-print-color-adjust:exact;print-color-adjust:exact}td{border:1px solid #000;padding:6px;vertical-align:top}.col-stt{width:40px;text-align:center}.col-desc{text-align:justify}.col-date{width:96px;text-align:center;font-size:10pt}.col-note{width:112px;text-align:center;font-size:10pt}.group-cell{font-weight:700;background:#f8fafc;text-align:left;-webkit-print-color-adjust:exact;print-color-adjust:exact}.desc-text{font-size:10pt;margin-top:4px}tr{page-break-inside:avoid}.suggest-text{white-space:pre-wrap;padding-left:16px;margin-bottom:32px;text-align:justify}.signatures{display:flex;justify-content:space-between;margin-top:40px;page-break-inside:avoid}.sig-block{text-align:center;flex:1}.sig-title{font-weight:700}.sig-hint{font-style:italic;margin-bottom:64px}.sig-name{font-weight:700}</style></head><body><div class="header"><div class="header-left"><p class="unit">${config.unit}</p><p class="dept">${config.dept}</p></div><div class="header-right"><p class="country">CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</p><p class="motto">Độc lập - Tự do - Hạnh phúc</p></div></div><div class="meta"><p>Số: ${monthLabel}/${config.suffix}</p><p>${dateStr}</p></div><h1 class="title">BÁO CÁO CÔNG VIỆC THÁNG ${monthLabel}/${selYear}</h1><p class="recipient">Kính gửi: ${config.recipient}</p><p class="section-title">I. Nội dung chi tiết:</p><table><thead><tr><th class="col-stt">STT</th><th class="col-desc">Nội dung công việc</th><th class="col-date">Bắt đầu</th><th class="col-date">Kết thúc</th><th class="col-note">Ghi chú/Phối hợp</th></tr></thead><tbody>${tableRowsHtml}</tbody></table><p class="section-title">II. Đề xuất/Kiến nghị:</p><div class="suggest-text">${suggestions || "Không có."}</div><div class="signatures"><div class="sig-block" style="visibility:${config.showApprover ? "visible" : "hidden"}"><p class="sig-title">${config.approverTitle}</p><p class="sig-hint">(Ký, họ tên)</p><p class="sig-name">${config.approverName}</p></div><div class="sig-block"><p class="sig-title">${config.creatorTitle}</p><p class="sig-hint">(Ký, họ tên)</p><p class="sig-name">${config.creatorName}</p></div></div></body></html>`;
    const printWindow = window.open("", "_blank");
    if (printWindow) { printWindow.document.write(printHtml); printWindow.document.close(); printWindow.focus(); printWindow.onload = () => printWindow.print(); setTimeout(() => printWindow.print(), 500); }
  }, [reportItems, selMonth, selYear, config, suggestions]);

  /* ── Computed values for preview ── */
  const now = new Date();
  const previewRows = useMemo(() => {
    let stt = 1; const rows: React.ReactNode[] = [];
    reportItems.forEach((item, idx) => {
      if (item.isGroup) {
        const nextGroupIdx = reportItems.findIndex((x, i) => i > idx && x.isGroup);
        const sliceEnd = nextGroupIdx === -1 ? reportItems.length : nextGroupIdx;
        const children = reportItems.slice(idx + 1, sliceEnd);
        if (children.some((c) => c.reportInclude) || item.reportInclude) {
          rows.push(<tr key={`group-${item.id}-${idx}`}><td colSpan={5} className="rp-table-cell rp-group-cell">{item.title}</td></tr>);
        }
      } else if (item.reportInclude) {
        const d1 = item.startDate ? new Date(item.startDate).toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit" }) : "";
        const d2 = item.endDate ? new Date(item.endDate).toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit" }) : "";
        const desc = (item.description || "").replace(/- /g, "• ").replace(/\n/g, "<br>");
        rows.push(<tr key={`task-${item.id}-${idx}`}><td className="rp-table-cell rp-col-stt">{stt++}</td><td className="rp-table-cell rp-col-desc"><b>{item.title}</b>{desc && <div className="rp-desc-text">{desc}</div>}</td><td className="rp-table-cell rp-col-date">{d1}</td><td className="rp-table-cell rp-col-date">{d2}</td><td className="rp-table-cell rp-col-note">{item.collaborator || ""}</td></tr>);
      }
    });
    return rows;
  }, [reportItems]);

  const activeCount = useMemo(() => {
    return reportItems.filter((i) => !i.isGroup && i.reportInclude).length;
  }, [reportItems]);

  /* ── Render ── */
  return (
    <div className="rp-root">
      {/* ═══ TOP TOOLBAR ═══ */}
      <header className="rp-toolbar">
        <div className="rp-toolbar-left">
          {/* Customize Drawer Toggle Button */}
          <button
            className="rp-btn-customize"
            onClick={() => setPanelOpen(true)}
            type="button"
            title="Mở bảng tùy chỉnh nội dung báo cáo"
          >
            <svg width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 6V4m0 2a2 2 0 100 4m0-4a2 2 0 110 4m-6 8a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4m6 6v10m6-2a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4" />
            </svg>
            <span>Tùy chỉnh</span>
            <span className="rp-customize-badge" title={`${activeCount} công việc được đưa vào báo cáo`}>
              {activeCount}
            </span>
          </button>

          <div className="rp-toolbar-divider" />

          {/* Quick Month & Year Picker */}
          <div className="rp-toolbar-date">
            <svg className="rp-toolbar-date-icon" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <rect x="3" y="4" width="18" height="18" rx="2" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              <line x1="16" y1="2" x2="16" y2="6" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              <line x1="8" y1="2" x2="8" y2="6" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              <line x1="3" y1="10" x2="21" y2="10" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <select
              className="rp-toolbar-select"
              value={selMonth}
              onChange={(e) => setSelMonth(Number(e.target.value))}
              aria-label="Chọn tháng báo cáo"
            >
              {MONTHS.map((m, i) => (<option key={i} value={i}>{m}</option>))}
            </select>
            <select
              className="rp-toolbar-select"
              value={selYear}
              onChange={(e) => setSelYear(Number(e.target.value))}
              aria-label="Chọn năm báo cáo"
            >
              {Array.from({ length: 8 }, (_, i) => 2023 + i).map((y) => (<option key={y} value={y}>{y}</option>))}
            </select>
            <button
              className="rp-btn-icon-toolbar"
              onClick={() => fetchData(true)}
              type="button"
              title="Tải lại dữ liệu mới nhất từ Firestore"
            >
              <svg width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
              </svg>
            </button>
          </div>
        </div>

        <div className="rp-toolbar-right">
          {/* Zoom Group */}
          <div className="rp-zoom-group">
            <button
              className="rp-zoom-btn"
              onClick={() => setZoom((z) => Math.max(0.5, Number((z - 0.1).toFixed(1))))}
              title="Thu nhỏ xem trước"
              type="button"
            >
              −
            </button>
            <span
              className="rp-zoom-value"
              onClick={() => setZoom(1)}
              title="Nhấp để đặt lại tỉ lệ 100%"
            >
              {Math.round(zoom * 100)}%
            </span>
            <button
              className="rp-zoom-btn"
              onClick={() => setZoom((z) => Math.min(1.5, Number((z + 0.1).toFixed(1))))}
              title="Phóng to xem trước"
              type="button"
            >
              +
            </button>
          </div>

          <div className="rp-toolbar-divider" />

          {/* Quick Print Button */}
          <button
            className="rp-btn-print-toolbar"
            onClick={handlePrint}
            type="button"
            title="In hoặc xuất PDF theo thể thức Nghị định 30/2020/NĐ-CP"
          >
            <svg width="17" height="17" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm7-8a2 2 0 11-4 0 2 2 0 014 0z" />
            </svg>
            <span>In báo cáo</span>
          </button>
        </div>
      </header>

      {/* ═══ FLOATING CUSTOMIZE DRAWER ═══ */}
      <div
        className={`rp-panel-overlay${panelOpen ? " rp-panel-open" : ""}`}
        onClick={() => setPanelOpen(false)}
      />
      
      <aside className={`rp-panel${panelOpen ? " rp-panel-open" : ""}`}>
        <div className="rp-panel-header">
          <h2 className="rp-panel-header-title">Tùy chỉnh báo cáo</h2>
          <button
            className="rp-panel-close-btn"
            onClick={() => setPanelOpen(false)}
            type="button"
            title="Đóng bảng tùy chỉnh"
          >
            <svg width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div className="rp-panel-body">
          {/* Section 1: Content Manager (Drag & Drop) */}
          <div className="rp-section-box">
            <div className="rp-section-header">
              <span className="rp-section-label">
                Nội dung báo cáo ({activeCount} mục)
              </span>
              <button className="rp-link-btn" onClick={addGroup} type="button">
                + Thêm nhóm
              </button>
            </div>
            <div className="rp-sort-container">
              <div className="rp-sort-list">
                {loading ? (
                  <div className="rp-empty-msg">Đang tải danh sách...</div>
                ) : reportItems.length === 0 ? (
                  <div className="rp-empty-msg">Không có dữ liệu cho tháng này.</div>
                ) : (
                  reportItems.map((item, idx) => (
                    <div
                      key={`${item.id}-${idx}`}
                      className={`rp-sort-item ${item.isGroup ? "rp-sort-group" : ""} ${!item.reportInclude ? "rp-sort-excluded" : ""}`}
                      draggable
                      onDragStart={(e) => handleDragStart(e, idx)}
                      onDragEnd={handleDragEnd}
                      onDragOver={handleDragOver}
                      onDragLeave={handleDragLeave}
                      onDrop={(e) => handleDrop(e, idx)}
                    >
                      <svg className="rp-grip-icon" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 8h16M4 16h16" />
                      </svg>
                      <input
                        type="checkbox"
                        className="rp-checkbox"
                        checked={item.reportInclude}
                        onChange={() => toggleItem(idx)}
                        aria-label={`Bật/tắt ${item.title}`}
                      />
                      <span
                        className={`rp-item-title ${!item.reportInclude ? "rp-line-through" : ""}`}
                        onClick={item.isGroup ? () => renameGroup(idx, item.title) : undefined}
                        style={item.isGroup ? { cursor: "pointer" } : undefined}
                        title={item.isGroup ? "Nhấp để đổi tên nhóm" : item.title}
                      >
                        {item.title}
                      </span>
                      {item.isGroup && (
                        <button
                          className="rp-delete-btn"
                          onClick={() => deleteGroup(idx)}
                          type="button"
                          title="Xóa nhóm này"
                        >
                          ×
                        </button>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
            <p className="rp-hint">Kéo thả để sắp xếp thứ tự. Bỏ chọn để ẩn khỏi báo cáo.</p>
          </div>

          {/* Section 2: Configuration Accordion */}
          <div className="rp-config-section">
            <button
              className="rp-config-toggle"
              onClick={() => setConfigOpen(!configOpen)}
              type="button"
            >
              <span>Thông tin chung & Người ký</span>
              <svg
                width="16"
                height="16"
                style={{ transform: configOpen ? "rotate(180deg)" : "rotate(0deg)", transition: "transform 0.2s ease" }}
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7" />
              </svg>
            </button>
            {configOpen && (
              <div className="rp-config-panel">
                <div className="rp-form-group">
                  <label className="rp-form-label">Tên đơn vị (dòng 1)</label>
                  <input
                    className="rp-input"
                    placeholder="Tên đơn vị (dòng 1)"
                    value={config.unit}
                    onChange={(e) => updateConfig("unit", e.target.value)}
                  />
                </div>

                <div className="rp-form-group">
                  <label className="rp-form-label">Tên bộ phận (dòng 2)</label>
                  <input
                    className="rp-input"
                    placeholder="Tên bộ phận (dòng 2)"
                    value={config.dept}
                    onChange={(e) => updateConfig("dept", e.target.value)}
                  />
                </div>

                <div className="rp-form-group">
                  <label className="rp-form-label">Nơi nhận (Kính gửi)</label>
                  <input
                    className="rp-input"
                    placeholder="Kính gửi (Nơi nhận)"
                    value={config.recipient}
                    onChange={(e) => updateConfig("recipient", e.target.value)}
                  />
                </div>

                <div className="rp-form-group">
                  <label className="rp-form-label">Số hiệu văn bản (vd: BC-TV)</label>
                  <input
                    className="rp-input"
                    placeholder="Số hiệu văn bản (vd: BC-TV)"
                    value={config.suffix}
                    onChange={(e) => updateConfig("suffix", e.target.value)}
                  />
                </div>

                <div className="rp-config-divider" />
                <p className="rp-sub-label">Người ký duyệt</p>
                <label className="rp-check-label">
                  <input
                    type="checkbox"
                    checked={config.showApprover}
                    onChange={(e) => updateConfig("showApprover", e.target.checked)}
                  />
                  <span>Hiển thị phần ký duyệt</span>
                </label>
                <input
                  className="rp-input"
                  placeholder="Chức danh duyệt"
                  value={config.approverTitle}
                  onChange={(e) => updateConfig("approverTitle", e.target.value)}
                />
                <input
                  className="rp-input"
                  placeholder="Tên người duyệt"
                  value={config.approverName}
                  onChange={(e) => updateConfig("approverName", e.target.value)}
                />

                <div className="rp-config-divider" />
                <p className="rp-sub-label">Người lập báo cáo</p>
                <input
                  className="rp-input"
                  placeholder="Chức danh lập"
                  value={config.creatorTitle}
                  onChange={(e) => updateConfig("creatorTitle", e.target.value)}
                />
                <input
                  className="rp-input"
                  placeholder="Tên người lập"
                  value={config.creatorName}
                  onChange={(e) => updateConfig("creatorName", e.target.value)}
                />
              </div>
            )}
          </div>

          {/* Section 3: Suggestions */}
          <div className="rp-suggest-section">
            <div className="rp-section-header">
              <span className="rp-section-label">Đề xuất / Kiến nghị</span>
              <button className="rp-link-btn" onClick={generateSuggestions} type="button">
                ✨ Gợi ý tự động
              </button>
            </div>
            <textarea
              className="rp-textarea"
              rows={4}
              placeholder="Nhập nội dung đề xuất hoặc bấm 'Gợi ý tự động'..."
              value={suggestions}
              onChange={(e) => setSuggestions(e.target.value)}
            />
          </div>
        </div>

        <div className="rp-panel-footer">
          <button
            className="rp-btn-print-toolbar"
            style={{ width: "100%", justifyContent: "center" }}
            onClick={handlePrint}
            type="button"
          >
            <svg width="17" height="17" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm7-8a2 2 0 11-4 0 2 2 0 014 0z" />
            </svg>
            <span>In báo cáo</span>
          </button>
        </div>
      </aside>

      {/* ═══ MAIN PREVIEW CANVAS ═══ */}
      <main className="rp-main">
        <div
          className="rp-paper-wrapper"
          style={{ transform: `scale(${zoom})` }}
        >
          <div className="rp-a4-paper">
            {loading ? (
              <div className="rp-skeleton">
                <div className="rp-skel-row">
                  <div className="rp-skel-box rp-skel-sm" />
                  <div className="rp-skel-box rp-skel-md" />
                </div>
                <div className="rp-skel-box rp-skel-lg" />
                <div className="rp-skel-box rp-skel-full" />
                <div className="rp-skel-box rp-skel-full" />
                <div className="rp-skel-box rp-skel-full" />
              </div>
            ) : (
              <div className="rp-paper-content">
                <div className="rp-paper-header">
                  <div className="rp-header-left">
                    <p className="rp-header-unit">{config.unit}</p>
                    <p className="rp-header-dept">{config.dept}</p>
                  </div>
                  <div className="rp-header-right">
                    <p className="rp-header-country">CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</p>
                    <p className="rp-header-motto">Độc lập - Tự do - Hạnh phúc</p>
                  </div>
                </div>

                <div className="rp-paper-meta">
                  <p>Số: {selMonth + 1}/{config.suffix}</p>
                  <p>Tp.HCM, ngày {now.getDate()} tháng {now.getMonth() + 1} năm {now.getFullYear()}</p>
                </div>

                <h1 className="rp-paper-title">
                  BÁO CÁO CÔNG VIỆC THÁNG {selMonth + 1}/{selYear}
                </h1>

                <p className="rp-paper-recipient">Kính gửi: {config.recipient}</p>

                <div className="rp-paper-body">
                  <p className="rp-section-title">I. Nội dung chi tiết:</p>
                  <table className="rp-print-table">
                    <thead>
                      <tr>
                        <th className="rp-th-stt">STT</th>
                        <th className="rp-th-desc">Nội dung công việc</th>
                        <th className="rp-th-date">Bắt đầu</th>
                        <th className="rp-th-date">Kết thúc</th>
                        <th className="rp-th-note">Ghi chú/Phối hợp</th>
                      </tr>
                    </thead>
                    <tbody>{previewRows}</tbody>
                  </table>

                  <p className="rp-section-title">II. Đề xuất/Kiến nghị:</p>
                  <div className="rp-suggest-text">{suggestions || "Không có."}</div>

                  <div className="rp-signatures">
                    <div className="rp-sig-block" style={{ visibility: config.showApprover ? "visible" : "hidden" }}>
                      <p className="rp-sig-title">{config.approverTitle}</p>
                      <p className="rp-sig-hint">(Ký, họ tên)</p>
                      <p className="rp-sig-name">{config.approverName}</p>
                    </div>
                    <div className="rp-sig-block">
                      <p className="rp-sig-title">{config.creatorTitle}</p>
                      <p className="rp-sig-hint">(Ký, họ tên)</p>
                      <p className="rp-sig-name">{config.creatorName}</p>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}