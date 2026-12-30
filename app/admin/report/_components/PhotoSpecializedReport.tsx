"use client";

import "../report.css";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { collection, doc, getDocs, query, where, writeBatch } from "firebase/firestore";
import { getFirebaseDb } from "@/lib/firebase";
import {
  fetchMonthEventsFromGoogleSheet,
  fetchYearEventsFromGoogleSheet,
  processPhotoEvents,
  buildPhotoReportParagraph,
  type PhotoGroupedItem,
} from "@/lib/photo-sheet-fetcher";
import type { PhotoReportConfig } from "@/lib/photo-report-exporter";
import { findMatchingAlbum, type ICCPhotoAlbum } from "@/lib/photo-matcher";
import { fetchLiveIccAlbums } from "@/lib/live-data-fetcher";
import {
  subscribePhotoBookingsAdmin,
  type PhotoBookingRecord,
} from "@/lib/photo-booking-service";

interface PhotoSpecializedReportProps {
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

export default function PhotoSpecializedReport({
  user,
  selMonth,
  setSelMonth,
  selYear,
  setSelYear,
  showToast,
}: PhotoSpecializedReportProps) {
  const db = useMemo(() => getFirebaseDb(), []);

  // Convert selMonth (0-11) to photoMonth (1-12)
  const photoMonth = selMonth + 1;
  const photoYear = selYear;

  const [loading, setLoading] = useState(false);
  const [isExportingWord, setIsExportingWord] = useState(false);
  const [isExportingExcel, setIsExportingExcel] = useState(false);
  const [isPushingToTasks, setIsPushingToTasks] = useState(false);
  const [periodScope, setPeriodScope] = useState<"month" | "year">("month");
  const isFullYear = periodScope === "year";
  const periodLabel = isFullYear ? `Năm ${photoYear}` : `Tháng ${photoMonth}/${photoYear}`;
  const reportMonthArg = isFullYear ? 0 : photoMonth;

  // Data states
  const photoAlbumsRef = useRef<ICCPhotoAlbum[]>([]);
  const [webPhotoBookings, setWebPhotoBookings] = useState<PhotoBookingRecord[]>([]);

  useEffect(() => {
    const unsub = subscribePhotoBookingsAdmin(setWebPhotoBookings, () => undefined);
    return () => unsub();
  }, []);

  const webBookingPeriodItems = useMemo(() => {
    const prefix = isFullYear
      ? `${photoYear}-`
      : `${photoYear}-${String(photoMonth).padStart(2, "0")}`;
    return webPhotoBookings
      .filter((b) => b.date?.startsWith(prefix))
      .sort((a, b) => a.date.localeCompare(b.date));
  }, [webPhotoBookings, photoMonth, photoYear, isFullYear]);

  const webBookingMonthStats = useMemo(() => {
    const inPeriod = webBookingPeriodItems;
    return {
      total: inPeriod.length,
      approvedOrCompleted: inPeriod.filter((b) => b.status === "approved" || b.status === "completed").length,
      completedWithAlbum: inPeriod.filter((b) => b.status === "completed" || Boolean(b.albumUrl)).length,
    };
  }, [webBookingPeriodItems]);
  const [groupedItems, setGroupedItems] = useState<PhotoGroupedItem[]>([]);
  const [photoParagraph, setPhotoParagraph] = useState("");
  const [includeLinks, setIncludeLinks] = useState(false);

  // Filters
  const [albumFilter, setAlbumFilter] = useState<"all" | "matched" | "unmatched">("all");
  const [searchTerm, setSearchTerm] = useState("");

  // Document metadata & custom sections
  const [authorName, setAuthorName] = useState(user?.displayName || "Hà Hữu Tài");
  const [authorTitle, setAuthorTitle] = useState("Chuyên viên Nhiếp ảnh");
  const [docDate, setDocDate] = useState(
    `TP. Hồ Chí Minh, ngày 02 tháng ${String(photoMonth === 12 ? 1 : photoMonth + 1).padStart(2, "0")} năm ${photoMonth === 12 ? photoYear + 1 : photoYear}`
  );
  const [otherActivities, setOtherActivities] = useState("");
  const [nextMonthPlan, setNextMonthPlan] = useState("");
  const [suggestions, setSuggestions] = useState("");

  // Sub-tabs: "events" | "paragraph" | "sections"
  const [activeTab, setActiveTab] = useState<"events" | "paragraph" | "sections">("events");

  const attachAlbumMatches = useCallback(
    (items: PhotoGroupedItem[], albums: ICCPhotoAlbum[]): PhotoGroupedItem[] => {
      if (albums.length === 0) return items;
      return items.map((it) => {
        const firstDate = it.dates[0] || `${photoYear}-${String(photoMonth).padStart(2, "0")}-01`;
        const match = findMatchingAlbum(it.title, firstDate, albums);
        if (match.matchedAlbum) {
          return {
            ...it,
            photo_link: match.matchedAlbum.photo_link,
            web_link: match.matchedAlbum.web_link,
            photo_count: match.matchedAlbum.photo_count,
            matched_album_title: match.matchedAlbum.title,
          };
        }
        return it;
      });
    },
    [photoMonth, photoYear]
  );

  // Load Photo Albums once (Live WP API + GitHub Raw) and re-match any already scanned items
  useEffect(() => {
    let isMounted = true;
    async function loadAlbums() {
      try {
        const { albums: data } = await fetchLiveIccAlbums();
        if (!isMounted || data.length === 0) return;
        photoAlbumsRef.current = data;
        setGroupedItems((prev) => {
          if (prev.length === 0) return prev;
          const matched = attachAlbumMatches(prev, data);
          setPhotoParagraph(buildPhotoReportParagraph(matched, reportMonthArg, photoYear, includeLinks));
          return matched;
        });
      } catch (err) {
        console.warn("Không thể tải icc_photos.json:", err);
      }
    }
    loadAlbums();
    return () => {
      isMounted = false;
    };
  }, [attachAlbumMatches, reportMonthArg, photoYear, includeLinks]);

  // Scan month or full-year events from Google Sheet (all staff)
  const handleScanEvents = useCallback(
    async (notify = true) => {
      setLoading(true);
      try {
        const rawEvents = isFullYear
          ? await fetchYearEventsFromGoogleSheet(photoYear)
          : await fetchMonthEventsFromGoogleSheet(photoYear, photoMonth);
        const rawItems = processPhotoEvents(rawEvents, photoYear, reportMonthArg, "all");
        const items = attachAlbumMatches(rawItems, photoAlbumsRef.current);

        setGroupedItems(items);
        setPhotoParagraph(buildPhotoReportParagraph(items, reportMonthArg, photoYear, includeLinks));

        if (isFullYear) {
          setDocDate(`TP. Hồ Chí Minh, ngày 31 tháng 12 năm ${photoYear}`);
        } else {
          const nextM = photoMonth === 12 ? 1 : photoMonth + 1;
          const nextY = photoMonth === 12 ? photoYear + 1 : photoYear;
          setDocDate(`TP. Hồ Chí Minh, ngày 02 tháng ${String(nextM).padStart(2, "0")} năm ${nextY}`);
        }

        if (notify) {
          showToast(`Đã nhận diện ${items.length} sự kiện trong ${periodLabel}.`, "success");
        }
      } catch (err) {
        console.error("Lỗi quét lịch chụp ảnh Google Sheet:", err);
        showToast("Không thể tải lịch sự kiện từ Google Sheet. Vui lòng thử lại!", "error");
      } finally {
        setLoading(false);
      }
    },
    [photoMonth, photoYear, isFullYear, reportMonthArg, periodLabel, attachAlbumMatches, includeLinks, showToast]
  );

  // Auto scan on period change
  useEffect(() => {
    const rafId = requestAnimationFrame(() => {
      void handleScanEvents(false);
    });
    return () => cancelAnimationFrame(rafId);
  }, [photoMonth, photoYear, periodScope]); // eslint-disable-line react-hooks/exhaustive-deps

  // Derived filtered list
  const filteredItems = useMemo(() => {
    return groupedItems.filter((item) => {
      if (albumFilter === "matched" && !item.photo_link) return false;
      if (albumFilter === "unmatched" && item.photo_link) return false;
      if (searchTerm.trim()) {
        const q = searchTerm.toLowerCase();
        const matchTitle = item.title.toLowerCase().includes(q);
        const matchStaff = (item.assignedText || "").toLowerCase().includes(q);
        const matchDate = item.dateDisplay.toLowerCase().includes(q);
        if (!matchTitle && !matchStaff && !matchDate) return false;
      }
      return true;
    });
  }, [groupedItems, albumFilter, searchTerm]);

  // Toggle item selection
  const handleToggleItem = (id: string) => {
    setGroupedItems((prev) => {
      const updated = prev.map((it) => (it.id === id ? { ...it, selected: !it.selected } : it));
      setPhotoParagraph(buildPhotoReportParagraph(updated, reportMonthArg, photoYear, includeLinks));
      return updated;
    });
  };

  const handleToggleAll = (selectAll: boolean) => {
    const visibleIds = new Set(filteredItems.map((it) => it.id));
    setGroupedItems((prev) => {
      const updated = prev.map((it) => (visibleIds.has(it.id) ? { ...it, selected: selectAll } : it));
      setPhotoParagraph(buildPhotoReportParagraph(updated, reportMonthArg, photoYear, includeLinks));
      return updated;
    });
  };

  // Copy paragraph to clipboard
  const handleCopyParagraph = () => {
    if (!photoParagraph) {
      showToast("Chưa có sự kiện nào được chọn.", "warning");
      return;
    }
    navigator.clipboard.writeText(photoParagraph);
    showToast("Đã sao chép đoạn văn chụp hình vào bộ nhớ tạm!", "success");
  };

  // Push to Personal Monthly Tasks (Firebase)
  const handlePushToTasks = async () => {
    if (!user) {
      showToast("Vui lòng đăng nhập để lưu vào công việc cá nhân.", "warning");
      return;
    }
    const selectedList = groupedItems.filter((it) => it.selected);
    if (selectedList.length === 0) {
      showToast("Chưa chọn sự kiện nào để đưa vào Báo cáo tháng.", "warning");
      return;
    }

    setIsPushingToTasks(true);
    let count = 0;
    try {
      const tasksCol = collection(db, "users", user.uid, "tasks");
      const existingSnap = await getDocs(query(tasksCol, where("status", "in", ["done", "completed"])));
      const existingKeys = new Set(
        existingSnap.docs.map((d) => {
          const data = d.data();
          return `${String(data.endDate || "").slice(0, 10)}::${String(data.title || "").trim().toLowerCase()}`;
        })
      );

      const nowIso = new Date().toISOString();
      const batch = writeBatch(db);
      for (const it of selectedList) {
        const firstDate = it.dates[0] || `${photoYear}-${String(photoMonth).padStart(2, "0")}-01`;
        const endDate = it.dates[it.dates.length - 1] || firstDate;
        const taskTitle = `Chụp ảnh sự kiện: ${it.title}`;
        const dupKey = `${endDate.slice(0, 10)}::${taskTitle.trim().toLowerCase()}`;
        if (existingKeys.has(dupKey)) continue;
        existingKeys.add(dupKey);
        batch.set(doc(tasksCol), {
          title: taskTitle,
          category: "truyen_thong",
          priority: "Quan trọng",
          startDate: firstDate,
          endDate,
          dueDate: endDate,
          location: "Hội trường / Sân trường IUH",
          description: `Tác nghiệp chụp hình sự kiện ICC (${it.dateDisplay}). ${it.photo_link ? `Kho ảnh Google Photos: ${it.photo_link}` : ""}`.trim(),
          status: "done",
          isRecurring: false,
          createdAt: nowIso,
          updatedAt: nowIso,
        });
        count++;
      }
      if (count > 0) {
        await batch.commit();
        showToast(`Đã nạp ${count} sự kiện mới vào Báo cáo tháng (tự động bỏ qua ${selectedList.length - count} mục trùng).`, "success");
      } else {
        showToast("Tất cả sự kiện chụp hình đã chọn đều đã có trong Báo cáo tháng.", "info");
      }
    } catch (err) {
      console.error("Lỗi khi nạp công việc:", err);
      showToast("Không thể lưu vào công việc cá nhân.", "error");
    } finally {
      setIsPushingToTasks(false);
    }
  };

  // Export DOCX
  const handleExportDocx = async () => {
    setIsExportingWord(true);
    try {
      const config: PhotoReportConfig = {
        year: photoYear,
        month: reportMonthArg,
        staffKeyword: "all",
        authorName,
        authorTitle,
        docDate,
        includeOtherActivities: otherActivities
          .split("\n")
          .map((l) => l.trim())
          .filter(Boolean),
        nextMonthPlan: nextMonthPlan
          .split("\n")
          .map((l) => l.trim())
          .filter(Boolean),
        suggestions,
      };

      const { exportPhotoReportDocx } = await import("@/lib/photo-report-exporter");
      const blob = await exportPhotoReportDocx({
        month: reportMonthArg,
        year: photoYear,
        photoParagraph,
        config,
      });

      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      const mStr = String(photoMonth).padStart(2, "0");
      const authorSlug = (authorName || "Chuyen_Vien_Nhiep_Anh").replace(/\s+/g, "_");
      a.download = isFullYear
        ? `Bao_Cao_Nhiep_Anh_Nam_${photoYear}_${authorSlug}.docx`
        : `Bao_Cao_Nhiep_Anh_Thang_${mStr}_${photoYear}_${authorSlug}.docx`;
      a.click();
      URL.revokeObjectURL(url);
      showToast(`Đã xuất file Word Báo cáo Nhiếp ảnh (${periodLabel}) thành công!`, "success");
    } catch (err) {
      console.error("Lỗi xuất file Word:", err);
      showToast("Đã xảy ra lỗi khi tạo file Word. Vui lòng thử lại!", "error");
    } finally {
      setIsExportingWord(false);
    }
  };

  // Export Excel (.xlsx)
  const handleExportExcel = async () => {
    setIsExportingExcel(true);
    try {
      const selectedItems = groupedItems.filter((it) => it.selected);
      const { exportPhotoReportExcel } = await import("@/lib/photo-report-exporter");
      const blob = await exportPhotoReportExcel({
        month: reportMonthArg,
        year: photoYear,
        items: selectedItems,
        webBookings: webBookingPeriodItems,
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      const mStr = String(photoMonth).padStart(2, "0");
      a.download = isFullYear
        ? `Thong_Ke_Nhiep_Anh_Nam_${photoYear}.xlsx`
        : `Thong_Ke_Nhiep_Anh_Thang_${mStr}_${photoYear}.xlsx`;
      a.click();
      URL.revokeObjectURL(url);
      showToast(`Đã xuất file Excel Nhiếp ảnh (${periodLabel}) thành công!`, "success");
    } catch (err) {
      console.error("Lỗi xuất file Excel Nhiếp ảnh:", err);
      showToast("Không thể tạo file Excel Nhiếp ảnh!", "error");
    } finally {
      setIsExportingExcel(false);
    }
  };

  const selectedCount = groupedItems.filter((it) => it.selected).length;
  const matchedCount = groupedItems.filter((it) => Boolean(it.photo_link)).length;
  const unmatchedCount = groupedItems.length - matchedCount;
  const matchedSelectedCount = groupedItems.filter((it) => it.selected && Boolean(it.photo_link)).length;

  return (
    <div className="rp-sub-module">
      {/* ── Row 1: Sub Navigation & Primary Actions ── */}
      <div className="rp-sub-nav">
        <div className="rp-sub-tabs">
          <button
            type="button"
            className={`rp-sub-tab ${activeTab === "events" ? "active" : ""}`}
            onClick={() => setActiveTab("events")}
          >
            <span className="rp-sub-tab-title">Danh sách sự kiện</span>
            <span className="rp-sub-tab-badge">{selectedCount}/{groupedItems.length}</span>
          </button>
          <button
            type="button"
            className={`rp-sub-tab ${activeTab === "paragraph" ? "active" : ""}`}
            onClick={() => setActiveTab("paragraph")}
          >
            <span className="rp-sub-tab-title">Tổng hợp Mục I.1</span>
          </button>
          <button
            type="button"
            className={`rp-sub-tab ${activeTab === "sections" ? "active" : ""}`}
            onClick={() => setActiveTab("sections")}
          >
            <span className="rp-sub-tab-title">Kế hoạch & Ký duyệt</span>
          </button>
        </div>

        <div className="rp-sub-toolbar-right">
          <Link href="/admin/schedule/" className="rp-btn-action" style={{ textDecoration: "none" }}>
            &larr; Nhiếp ảnh Sự kiện
          </Link>
          <button
            type="button"
            className="rp-btn-action"
            onClick={() => handleScanEvents(true)}
            disabled={loading}
            title="Quét lại toàn bộ sự kiện trong tháng từ Google Sheet"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
              <path d="M23 4v6h-6M1 20v-6h6" />
              <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15" />
            </svg>
            <span>{loading ? "Đang quét..." : "Quét lại"}</span>
          </button>

          <button
            type="button"
            className="rp-btn-action rp-btn-copy"
            onClick={handleCopyParagraph}
            disabled={!photoParagraph}
            title="Sao chép đoạn văn tổng hợp vào bộ nhớ tạm"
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
            disabled={isExportingWord || groupedItems.length === 0}
            title="Tải file Word Báo cáo Nhiếp ảnh đặc thù (.docx)"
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
            disabled={isExportingExcel || (groupedItems.length === 0 && webBookingPeriodItems.length === 0)}
            title="Xuất bảng tính Excel (.xlsx) thống kê Nhiếp ảnh & Đặt lịch Web"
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
            disabled={isPushingToTasks || selectedCount === 0}
            title="Nạp các sự kiện đã chọn vào Công việc & Báo cáo tháng Mục I.1"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
              <path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
              <circle cx="8.5" cy="7" r="4" />
              <line x1="20" y1="8" x2="20" y2="14" />
              <line x1="23" y1="11" x2="17" y2="11" />
            </svg>
            <span>{isPushingToTasks ? "Đang nạp..." : "+ Nạp Mục I.1"}</span>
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
              {Array.from(new Set([2024, 2025, 2026, 2027, photoYear])).sort().map((y) => (
                <option key={y} value={y}>{y}</option>
              ))}
            </select>
          </div>

          {activeTab === "events" && (
            <>
              <div className="rp-toolbar-divider" />
              <div className="rp-filter-pills">
                <button
                  type="button"
                  className={`rp-filter-pill ${albumFilter === "all" ? "active" : ""}`}
                  onClick={() => setAlbumFilter("all")}
                >
                  Tất cả ({groupedItems.length})
                </button>
                <button
                  type="button"
                  className={`rp-filter-pill ${albumFilter === "matched" ? "active" : ""}`}
                  onClick={() => setAlbumFilter("matched")}
                >
                  Có Album ({matchedCount})
                </button>
                <button
                  type="button"
                  className={`rp-filter-pill ${albumFilter === "unmatched" ? "active" : ""}`}
                  onClick={() => setAlbumFilter("unmatched")}
                >
                  Chưa có Album ({unmatchedCount})
                </button>
              </div>
            </>
          )}
        </div>

        <div className="rp-sub-toolbar-right">
          {activeTab === "events" ? (
            <input
              type="text"
              className="rp-input-search"
              placeholder="Tìm kiếm sự kiện..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          ) : (
            <div className="rp-summary-stats-badge">
              <span>Đã chọn <strong>{selectedCount}/{groupedItems.length}</strong> sự kiện</span>
              <span className="rp-divider-dot">&bull;</span>
              <span><strong>{matchedSelectedCount}</strong> album ảnh</span>
            </div>
          )}
        </div>
      </div>

      {/* ── Main Tab Contents ── */}
      <div className="rp-sub-body">
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            flexWrap: "wrap",
            gap: 10,
            padding: "9px 14px",
            marginBottom: 12,
            borderRadius: 8,
            background: "#f8fafc",
            border: "1px solid #e2e8f0",
            fontSize: 12.5,
            color: "#334155",
          }}
        >
          <span>
            <strong>Đặt lịch chụp hình qua Web ({periodLabel}):</strong>{" "}
            {webBookingMonthStats.total} phiếu đăng ký ·{" "}
            <strong style={{ color: "#1d4ed8" }}>{webBookingMonthStats.approvedOrCompleted}</strong> đã xếp lịch / hoàn tất ·{" "}
            <strong style={{ color: "#15803d" }}>{webBookingMonthStats.completedWithAlbum}</strong> đã gắn Album ảnh
          </span>
          <Link href="/admin/photo-booking/" className="rp-btn-sm" style={{ textDecoration: "none" }}>
            Quản lý đặt lịch chụp &rarr;
          </Link>
        </div>
        {/* TAB 1: Danh sách sự kiện */}
        {activeTab === "events" && (
          <div className="rp-card">
            <div className="rp-card-header">
              <h3 className="rp-card-title">Sự kiện Nhiếp ảnh {periodLabel}</h3>
              <div className="rp-card-actions">
                <button
                  type="button"
                  className="rp-btn-sm"
                  onClick={() => handleToggleAll(true)}
                  disabled={filteredItems.length === 0}
                >
                  Chọn tất cả
                </button>
                <button
                  type="button"
                  className="rp-btn-sm"
                  onClick={() => handleToggleAll(false)}
                  disabled={filteredItems.length === 0}
                >
                  Bỏ chọn
                </button>
              </div>
            </div>

            {loading ? (
              <div className="rp-loading-state">
                <div className="rp-spinner" />
                <span>Đang tải lịch sự kiện từ Google Sheet...</span>
              </div>
            ) : filteredItems.length === 0 ? (
              <div className="rp-empty-state">
                <span>Không có sự kiện nào phù hợp trong {periodLabel}.</span>
              </div>
            ) : (
              <div className="rp-table-wrapper">
                <table className="rp-table">
                  <thead>
                    <tr>
                      <th style={{ width: "42px", textAlign: "center" }}>#</th>
                      <th style={{ width: "130px" }}>Thời gian</th>
                      <th>Tên sự kiện / Buổi tác nghiệp</th>
                      <th style={{ width: "160px" }}>Nhân sự</th>
                      <th style={{ width: "160px" }}>Kho ảnh</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredItems.map((item) => (
                      <tr key={item.id} className={item.selected ? "row-selected" : "row-unselected"}>
                        <td style={{ textAlign: "center" }}>
                          <input
                            type="checkbox"
                            checked={item.selected}
                            onChange={() => handleToggleItem(item.id)}
                          />
                        </td>
                        <td>
                          <span className="rp-tag-date">{item.dateDisplay}</span>
                        </td>
                        <td>
                          <span className="rp-event-title">{item.title}</span>
                        </td>
                        <td>
                          <span className="rp-tag-staff">{item.assignedText || "ICC"}</span>
                        </td>
                        <td>
                          {item.photo_link ? (
                            <a
                              href={item.photo_link}
                              target="_blank"
                              rel="noreferrer"
                              className="rp-link-album"
                              title={item.matched_album_title || "Xem Album"}
                            >
                              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
                                <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
                              </svg>
                              <span>{item.photo_count ? `${item.photo_count} ảnh` : "Album ảnh"}</span>
                            </a>
                          ) : (
                            <span className="rp-text-muted">—</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* TAB 2: Đoạn văn tổng hợp (Mục I.1) */}
        {activeTab === "paragraph" && (
          <div className="rp-card">
            <div className="rp-card-header">
              <h3 className="rp-card-title">Văn bản Tổng hợp Chuỗi sự kiện (Mục I.1)</h3>
              <div className="rp-card-actions">
                <button
                  type="button"
                  className="rp-btn-sm rp-btn-primary"
                  onClick={handleCopyParagraph}
                  disabled={!photoParagraph}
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
              <label className="rp-checkbox-label">
                <input
                  type="checkbox"
                  checked={includeLinks}
                    onChange={(e) => {
                    const next = e.target.checked;
                    setIncludeLinks(next);
                    setPhotoParagraph(buildPhotoReportParagraph(groupedItems, reportMonthArg, photoYear, next));
                  }}
                />
                <span>Đính kèm liên kết Google Photos</span>
              </label>

              <div className="rp-summary-stats-badge">
                <span>Đã chọn <strong>{selectedCount}</strong> sự kiện</span>
              </div>
            </div>

            <textarea
              className="rp-textarea"
              rows={12}
              value={photoParagraph}
              onChange={(e) => setPhotoParagraph(e.target.value)}
              placeholder="Chưa có sự kiện nào được chọn..."
            />
          </div>
        )}

        {/* TAB 3: Kế hoạch, Kiến nghị & Người ký duyệt */}
        {activeTab === "sections" && (
          <div className="rp-grid-2">
            <div className="rp-card">
              <h3 className="rp-card-title">Mục I.5 & Kế hoạch tháng tới (Mục II)</h3>
              <div className="rp-form-group">
                <label className="rp-form-label">Hoạt động chuyên môn khác (Mục I.5):</label>
                <textarea
                  className="rp-textarea-sm"
                  rows={4}
                  placeholder="Mỗi dòng một việc, bắt đầu bằng dấu + (hoặc để trống)"
                  value={otherActivities}
                  onChange={(e) => setOtherActivities(e.target.value)}
                />
              </div>

              <div className="rp-form-group">
                <label className="rp-form-label">Kế hoạch công tác tháng tới (Mục II):</label>
                <textarea
                  className="rp-textarea-sm"
                  rows={5}
                  placeholder="Các đầu việc dự kiến tháng sau (hoặc để trống)"
                  value={nextMonthPlan}
                  onChange={(e) => setNextMonthPlan(e.target.value)}
                />
              </div>
            </div>

            <div className="rp-card">
              <h3 className="rp-card-title">Kiến nghị (Mục III) & Ký duyệt</h3>
              <div className="rp-form-group">
                <label className="rp-form-label">Kiến nghị / Đề xuất (Mục III):</label>
                <textarea
                  className="rp-textarea-sm"
                  rows={3}
                  placeholder="Nhập kiến nghị nếu có (hoặc để trống)"
                  value={suggestions}
                  onChange={(e) => setSuggestions(e.target.value)}
                />
              </div>

              <div className="rp-form-row">
                <div className="rp-form-group" style={{ flex: 1 }}>
                  <label className="rp-form-label">Họ tên người báo cáo:</label>
                  <input
                    type="text"
                    className="rp-input"
                    value={authorName}
                    onChange={(e) => setAuthorName(e.target.value)}
                  />
                </div>
                <div className="rp-form-group" style={{ flex: 1 }}>
                  <label className="rp-form-label">Chức danh:</label>
                  <input
                    type="text"
                    className="rp-input"
                    value={authorTitle}
                    onChange={(e) => setAuthorTitle(e.target.value)}
                  />
                </div>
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
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
