"use client";

import "../report.css";
import { useCallback, useEffect, useMemo, useState } from "react";
import { addDoc, collection, getDocs } from "firebase/firestore";
import { getFirebaseDb } from "@/lib/firebase";
import {
  fetchMonthEventsFromGoogleSheet,
  processPhotoEvents,
  buildPhotoReportParagraph,
  exportPhotoReportDocx,
  type PhotoGroupedItem,
  type PhotoReportConfig,
} from "@/lib/photo-report-exporter";
import { findMatchingAlbum, type ICCPhotoAlbum } from "@/lib/photo-matcher";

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

  const [staffOption, setStaffOption] = useState<"tai" | "tri" | "all" | "custom">("tai");
  const [customStaff, setCustomStaff] = useState("");
  const [loading, setLoading] = useState(false);
  const [isExportingWord, setIsExportingWord] = useState(false);
  const [isPushingToTasks, setIsPushingToTasks] = useState(false);

  // Data states
  const [photoAlbums, setPhotoAlbums] = useState<ICCPhotoAlbum[]>([]);
  const [groupedItems, setGroupedItems] = useState<PhotoGroupedItem[]>([]);
  const [photoParagraph, setPhotoParagraph] = useState("");
  const [includeLinks, setIncludeLinks] = useState(false);

  // Document metadata & custom sections
  const [authorName, setAuthorName] = useState("Hà Hữu Tài");
  const [authorTitle, setAuthorTitle] = useState("Chuyên viên Nhiếp ảnh");
  const [docDate, setDocDate] = useState(`TP. Hồ Chí Minh, ngày 02 tháng ${String(photoMonth === 12 ? 1 : photoMonth + 1).padStart(2, "0")} năm ${photoMonth === 12 ? photoYear + 1 : photoYear}`);
  const [otherActivities, setOtherActivities] = useState("");
  const [nextMonthPlan, setNextMonthPlan] = useState("");
  const [suggestions, setSuggestions] = useState("");

  // Sub-tabs in Photo Report
  const [activeTab, setActiveTab] = useState<"events" | "paragraph" | "sections">("events");

  // Load Photo Albums once for matching
  useEffect(() => {
    let isMounted = true;
    async function loadAlbums() {
      try {
        const res = await fetch("/data/icc_photos.json");
        if (res.ok) {
          const data = await res.json();
          if (isMounted) setPhotoAlbums(data);
        }
      } catch (err) {
        console.warn("Không thể tải icc_photos.json:", err);
      }
    }
    loadAlbums();
    return () => {
      isMounted = false;
    };
  }, []);

  // Scan month events from Google Sheet
  const handleScanEvents = useCallback(async () => {
    setLoading(true);
    try {
      const staffKeyword =
        staffOption === "tai"
          ? "Tài"
          : staffOption === "tri"
          ? "Trí"
          : staffOption === "all"
          ? "all"
          : customStaff;

      const rawEvents = await fetchMonthEventsFromGoogleSheet(photoYear, photoMonth);
      const items = processPhotoEvents(rawEvents, photoYear, photoMonth, staffKeyword);

      // Match Google Photos albums
      items.forEach((it) => {
        const firstDate = it.dates[0] || `${photoYear}-${String(photoMonth).padStart(2, "0")}-01`;
        const match = findMatchingAlbum(it.title, firstDate, photoAlbums);
        if (match.matchedAlbum) {
          it.photo_link = match.matchedAlbum.photo_link;
          it.web_link = match.matchedAlbum.web_link;
          it.photo_count = match.matchedAlbum.photo_count;
          it.matched_album_title = match.matchedAlbum.title;
        }
      });

      setGroupedItems(items);
      const para = buildPhotoReportParagraph(items, photoMonth, photoYear, includeLinks);
      setPhotoParagraph(para);

      const nextM = photoMonth === 12 ? 1 : photoMonth + 1;
      const nextY = photoMonth === 12 ? photoYear + 1 : photoYear;
      setDocDate(`TP. Hồ Chí Minh, ngày 02 tháng ${String(nextM).padStart(2, "0")} năm ${nextY}`);

      if (staffOption === "tai") {
        setAuthorName("Hà Hữu Tài");
        setAuthorTitle("Chuyên viên Nhiếp ảnh");
      } else if (staffOption === "tri") {
        setAuthorName("Phan Minh Trí");
        setAuthorTitle("Chuyên viên Truyền thông & Media");
      }

      showToast(`Đã nhận diện ${items.length} sự kiện chụp hình trong Tháng ${photoMonth}/${photoYear}!`, "success");
    } catch (err) {
      console.error("Lỗi quét lịch chụp ảnh Google Sheet:", err);
      showToast("Không thể tải lịch sự kiện từ Google Sheet. Vui lòng thử lại!", "error");
    } finally {
      setLoading(false);
    }
  }, [photoMonth, photoYear, staffOption, customStaff, photoAlbums, includeLinks, showToast]);

  // Initial scan or auto scan on month change
  useEffect(() => {
    handleScanEvents();
  }, [photoMonth, photoYear, staffOption]);

  // Toggle item selection
  const handleToggleItem = (id: string) => {
    setGroupedItems((prev) => {
      const updated = prev.map((it) => (it.id === id ? { ...it, selected: !it.selected } : it));
      const newPara = buildPhotoReportParagraph(updated, photoMonth, photoYear, includeLinks);
      setPhotoParagraph(newPara);
      return updated;
    });
  };

  const handleToggleAll = (selectAll: boolean) => {
    setGroupedItems((prev) => {
      const updated = prev.map((it) => ({ ...it, selected: selectAll }));
      const newPara = buildPhotoReportParagraph(updated, photoMonth, photoYear, includeLinks);
      setPhotoParagraph(newPara);
      return updated;
    });
  };

  // Copy paragraph to clipboard
  const handleCopyParagraph = () => {
    if (!photoParagraph) return;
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
      for (const it of selectedList) {
        const firstDate = it.dates[0] || `${photoYear}-${String(photoMonth).padStart(2, "0")}-01`;
        await addDoc(tasksCol, {
          title: `Chụp ảnh sự kiện: ${it.title}`,
          category: "truyen_thong",
          priority: "Quan trọng",
          startDate: firstDate,
          endDate: it.dates[it.dates.length - 1] || firstDate,
          dueDate: it.dates[it.dates.length - 1] || firstDate,
          location: "Hội trường / Sân trường IUH",
          description: `Tác nghiệp chụp hình sự kiện ICC (${it.dateDisplay}). ${it.photo_link ? `Kho ảnh Google Photos: ${it.photo_link}` : ""}`.trim(),
          status: "done",
          isRecurring: false,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        });
        count++;
      }
      showToast(`Đã nạp thành công ${count} sự kiện chụp hình vào Công việc & Báo cáo tháng!`, "success");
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
        month: photoMonth,
        staffKeyword: staffOption,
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

      const blob = await exportPhotoReportDocx({
        month: photoMonth,
        year: photoYear,
        photoParagraph,
        config,
      });

      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      const mStr = String(photoMonth).padStart(2, "0");
      const authorSlug = (authorName || "Chuyen_Vien_Nhiep_Anh").replace(/\s+/g, "_");
      a.download = `Bao_Cao_Nhiep_Anh_Thang_${mStr}_${photoYear}_${authorSlug}.docx`;
      a.click();
      URL.revokeObjectURL(url);
      showToast("Đã xuất file Word Báo cáo Nhiếp ảnh đặc thù thành công!", "success");
    } catch (err) {
      console.error("Lỗi xuất file Word:", err);
      showToast("Đã xảy ra lỗi khi tạo file Word. Vui lòng thử lại!", "error");
    } finally {
      setIsExportingWord(false);
    }
  };

  const selectedCount = groupedItems.filter((it) => it.selected).length;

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

          <div className="rp-select-group">
            <span className="rp-select-label">Chuyên viên:</span>
            <select
              className="rp-select"
              value={staffOption}
              onChange={(e) => setStaffOption(e.target.value as any)}
            >
              <option value="tai">Hà Hữu Tài (Nhiếp ảnh)</option>
              <option value="tri">Phan Minh Trí (Media)</option>
              <option value="all">Tất cả chuyên viên</option>
              <option value="custom">Tùy chỉnh khác</option>
            </select>
            {staffOption === "custom" && (
              <input
                type="text"
                className="rp-input-sm"
                placeholder="Nhập tên..."
                value={customStaff}
                onChange={(e) => setCustomStaff(e.target.value)}
              />
            )}
          </div>

          <button
            type="button"
            className="rp-btn-action"
            onClick={handleScanEvents}
            disabled={loading}
            title="Quét lại toàn bộ sự kiện chụp hình trong tháng từ Google Sheet"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
              <path d="M23 4v6h-6M1 20v-6h6" />
              <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15" />
            </svg>
            <span>{loading ? "Đang quét..." : "Quét Google Sheet"}</span>
          </button>
        </div>

        <div className="rp-sub-toolbar-right">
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
            className="rp-btn-action rp-btn-push"
            onClick={handlePushToTasks}
            disabled={isPushingToTasks || selectedCount === 0}
            title="Nạp các sự kiện đã chọn vào Công việc cá nhân & Báo cáo tháng (Mục I.1)"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
              <path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
              <circle cx="8.5" cy="7" r="4" />
              <line x1="20" y1="8" x2="20" y2="14" />
              <line x1="23" y1="11" x2="17" y2="11" />
            </svg>
            <span>{isPushingToTasks ? "Đang nạp..." : "+ Nạp vào Báo cáo tháng"}</span>
          </button>
        </div>
      </div>

      {/* ── Sub Navigation Tabs ── */}
      <div className="rp-sub-nav">
        <div className="rp-sub-tabs">
          <button
            type="button"
            className={`rp-sub-tab ${activeTab === "events" ? "active" : ""}`}
            onClick={() => setActiveTab("events")}
          >
            <span className="rp-sub-tab-title">Danh sách Sự kiện</span>
            <span className="rp-sub-tab-badge">{selectedCount}/{groupedItems.length}</span>
          </button>
          <button
            type="button"
            className={`rp-sub-tab ${activeTab === "paragraph" ? "active" : ""}`}
            onClick={() => setActiveTab("paragraph")}
          >
            <span className="rp-sub-tab-title">Đoạn văn Tổng hợp (Mục I.1)</span>
          </button>
          <button
            type="button"
            className={`rp-sub-tab ${activeTab === "sections" ? "active" : ""}`}
            onClick={() => setActiveTab("sections")}
          >
            <span className="rp-sub-tab-title">Mục II, III & Ký duyệt</span>
          </button>
        </div>

        <div className="rp-sub-nav-actions">
          <label className="rp-checkbox-label" title="Đính kèm link Google Photos vào văn bản báo cáo">
            <input
              type="checkbox"
              checked={includeLinks}
              onChange={(e) => {
                const next = e.target.checked;
                setIncludeLinks(next);
                setPhotoParagraph(buildPhotoReportParagraph(groupedItems, photoMonth, photoYear, next));
              }}
            />
            <span>Đính kèm link Google Photos</span>
          </label>
        </div>
      </div>

      {/* ── Main Tab Contents ── */}
      <div className="rp-sub-body">
        {/* TAB 1: Danh sách sự kiện */}
        {activeTab === "events" && (
          <div className="rp-card">
            <div className="rp-card-header">
              <div>
                <h3 className="rp-card-title">Sự kiện tác nghiệp chụp ảnh Tháng {photoMonth}/{photoYear}</h3>
                <p className="rp-card-desc">
                  Tự động gộp ngày thông minh cho sự kiện diễn ra nhiều ngày và khớp nối Album Google Photos.
                </p>
              </div>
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
                  Bỏ chọn tất cả
                </button>
              </div>
            </div>

            {loading ? (
              <div className="rp-loading-state">
                <div className="rp-spinner" />
                <span>Đang tải và khớp nối dữ liệu lịch chụp ảnh từ Google Sheet...</span>
              </div>
            ) : groupedItems.length === 0 ? (
              <div className="rp-empty-state">
                <span>Không tìm thấy sự kiện chụp ảnh nào phù hợp trong Tháng {photoMonth}/{photoYear}.</span>
              </div>
            ) : (
              <div className="rp-table-wrapper">
                <table className="rp-table">
                  <thead>
                    <tr>
                      <th style={{ width: "42px", textAlign: "center" }}>#</th>
                      <th style={{ width: "130px" }}>Thời gian gộp</th>
                      <th>Tên sự kiện / Buổi tác nghiệp</th>
                      <th style={{ width: "160px" }}>Người phân công</th>
                      <th style={{ width: "240px" }}>Kho ảnh Google Photos</th>
                    </tr>
                  </thead>
                  <tbody>
                    {groupedItems.map((item, idx) => (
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
                            <span className="rp-text-muted">Chưa khớp link</span>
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
              <div>
                <h3 className="rp-card-title">Đoạn văn Chuỗi chụp hình chuẩn ICC (Mục I.1)</h3>
                <p className="rp-card-desc">
                  Chuỗi văn bản theo đúng thể thức báo cáo của chuyên viên Nhiếp ảnh ICC. Nối các sự kiện bằng dấu chấm phẩy (;).
                </p>
              </div>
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
                  <span>Sao chép đoạn văn</span>
                </button>
              </div>
            </div>

            <textarea
              className="rp-textarea"
              rows={12}
              value={photoParagraph}
              onChange={(e) => setPhotoParagraph(e.target.value)}
              placeholder="Đang tải đoạn văn tổng hợp..."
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
                  placeholder="Nhập hoạt động khác (mỗi dòng một việc, bắt đầu bằng dấu +)... Hoặc để trống."
                  value={otherActivities}
                  onChange={(e) => setOtherActivities(e.target.value)}
                />
              </div>

              <div className="rp-form-group">
                <label className="rp-form-label">Kế hoạch công tác tháng tới (Mục II):</label>
                <textarea
                  className="rp-textarea-sm"
                  rows={5}
                  placeholder="Nhập các đầu việc dự kiến thực hiện trong tháng sau... Hoặc để trống."
                  value={nextMonthPlan}
                  onChange={(e) => setNextMonthPlan(e.target.value)}
                />
              </div>
            </div>

            <div className="rp-card">
              <h3 className="rp-card-title">Đề xuất (Mục III) & Người ký duyệt</h3>
              <div className="rp-form-group">
                <label className="rp-form-label">Kiến nghị / Đề xuất (Mục III):</label>
                <textarea
                  className="rp-textarea-sm"
                  rows={3}
                  placeholder="Nhập kiến nghị (nếu có)... Hoặc để trống."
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
