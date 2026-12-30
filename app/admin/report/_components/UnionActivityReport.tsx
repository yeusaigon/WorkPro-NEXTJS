"use client";

import "../report.css";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { addDoc, collection, getDocs } from "firebase/firestore";
import { getFirebaseDb } from "@/lib/firebase";
import {
  type UnionActivityItem,
  type UnionMember,
  buildUnionReportString,
} from "@/lib/union-report-helpers";

interface UnionActivityReportProps {
  user: any;
  selMonth: number; // 0-11
  setSelMonth: (m: number) => void;
  selYear: number;
  setSelYear: (y: number) => void;
  showToast: (message: string, type?: "success" | "error" | "warning" | "info") => void;
}

const MONTH_LABELS = [
  "Tháng 1", "Tháng 2", "Tháng 3", "Tháng 4", "Tháng 5", "Tháng 6",
  "Tháng 7", "Tháng 8", "Tháng 9", "Tháng 10", "Tháng 11", "Tháng 12"
];

const CATEGORY_TABS = [
  { id: "all", label: "Tất cả" },
  { id: "sinh_hoat", label: "Sinh hoạt" },
  { id: "cham_lo", label: "Chăm lo" },
  { id: "phong_trao", label: "Phong trào" },
  { id: "thi_dua", label: "Thi đua" },
];

export default function UnionActivityReport({
  user,
  selMonth,
  setSelMonth,
  selYear,
  setSelYear,
  showToast,
}: UnionActivityReportProps) {
  const db = useMemo(() => getFirebaseDb(), []);
  const unionMonth = selMonth + 1;
  const unionYear = selYear;

  const [loading, setLoading] = useState(false);
  const [isExportingWord, setIsExportingWord] = useState(false);
  const [isExportingExcel, setIsExportingExcel] = useState(false);
  const [isPushingToTasks, setIsPushingToTasks] = useState(false);
  const [periodScope, setPeriodScope] = useState<"month" | "year">("month");
  const isFullYear = periodScope === "year";
  const periodTitle = isFullYear ? `Năm ${unionYear}` : `Tháng ${unionMonth}/${unionYear}`;

  const [activities, setActivities] = useState<UnionActivityItem[]>([]);
  const [members, setMembers] = useState<UnionMember[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [catFilter, setCatFilter] = useState<string>("all");

  // Document custom options
  const [signName, setSignName] = useState("");
  const [nextMonthPlan, setNextMonthPlan] = useState("");
  const [notes, setNotes] = useState("");
  const [docDate, setDocDate] = useState(`TP. Hồ Chí Minh, ngày 02 tháng ${String(unionMonth === 12 ? 1 : unionMonth + 1).padStart(2, "0")} năm ${unionMonth === 12 ? unionYear + 1 : unionYear}`);

  // Sub-tabs: "list" | "preview" | "config"
  const [subTab, setSubTab] = useState<"list" | "preview" | "config">("list");

  // Load activities from Firestore
  const loadData = useCallback(async () => {
    if (!user) return;
    setSignName((prev) => prev || user.displayName || (user.email ? user.email.split("@")[0] : ""));
    setLoading(true);
    try {
      // 1. Activities
      const actCol = collection(db, "users", user.uid, "union_activities");
      const actSnap = await getDocs(actCol);
      const list: UnionActivityItem[] = [];

      actSnap.docs.forEach((d) => {
        const data = d.data();
        const matchPeriod = isFullYear
          ? data.year === unionYear
          : data.year === unionYear && data.month === unionMonth;
        if (matchPeriod) {
          list.push({
            id: d.id,
            title: data.title,
            date: data.date,
            month: typeof data.month === "number" ? data.month : undefined,
            category: data.category,
            categoryLabel: data.categoryLabel,
            cost: data.cost,
            notes: data.notes,
            status: data.status || "done",
          });
        }
      });
      list.sort((a, b) => (b.date || "").localeCompare(a.date || ""));
      setActivities(list);
      setSelectedIds(new Set(list.map((it) => it.id)));

      // 2. Members
      const memCol = collection(db, "users", user.uid, "union_members");
      const memSnap = await getDocs(memCol);
      const memList: UnionMember[] = [];
      memSnap.docs.forEach((d) => {
        const data = d.data();
        memList.push({
          id: d.id,
          name: data.name,
          gender: data.gender || "Nam",
          title: data.title || "",
          birthday: data.birthday || "",
          paidFee: data.paidFee ?? true,
          isPartyMember: data.isPartyMember ?? false,
        });
      });
      setMembers(memList);
    } catch (err) {
      console.error("Lỗi tải dữ liệu công đoàn:", err);
      showToast("Không thể tải hoạt động công đoàn từ hệ thống.", "error");
    } finally {
      setLoading(false);
    }
  }, [db, user, unionYear, unionMonth, isFullYear, showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Filtered items
  const filteredActivities = useMemo(() => {
    if (catFilter === "all") return activities;
    return activities.filter((a) => a.category === catFilter);
  }, [activities, catFilter]);

  // Toggle selection
  const handleToggle = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleToggleAll = (selectAll: boolean) => {
    if (selectAll) {
      setSelectedIds(new Set(filteredActivities.map((a) => a.id)));
    } else {
      setSelectedIds(new Set());
    }
  };

  // Build report string for Section I.5
  const selectedList = useMemo(() => {
    return activities.filter((a) => selectedIds.has(a.id));
  }, [activities, selectedIds]);

  const previewString = useMemo(() => {
    return buildUnionReportString(selectedList);
  }, [selectedList]);

  // Copy report string
  const handleCopy = () => {
    if (!previewString) {
      showToast("Chưa có hoạt động công đoàn nào được chọn.", "warning");
      return;
    }
    navigator.clipboard.writeText(previewString);
    showToast("Đã sao chép nội dung báo cáo công đoàn vào bộ nhớ tạm!", "success");
  };

  // Push to Personal Monthly Tasks (Section I.5)
  const handlePushToTasks = async () => {
    if (!user) {
      showToast("Vui lòng đăng nhập để lưu vào công việc cá nhân.", "warning");
      return;
    }
    if (selectedList.length === 0) {
      showToast("Chưa chọn hoạt động công đoàn nào để nạp.", "warning");
      return;
    }

    setIsPushingToTasks(true);
    let count = 0;
    try {
      const tasksCol = collection(db, "users", user.uid, "tasks");
      for (const act of selectedList) {
        const parts = act.date.split("/");
        const isoDate = parts.length === 3 ? `${parts[2]}-${parts[1]}-${parts[0]}` : "";

        await addDoc(tasksCol, {
          title: `Công tác Công đoàn: ${act.title}`,
          category: "cong_doan",
          status: "done",
          startDate: isoDate,
          endDate: isoDate,
          dueDate: isoDate,
          time: "Cả ngày",
          location: "Trung tâm TT&TT",
          description: `Hoạt động Tổ Công đoàn ICC (${act.categoryLabel}). ${act.notes || ""}`.trim(),
          isRecurring: false,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        });
        count++;
      }
      showToast(`Đã nạp thành công ${count} hoạt động Công đoàn vào Báo cáo tháng Mục I.5!`, "success");
    } catch (err) {
      console.error("Lỗi nạp công đoàn:", err);
      showToast("Không thể nạp vào Báo cáo tháng.", "error");
    } finally {
      setIsPushingToTasks(false);
    }
  };

  // Export DOCX
  const handleExportDocx = async () => {
    setIsExportingWord(true);
    try {
      const totalMembers = members.length || 7;
      const femaleMembers = members.filter((m) => m.gender === "Nữ").length || 3;

      const { exportUnionReportDocx } = await import("@/lib/union-report-exporter");
      const blob = await exportUnionReportDocx({
        year: unionYear,
        month: isFullYear ? 0 : unionMonth,
        totalMembers,
        femaleMembers,
        docDate,
        signName,
        activities: selectedList,
        nextMonthPlan: nextMonthPlan
          .split("\n")
          .map((l) => l.trim())
          .filter(Boolean),
        notes,
      });

      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      const mStr = String(unionMonth).padStart(2, "0");
      a.download = isFullYear
        ? `Bao_Cao_Cong_Doan_Nam_${unionYear}.docx`
        : `Bao_Cao_Cong_Doan_Thang_${mStr}_${unionYear}.docx`;
      a.click();
      URL.revokeObjectURL(url);
      showToast(`Đã xuất file Word Báo cáo Công đoàn (${periodTitle}) thành công!`, "success");
    } catch (err) {
      console.error("Lỗi xuất file Word Công đoàn:", err);
      showToast("Có lỗi xảy ra khi tạo file Word. Vui lòng thử lại!", "error");
    } finally {
      setIsExportingWord(false);
    }
  };

  // Export Excel
  const handleExportExcel = async () => {
    setIsExportingExcel(true);
    try {
      const totalMembers = members.length || 7;
      const femaleMembers = members.filter((m) => m.gender === "Nữ").length || 3;
      const { exportUnionReportExcel } = await import("@/lib/union-report-exporter");
      const blob = await exportUnionReportExcel({
        year: unionYear,
        month: isFullYear ? 0 : unionMonth,
        totalMembers,
        femaleMembers,
        activities: selectedList,
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      const mStr = String(unionMonth).padStart(2, "0");
      a.download = isFullYear
        ? `Thong_Ke_Cong_Doan_Nam_${unionYear}.xlsx`
        : `Thong_Ke_Cong_Doan_Thang_${mStr}_${unionYear}.xlsx`;
      a.click();
      URL.revokeObjectURL(url);
      showToast(`Đã xuất file Excel Công đoàn (${periodTitle}) thành công!`, "success");
    } catch (err) {
      console.error("Lỗi xuất file Excel Công đoàn:", err);
      showToast("Có lỗi xảy ra khi tạo file Excel!", "error");
    } finally {
      setIsExportingExcel(false);
    }
  };

  const femaleCount = members.filter((m) => m.gender === "Nữ").length;

  return (
    <div className="rp-sub-module">
      {/* ── Row 1: Sub Navigation & Primary Actions ── */}
      <div className="rp-sub-nav">
        <div className="rp-sub-tabs">
          <button
            type="button"
            className={`rp-sub-tab ${subTab === "list" ? "active" : ""}`}
            onClick={() => setSubTab("list")}
          >
            <span className="rp-sub-tab-title">Danh sách hoạt động</span>
            <span className="rp-sub-tab-badge">{selectedList.length}/{activities.length}</span>
          </button>
          <button
            type="button"
            className={`rp-sub-tab ${subTab === "preview" ? "active" : ""}`}
            onClick={() => setSubTab("preview")}
          >
            <span className="rp-sub-tab-title">Tổng hợp Mục I.5</span>
          </button>
          <button
            type="button"
            className={`rp-sub-tab ${subTab === "config" ? "active" : ""}`}
            onClick={() => setSubTab("config")}
          >
            <span className="rp-sub-tab-title">Kế hoạch & Ký duyệt</span>
          </button>
        </div>

        <div className="rp-sub-toolbar-right">
          <Link href="/admin/union/" className="rp-btn-action" style={{ textDecoration: "none" }}>
            &larr; Tổ Công đoàn
          </Link>
          <button
            type="button"
            className="rp-btn-action"
            onClick={loadData}
            disabled={loading}
            title="Tải lại hoạt động công đoàn từ hệ thống"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
              <path d="M23 4v6h-6M1 20v-6h6" />
              <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15" />
            </svg>
            <span>{loading ? "Đang tải..." : "Tải lại"}</span>
          </button>

          <button
            type="button"
            className="rp-btn-action rp-btn-copy"
            onClick={handleCopy}
            disabled={!previewString}
            title="Sao chép đoạn văn tổng hợp Mục I.5 vào bộ nhớ tạm"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
              <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
              <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
            </svg>
            <span>Sao chép</span>
          </button>

          <button
            type="button"
            className="rp-btn-action rp-btn-docx"
            onClick={handleExportDocx}
            disabled={isExportingWord || selectedList.length === 0}
            title="Xuất file Word Báo cáo Công đoàn hoàn chỉnh (.docx)"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
              <polyline points="14 2 14 8 20 8" />
              <line x1="16" y1="13" x2="8" y2="13" />
              <line x1="16" y1="17" x2="8" y2="17" />
              <polyline points="10 9 9 9 8 9" />
            </svg>
            <span>{isExportingWord ? "Đang xuất..." : "Xuất Word (.docx)"}</span>
          </button>

          <button
            type="button"
            className="rp-btn-action rp-btn-download"
            onClick={handleExportExcel}
            disabled={isExportingExcel || selectedList.length === 0}
            title="Xuất file Excel thống kê hoạt động & kinh phí Công đoàn (.xlsx)"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
              <polyline points="14 2 14 8 20 8" />
              <line x1="8" y1="13" x2="16" y2="13" />
              <line x1="8" y1="17" x2="16" y2="17" />
              <line x1="10" y1="9" x2="8" y2="9" />
            </svg>
            <span>{isExportingExcel ? "Đang xuất..." : "Xuất Excel (.xlsx)"}</span>
          </button>

          <button
            type="button"
            className="rp-btn-action rp-btn-push"
            onClick={handlePushToTasks}
            disabled={isPushingToTasks || selectedList.length === 0}
            title="Nạp các hoạt động đã chọn vào Báo cáo công tác tháng (Mục I.5)"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
              <path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
              <circle cx="8.5" cy="7" r="4" />
              <line x1="20" y1="8" x2="20" y2="14" />
              <line x1="23" y1="11" x2="17" y2="11" />
            </svg>
            <span>{isPushingToTasks ? "Đang nạp..." : "+ Nạp Mục I.5"}</span>
          </button>
        </div>
      </div>

      {/* ── Row 2: Compact Filter & Period Bar ── */}
      <div className="rp-sub-toolbar">
        <div className="rp-sub-toolbar-left">
          <div className="rp-select-group">
            <select
              className="rp-select"
              value={isFullYear ? -1 : selMonth}
              onChange={(e) => {
                const val = Number(e.target.value);
                if (val === -1) {
                  setPeriodScope("year");
                } else {
                  setPeriodScope("month");
                  setSelMonth(val);
                }
              }}
              aria-label="Chọn tháng hoặc cả năm"
            >
              <option value={-1}>Cả năm (12 tháng)</option>
              {MONTH_LABELS.map((m, idx) => (
                <option key={idx} value={idx}>{m}</option>
              ))}
            </select>
            <select
              className="rp-select"
              value={selYear}
              onChange={(e) => setSelYear(Number(e.target.value))}
              aria-label="Chọn năm"
            >
              {Array.from(new Set([2024, 2025, 2026, 2027, unionYear])).sort().map((y) => (
                <option key={y} value={y}>{y}</option>
              ))}
            </select>
          </div>

          {subTab === "list" && (
            <>
              <div className="rp-toolbar-divider" />
              <div className="rp-filter-pills">
                {CATEGORY_TABS.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    className={`rp-filter-pill ${catFilter === cat.id ? "active" : ""}`}
                    onClick={() => setCatFilter(cat.id)}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>

        <div className="rp-sub-toolbar-right">
          <div className="rp-badge-info" title="Tổng số đoàn viên công đoàn và nữ">
            <span>Đoàn viên: <strong>{members.length || 7}</strong> (Nữ: <strong>{femaleCount || 3}</strong>)</span>
          </div>
        </div>
      </div>

      {/* ── Body ── */}
      <div className="rp-sub-body">
        {subTab === "list" && (
          <div className="rp-card">
            <div className="rp-card-header">
              <h3 className="rp-card-title">Hoạt động Công đoàn {periodTitle}</h3>
              <div className="rp-card-actions">
                <button
                  type="button"
                  className="rp-btn-sm"
                  onClick={() => handleToggleAll(true)}
                >
                  Chọn tất cả
                </button>
                <button
                  type="button"
                  className="rp-btn-sm"
                  onClick={() => handleToggleAll(false)}
                >
                  Bỏ chọn
                </button>
              </div>
            </div>

            {loading ? (
              <div className="rp-loading-state">
                <div className="rp-spinner" />
                <span>Đang tải danh sách hoạt động công đoàn...</span>
              </div>
            ) : filteredActivities.length === 0 ? (
              <div className="rp-empty-state">
                <span>Không có hoạt động công đoàn nào trong {periodTitle}.</span>
              </div>
            ) : (
              <div className="rp-table-wrapper">
                <table className="rp-table">
                  <thead>
                    <tr>
                      <th style={{ width: "42px", textAlign: "center" }}>#</th>
                      <th style={{ width: "120px" }}>Ngày diễn ra</th>
                      <th style={{ width: "180px" }}>Phân loại</th>
                      <th>Nội dung hoạt động</th>
                      <th style={{ width: "140px" }}>Kinh phí</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredActivities.map((act) => (
                      <tr key={act.id} className={selectedIds.has(act.id) ? "row-selected" : "row-unselected"}>
                        <td style={{ textAlign: "center" }}>
                          <input
                            type="checkbox"
                            checked={selectedIds.has(act.id)}
                            onChange={() => handleToggle(act.id)}
                          />
                        </td>
                        <td>
                          <span className="rp-tag-date">{act.date || "Trong tháng"}</span>
                        </td>
                        <td>
                          <span className="rp-tag-cat">{act.categoryLabel}</span>
                        </td>
                        <td>
                          <span className="rp-event-title">{act.title}</span>
                          {act.notes && <span className="rp-event-sub">{act.notes}</span>}
                        </td>
                        <td>
                          <span className="rp-text-muted">
                            {act.cost ? `${act.cost.toLocaleString("vi-VN")} đ` : "Theo định mức"}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {subTab === "preview" && (
          <div className="rp-card">
            <div className="rp-card-header">
              <h3 className="rp-card-title">Văn bản Tổng hợp Công đoàn (Mục I.5)</h3>
              <div className="rp-card-actions">
                <button
                  type="button"
                  className="rp-btn-sm rp-btn-primary"
                  onClick={handleCopy}
                  disabled={!previewString}
                >
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
                    <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                  </svg>
                  <span>Sao chép</span>
                </button>
              </div>
            </div>

            <div className="rp-summary-config-bar">
              <div className="rp-summary-stats-badge">
                <span>Đã chọn <strong>{selectedList.length}</strong> hoạt động</span>
              </div>
            </div>

            <textarea
              className="rp-textarea"
              rows={12}
              value={previewString}
              readOnly
              placeholder="Chưa có hoạt động công đoàn nào được chọn..."
            />
          </div>
        )}

        {subTab === "config" && (
          <div className="rp-grid-2">
            <div className="rp-card">
              <h3 className="rp-card-title">Kế hoạch công tác Công đoàn tháng tới</h3>
              <div className="rp-form-group">
                <label className="rp-form-label">Kế hoạch tháng tới:</label>
                <textarea
                  className="rp-textarea-sm"
                  rows={8}
                  placeholder="Nhập kế hoạch công đoàn tháng sau (mỗi dòng một đầu việc)..."
                  value={nextMonthPlan}
                  onChange={(e) => setNextMonthPlan(e.target.value)}
                />
              </div>
            </div>

            <div className="rp-card">
              <h3 className="rp-card-title">Ký duyệt & Ngày tháng văn bản</h3>
              <div className="rp-form-group">
                <label className="rp-form-label">Tổ trưởng Công đoàn ký tên:</label>
                <input
                  type="text"
                  className="rp-input"
                  value={signName}
                  onChange={(e) => setSignName(e.target.value)}
                />
              </div>

              <div className="rp-form-group">
                <label className="rp-form-label">Ngày tháng văn bản:</label>
                <input
                  type="text"
                  className="rp-input"
                  value={docDate}
                  onChange={(e) => setDocDate(e.target.value)}
                />
              </div>

              <div className="rp-form-group">
                <label className="rp-form-label">Ghi chú bổ sung:</label>
                <textarea
                  className="rp-textarea-sm"
                  rows={3}
                  placeholder="Ghi chú thêm trong file Word (nếu có)..."
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
