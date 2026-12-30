"use client";

import "../report.css";
import Link from "next/link";
import { onAuthStateChanged } from "firebase/auth";
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  setDoc,
} from "firebase/firestore";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { getFirebaseAuth, getFirebaseDb } from "@/lib/firebase";
import {
  ICC_CATEGORIES,
  ICC_DEFAULT_SECTIONS,
  detectICCCategory,
  getICCCategoryShortLabel,
  getICCSectionTitle,
  mergeMultiDayEvents,
} from "@/lib/icc";
import { sanitizeHtml } from "@/lib/security";
import { fetchMyStaffProfile } from "@/lib/staff-management-service";
import { useAppNotify } from "@/app/components/AppNotificationProvider";

/* ─── Types ─── */

interface TaskItem {
  id: string;
  title: string;
  category?: string;
  description?: string;
  collaborator?: string;
  priority?: string;
  status?: string;
  startDate?: string;
  endDate?: string;
  dueDate?: string;
  location?: string;
  time?: string;
  isRecurring?: boolean;
  instanceDate?: string;
}

interface ReportItem {
  id: string;
  title: string;
  isGroup: boolean;
  reportInclude: boolean;
  category?: string;
  description?: string;
  collaborator?: string;
  startDate?: string;
  endDate?: string;
  location?: string;
  time?: string;
  status?: string;
}

interface ReportConfig {
  unit: string;
  dept: string;
  recipient: string;
  suffix: string;
  customDocNumber?: string;
  customDate?: string;
  customTitle?: string;
  recipients: string;
  approverTitle: string;
  approverName: string;
  approverSignNote: string;
  creatorTitle: string;
  creatorName: string;
  creatorSignLabel: string;
  creatorSignNote: string;
  showApprover: boolean;
}

export interface ReportSnapshot {
  id: string;
  timestamp: number;
  timeStr: string;
  dateStr: string;
  label: string;
  itemCount: number;
  activeCount: number;
  items: ReportItem[];
  planNotes: string;
  suggestions: string;
  customDocNumber?: string;
  customDate?: string;
  customTitle?: string;
}

/* ─── Constants: CHUẨN ICC - IUH ─── */

const DEFAULT_CONFIG: ReportConfig = {
  unit: "TRƯỜNG ĐH CÔNG NGHIỆP TP.HCM",
  dept: "TRUNG TÂM THÔNG TIN TRUYỀN THÔNG",
  recipient: "Ban Giám đốc Trung tâm Thông tin - Truyền thông",
  suffix: "BC-TTTT",
  customDocNumber: "",
  customDate: "",
  customTitle: "",
  recipients: "- Ban Giám đốc ICC (để b/c);\n- Chi bộ TT TT-TT;\n- Lưu: VT, Hồ sơ cá nhân.",
  approverTitle: "GIÁM ĐỐC TRUNG TÂM",
  approverName: "",
  approverSignNote: "(Ký và ghi rõ họ tên)",
  creatorTitle: "Cán bộ / Chuyên viên ICC",
  creatorName: "",
  creatorSignLabel: "NGƯỜI BÁO CÁO",
  creatorSignNote: "(Ký và ghi rõ họ tên)",
  showApprover: false,
};

const MONTHS = [
  "Tháng 1", "Tháng 2", "Tháng 3", "Tháng 4", "Tháng 5", "Tháng 6",
  "Tháng 7", "Tháng 8", "Tháng 9", "Tháng 10", "Tháng 11", "Tháng 12",
];

/* ─── Tiện ích định dạng ngày giờ địa điểm sự kiện (Hỗ trợ sự kiện kéo dài nhiều ngày) ─── */
function formatTaskTimeDateLoc(item: {
  startDate?: string;
  endDate?: string;
  time?: string;
  location?: string;
  description?: string;
}): string {
  let dateText = "";
  const sDate = item.startDate;
  const eDate = item.endDate;

  const toDM = (dStr?: string) => {
    if (!dStr) return "";
    if (dStr.includes("/")) {
      const parts = dStr.split("/");
      return `${parts[0].padStart(2, "0")}/${parts[1].padStart(2, "0")}`;
    }
    const d = new Date(dStr);
    return isNaN(d.getTime()) ? "" : d.toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit" });
  };

  const dmStart = toDM(sDate);
  const dmEnd = toDM(eDate);

  if (dmStart && dmEnd && dmStart !== dmEnd) {
    // Sự kiện kéo dài nhiều ngày (ví dụ 13/11 - 16/11)
    dateText = `Từ ${dmStart} - ${dmEnd}`;
  } else if (dmStart) {
    dateText = dmStart;
  } else if (dmEnd) {
    dateText = dmEnd;
  }

  let timeStr = item.time || "";
  if (!timeStr && item.description) {
    const timeMatch = item.description.match(/\b(\d{1,2}:\d{2})\b/);
    if (timeMatch) timeStr = timeMatch[1];
  }

  const locStr = item.location && item.location.trim() && item.location.trim() !== "-" ? item.location.trim() : "";

  const metaParts: string[] = [];
  if (timeStr && timeStr !== "Cả ngày") metaParts.push(timeStr);
  if (dateText) metaParts.push(dateText);
  const timeDateInfo = metaParts.length ? metaParts.join(", ") : dateText;

  if (timeDateInfo && locStr) {
    return ` (${timeDateInfo} - tại ${locStr})`;
  } else if (timeDateInfo) {
    return ` (${timeDateInfo})`;
  } else if (locStr) {
    return ` (tại ${locStr})`;
  }
  return "";
}

/* ─── PersonalMonthlyReport Component ─── */

export interface PersonalMonthlyReportProps {
  user?: any;
  selMonth?: number;
  setSelMonth?: (m: number) => void;
  selYear?: number;
  setSelYear?: (y: number) => void;
  showToast?: (message: string, type?: "success" | "error" | "warning" | "info") => void;
}

export default function PersonalMonthlyReport(props: PersonalMonthlyReportProps) {
  const dragIdxRef = useRef<number | null>(null);
  const appNotify = useAppNotify();

  const [internalUser, setInternalUser] = useState<any>(null);
  const user = props.user !== undefined ? props.user : internalUser;
  const setUser = setInternalUser;

  const [allTasks, setAllTasks] = useState<TaskItem[]>([]);
  const [reportItems, setReportItems] = useState<ReportItem[]>([]);

  const [internalSelMonth, setInternalSelMonth] = useState(new Date().getMonth());
  const selMonth = props.selMonth !== undefined ? props.selMonth : internalSelMonth;
  const setSelMonth = props.setSelMonth || setInternalSelMonth;

  const [internalSelYear, setInternalSelYear] = useState(new Date().getFullYear());
  const selYear = props.selYear !== undefined ? props.selYear : internalSelYear;
  const setSelYear = props.setSelYear || setInternalSelYear;

  const [zoom, setZoom] = useState(1);
  const [suggestions, setSuggestions] = useState("");
  const [planNotes, setPlanNotes] = useState<string>("");
  const [drawerTab, setDrawerTab] = useState<"content" | "info" | "signer" | "suggest">("content");
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({});
  const [panelOpen, setPanelOpen] = useState(false);
  const [internalToast, setInternalToast] = useState<{ message: string; type: "success" | "error" | "warning" | "info" } | null>(null);
  const toastTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  // Cloud sync states
  const [cloudSaving, setCloudSaving] = useState(false);
  const [cloudSyncedTime, setCloudSyncedTime] = useState<string | null>(null);

  // ── Snapshots & 24h Version History (Undo / Redo / Restore) ──
  const [snapshots, setSnapshots] = useState<ReportSnapshot[]>([]);
  const [historyModalOpen, setHistoryModalOpen] = useState(false);
  const [canUndo, setCanUndo] = useState(false);
  const undoStackRef = useRef<ReportSnapshot[]>([]);
  const redoStackRef = useRef<ReportSnapshot[]>([]);
  const isRestoringRef = useRef(false);

  const showToast = useCallback((message: string, type: "success" | "error" | "warning" | "info" = "info") => {
    if (props.showToast) {
      props.showToast(message, type);
      return;
    }
    const mapped = type === "warning" ? "warn" : type;
    appNotify.toast[mapped](message);
  }, [props, appNotify]);

  const toast = props.showToast ? null : internalToast;

  const [panelFullscreen, setPanelFullscreen] = useState<boolean>(() => {
    if (typeof window === "undefined") return true;
    try {
      return localStorage.getItem("aworkpro_report_fullscreen") !== "false";
    } catch {
      return true;
    }
  });

  const togglePanelFullscreen = useCallback(() => {
    setPanelFullscreen((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("aworkpro_report_fullscreen", String(next));
      } catch {
        /* ignore */
      }
      return next;
    });
  }, []);

  const [loading, setLoading] = useState(true);
  const [periodScope, setPeriodScope] = useState<"month" | "year">("month");
  const [isExportingWord, setIsExportingWord] = useState(false);
  const [isExportingExcel, setIsExportingExcel] = useState(false);
  const [layoutMode, setLayoutMode] = useState<"icc" | "table">("icc");
  const isFullYear = periodScope === "year";
  const periodLayoutKey = isFullYear ? `${selYear}-all` : `${selYear}-${selMonth}`;
  const snapStorageKey = `aworkpro_report_snaps_${selYear}_${isFullYear ? "all" : selMonth}`;

  // Đọc config và tự động làm sạch tàn dư Thư viện cũ nếu còn lưu trong cache
  const [config, setConfig] = useState<ReportConfig>(() => {
    if (typeof window === "undefined") return DEFAULT_CONFIG;
    try {
      const s = localStorage.getItem("aworkpro_conf");
      if (s) {
        const parsed = JSON.parse(s);
        if (
          parsed.unit?.includes("THƯ VIỆN") ||
          parsed.dept?.includes("NGHIỆP VỤ") ||
          parsed.suffix?.includes("BC-TV")
        ) {
          localStorage.removeItem("aworkpro_conf");
          return DEFAULT_CONFIG;
        }
        return {
          ...DEFAULT_CONFIG,
          ...parsed,
          creatorName:
            parsed.creatorName === "Phan Minh Trí" ? "" : parsed.creatorName || "",
        };
      }
    } catch {
      /* ignore */
    }
    return DEFAULT_CONFIG;
  });

  const [accountDisplayName, setAccountDisplayName] = useState("");
  const auth = useMemo(() => getFirebaseAuth(), []);
  const db = useMemo(() => getFirebaseDb(), []);

  /* ── Auth & Load General Settings from Firebase ── */
  useEffect(() => {
    return onAuthStateChanged(auth, async (u) => {
      if (!u) {
        window.location.href = "/";
        return;
      }
      setUser(u);
      try {
        const genRef = doc(db, "users", u.uid, "report_settings", "general");
        const [genSnap, staffRes] = await Promise.all([
          getDoc(genRef),
          fetchMyStaffProfile(u).catch(() => ({ profile: null, disabled: false })),
        ]);
        const accountName =
          staffRes.profile?.fullName?.trim() ||
          u.displayName?.trim() ||
          (u.email ? u.email.split("@")[0] : "");
        setAccountDisplayName(accountName);

        const isLegacyTri = (u.email || "").trim().toLowerCase() === "vietnam.tri@gmail.com";
        const defaultRoleTitle =
          staffRes.profile?.role === "manager" ? "Nhà quản lý" : DEFAULT_CONFIG.creatorTitle;

        if (genSnap.exists()) {
          const genData = genSnap.data() as Partial<ReportConfig>;
          const rawSavedName = String(genData.creatorName || "").trim();
          const normalizedCreatorName =
            !rawSavedName || (rawSavedName === "Phan Minh Trí" && !isLegacyTri)
              ? accountName
              : rawSavedName;
          const rawSavedTitle = String(genData.creatorTitle || "").trim();
          const normalizedCreatorTitle =
            !rawSavedTitle ||
            (rawSavedTitle === "Chuyên viên Truyền thông & Media" && !isLegacyTri)
              ? defaultRoleTitle
              : rawSavedTitle;
          setConfig((prev) => {
            const merged = {
              ...prev,
              ...genData,
              creatorName: normalizedCreatorName,
              creatorTitle: normalizedCreatorTitle,
            };
            if (typeof window !== "undefined") {
              try {
                localStorage.setItem("aworkpro_conf", JSON.stringify(merged));
              } catch {}
            }
            return merged;
          });
        } else {
          setConfig((prev) => ({
            ...prev,
            creatorName:
              prev.creatorName && (prev.creatorName !== "Phan Minh Trí" || isLegacyTri)
                ? prev.creatorName
                : accountName,
            creatorTitle:
              prev.creatorTitle &&
              (prev.creatorTitle !== "Chuyên viên Truyền thông & Media" || isLegacyTri)
                ? prev.creatorTitle
                : defaultRoleTitle,
          }));
        }
      } catch (err) {
        console.warn("Không thể tải cấu hình chung từ Firebase:", err);
      }
    });
  }, [auth, db, setUser]);

  /* ── Fetch data ── */
  const fetchData = useCallback(
    async (forceRefresh = false) => {
      if (!user) return;
      setLoading(true);
      const tasksCol = collection(db, "users", user.uid, "tasks");
      const snap = await getDocs(tasksCol);
      const tasks: TaskItem[] = snap.docs
        .map((d) => ({ ...d.data(), id: d.id } as TaskItem & { deletedAt?: unknown }))
        .filter((t) => !t.deletedAt);
      setAllTasks(tasks);

      const monthTasks = tasks.filter((t) => {
        if (t.isRecurring && !t.instanceDate) return false;
        const dateStr = t.endDate || t.startDate || t.dueDate || "";
        if (!dateStr) return false;
        const parts = dateStr.slice(0, 10).split("-");
        if (parts.length >= 2) {
          const y = parseInt(parts[0], 10);
          const m = parseInt(parts[1], 10) - 1;
          return isFullYear ? y === selYear : m === selMonth && y === selYear;
        }
        const d = new Date(dateStr);
        return (
          !isNaN(d.getTime()) &&
          (isFullYear ? d.getFullYear() === selYear : d.getMonth() === selMonth && d.getFullYear() === selYear)
        );
      });

      // Tự động gom các sự kiện cùng nội dung nhưng diễn ra liên tiếp nhiều ngày
      const mergedMonthTasks = mergeMultiDayEvents(monthTasks);

      const layoutRef = doc(db, "users", user.uid, "report_layouts", periodLayoutKey);
      const layoutSnap = await getDoc(layoutRef);
      let items: ReportItem[];

      const toReportItem = (t: TaskItem): ReportItem => ({
        id: t.id,
        title: t.title,
        category: t.category && t.category !== "khac" ? t.category : detectICCCategory(t.title),
        isGroup: false,
        reportInclude: true,
        description: t.description,
        collaborator: t.collaborator,
        startDate: t.startDate,
        endDate: t.endDate,
        location: t.location,
        time: t.time,
        status: t.status,
      });

      if (layoutSnap.exists()) {
        const layoutData = layoutSnap.data();
        const savedItems: ReportItem[] = layoutData.items || [];

        // Khôi phục Kế hoạch & Đề xuất (Tab 4) từ Firebase
        if (typeof layoutData.planNotes === "string") {
          setPlanNotes(layoutData.planNotes);
        } else if (!forceRefresh) {
          setPlanNotes("");
        }
        if (typeof layoutData.suggestions === "string") {
          setSuggestions(layoutData.suggestions);
        } else if (!forceRefresh) {
          setSuggestions("");
        }

        // Khôi phục Tùy biến thông tin văn bản tháng (Tab 2) từ Firebase
        if (
          layoutData.customDocNumber !== undefined ||
          layoutData.customDate !== undefined ||
          layoutData.customTitle !== undefined
        ) {
          setConfig((prev) => ({
            ...prev,
            customDocNumber: layoutData.customDocNumber ?? prev.customDocNumber,
            customDate: layoutData.customDate ?? prev.customDate,
            customTitle: layoutData.customTitle ?? prev.customTitle,
          }));
        }

        const seenSaved = new Set<string>();
        const uniqueSaved = savedItems.filter((i) => {
          if (!i.id || seenSaved.has(i.id)) return false;
          seenSaved.add(i.id);
          return true;
        });

        const savedIds = new Set(uniqueSaved.map((i) => i.id));
        items = uniqueSaved
          .map((i) => {
            if (i.isGroup) return i;
            const t = mergedMonthTasks.find((x) => x.id === i.id || x.title === i.title);
            return t
              ? {
                  ...i,
                  category: t.category && t.category !== "khac" ? t.category : (i.category || detectICCCategory(t.title)),
                  description: t.description,
                  collaborator: t.collaborator,
                  startDate: t.startDate || i.startDate,
                  endDate: t.endDate || i.endDate,
                  location: t.location || i.location,
                  time: t.time || i.time,
                  status: t.status,
                  reportInclude: i.reportInclude !== false,
                }
              : null;
          })
          .filter(Boolean) as ReportItem[];

        // Lọc sạch các nhóm "Công việc phát sinh" rác hoặc rỗng không có task
        const cleanedItems: ReportItem[] = [];
        for (let idx = 0; idx < items.length; idx++) {
          const it = items[idx];
          if (it.isGroup && it.title.includes("Công việc phát sinh")) {
            const nextGroupIdx = items.findIndex((x, i) => i > idx && x.isGroup);
            const sliceEnd = nextGroupIdx === -1 ? items.length : nextGroupIdx;
            const children = items.slice(idx + 1, sliceEnd);
            if (children.length === 0) continue; // Bỏ qua nhóm phát sinh rỗng!
          }
          cleanedItems.push(it);
        }
        items = cleanedItems;

        const newTasks = mergedMonthTasks.filter((t) => !savedIds.has(t.id));
        if (newTasks.length > 0) {
          // Tự động phân loại task mới vào đúng nhóm tương ứng thay vì đẻ nhóm rác
          for (const nt of newTasks) {
            const cat = nt.category && nt.category !== "khac" ? nt.category : detectICCCategory(nt.title);
            let targetGroupIdx = -1;
            if (cat === "chup_hinh" || cat === "tin_bai") {
              targetGroupIdx = items.findIndex((i) => i.isGroup && i.title.includes("1."));
            } else if (cat === "tuyen_sinh") {
              targetGroupIdx = items.findIndex((i) => i.isGroup && i.title.includes("2."));
            } else if (cat === "tot_nghiep") {
              targetGroupIdx = items.findIndex((i) => i.isGroup && i.title.includes("3."));
            } else if (cat === "phoi_hop") {
              targetGroupIdx = items.findIndex((i) => i.isGroup && i.title.includes("4."));
            } else if (cat === "ke_hoach") {
              targetGroupIdx = items.findIndex((i) => i.isGroup && i.title.toLowerCase().includes("kế hoạch"));
            } else {
              targetGroupIdx = items.findIndex((i) => i.isGroup && i.title.includes("5."));
            }

            const repItem = toReportItem(nt);
            if (targetGroupIdx !== -1) {
              items.splice(targetGroupIdx + 1, 0, repItem);
            } else {
              items.push(repItem);
            }
          }
        }
      } else {
        // Khởi tạo hoàn toàn mới theo chuẩn ICC cho tháng này
        setPlanNotes("");
        setSuggestions("");
        setConfig((prev) => ({
          ...prev,
          customDocNumber: "",
          customDate: "",
          customTitle: "",
        }));

        const sorted = mergedMonthTasks.sort((a, b) => new Date(a.startDate || a.endDate || "").getTime() - new Date(b.startDate || b.endDate || "").getTime());
        
        const sec1Tasks = sorted.filter((t) => !t.category || t.category === "chup_hinh" || t.category === "tin_bai");
        const sec2Tasks = sorted.filter((t) => t.category === "tuyen_sinh");
        const sec3Tasks = sorted.filter((t) => t.category === "tot_nghiep");
        const sec4Tasks = sorted.filter((t) => t.category === "phoi_hop");
        const sec5Tasks = sorted.filter((t) => t.category === "dang_vien" || t.category === "thiet_bi" || t.category === "sang_kien" || t.category === "khac");
        const secKeHoachTasks = sorted.filter((t) => t.category === "ke_hoach");

        items = [
          { id: `grp_icc_1_${Date.now()}`, title: "1. Hoạt động truyền thông (Chụp hình & Tin bài)", isGroup: true, reportInclude: true },
          ...sec1Tasks.map(toReportItem),
          { id: `grp_icc_2_${Date.now()}`, title: "2. Hoạt động hỗ trợ tuyển sinh", isGroup: true, reportInclude: true },
          ...sec2Tasks.map(toReportItem),
          { id: `grp_icc_3_${Date.now()}`, title: "3. Tổ chức sự kiện tại trường (Chụp hình tốt nghiệp)", isGroup: true, reportInclude: true },
          ...sec3Tasks.map(toReportItem),
          { id: `grp_icc_4_${Date.now()}`, title: "4. Hoạt động phối hợp với các đơn vị trong trường", isGroup: true, reportInclude: true },
          ...sec4Tasks.map(toReportItem),
          { id: `grp_icc_5_${Date.now()}`, title: "5. Công tác Đảng viên & các hoạt động khác", isGroup: true, reportInclude: true },
          ...sec5Tasks.map(toReportItem),
        ];

        if (secKeHoachTasks.length > 0) {
          items.push(
            { id: `grp_icc_kehoach_${Date.now()}`, title: "Kế hoạch công tác tháng tới", isGroup: true, reportInclude: true },
            ...secKeHoachTasks.map(toReportItem)
          );
        }
      }

      // Đảm bảo không trùng ID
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
      if (forceRefresh) {
        showToast("Đã tải lại dữ liệu mới nhất từ hệ thống!", "info");
      }
    },
    [user, db, selMonth, selYear, isFullYear, periodLayoutKey, showToast]
  );

  useEffect(() => {
    if (user) fetchData();
  }, [user, fetchData]);

  /* ── Refs for real-time Firebase Sync ── */
  const reportItemsRef = useRef<ReportItem[]>(reportItems);
  reportItemsRef.current = reportItems;

  const configRef = useRef<ReportConfig>(config);
  configRef.current = config;

  const planNotesRef = useRef<string>(planNotes);
  planNotesRef.current = planNotes;

  const suggestionsRef = useRef<string>(suggestions);
  suggestionsRef.current = suggestions;

  const debounceMonthTimerRef = useRef<NodeJS.Timeout | null>(null);
  const debounceGeneralTimerRef = useRef<NodeJS.Timeout | null>(null);

  /* ── Clear debounce timers on unmount ── */
  useEffect(() => {
    return () => {
      if (debounceMonthTimerRef.current) clearTimeout(debounceMonthTimerRef.current);
      if (debounceGeneralTimerRef.current) clearTimeout(debounceGeneralTimerRef.current);
    };
  }, []);

  /* ── Save Month-specific customizations to Firebase ── */
  const saveMonthDataToFirebase = useCallback(
    async (
      customItems?: ReportItem[],
      customPlanNotes?: string,
      customSuggestions?: string,
      customConfig?: ReportConfig
    ) => {
      if (!user) return;
      const currentItems = customItems || reportItemsRef.current;
      const currentPlanNotes = customPlanNotes !== undefined ? customPlanNotes : planNotesRef.current;
      const currentSuggestions = customSuggestions !== undefined ? customSuggestions : suggestionsRef.current;
      const currentConf = customConfig || configRef.current;

      const data = {
        items: currentItems.map((i) => ({
          id: i.id,
          title: i.title,
          isGroup: i.isGroup || false,
          reportInclude: i.reportInclude !== false,
          category: i.category || "",
          description: i.description || "",
          collaborator: i.collaborator || "",
          startDate: i.startDate || "",
          endDate: i.endDate || "",
          location: i.location || "",
          time: i.time || "",
          status: i.status || "",
        })),
        planNotes: currentPlanNotes || "",
        suggestions: currentSuggestions || "",
        customDocNumber: currentConf.customDocNumber || "",
        customDate: currentConf.customDate || "",
        customTitle: currentConf.customTitle || "",
        updatedAt: new Date().toISOString(),
      };

      setCloudSaving(true);
      try {
        await setDoc(doc(db, "users", user.uid, "report_layouts", periodLayoutKey), data, { merge: true });
        const nowStr = new Date().toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
        setCloudSyncedTime(nowStr);
      } catch (err) {
        console.error("Lỗi lưu dữ liệu kỳ báo cáo lên Firebase:", err);
      } finally {
        setCloudSaving(false);
      }
    },
    [user, db, periodLayoutKey]
  );

  /* ── Save General Agency & Signer config to Firebase ── */
  const saveGeneralConfigToFirebase = useCallback(
    async (customConfig?: ReportConfig) => {
      if (!user) return;
      const currentConf = customConfig || configRef.current;
      const generalData = {
        unit: currentConf.unit,
        dept: currentConf.dept,
        recipient: currentConf.recipient,
        suffix: currentConf.suffix,
        recipients: currentConf.recipients,
        creatorSignLabel: currentConf.creatorSignLabel,
        creatorTitle: currentConf.creatorTitle,
        creatorName: currentConf.creatorName,
        creatorSignNote: currentConf.creatorSignNote,
        showApprover: currentConf.showApprover,
        approverTitle: currentConf.approverTitle,
        approverName: currentConf.approverName,
        approverSignNote: currentConf.approverSignNote,
        updatedAt: new Date().toISOString(),
      };

      setCloudSaving(true);
      try {
        await setDoc(doc(db, "users", user.uid, "report_settings", "general"), generalData, { merge: true });
        const nowStr = new Date().toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
        setCloudSyncedTime(nowStr);
      } catch (err) {
        console.error("Lỗi lưu cấu hình chung lên Firebase:", err);
      } finally {
        setCloudSaving(false);
      }
    },
    [user, db]
  );

  /* ── Debounced Cloud Save triggers ── */
  const triggerDebouncedMonthSave = useCallback(
    (customPlanNotes?: string, customSuggestions?: string, customConfig?: ReportConfig) => {
      if (debounceMonthTimerRef.current) clearTimeout(debounceMonthTimerRef.current);
      debounceMonthTimerRef.current = setTimeout(() => {
        saveMonthDataToFirebase(undefined, customPlanNotes, customSuggestions, customConfig);
      }, 700);
    },
    [saveMonthDataToFirebase]
  );

  const triggerDebouncedGeneralSave = useCallback(
    (customConfig?: ReportConfig) => {
      if (debounceGeneralTimerRef.current) clearTimeout(debounceGeneralTimerRef.current);
      debounceGeneralTimerRef.current = setTimeout(() => {
        saveGeneralConfigToFirebase(customConfig);
      }, 700);
    },
    [saveGeneralConfigToFirebase]
  );

  /* ── Compatibility saveLayout alias ── */
  const saveLayout = useCallback(
    async (customItems?: ReportItem[]) => {
      await saveMonthDataToFirebase(customItems);
    },
    [saveMonthDataToFirebase]
  );

  /* ── Config Updates (Syncs to both localStorage & Firebase) ── */
  const updateConfig = useCallback(
    (key: keyof ReportConfig, value: string | boolean) => {
      setConfig((prev) => {
        const next = { ...prev, [key]: value };
        if (typeof window !== "undefined") {
          try {
            localStorage.setItem("aworkpro_conf", JSON.stringify(next));
          } catch {}
        }
        if (key === "customDocNumber" || key === "customDate" || key === "customTitle") {
          triggerDebouncedMonthSave(undefined, undefined, next);
        } else {
          triggerDebouncedGeneralSave(next);
        }
        return next;
      });
    },
    [triggerDebouncedMonthSave, triggerDebouncedGeneralSave]
  );

  /* ── Plan & Suggestions Handlers (Tab 4) ── */
  const handlePlanNotesChange = useCallback(
    (val: string) => {
      setPlanNotes(val);
      triggerDebouncedMonthSave(val, undefined, undefined);
    },
    [triggerDebouncedMonthSave]
  );

  const handleSuggestionsChange = useCallback(
    (val: string) => {
      setSuggestions(val);
      triggerDebouncedMonthSave(undefined, val, undefined);
    },
    [triggerDebouncedMonthSave]
  );

  /* ── Manual Cloud Save Action ── */
  const handleManualSaveCloud = useCallback(async () => {
    if (!user) {
      showToast("Vui lòng đăng nhập để lưu lên Firebase.", "warning");
      return;
    }
    setCloudSaving(true);
    try {
      if (debounceMonthTimerRef.current) clearTimeout(debounceMonthTimerRef.current);
      if (debounceGeneralTimerRef.current) clearTimeout(debounceGeneralTimerRef.current);
      await Promise.all([
        saveMonthDataToFirebase(),
        saveGeneralConfigToFirebase(),
      ]);
      const nowStr = new Date().toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
      setCloudSyncedTime(nowStr);
      takeSnapshot("Lưu Cloud thủ công");
      showToast("Đã lưu toàn bộ tùy chỉnh báo cáo (Nội dung, Thông tin, Chữ ký, Kế hoạch) lên Firebase!", "success");
    } catch (err) {
      console.error("Lỗi lưu Firebase:", err);
      showToast("Không thể lưu cấu hình lên Cloud. Vui lòng kiểm tra kết nối mạng.", "error");
    } finally {
      setCloudSaving(false);
    }
  }, [user, saveMonthDataToFirebase, saveGeneralConfigToFirebase, showToast]);

  /* ── 24h Snapshots & Undo Mechanism ── */
  const loadSnapshots = useCallback(async () => {
    if (!user) return;
    const ONE_DAY = 24 * 60 * 60 * 1000;
    const nowTime = Date.now();
    let localSnaps: ReportSnapshot[] = [];
    try {
      const raw = localStorage.getItem(snapStorageKey);
      if (raw) localSnaps = JSON.parse(raw);
    } catch {}

    let cloudSnaps: ReportSnapshot[] = [];
    try {
      const snapDoc = await getDoc(doc(db, "users", user.uid, "report_snapshots", periodLayoutKey));
      if (snapDoc.exists()) {
        cloudSnaps = snapDoc.data().snapshots || [];
      }
    } catch (err) {
      console.warn("Lỗi tải lịch sử snapshot từ Firestore:", err);
    }

    const map = new Map<string, ReportSnapshot>();
    cloudSnaps.forEach((s) => map.set(s.id, s));
    localSnaps.forEach((s) => map.set(s.id, s));
    const merged = Array.from(map.values())
      .filter((s) => nowTime - s.timestamp <= ONE_DAY)
      .sort((a, b) => b.timestamp - a.timestamp)
      .slice(0, 20);

    setSnapshots(merged);
    undoStackRef.current = [...merged].reverse();
    setCanUndo(undoStackRef.current.length > 1);
  }, [user, db, snapStorageKey, periodLayoutKey]);

  useEffect(() => {
    loadSnapshots();
  }, [loadSnapshots]);

  const takeSnapshot = useCallback(
    (label: string, customItems?: ReportItem[]) => {
      const currentItems = customItems || reportItemsRef.current;
      if (!currentItems || currentItems.length === 0) return;
      const now = new Date();
      const snap: ReportSnapshot = {
        id: `snap_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        timestamp: Date.now(),
        timeStr: now.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit", second: "2-digit" }),
        dateStr: now.toLocaleDateString("vi-VN"),
        label,
        itemCount: currentItems.length,
        activeCount: currentItems.filter((i) => !i.isGroup && i.reportInclude !== false).length,
        items: JSON.parse(JSON.stringify(currentItems)),
        planNotes: planNotesRef.current || "",
        suggestions: suggestionsRef.current || "",
        customDocNumber: configRef.current.customDocNumber || "",
        customDate: configRef.current.customDate || "",
        customTitle: configRef.current.customTitle || "",
      };

      setSnapshots((prev) => {
        const ONE_DAY = 24 * 60 * 60 * 1000;
        const nowTime = Date.now();
        if (prev.length > 0 && nowTime - prev[0].timestamp < 10000 && prev[0].itemCount === snap.itemCount) {
          return prev;
        }
        const updated = [snap, ...prev].filter((s) => nowTime - s.timestamp <= ONE_DAY).slice(0, 20);
        try {
          localStorage.setItem(snapStorageKey, JSON.stringify(updated));
        } catch {}
        if (user) {
          setDoc(
            doc(db, "users", user.uid, "report_snapshots", periodLayoutKey),
            {
              snapshots: updated,
              updatedAt: new Date().toISOString(),
            },
            { merge: true }
          ).catch(() => {});
        }
        return updated;
      });

      undoStackRef.current.push(snap);
      if (undoStackRef.current.length > 20) undoStackRef.current.shift();
      setCanUndo(true);
    },
    [user, db, snapStorageKey, periodLayoutKey]
  );

  const restoreSnapshot = useCallback(
    (snap: ReportSnapshot, pushCurrent = true) => {
      if (pushCurrent) {
        takeSnapshot("Trước khi khôi phục phiên bản");
      }

      isRestoringRef.current = true;
      const restoredItems = JSON.parse(JSON.stringify(snap.items));
      setReportItems(restoredItems);
      setPlanNotes(snap.planNotes || "");
      setSuggestions(snap.suggestions || "");
      setConfig((prev) => ({
        ...prev,
        customDocNumber: snap.customDocNumber ?? prev.customDocNumber,
        customDate: snap.customDate ?? prev.customDate,
        customTitle: snap.customTitle ?? prev.customTitle,
      }));

      saveMonthDataToFirebase(restoredItems, snap.planNotes, snap.suggestions, {
        ...configRef.current,
        customDocNumber: snap.customDocNumber ?? configRef.current.customDocNumber,
        customDate: snap.customDate ?? configRef.current.customDate,
        customTitle: snap.customTitle ?? configRef.current.customTitle,
      });

      showToast(`Đã khôi phục thành công phiên bản lúc ${snap.timeStr} (${snap.activeCount} mục)!`, "success");
      setTimeout(() => {
        isRestoringRef.current = false;
      }, 500);
    },
    [takeSnapshot, saveMonthDataToFirebase, showToast]
  );

  const handleUndo = useCallback(() => {
    if (undoStackRef.current.length <= 1) {
      showToast("Không còn thay đổi trước đó để hoàn tác.", "info");
      return;
    }
    const current = undoStackRef.current.pop();
    if (current) redoStackRef.current.push(current);
    const prev = undoStackRef.current[undoStackRef.current.length - 1];
    if (prev) {
      restoreSnapshot(prev, false);
      setCanUndo(undoStackRef.current.length > 1);
    }
  }, [restoreSnapshot, showToast]);

  const handleDeleteForeignTasks = useCallback(
    async (snap: ReportSnapshot) => {
      if (!user) return;
      const snapIds = new Set(snap.items.map((i) => i.id));
      const mStr = String(selMonth + 1).padStart(2, "0");
      const yStr = String(selYear);

      const foreignTasks = allTasks.filter((t) => {
        const dateStr = t.endDate || t.startDate || t.dueDate || "";
        const prefix = isFullYear ? `${yStr}-` : `${yStr}-${mStr}`;
        if (!dateStr.startsWith(prefix)) return false;
        return !snapIds.has(t.id);
      });

      if (foreignTasks.length === 0) {
        showToast("Không có tác vụ nào phát sinh sau phiên bản này.", "info");
        return;
      }

      const confirmed = await appNotify.confirm({
        title: "Xóa công việc phát sinh",
        message: `Bạn có chắc chắn muốn xóa vĩnh viễn ${foreignTasks.length} công việc đã nạp nhầm này khỏi Firestore?`,
        confirmLabel: "Xóa vĩnh viễn",
        tone: "danger",
      });
      if (!confirmed) {
        return;
      }

      let count = 0;
      for (const t of foreignTasks) {
        try {
          await deleteDoc(doc(db, "users", user.uid, "tasks", t.id));
          count++;
        } catch (err) {
          console.error("Lỗi xóa task phát sinh:", err);
        }
      }

      showToast(`Đã xóa vĩnh viễn ${count} công việc nạp nhầm khỏi hệ thống!`, "success");
      fetchData(true);
    },
    [user, db, selMonth, selYear, isFullYear, allTasks, showToast, appNotify, fetchData]
  );

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "z" && !e.shiftKey) {
        const target = e.target as HTMLElement;
        if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)) {
          return;
        }
        e.preventDefault();
        handleUndo();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [handleUndo]);

  const toggleItem = useCallback(
    (idx: number) => {
      setReportItems((prev) => {
        const next = [...prev];
        next[idx] = { ...next[idx], reportInclude: !next[idx].reportInclude };
        saveMonthDataToFirebase(next);
        return next;
      });
    },
    [saveMonthDataToFirebase]
  );

  const toggleAllItems = useCallback(
    (include: boolean) => {
      setReportItems((prev) => {
        const next = prev.map((item) => ({ ...item, reportInclude: include }));
        saveMonthDataToFirebase(next);
        return next;
      });
      showToast(include ? "Đã chọn tất cả công việc vào báo cáo." : "Đã bỏ chọn tất cả công việc khỏi báo cáo.", "info");
    },
    [saveMonthDataToFirebase, showToast]
  );

  const toggleGroupExpand = useCallback((groupId: string) => {
    setExpandedGroups((prev) => ({ ...prev, [groupId]: !prev[groupId] }));
  }, []);

  /* ── Drag & Drop ── */
  const handleDragStart = useCallback((e: React.DragEvent, idx: number) => {
    dragIdxRef.current = idx;
    (e.target as HTMLElement).classList.add("dragging");
  }, []);

  const handleDragEnd = useCallback((e: React.DragEvent) => {
    (e.target as HTMLElement).classList.remove("dragging");
    document.querySelectorAll(".drag-over").forEach((el) => el.classList.remove("drag-over"));
  }, []);

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    (e.currentTarget as HTMLElement).classList.add("drag-over");
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    (e.currentTarget as HTMLElement).classList.remove("drag-over");
  }, []);

  const handleDrop = useCallback(
    (e: React.DragEvent, dropIdx: number) => {
      e.preventDefault();
      (e.currentTarget as HTMLElement).classList.remove("drag-over");
      const fromIdx = dragIdxRef.current;
      if (fromIdx === null || fromIdx === dropIdx) return;
      setReportItems((prev) => {
        const next = [...prev];
        const [moved] = next.splice(fromIdx, 1);
        next.splice(dropIdx, 0, moved);
        saveMonthDataToFirebase(next);
        return next;
      });
      dragIdxRef.current = null;
    },
    [saveMonthDataToFirebase]
  );

  const addGroup = useCallback(async () => {
    const title = await appNotify.prompt({
      title: "Thêm nhóm báo cáo mới",
      label: "Nhập tên nhóm mới (VD: Chụp hình sự kiện & đoàn công tác):",
      placeholder: "Nhập tên nhóm...",
      confirmLabel: "Thêm nhóm",
    });
    if (!title) return;
    setReportItems((prev) => {
      const next = [...prev, { id: "grp_" + Date.now(), title, isGroup: true, reportInclude: true }];
      saveMonthDataToFirebase(next);
      return next;
    });
    showToast(`Đã thêm nhóm "${title}".`, "success");
  }, [appNotify, saveMonthDataToFirebase, showToast]);

  const deleteGroup = useCallback(
    async (idx: number) => {
      const ok = await appNotify.confirm({
        title: "Xóa nhóm báo cáo",
        message: "Bạn có chắc chắn muốn xóa nhóm này khỏi báo cáo?",
        confirmLabel: "Xóa nhóm",
        tone: "danger",
      });
      if (!ok) return;
      setReportItems((prev) => {
        const next = prev.filter((_, i) => i !== idx);
        saveMonthDataToFirebase(next);
        return next;
      });
      showToast("Đã xóa nhóm khỏi báo cáo.", "info");
    },
    [appNotify, saveMonthDataToFirebase, showToast]
  );

  const renameGroup = useCallback(
    async (idx: number, oldTitle: string) => {
      const newTitle = await appNotify.prompt({
        title: "Đổi tên nhóm báo cáo",
        label: "Tên nhóm mới:",
        initialValue: oldTitle,
        confirmLabel: "Lưu tên nhóm",
      });
      if (!newTitle) return;
      setReportItems((prev) => {
        const next = [...prev];
        next[idx] = { ...next[idx], title: newTitle };
        saveMonthDataToFirebase(next);
        return next;
      });
      showToast("Đã cập nhật tên nhóm báo cáo.", "success");
    },
    [appNotify, saveMonthDataToFirebase, showToast]
  );

  // Mẫu khung chuẩn ICC nhanh 1-Click: Tự động gom các sự kiện dài ngày & gom nhóm chuẩn 5 phần ICC
  const applyICCPresets = useCallback(() => {
    takeSnapshot("Trước khi áp dụng khung chuẩn ICC");
    setReportItems((prev) => {
      // 1. Thu thập toàn bộ task: từ reportItems và từ allTasks của tháng
      const taskMap = new Map<string, TaskItem | ReportItem>();
      
      const monthTasks = allTasks.filter((t) => {
        if (t.isRecurring && !t.instanceDate) return false;
        const dateStr = t.endDate || t.startDate || t.dueDate || "";
        if (!dateStr) return false;
        const parts = dateStr.slice(0, 10).split("-");
        if (parts.length >= 2) {
          const y = parseInt(parts[0], 10);
          const m = parseInt(parts[1], 10) - 1;
          return isFullYear ? y === selYear : m === selMonth && y === selYear;
        }
        const d = new Date(dateStr);
        return (
          !isNaN(d.getTime()) &&
          (isFullYear ? d.getFullYear() === selYear : d.getMonth() === selMonth && d.getFullYear() === selYear)
        );
      });

      monthTasks.forEach((t) => taskMap.set(t.id, t));
      prev.filter((i) => !i.isGroup).forEach((i) => {
        if (!taskMap.has(i.id)) taskMap.set(i.id, i);
      });

      // 2. Tự động gom các sự kiện cùng nội dung nhưng diễn ra nhiều ngày liên tiếp
      const rawTasks = Array.from(taskMap.values());
      const merged = mergeMultiDayEvents(rawTasks);

      const toReportItem = (t: any): ReportItem => ({
        id: t.id || `task_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        title: t.title,
        category: t.category && t.category !== "khac" ? t.category : detectICCCategory(t.title),
        isGroup: false,
        reportInclude: t.reportInclude !== false,
        description: t.description,
        collaborator: t.collaborator || t.assignee,
        startDate: t.startDate,
        endDate: t.endDate,
        location: t.location || t.loc,
        time: t.time,
        status: t.status,
      });

      const processed = merged.map(toReportItem);

      // Sắp xếp theo ngày
      processed.sort((a, b) => new Date(a.startDate || a.endDate || "").getTime() - new Date(b.startDate || b.endDate || "").getTime());

      // Phân loại vào 5 nhóm chuẩn ICC
      const sec1Tasks = processed.filter((t) => !t.category || t.category === "chup_hinh" || t.category === "tin_bai");
      const sec2Tasks = processed.filter((t) => t.category === "tuyen_sinh");
      const sec3Tasks = processed.filter((t) => t.category === "tot_nghiep");
      const sec4Tasks = processed.filter((t) => t.category === "phoi_hop");
      const sec5Tasks = processed.filter((t) => t.category === "dang_vien" || t.category === "thiet_bi" || t.category === "sang_kien" || t.category === "khac");
      const secKeHoachTasks = processed.filter((t) => t.category === "ke_hoach");

      const newItems: ReportItem[] = [
        { id: `grp_icc_1_${Date.now()}`, title: "1. Hoạt động truyền thông (Chụp hình & Tin bài)", isGroup: true, reportInclude: true },
        ...sec1Tasks,
        { id: `grp_icc_2_${Date.now()}`, title: "2. Hoạt động hỗ trợ tuyển sinh", isGroup: true, reportInclude: true },
        ...sec2Tasks,
        { id: `grp_icc_3_${Date.now()}`, title: "3. Tổ chức sự kiện tại trường (Chụp hình tốt nghiệp)", isGroup: true, reportInclude: true },
        ...sec3Tasks,
        { id: `grp_icc_4_${Date.now()}`, title: "4. Hoạt động phối hợp với các đơn vị trong trường", isGroup: true, reportInclude: true },
        ...sec4Tasks,
        { id: `grp_icc_5_${Date.now()}`, title: "5. Công tác Đảng viên & các hoạt động khác", isGroup: true, reportInclude: true },
        ...sec5Tasks,
      ];

      if (secKeHoachTasks.length > 0) {
        newItems.push(
          { id: `grp_icc_kehoach_${Date.now()}`, title: "Kế hoạch công tác tháng tới", isGroup: true, reportInclude: true },
          ...secKeHoachTasks
        );
      }

      saveMonthDataToFirebase(newItems);
      return newItems;
    });
    showToast("Đã áp dụng Khung chuẩn ICC và tự động gom lịch nhiều ngày!", "success");
  }, [allTasks, selMonth, selYear, isFullYear, saveMonthDataToFirebase, showToast]);

  const generateSuggestions = useCallback(() => {
    const periodText = isFullYear ? `năm ${selYear}` : `tháng ${selMonth + 1}/${selYear}`;
    const val = `- Hoàn thành tốt các nhiệm vụ tác nghiệp chụp ảnh sự kiện, viết bài đăng website và phục vụ các sự kiện trọng tâm trong ${periodText}.\n- Đề xuất Ban Giám đốc tiếp tục tạo điều kiện trang bị thêm phụ kiện thẻ nhớ tốc độ cao phục vụ các đợt tác nghiệp lớn sắp tới.`;
    handleSuggestionsChange(val);
  }, [selMonth, selYear, isFullYear, handleSuggestionsChange]);

  /* ── Export Excel (.xlsx) Công việc cá nhân (Tháng hoặc Cả năm) ── */
  const handleExportExcel = useCallback(async () => {
    setIsExportingExcel(true);
    try {
      const staffName = config.creatorName.trim() || accountDisplayName || "Chuyen_vien_ICC";
      const { exportPersonalReportExcel } = await import("@/lib/personal-excel-export");
      const blob = await exportPersonalReportExcel({
        items: reportItems,
        month: isFullYear ? 0 : selMonth + 1,
        year: selYear,
        staffName,
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      const slug = staffName.replace(/\s+/g, "_");
      const mLabel = String(selMonth + 1).padStart(2, "0");
      a.download = isFullYear
        ? `Thong_Ke_Cong_Viec_Nam_${selYear}_${slug}.xlsx`
        : `Thong_Ke_Cong_Viec_Thang_${mLabel}_${selYear}_${slug}.xlsx`;
      a.click();
      URL.revokeObjectURL(url);
      showToast(
        `Đã xuất file Excel Công việc cá nhân (${isFullYear ? `Năm ${selYear}` : `Tháng ${mLabel}/${selYear}`})!`,
        "success"
      );
    } catch (err) {
      console.error("Lỗi xuất Excel công việc cá nhân:", err);
      showToast("Có lỗi xảy ra khi tạo file Excel.", "error");
    } finally {
      setIsExportingExcel(false);
    }
  }, [reportItems, isFullYear, selMonth, selYear, config.creatorName, accountDisplayName, showToast]);

  /* ── Export Word (.docx) trực tiếp trên Web chuẩn ICC ── */
  const handleExportWord = useCallback(async () => {
    setIsExportingWord(true);
    try {
      const {
        Document,
        Paragraph,
        TextRun,
        Table,
        TableRow,
        TableCell,
        WidthType,
        AlignmentType,
        BorderStyle,
        Packer,
      } = await import("docx");
      const monthLabel = String(selMonth + 1).padStart(2, "0");
      const nextMonthLabel = String(selMonth + 2 > 12 ? 1 : selMonth + 2).padStart(2, "0");
      const nextYear = selMonth + 2 > 12 ? selYear + 1 : selYear;
      const now = new Date();
      const reportDateStr = config.customDate || `TP. Hồ Chí Minh, ngày ${now.getDate()} tháng ${now.getMonth() + 1} năm ${now.getFullYear()}`;
      const reportDocNo = config.customDocNumber || `Số:       /BC-  ${isFullYear ? "TỔNG KẾT" : monthLabel} /${selYear}`;
      const docMainTitle = config.customTitle || (isFullYear ? `BÁO CÁO HOẠT ĐỘNG NĂM ${selYear}` : `BÁO CÁO HOẠT ĐỘNG THÁNG ${monthLabel}/${selYear}`);
      const docNextTitle = isFullYear ? `VÀ KẾ HOẠCH NĂM ${selYear + 1}` : `VÀ KẾ HOẠCH THÁNG ${nextMonthLabel}/${nextYear}`;
      const sec1Title = isFullYear ? `I. BÁO CÁO KẾT QUẢ HOẠT ĐỘNG NĂM ${selYear}` : `I. BÁO CÁO KẾT QUẢ HOẠT ĐỘNG THÁNG ${monthLabel}/${selYear}`;
      const sec2Title = isFullYear ? `II. KẾ HOẠCH CÔNG TÁC NĂM ${selYear + 1}` : `II. KẾ HOẠCH CÔNG TÁC THÁNG ${nextMonthLabel} NĂM ${nextYear}`;

      // Bảng đầu trang 1x2 chuẩn
      const headerTable = new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        borders: {
          top: { style: BorderStyle.NONE },
          bottom: { style: BorderStyle.NONE },
          left: { style: BorderStyle.NONE },
          right: { style: BorderStyle.NONE },
          insideHorizontal: { style: BorderStyle.NONE },
          insideVertical: { style: BorderStyle.NONE },
        },
        rows: [
          new TableRow({
            children: [
              new TableCell({
                width: { size: 48, type: WidthType.PERCENTAGE },
                children: [
                  new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: config.unit, font: "Times New Roman", size: 22 })] }),
                  new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: config.dept, font: "Times New Roman", bold: true, size: 22 })] }),
                  new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: "-------------------", font: "Times New Roman", size: 18 })] }),
                  new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: reportDocNo, font: "Times New Roman", italics: true, size: 22 })] }),
                ],
              }),
              new TableCell({
                width: { size: 52, type: WidthType.PERCENTAGE },
                children: [
                  new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: "CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM", font: "Times New Roman", bold: true, size: 23 })] }),
                  new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: "Độc lập - Tự do - Hạnh phúc", font: "Times New Roman", bold: true, size: 24 })] }),
                  new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: "-----------------------", font: "Times New Roman", size: 18 })] }),
                  new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: reportDateStr, font: "Times New Roman", italics: true, size: 22 })] }),
                ],
              }),
            ],
          }),
        ],
      });

      const bodyParagraphs: InstanceType<typeof Paragraph>[] = [
        new Paragraph({ children: [] }), // Khoảng cách
        new Paragraph({
          alignment: AlignmentType.CENTER,
          children: [new TextRun({ text: docMainTitle, bold: true, font: "Times New Roman", size: 28 })],
        }),
        new Paragraph({
          alignment: AlignmentType.CENTER,
          children: [new TextRun({ text: docNextTitle, bold: true, font: "Times New Roman", size: 26 })],
        }),
        new Paragraph({ children: [] }),
        new Paragraph({
          children: [new TextRun({ text: sec1Title, bold: true, font: "Times New Roman", size: 26 })],
        }),
      ];

      // Duyệt qua các items để đưa vào báo cáo
      reportItems.forEach((item) => {
        if (!item.reportInclude) return;
        if (item.isGroup) {
          if (item.title.toLowerCase().includes("kế hoạch công tác tháng tới") || item.title.toLowerCase().includes("kế hoạch tháng tới")) {
            return;
          }
          bodyParagraphs.push(
            new Paragraph({
              spacing: { before: 160, after: 80 },
              children: [new TextRun({ text: item.title, bold: true, font: "Times New Roman", size: 26 })],
            })
          );
        } else {
          if (item.category === "ke_hoach") return;

          const fullMeta = formatTaskTimeDateLoc(item);

          let cleanDesc = (item.description || "").trim();
          cleanDesc = cleanDesc.replace(/Trích xuất từ Lịch công tác ICC Online\s*/gi, "").trim();
          cleanDesc = cleanDesc.replace(/^\((Cả ngày|\d{1,2}:\d{2})\)$/i, "").trim();
          cleanDesc = cleanDesc.replace(/^:\s*/, "").trim();

          const runs: InstanceType<typeof TextRun>[] = [
            new TextRun({ text: `+ ${item.title}`, font: "Times New Roman", size: 26 }),
          ];
          if (fullMeta) {
            runs.push(new TextRun({ text: ` ${fullMeta}`, font: "Times New Roman", size: 26 }));
          }
          if (cleanDesc && cleanDesc !== item.title) {
            runs.push(new TextRun({ text: `: ${cleanDesc}`, font: "Times New Roman", size: 26 }));
          }

          bodyParagraphs.push(
            new Paragraph({
              indent: { left: 400 },
              spacing: { after: 60, line: 276 },
              children: runs,
            })
          );
        }
      });

      // Lấy danh sách nhiệm vụ kế hoạch tháng tới (từ task hoặc từ planNotes tùy chỉnh)
      const plannedTasks = reportItems.filter((item) => item.reportInclude && !item.isGroup && item.category === "ke_hoach");

      // Phần II: Kế hoạch
      bodyParagraphs.push(
        new Paragraph({ children: [] }),
        new Paragraph({
          spacing: { before: 200, after: 100 },
          children: [new TextRun({ text: sec2Title, bold: true, font: "Times New Roman", size: 26 })],
        })
      );

      if (planNotes && planNotes.trim()) {
        const lines = planNotes.split("\n").map((l) => l.trim()).filter(Boolean);
        lines.forEach((line) => {
          bodyParagraphs.push(
            new Paragraph({
              indent: { left: 400 },
              spacing: { after: 60, line: 276 },
              children: [new TextRun({ text: line, font: "Times New Roman", size: 26 })],
            })
          );
        });
      } else if (plannedTasks.length > 0) {
        plannedTasks.forEach((pTask, idx) => {
          bodyParagraphs.push(
            new Paragraph({
              indent: { left: 400 },
              spacing: { after: 60, line: 276 },
              children: [new TextRun({ text: `${idx + 1}. ${pTask.title}`, font: "Times New Roman", size: 26 })],
            })
          );
        });
      } else {
        bodyParagraphs.push(
          new Paragraph({
            indent: { left: 400 },
            spacing: { after: 60, line: 276 },
            children: [new TextRun({ text: "1. Tác nghiệp chụp ảnh các sự kiện định kỳ và đoàn công tác theo sự phân công của Lãnh đạo.", font: "Times New Roman", size: 26 })],
          }),
          new Paragraph({
            indent: { left: 400 },
            spacing: { after: 60, line: 276 },
            children: [new TextRun({ text: "2. Sản xuất tin bài tuyên truyền hoạt động đào tạo, NCKH đăng tải trên website Trường.", font: "Times New Roman", size: 26 })],
          }),
          new Paragraph({
            indent: { left: 400 },
            spacing: { after: 60, line: 276 },
            children: [new TextRun({ text: "3. Tham gia sinh hoạt Chi bộ định kỳ và hoàn thành tốt nhiệm vụ của người Đảng viên.", font: "Times New Roman", size: 26 })],
          })
        );
      }

      // Phần III: Kiến nghị
      bodyParagraphs.push(
        new Paragraph({ children: [] }),
        new Paragraph({
          children: [new TextRun({ text: "III. MỘT SỐ KIẾN NGHỊ - ĐỀ XUẤT", bold: true, font: "Times New Roman", size: 26 })],
        }),
        new Paragraph({
          children: [new TextRun({ text: suggestions || "- Kính đề nghị Ban Giám đốc tiếp tục tạo điều kiện thuận lợi để bản thân hoàn thành tốt nhiệm vụ.", font: "Times New Roman", size: 26 })],
        })
      );

      // Chữ ký chân trang
      const recipientLines = (config.recipients || "- Ban Giám đốc ICC (để b/c);\n- Lưu: VT, Hồ sơ cá nhân.")
        .split("\n")
        .map((l) => l.trim())
        .filter(Boolean);

      const recipientParas = [
        new Paragraph({ children: [new TextRun({ text: "Nơi nhận:", bold: true, italics: true, font: "Times New Roman", size: 22 })] }),
        ...recipientLines.map((line) => new Paragraph({ children: [new TextRun({ text: line, font: "Times New Roman", size: 20 })] })),
      ];

      let sigRows: InstanceType<typeof TableRow>[];
      if (config.showApprover) {
        sigRows = [
          new TableRow({
            children: [
              new TableCell({
                width: { size: 36, type: WidthType.PERCENTAGE },
                children: recipientParas,
              }),
              new TableCell({
                width: { size: 32, type: WidthType.PERCENTAGE },
                children: [
                  new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: config.creatorSignLabel || "NGƯỜI BÁO CÁO", bold: true, font: "Times New Roman", size: 22 })] }),
                  new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: config.creatorSignNote || "(Ký và ghi rõ họ tên)", italics: true, font: "Times New Roman", size: 20 })] }),
                  new Paragraph({ children: [new TextRun({ text: "" })] }),
                  new Paragraph({ children: [new TextRun({ text: "" })] }),
                  new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: config.creatorName.trim() || accountDisplayName, bold: true, font: "Times New Roman", size: 22 })] }),
                ],
              }),
              new TableCell({
                width: { size: 32, type: WidthType.PERCENTAGE },
                children: [
                  new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: config.approverTitle || "GIÁM ĐỐC TRUNG TÂM", bold: true, font: "Times New Roman", size: 22 })] }),
                  new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: config.approverSignNote || "(Ký và ghi rõ họ tên)", italics: true, font: "Times New Roman", size: 20 })] }),
                  new Paragraph({ children: [new TextRun({ text: "" })] }),
                  new Paragraph({ children: [new TextRun({ text: "" })] }),
                  new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: config.approverName || "", bold: true, font: "Times New Roman", size: 22 })] }),
                ],
              }),
            ],
          }),
        ];
      } else {
        sigRows = [
          new TableRow({
            children: [
              new TableCell({
                width: { size: 48, type: WidthType.PERCENTAGE },
                children: recipientParas,
              }),
              new TableCell({
                width: { size: 52, type: WidthType.PERCENTAGE },
                children: [
                  new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: config.creatorSignLabel || "NGƯỜI BÁO CÁO", bold: true, font: "Times New Roman", size: 24 })] }),
                  new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: config.creatorSignNote || "(Ký và ghi rõ họ tên)", italics: true, font: "Times New Roman", size: 22 })] }),
                  new Paragraph({ children: [new TextRun({ text: "" })] }),
                  new Paragraph({ children: [new TextRun({ text: "" })] }),
                  new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: config.creatorName.trim() || accountDisplayName, bold: true, font: "Times New Roman", size: 24 })] }),
                ],
              }),
            ],
          }),
        ];
      }

      const sigTable = new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        borders: {
          top: { style: BorderStyle.NONE },
          bottom: { style: BorderStyle.NONE },
          left: { style: BorderStyle.NONE },
          right: { style: BorderStyle.NONE },
          insideHorizontal: { style: BorderStyle.NONE },
          insideVertical: { style: BorderStyle.NONE },
        },
        rows: sigRows,
      });

      const doc = new Document({
        sections: [
          {
            properties: {
              page: {
                margin: {
                  top: 1250,
                  bottom: 1250,
                  left: 1150,
                  right: 1000,
                },
              },
            },
            children: [headerTable, ...bodyParagraphs, new Paragraph({ children: [] }), sigTable],
          },
        ],
      });

      const blob = await Packer.toBlob(doc);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      const authorSlug = (config.creatorName.trim() || accountDisplayName || "Ca_Nhan").replace(/\s+/g, "_");
      a.download = isFullYear
        ? `Bao_Cao_Nam_${selYear}_${authorSlug}.docx`
        : `Bao_Cao_Thang_${monthLabel}_${selYear}_${authorSlug}.docx`;
      a.click();
      URL.revokeObjectURL(url);
      showToast("Đã xuất file Word (.docx) chuẩn ICC thành công!", "success");
    } catch (err) {
      console.error("Lỗi xuất Word:", err);
      showToast("Đã xảy ra lỗi khi tạo file Word. Vui lòng thử lại!", "error");
    } finally {
      setIsExportingWord(false);
    }
  }, [reportItems, selMonth, selYear, isFullYear, config, accountDisplayName, suggestions, planNotes, showToast]);

  /* ── Print / PDF chuẩn Nghị định 30 ── */
  const handlePrint = useCallback(() => {
    const monthLabel = String(selMonth + 1).padStart(2, "0");
    const nextMonthLabel = String(selMonth + 2 > 12 ? 1 : selMonth + 2).padStart(2, "0");
    const nextYear = selMonth + 2 > 12 ? selYear + 1 : selYear;
    const now = new Date();
    const reportDateStr = config.customDate || `TP. Hồ Chí Minh, ngày ${now.getDate()} tháng ${now.getMonth() + 1} năm ${now.getFullYear()}`;
    const reportDocNo = config.customDocNumber || `Số:       /BC-  ${isFullYear ? "TỔNG KẾT" : monthLabel} /${selYear}`;
    const printMainTitle = config.customTitle || (isFullYear ? `BÁO CÁO HOẠT ĐỘNG NĂM ${selYear}` : `BÁO CÁO HOẠT ĐỘNG THÁNG ${monthLabel}/${selYear}`);
    const printNextTitle = isFullYear ? `VÀ KẾ HOẠCH NĂM ${selYear + 1}` : `VÀ KẾ HOẠCH THÁNG ${nextMonthLabel}/${nextYear}`;

    const recipientLines = (config.recipients || "- Ban Giám đốc ICC (để b/c);\n- Lưu: VT, Hồ sơ cá nhân.")
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean);
    const recipientHtml = `<b><i>Nơi nhận:</i></b><br>` + recipientLines.map((l) => `${sanitizeHtml(l)}<br>`).join("");

    const resolvedCreatorName = config.creatorName.trim() || accountDisplayName;
    let sigHtml = "";
    if (config.showApprover) {
      sigHtml = `
        <table class="sig-tbl" style="border:none!important;outline:none!important;">
          <tr style="border:none!important;">
            <td style="width:36%;font-size:11pt;border:none!important;">${recipientHtml}</td>
            <td style="width:32%;text-align:center;border:none!important;">
              <b>${sanitizeHtml(config.creatorSignLabel || "NGƯỜI BÁO CÁO")}</b><br>
              <i>${sanitizeHtml(config.creatorSignNote || "(Ký và ghi rõ họ tên)")}</i>
              <div style="height:55px;"></div>
              <b>${sanitizeHtml(resolvedCreatorName)}</b>
            </td>
            <td style="width:32%;text-align:center;border:none!important;">
              <b>${sanitizeHtml(config.approverTitle || "GIÁM ĐỐC TRUNG TÂM")}</b><br>
              <i>${sanitizeHtml(config.approverSignNote || "(Ký và ghi rõ họ tên)")}</i>
              <div style="height:55px;"></div>
              <b>${sanitizeHtml(config.approverName || "")}</b>
            </td>
          </tr>
        </table>
      `;
    } else {
      sigHtml = `
        <table class="sig-tbl" style="border:none!important;outline:none!important;">
          <tr style="border:none!important;">
            <td style="width:45%;font-size:11pt;border:none!important;">${recipientHtml}</td>
            <td style="width:55%;text-align:center;border:none!important;">
              <b>${sanitizeHtml(config.creatorSignLabel || "NGƯỜI BÁO CÁO")}</b><br>
              <i>${sanitizeHtml(config.creatorSignNote || "(Ký và ghi rõ họ tên)")}</i>
              <div style="height:55px;"></div>
              <b>${sanitizeHtml(resolvedCreatorName)}</b>
            </td>
          </tr>
        </table>
      `;
    }

    let bodyHtml = "";

    if (layoutMode === "icc") {
      // 1. Thể thức Hành chính Liền mạch chuẩn ICC
      bodyHtml += `<div class="sec-title">${isFullYear ? `I. BÁO CÁO KẾT QUẢ HOẠT ĐỘNG NĂM ${selYear}` : `I. BÁO CÁO KẾT QUẢ HOẠT ĐỘNG THÁNG ${monthLabel}/${selYear}`}</div>`;
      reportItems.forEach((item) => {
        if (!item.reportInclude) return;
        if (item.isGroup) {
          if (item.title.toLowerCase().includes("kế hoạch công tác tháng tới") || item.title.toLowerCase().includes("kế hoạch tháng tới")) {
            return;
          }
          bodyHtml += `<div class="group-title">${sanitizeHtml(item.title)}</div>`;
        } else {
          if (item.category === "ke_hoach") return;

          const fullMeta = formatTaskTimeDateLoc(item);

          let cleanDesc = (item.description || "").trim();
          cleanDesc = cleanDesc.replace(/Trích xuất từ Lịch công tác ICC Online\s*/gi, "").trim();
          cleanDesc = cleanDesc.replace(/^\((Cả ngày|\d{1,2}:\d{2})\)$/i, "").trim();
          cleanDesc = cleanDesc.replace(/^:\s*/, "").trim();

          const metaSpan = fullMeta ? ` <span style="color:#334155;">${sanitizeHtml(fullMeta)}</span>` : "";
          const descText = cleanDesc && cleanDesc !== item.title ? `: ${sanitizeHtml(cleanDesc)}` : "";
          bodyHtml += `<p class="item-line">+ ${sanitizeHtml(item.title)}${metaSpan}${descText}</p>`;
        }
      });

      const plannedTasks = reportItems.filter((item) => item.reportInclude && !item.isGroup && item.category === "ke_hoach");

      bodyHtml += `<div class="sec-title" style="margin-top:16px;">${isFullYear ? `II. KẾ HOẠCH CÔNG TÁC NĂM ${selYear + 1}` : `II. KẾ HOẠCH CÔNG TÁC THÁNG ${nextMonthLabel} NĂM ${nextYear}`}</div>`;
      if (planNotes && planNotes.trim()) {
        const lines = planNotes.split("\n").map((l) => l.trim()).filter(Boolean);
        lines.forEach((line) => {
          bodyHtml += `<p class="item-line">${sanitizeHtml(line)}</p>`;
        });
      } else if (plannedTasks.length > 0) {
        plannedTasks.forEach((pTask, idx) => {
          bodyHtml += `<p class="item-line">${idx + 1}. ${sanitizeHtml(pTask.title)}</p>`;
        });
      } else {
        bodyHtml += `<p class="item-line">1. Tác nghiệp chụp ảnh các sự kiện định kỳ và đoàn công tác theo sự phân công của Lãnh đạo.</p>`;
        bodyHtml += `<p class="item-line">2. Sản xuất tin bài tuyên truyền hoạt động đào tạo, NCKH đăng tải trên website Trường.</p>`;
        bodyHtml += `<p class="item-line">3. Tham gia sinh hoạt Chi bộ định kỳ và hoàn thành tốt nhiệm vụ của người Đảng viên.</p>`;
      }

      bodyHtml += `<div class="sec-title" style="margin-top:16px;">III. MỘT SỐ KIẾN NGHỊ - ĐỀ XUẤT</div>`;
      bodyHtml += `<p class="item-line">${sanitizeHtml(suggestions || "- Kính đề nghị Ban Giám đốc tiếp tục tạo điều kiện thuận lợi để bản thân hoàn thành tốt nhiệm vụ.")}</p>`;
    } else {
      // 2. Thể thức Bảng chi tiết
      let stt = 1;
      let tableRowsHtml = "";
      reportItems.forEach((item, idx) => {
        if (item.isGroup) {
          const nextGroupIdx = reportItems.findIndex((x, i) => i > idx && x.isGroup);
          const sliceEnd = nextGroupIdx === -1 ? reportItems.length : nextGroupIdx;
          const children = reportItems.slice(idx + 1, sliceEnd);
          if (children.some((c) => c.reportInclude) || item.reportInclude) {
            tableRowsHtml += `<tr><td colspan="5" class="group-cell">${sanitizeHtml(item.title)}</td></tr>`;
          }
        } else if (item.reportInclude) {
          const d1 = item.startDate ? new Date(item.startDate).toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit" }) : "";
          const d2 = item.endDate ? new Date(item.endDate).toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit" }) : "";
          const desc = sanitizeHtml((item.description || "").replace(/- /g, "• ")).replace(/\n/g, "<br>");
          tableRowsHtml += `<tr><td class="col-stt">${stt++}</td><td class="col-desc">${sanitizeHtml(item.title)}${desc ? `<div class="desc-text">${desc}</div>` : ""}</td><td class="col-date">${sanitizeHtml(d1)}</td><td class="col-date">${sanitizeHtml(d2)}</td><td class="col-note">${sanitizeHtml(item.collaborator || "")}</td></tr>`;
        }
      });
      bodyHtml += `<div class="sec-title">I. Nội dung chi tiết:</div>`;
      bodyHtml += `<table class="data-tbl"><thead><tr><th class="col-stt">STT</th><th class="col-desc">Nội dung công việc</th><th class="col-date">Bắt đầu</th><th class="col-date">Kết thúc</th><th class="col-note">Ghi chú/Phối hợp</th></tr></thead><tbody>${tableRowsHtml}</tbody></table>`;
      bodyHtml += `<div class="sec-title">II. Đề xuất/Kiến nghị:</div><div class="suggest-text">${sanitizeHtml(suggestions || "Không có.")}</div>`;
    }

    const printHtml = `<!DOCTYPE html><html lang="vi"><head><meta charset="UTF-8"><title>${isFullYear ? `Báo cáo năm ${selYear}` : `Báo cáo tháng ${monthLabel}/${selYear}`}</title><style>@page{size:A4;margin:20mm 18mm 20mm 20mm}*{margin:0;padding:0;box-sizing:border-box}body{font-family:'Times New Roman',serif;font-size:13pt;line-height:1.35;color:#000;padding:0}.header-tbl{width:100%;border-collapse:collapse;margin-bottom:16px;border:none!important;outline:none!important}.header-tbl tr, .header-tbl td{border:none!important;outline:none!important;vertical-align:top;padding:2px}.unit{font-size:11pt;text-align:center}.dept{font-size:11pt;font-weight:700;text-align:center}.country{font-size:11.5pt;font-weight:700;text-align:center}.motto{font-size:12pt;font-weight:700;text-align:center}.line{width:110px;height:1px;background:#000;margin:2px auto 4px auto}.so{font-size:11pt;font-style:italic;text-align:center}.date{font-size:11.5pt;font-style:italic;text-align:center}.title-wrap{text-align:center;margin:16px 0 10px}.title{font-size:14pt;font-weight:700}.subtitle{font-size:13pt;font-weight:700}.sec-title{font-weight:700;font-size:13pt;margin:12px 0 4px}.group-title{font-weight:700;font-size:13pt;margin:8px 0 2px}.item-line{margin:3px 0 3px 20px;text-align:justify;font-size:13pt;font-weight:normal}.data-tbl{width:100%;border-collapse:collapse;border:1px solid #000;margin:10px 0;font-size:11pt}.data-tbl th{border:1px solid #000;padding:6px;background:#f3f4f6;font-weight:700}.data-tbl td{border:1px solid #000;padding:6px;vertical-align:top}.col-stt{width:40px;text-align:center}.col-desc{text-align:justify}.col-date{width:96px;text-align:center}.col-note{width:112px;text-align:center}.group-cell{font-weight:700;background:#f8fafc;text-align:left}.sig-tbl{width:100%;border-collapse:collapse;margin-top:32px;page-break-inside:avoid;border:none!important;outline:none!important}.sig-tbl tr, .sig-tbl td{border:none!important;outline:none!important;vertical-align:top}</style></head><body><table class="header-tbl" style="border:none!important;outline:none!important;"><tr><td style="width:48%;border:none!important;"><div class="unit">${sanitizeHtml(config.unit || "")}</div><div class="dept">${sanitizeHtml(config.dept || "")}</div><div class="line"></div><div class="so">${sanitizeHtml(reportDocNo)}</div></td><td style="width:52%;border:none!important;"><div class="country">CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</div><div class="motto">Độc lập - Tự do - Hạnh phúc</div><div class="line"></div><div class="date">${sanitizeHtml(reportDateStr)}</div></td></tr></table><div class="title-wrap"><div class="title">${sanitizeHtml(printMainTitle)}</div><div class="subtitle">${sanitizeHtml(printNextTitle)}</div></div><div class="body-content">${bodyHtml}</div>${sigHtml}</body></html>`;

    const printWindow = window.open("", "_blank");
    if (printWindow) {
      printWindow.opener = null;
      printWindow.document.write(printHtml);
      printWindow.document.close();
      printWindow.focus();
      printWindow.onload = () => printWindow.print();
      setTimeout(() => printWindow.print(), 500);
      showToast("Đang chuẩn bị trang In / Xuất PDF...", "info");
    } else {
      showToast("Trình duyệt đang chặn Pop-up. Vui lòng cho phép Pop-up trên thanh địa chỉ URL để In!", "warning");
    }
  }, [reportItems, selMonth, selYear, isFullYear, config, accountDisplayName, suggestions, layoutMode, planNotes, showToast]);

  /* ── Computed values for preview ── */
  const now = new Date();
  const monthLabel = String(selMonth + 1).padStart(2, "0");
  const nextMonthLabel = String(selMonth + 2 > 12 ? 1 : selMonth + 2).padStart(2, "0");
  const nextYear = selMonth + 2 > 12 ? selYear + 1 : selYear;

  // Dạng Bảng preview
  const previewRows = useMemo(() => {
    let stt = 1;
    const rows: React.ReactNode[] = [];
    reportItems.forEach((item, idx) => {
      if (item.isGroup) {
        const nextGroupIdx = reportItems.findIndex((x, i) => i > idx && x.isGroup);
        const sliceEnd = nextGroupIdx === -1 ? reportItems.length : nextGroupIdx;
        const children = reportItems.slice(idx + 1, sliceEnd);
        if (children.some((c) => c.reportInclude) || item.reportInclude) {
          rows.push(
            <tr key={`group-${item.id}-${idx}`}>
              <td colSpan={5} className="rp-table-cell rp-group-cell">
                {item.title}
              </td>
            </tr>
          );
        }
      } else if (item.reportInclude) {
        const d1 = item.startDate ? new Date(item.startDate).toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit" }) : "";
        const d2 = item.endDate ? new Date(item.endDate).toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit" }) : "";
        const desc = (item.description || "").replace(/- /g, "• ").replace(/\n/g, "<br>");
        rows.push(
          <tr key={`task-${item.id}-${idx}`}>
            <td className="rp-table-cell rp-col-stt">{stt++}</td>
            <td className="rp-table-cell rp-col-desc">
              {item.title}
              {desc && <div className="rp-desc-text">{desc}</div>}
            </td>
            <td className="rp-table-cell rp-col-date">{d1}</td>
            <td className="rp-table-cell rp-col-date">{d2}</td>
            <td className="rp-table-cell rp-col-note">{item.collaborator || ""}</td>
          </tr>
        );
      }
    });
    return rows;
  }, [reportItems]);

  const activeCount = useMemo(() => {
    return reportItems.filter((i) => !i.isGroup && i.reportInclude).length;
  }, [reportItems]);

  /* ── Render ── */
  return (
    <div className="rp-personal-module">
      {/* ═══ TOP TOOLBAR ═══ */}
      <header className="rp-toolbar">
        <div className="rp-toolbar-left">
          <Link
            href="/admin/"
            className="rp-btn-action-toolbar"
            style={{ textDecoration: "none" }}
            title="Quay lại trang Cập nhật công việc cá nhân"
          >
            &larr; Công việc
          </Link>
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
            <span className="rp-customize-badge" title={`${activeCount} mục đưa vào báo cáo`}>
              {activeCount}
            </span>
          </button>

          {/* Quick Guide Link to Unified Admin FAQ Help Center */}
          <Link
            href="/admin/help/?topic=personal_report"
            className="rp-btn-icon-toolbar rp-btn-guide"
            style={{ textDecoration: "none", display: "inline-flex", alignItems: "center", justifyContent: "center" }}
            title="Mở Trung tâm Trợ giúp & FAQ quy trình lập báo cáo ICC"
          >
            <svg width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.2" viewBox="0 0 24 24">
              <circle cx="12" cy="12" r="10" />
              <path strokeLinecap="round" d="M9.09 9a3 3 0 015.83 1c0 2-3 3-3 3" />
              <line x1="12" y1="17" x2="12.01" y2="17" strokeWidth="3" strokeLinecap="round" />
            </svg>
          </Link>

          {/* Undo Button */}
          <button
            className="rp-btn-action-toolbar"
            onClick={handleUndo}
            disabled={!canUndo}
            type="button"
            title="Hoàn tác thay đổi vừa thực hiện (Ctrl+Z)"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
              <path d="M3 7v6h6" />
              <path d="M21 17a9 9 0 00-9-9 9 9 0 00-6 2.3L3 13" />
            </svg>
            <span>Hoàn tác</span>
          </button>

          {/* 24h History Button */}
          <button
            className="rp-btn-action-toolbar"
            onClick={() => setHistoryModalOpen(true)}
            type="button"
            title="Lịch sử phiên bản trong 24 giờ qua: Khôi phục khi lỡ tay nạp nhầm nội dung"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
              <circle cx="12" cy="12" r="10" />
              <polyline points="12 6 12 12 16 14" />
            </svg>
            <span>Lịch sử 24h</span>
            {snapshots.length > 0 && (
              <span className="rp-history-badge">{snapshots.length}</span>
            )}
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
              aria-label="Chọn tháng hoặc cả năm báo cáo"
            >
              <option value={-1}>Cả năm (12 tháng)</option>
              {MONTHS.map((m, i) => (
                <option key={i} value={i}>
                  {m}
                </option>
              ))}
            </select>
            <select
              className="rp-toolbar-select"
              value={selYear}
              onChange={(e) => setSelYear(Number(e.target.value))}
              aria-label="Chọn năm báo cáo"
            >
              {Array.from({ length: 8 }, (_, i) => 2024 + i).map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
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

          <div className="rp-toolbar-divider" />

          {/* Segmented View Mode Toggle: Chuẩn ICC vs Dạng Bảng */}
          <div className="rp-view-toggle">
            <button
              type="button"
              className={`rp-view-btn ${layoutMode === "icc" ? "active" : ""}`}
              onClick={() => setLayoutMode("icc")}
              title="Xem theo thể thức Văn bản Hành chính chuẩn ICC"
            >
              Chuẩn ICC (Hành chính)
            </button>
            <button
              type="button"
              className={`rp-view-btn ${layoutMode === "table" ? "active" : ""}`}
              onClick={() => setLayoutMode("table")}
              title="Xem theo thể thức Bảng chi tiết"
            >
              Dạng Bảng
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

          {/* Nút Xuất Word (.docx) chuẩn ICC */}
          <button
            className="rp-btn-docx-toolbar"
            onClick={handleExportWord}
            disabled={isExportingWord}
            type="button"
            title="Tải file Word (.docx) chuẩn mẫu ICC để in hoặc chỉnh sửa"
          >
            <svg width="17" height="17" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
            </svg>
            <span>{isExportingWord ? "Đang xuất..." : "Xuất Word (.docx)"}</span>
          </button>

          {/* Nút Xuất Excel (.xlsx) */}
          <button
            className="rp-btn-action rp-btn-download"
            onClick={handleExportExcel}
            disabled={isExportingExcel}
            type="button"
            title="Xuất thống kê công việc cá nhân (.xlsx)"
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
              <polyline points="14 2 14 8 20 8" />
              <line x1="8" y1="13" x2="16" y2="13" />
              <line x1="8" y1="17" x2="16" y2="17" />
              <line x1="10" y1="9" x2="8" y2="9" />
            </svg>
            <span>{isExportingExcel ? "Đang xuất..." : "Xuất Excel (.xlsx)"}</span>
          </button>

          {/* Nút In báo cáo / PDF */}
          <button
            className="rp-btn-print-toolbar"
            onClick={handlePrint}
            type="button"
            title="In hoặc xuất PDF theo thể thức Nghị định 30/2020/NĐ-CP"
          >
            <svg width="17" height="17" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm7-8a2 2 0 11-4 0 2 2 0 014 0z" />
            </svg>
            <span>In / PDF</span>
          </button>
        </div>
      </header>

      {/* ═══ FLOATING CUSTOMIZE DRAWER ═══ */}
      <div
        className={`rp-panel-overlay${panelOpen ? " rp-panel-open" : ""}`}
        onClick={() => setPanelOpen(false)}
      />

      <aside className={`rp-panel${panelOpen ? " rp-panel-open" : ""}${panelFullscreen ? " rp-panel-fullscreen" : ""}`}>
        <div className="rp-panel-header">
          <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
            <h2 className="rp-panel-header-title">Tùy chỉnh báo cáo</h2>
            <span style={{ fontSize: "12px", background: "#e0e7ff", color: "#3730a3", padding: "3px 8px", borderRadius: "4px", fontWeight: "700" }}>
              {isFullYear ? `Cả năm ${selYear}` : `Tháng ${monthLabel}/${selYear}`}
            </span>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            {/* Undo Button in Drawer */}
            <button
              className="rp-btn-secondary"
              onClick={handleUndo}
              disabled={!canUndo}
              type="button"
              title="Hoàn tác thay đổi vừa thực hiện (Ctrl+Z)"
              style={{ padding: "6px 10px", fontSize: "12px", opacity: canUndo ? 1 : 0.6, cursor: canUndo ? "pointer" : "not-allowed", display: "inline-flex", alignItems: "center", gap: "5px" }}
            >
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                <path d="M3 7v6h6" />
                <path d="M21 17a9 9 0 00-9-9 9 9 0 00-6 2.3L3 13" />
              </svg>
              <span>Hoàn tác</span>
            </button>

            {/* 24h History Button in Drawer */}
            <button
              className="rp-btn-secondary"
              onClick={() => setHistoryModalOpen(true)}
              type="button"
              title="Lịch sử phiên bản trong 24 giờ qua: Khôi phục khi lỡ tay nạp nhầm nội dung"
              style={{ padding: "6px 10px", fontSize: "12px", display: "inline-flex", alignItems: "center", gap: "5px" }}
            >
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                <circle cx="12" cy="12" r="10" />
                <polyline points="12 6 12 12 16 14" />
              </svg>
              <span>Lịch sử ({snapshots.length})</span>
            </button>

            {/* Toggle Fullscreen button */}
            <button
              className="rp-btn-secondary"
              onClick={togglePanelFullscreen}
              type="button"
              title={panelFullscreen ? "Thu nhỏ về dạng ngăn kéo bên cạnh" : "Mở rộng toàn màn hình"}
              style={{ padding: "6px 12px", fontSize: "12.5px" }}
            >
              {panelFullscreen ? (
                <>
                  <svg width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M9 9L4 4m0 0l5 0m-5 0l0 5m11 2l5 5m0 0l-5 0m5 0l0-5M9 15l-5 5m0 0l5 0m-5 0l0-5m11-6l5-5m0 0l-5 0m5 0l0 5" />
                  </svg>
                  <span>Thu nhỏ</span>
                </>
              ) : (
                <>
                  <svg width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M4 8V4m0 0h4M4 4l5 5m11-5h-4m4 0v4m0-4l-5 5M4 16v4m0 0h4m-4 0l5-5m11 5l-5-5m5 5v-4m0 4h-4" />
                  </svg>
                  <span>Toàn màn hình</span>
                </>
              )}
            </button>

            {/* Cloud Sync Status Indicator */}
            <div
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "6px",
                fontSize: "12px",
                color: cloudSaving ? "#b45309" : "#15803d",
                background: cloudSaving ? "#fef3c7" : "#f0fdf4",
                padding: "5px 9px",
                borderRadius: "6px",
                border: `1px solid ${cloudSaving ? "#fde68a" : "#bbf7d0"}`,
                fontWeight: 500,
              }}
              title={cloudSaving ? "Đang lưu thay đổi..." : "Các tùy chỉnh báo cáo đã được lưu"}
            >
              <span
                style={{
                  width: "7px",
                  height: "7px",
                  borderRadius: "50%",
                  background: cloudSaving ? "#f59e0b" : "#22c55e",
                  display: "inline-block",
                }}
              />
              <span>{cloudSaving ? "Đang lưu..." : (cloudSyncedTime ? `Đã lưu (${cloudSyncedTime})` : "Đã lưu")}</span>
            </div>

            {/* Quick Cloud Save button */}
            <button
              className="rp-btn-secondary"
              style={{ padding: "6px 11px", fontSize: "12.5px", display: "inline-flex", alignItems: "center", gap: "5px" }}
              onClick={handleManualSaveCloud}
              disabled={cloudSaving}
              type="button"
              title="Lưu tùy chỉnh báo cáo"
            >
              <svg width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
              </svg>
              <span>{cloudSaving ? "Đang lưu..." : "Lưu báo cáo"}</span>
            </button>

            {/* Quick Word export button */}
            <button
              className="rp-btn-docx-toolbar"
              style={{ padding: "6px 12px", fontSize: "12.5px" }}
              onClick={handleExportWord}
              disabled={isExportingWord}
              type="button"
              title="Xuất file Word (.docx) chuẩn mẫu ICC"
            >
              <span>{isExportingWord ? "Đang xuất..." : "Xuất Word"}</span>
            </button>

            {/* Quick Print button */}
            <button
              className="rp-btn-print-toolbar"
              style={{ padding: "6px 12px", fontSize: "12.5px" }}
              onClick={handlePrint}
              type="button"
              title="In hoặc xuất PDF theo thể thức Nghị định 30"
            >
              <span>In / PDF</span>
            </button>

            {/* Close button */}
            <button
              className="rp-panel-close-btn"
              onClick={() => setPanelOpen(false)}
              type="button"
              title="Đóng bảng tùy chỉnh và xem trước báo cáo"
            >
              <svg width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
        </div>

        {/* ─── 4 TABS NAVIGATION ─── */}
        <div className="rp-drawer-tabs">
          <button
            type="button"
            className={`rp-drawer-tab ${drawerTab === "content" ? "active" : ""}`}
            onClick={() => setDrawerTab("content")}
            title="Quản lý công việc & nhóm việc"
          >
            Nội dung & Nhóm ({activeCount})
          </button>
          <button
            type="button"
            className={`rp-drawer-tab ${drawerTab === "info" ? "active" : ""}`}
            onClick={() => setDrawerTab("info")}
            title="Tùy chỉnh cơ quan, tiêu đề & nơi nhận"
          >
            Thông tin & Nơi nhận
          </button>
          <button
            type="button"
            className={`rp-drawer-tab ${drawerTab === "signer" ? "active" : ""}`}
            onClick={() => setDrawerTab("signer")}
            title="Tùy chỉnh người ký duyệt & người lập"
          >
            Người ký duyệt
          </button>
          <button
            type="button"
            className={`rp-drawer-tab ${drawerTab === "suggest" ? "active" : ""}`}
            onClick={() => setDrawerTab("suggest")}
            title="Kế hoạch tháng tới & Kiến nghị"
          >
            Kế hoạch & Đề xuất
          </button>
        </div>

        <div className="rp-panel-body">
          {/* ════ TAB 1: NỘI DUNG & NHÓM VIỆC ════ */}
          {drawerTab === "content" && (
            <div className={panelFullscreen ? "rp-fullscreen-2col" : "rp-section-box"}>
              {/* Left Column in Fullscreen / Top banner in drawer */}
              <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
                <div className="rp-banner-icc">
                  <div className="rp-banner-title">
                    <svg width="16" height="16" fill="currentColor" viewBox="0 0 20 20">
                      <path fillRule="evenodd" d="M11.3 1.046A1 1 0 0112 2v5h4a1 1 0 01.82 1.573l-7 10A1 1 0 018 18v-5H4a1 1 0 01-.82-1.573l7-10a1 1 0 011.12-.38z" clipRule="evenodd" />
                    </svg>
                    <span>Khung chuẩn ICC</span>
                  </div>
                  <p className="rp-banner-desc">
                    Phân loại công việc vào 5 nhóm chuẩn ICC và gộp sự kiện nhiều ngày liên tiếp.
                  </p>
                  <button className="rp-btn-preset-primary" onClick={applyICCPresets} type="button">
                    Áp dụng khung chuẩn ICC
                  </button>
                </div>

                <div className="rp-field-card" style={{ gap: "10px" }}>
                  <h4 style={{ margin: 0, fontSize: "13px", fontWeight: "700", color: "#1e293b" }}>Thao tác nhanh công việc</h4>
                  <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                    <button className="rp-btn-secondary" onClick={() => toggleAllItems(true)} type="button">
                      Chọn tất cả ({reportItems.filter((i) => !i.isGroup).length})
                    </button>
                    <button className="rp-btn-secondary" onClick={() => toggleAllItems(false)} type="button">
                      Bỏ chọn tất cả
                    </button>
                    <button className="rp-btn-secondary" onClick={addGroup} type="button">
                      + Thêm nhóm mới
                    </button>
                    <button className="rp-btn-secondary" onClick={() => fetchData(true)} type="button">
                      Tải lại dữ liệu
                    </button>
                  </div>
                  <p className="rp-hint" style={{ margin: "4px 0 0" }}>
                    Kéo thả các thanh công việc bên phải để sắp xếp thứ tự hiển thị trong báo cáo. Bỏ chọn để ẩn công việc khỏi văn bản.
                  </p>
                </div>
              </div>

              {/* Right Column in Fullscreen: Task list */}
              <div className="rp-section-box" style={{ background: "#ffffff", flex: 1 }}>
                <div className="rp-section-header">
                  <span className="rp-section-label">
                    Danh sách công việc & nhóm ({activeCount}/{reportItems.filter((i) => !i.isGroup).length} mục được chọn)
                  </span>
                </div>
                <div className="rp-sort-container" style={{ border: "1px solid #e2e8f0" }}>
                  <div className="rp-sort-list" style={panelFullscreen ? { maxHeight: "calc(100vh - 360px)", minHeight: "420px" } : undefined}>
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
                            style={item.isGroup ? { cursor: "pointer", fontWeight: 700 } : undefined}
                            title={item.isGroup ? "Nhấp để đổi tên nhóm" : item.title}
                          >
                            {item.title}
                          </span>
                          {item.category && !item.isGroup ? (
                            <span style={{ fontSize: 11, padding: "1px 6px", borderRadius: 4, background: "#f0f9ff", color: "#0369a1", fontWeight: 600, border: "1px solid #bae6fd", whiteSpace: "nowrap" }}>
                              {getICCCategoryShortLabel(item.category)}
                            </span>
                          ) : null}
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
            </div>
          )}

          {/* ════ TAB 2: THÔNG TIN VĂN BẢN & NƠI NHẬN ════ */}
          {drawerTab === "info" && (
            <div className={panelFullscreen ? "rp-fullscreen-2col" : "rp-field-card"}>
              {/* Left Column: Form general info */}
              <div className="rp-field-card">
                <h3 className="rp-field-card-title">Thể thức văn bản hành chính</h3>
                
                <div className="rp-form-group">
                  <label className="rp-form-label">Tên cơ quan chủ quản (dòng 1)</label>
                  <input
                    className="rp-input"
                    placeholder="TRƯỜNG ĐH CÔNG NGHIỆP TP.HCM"
                    value={config.unit}
                    onChange={(e) => updateConfig("unit", e.target.value)}
                  />
                </div>

                <div className="rp-form-group">
                  <label className="rp-form-label">Tên đơn vị báo cáo (dòng 2)</label>
                  <input
                    className="rp-input"
                    placeholder="TRUNG TÂM THÔNG TIN TRUYỀN THÔNG"
                    value={config.dept}
                    onChange={(e) => updateConfig("dept", e.target.value)}
                  />
                </div>

                <div className="rp-field-grid">
                  <div className="rp-form-group">
                    <label className="rp-form-label">Số hiệu văn bản</label>
                    <input
                      className="rp-input"
                      placeholder={`Số:       /BC-  ${monthLabel} /${selYear}`}
                      value={config.customDocNumber || ""}
                      onChange={(e) => updateConfig("customDocNumber", e.target.value)}
                    />
                  </div>
                  <div className="rp-form-group">
                    <label className="rp-form-label">Địa danh, ngày tháng năm</label>
                    <input
                      className="rp-input"
                      placeholder={`TP. Hồ Chí Minh, ngày ${now.getDate()} tháng ${now.getMonth() + 1} năm ${now.getFullYear()}`}
                      value={config.customDate || ""}
                      onChange={(e) => updateConfig("customDate", e.target.value)}
                    />
                  </div>
                </div>

                <div className="rp-form-group">
                  <label className="rp-form-label">Tiêu đề chính văn bản (Tùy biến)</label>
                  <input
                    className="rp-input"
                    placeholder={`BÁO CÁO HOẠT ĐỘNG THÁNG ${monthLabel}/${selYear}`}
                    value={config.customTitle || ""}
                    onChange={(e) => updateConfig("customTitle", e.target.value)}
                  />
                </div>
              </div>

              {/* Right Column: Nơi nhận */}
              <div className="rp-field-card" style={{ display: "flex", flexDirection: "column" }}>
                <div className="rp-section-header">
                  <h3 className="rp-field-card-title">Nơi nhận văn bản (Chân trang)</h3>
                  <button
                    className="rp-link-btn"
                    onClick={() => updateConfig("recipients", "- Ban Giám đốc ICC (để b/c);\n- Lưu: VT, Hồ sơ cá nhân.")}
                    type="button"
                  >
                    Mẫu chuẩn Nghị định 30
                  </button>
                </div>
                <div className="rp-form-group" style={{ flex: 1, display: "flex", flexDirection: "column" }}>
                  <textarea
                    className="rp-textarea"
                    style={{ flex: 1, minHeight: panelFullscreen ? "220px" : "100px", fontSize: "14px", lineHeight: "1.6" }}
                    rows={panelFullscreen ? 9 : 4}
                    placeholder="- Ban Giám đốc ICC (để b/c);\n- Lưu: VT, Hồ sơ cá nhân."
                    value={config.recipients || "- Ban Giám đốc ICC (để b/c);\n- Lưu: VT, Hồ sơ cá nhân."}
                    onChange={(e) => updateConfig("recipients", e.target.value)}
                  />
                  <p className="rp-hint" style={{ marginTop: "8px" }}>
                    Mỗi dòng là một nơi nhận riêng biệt. Khi in hoặc xuất file Word, hệ thống tự động căn chỉnh vào góc dưới bên trái đúng thể thức Nghị định 30/2020/NĐ-CP.
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* ════ TAB 3: NGƯỜI KÝ DUYỆT ════ */}
          {drawerTab === "signer" && (
            <div className={panelFullscreen ? "rp-fullscreen-2col" : "rp-field-card"}>
              {/* Left Column: Người lập báo cáo */}
              <div className="rp-field-card">
                <h3 className="rp-field-card-title">Thông tin Người lập báo cáo</h3>
                <div className="rp-field-grid">
                  <div className="rp-form-group">
                    <label className="rp-form-label">Tiêu đề người lập</label>
                    <input
                      className="rp-input"
                      placeholder="NGƯỜI BÁO CÁO"
                      value={config.creatorSignLabel || "NGƯỜI BÁO CÁO"}
                      onChange={(e) => updateConfig("creatorSignLabel", e.target.value)}
                    />
                  </div>
                  <div className="rp-form-group">
                    <label className="rp-form-label">Chức danh chuyên môn</label>
                    <input
                      className="rp-input"
                      placeholder="Chuyên viên Truyền thông & Media"
                      value={config.creatorTitle}
                      onChange={(e) => updateConfig("creatorTitle", e.target.value)}
                    />
                  </div>
                </div>
                <div className="rp-field-grid">
                  <div className="rp-form-group">
                    <label className="rp-form-label">Họ và tên người lập</label>
                    <input
                      className="rp-input"
                      placeholder={accountDisplayName || "Tự động theo tên tài khoản"}
                      value={config.creatorName}
                      onChange={(e) => updateConfig("creatorName", e.target.value)}
                    />
                  </div>
                  <div className="rp-form-group">
                    <label className="rp-form-label">Ghi chú ký</label>
                    <input
                      className="rp-input"
                      placeholder="(Ký và ghi rõ họ tên)"
                      value={config.creatorSignNote || "(Ký và ghi rõ họ tên)"}
                      onChange={(e) => updateConfig("creatorSignNote", e.target.value)}
                    />
                  </div>
                </div>
                <p className="rp-hint">
                  Thông tin này sẽ hiển thị ở cột người thực hiện ký tên ở chân trang báo cáo.
                </p>
              </div>

              {/* Right Column: Người ký duyệt */}
              <div className="rp-field-card">
                <div className="rp-toggle-container">
                  <div>
                    <p className="rp-toggle-label">Hiển thị chữ ký người duyệt</p>
                    <p className="rp-toggle-desc">Bật nếu cần thêm cột ký duyệt của Lãnh đạo đơn vị</p>
                  </div>
                  <input
                    type="checkbox"
                    style={{ width: 20, height: 20, cursor: "pointer" }}
                    checked={config.showApprover}
                    onChange={(e) => updateConfig("showApprover", e.target.checked)}
                  />
                </div>

                {config.showApprover ? (
                  <div style={{ padding: 16, background: "#f8fafc", borderRadius: 8, border: "1px solid #e2e8f0", display: "flex", flexDirection: "column", gap: 12 }}>
                    <p style={{ margin: 0, fontSize: 13, fontWeight: 700, color: "#1e293b" }}>Thông tin người duyệt</p>
                    <div className="rp-field-grid">
                      <div className="rp-form-group">
                        <label className="rp-form-label">Chức danh duyệt</label>
                        <input
                          className="rp-input"
                          placeholder="GIÁM ĐỐC"
                          value={config.approverTitle}
                          onChange={(e) => updateConfig("approverTitle", e.target.value)}
                        />
                      </div>
                      <div className="rp-form-group">
                        <label className="rp-form-label">Tên người duyệt</label>
                        <input
                          className="rp-input"
                          placeholder="Họ và tên người duyệt"
                          value={config.approverName}
                          onChange={(e) => updateConfig("approverName", e.target.value)}
                        />
                      </div>
                    </div>
                    <div className="rp-form-group">
                      <label className="rp-form-label">Ghi chú ký duyệt</label>
                      <input
                        className="rp-input"
                        placeholder="(Ký và ghi rõ họ tên)"
                        value={config.approverSignNote || "(Ký và ghi rõ họ tên)"}
                        onChange={(e) => updateConfig("approverSignNote", e.target.value)}
                      />
                    </div>
                  </div>
                ) : (
                  <div style={{ padding: "28px 16px", textAlign: "center", color: "#64748b", background: "#f8fafc", borderRadius: "8px", border: "1px dashed #cbd5e1", fontSize: "13px" }}>
                    Chữ ký duyệt của Lãnh đạo đang tắt. Chân trang báo cáo sẽ chia 2 cột gồm Nơi nhận (trái) và Người lập báo cáo (phải).
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ════ TAB 4: KẾ HOẠCH & ĐỀ XUẤT ════ */}
          {drawerTab === "suggest" && (
            <div className={panelFullscreen ? "rp-fullscreen-2col" : "rp-field-card"}>
              {/* Left Column: Kế hoạch công tác tháng tới (Mục II) */}
              <div className="rp-field-card" style={{ display: "flex", flexDirection: "column" }}>
                <div className="rp-section-header">
                  <h3 className="rp-field-card-title">
                    Kế hoạch công tác tháng {nextMonthLabel}/{nextYear} (Mục II)
                  </h3>
                  <button
                    className="rp-link-btn"
                    onClick={() =>
                      handlePlanNotesChange(
                        `1. Tác nghiệp chụp ảnh các sự kiện định kỳ và đoàn công tác theo sự phân công của Lãnh đạo.\n2. Sản xuất tin bài tuyên truyền hoạt động đào tạo, NCKH đăng tải trên website Trường.\n3. Tham gia sinh hoạt Chi bộ định kỳ và hoàn thành tốt nhiệm vụ của người Đảng viên.`
                      )
                    }
                    type="button"
                  >
                    Gợi ý chuẩn ICC
                  </button>
                </div>
                <div className="rp-form-group" style={{ flex: 1, display: "flex", flexDirection: "column" }}>
                  <textarea
                    className="rp-textarea"
                    style={{ flex: 1, minHeight: panelFullscreen ? "260px" : "120px", fontSize: "14px", lineHeight: "1.6" }}
                    rows={panelFullscreen ? 11 : 5}
                    placeholder={`Nhập kế hoạch dự kiến cho tháng ${nextMonthLabel}/${nextYear} (mỗi dòng 1 đầu việc)...\nVí dụ:\n1. Tác nghiệp chụp ảnh các sự kiện...\n2. Sản xuất tin bài tuyên truyền...`}
                    value={planNotes}
                    onChange={(e) => handlePlanNotesChange(e.target.value)}
                  />
                  <p className="rp-hint" style={{ marginTop: "8px" }}>
                    Nội dung nhập tại đây sẽ tự động lưu lên Firebase và xuất hiện trực tiếp tại Mục II của Báo cáo.
                  </p>
                </div>
              </div>

              {/* Right Column: Đề xuất / Kiến nghị (Mục III) */}
              <div className="rp-field-card" style={{ display: "flex", flexDirection: "column" }}>
                <div className="rp-section-header">
                  <h3 className="rp-field-card-title">
                    Đề xuất / Kiến nghị (Mục III)
                  </h3>
                  <button className="rp-link-btn" onClick={generateSuggestions} type="button">
                    Gợi ý tự động
                  </button>
                </div>
                <div className="rp-form-group" style={{ flex: 1, display: "flex", flexDirection: "column" }}>
                  <textarea
                    className="rp-textarea"
                    style={{ flex: 1, minHeight: panelFullscreen ? "260px" : "120px", fontSize: "14px", lineHeight: "1.6" }}
                    rows={panelFullscreen ? 11 : 4}
                    placeholder="Nhập nội dung đề xuất hoặc bấm 'Gợi ý tự động'..."
                    value={suggestions}
                    onChange={(e) => handleSuggestionsChange(e.target.value)}
                  />
                  <p className="rp-hint" style={{ marginTop: "8px" }}>
                    Nội dung đề xuất trang thiết bị, phụ kiện máy ảnh hoặc điều kiện tác nghiệp sẽ tự động lưu lên Firebase và hiển thị ở Mục III.
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="rp-panel-footer" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "12px", flexWrap: "wrap" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "12px", flexWrap: "wrap" }}>
            <div style={{ fontSize: "13px", color: "#64748b", fontWeight: "600" }}>
              Đang đưa <strong style={{ color: "#1d4ed8" }}>{activeCount}</strong>/{reportItems.filter((i) => !i.isGroup).length} công việc vào báo cáo tháng {monthLabel}/{selYear}
            </div>
            <div
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "5px",
                fontSize: "12px",
                color: cloudSaving ? "#b45309" : "#15803d",
              }}
            >
              <span
                style={{
                  width: "6px",
                  height: "6px",
                  borderRadius: "50%",
                  background: cloudSaving ? "#f59e0b" : "#22c55e",
                  display: "inline-block",
                }}
              />
              <span>{cloudSaving ? "Đang lưu..." : (cloudSyncedTime ? `Đã lưu (${cloudSyncedTime})` : "Đã lưu")}</span>
            </div>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <button
              className="rp-btn-secondary"
              onClick={handleManualSaveCloud}
              disabled={cloudSaving}
              type="button"
              title="Lưu tùy chỉnh báo cáo"
              style={{ display: "inline-flex", alignItems: "center", gap: "5px" }}
            >
              <svg width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
              </svg>
              <span>{cloudSaving ? "Đang lưu..." : "Lưu báo cáo"}</span>
            </button>
            <button
              className="rp-btn-secondary"
              onClick={() => setPanelOpen(false)}
              type="button"
              title="Đóng bảng tùy chỉnh và xem văn bản báo cáo"
            >
              Đóng & Xem trước
            </button>
            <button
              className="rp-btn-docx-toolbar"
              onClick={handleExportWord}
              disabled={isExportingWord}
              type="button"
              title="Tải file Word (.docx) chuẩn mẫu ICC"
            >
              <svg width="15" height="15" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
              </svg>
              <span>{isExportingWord ? "Đang xuất..." : "Xuất Word (.docx)"}</span>
            </button>
            <button
              className="rp-btn-print-toolbar"
              onClick={handlePrint}
              type="button"
              title="In hoặc xuất PDF theo Nghị định 30"
            >
              <svg width="15" height="15" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm7-8a2 2 0 11-4 0 2 2 0 014 0z" />
              </svg>
              <span>In / PDF</span>
            </button>
          </div>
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
                <div className="rp-skel-lg" />
                <div className="rp-skel-full" />
                <div className="rp-skel-full" />
              </div>
            ) : layoutMode === "icc" ? (
              /* ─── XEM TRƯỚC CHUẨN ICC (Văn bản hành chính liền mạch) ─── */
              <div className="rp-icc-narrative">
                <table className="rp-icc-header-tbl">
                  <tbody>
                    <tr>
                      <td style={{ width: "48%", textAlign: "center" }}>
                        <div style={{ fontSize: "11pt" }}>{config.unit}</div>
                        <div style={{ fontSize: "11pt", fontWeight: "bold" }}>{config.dept}</div>
                        <div className="rp-icc-line" />
                        <div style={{ fontSize: "11pt", fontStyle: "italic" }}>
                          {config.customDocNumber || `Số:       /BC-  ${isFullYear ? "TỔNG KẾT" : monthLabel} /${selYear}`}
                        </div>
                      </td>
                      <td style={{ width: "52%", textAlign: "center" }}>
                        <div style={{ fontSize: "11.5pt", fontWeight: "bold" }}>CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</div>
                        <div style={{ fontSize: "12pt", fontWeight: "bold" }}>Độc lập - Tự do - Hạnh phúc</div>
                        <div className="rp-icc-line" />
                        <div style={{ fontSize: "11.5pt", fontStyle: "italic" }}>
                          {config.customDate || `TP. Hồ Chí Minh, ngày ${now.getDate()} tháng ${now.getMonth() + 1} năm ${now.getFullYear()}`}
                        </div>
                      </td>
                    </tr>
                  </tbody>
                </table>

                <div style={{ textAlign: "center", margin: "16px 0 12px" }}>
                  <div style={{ fontSize: "14.5pt", fontWeight: "bold" }}>
                    {config.customTitle || (isFullYear ? `BÁO CÁO HOẠT ĐỘNG NĂM ${selYear}` : `BÁO CÁO HOẠT ĐỘNG THÁNG ${monthLabel}/${selYear}`)}
                  </div>
                  <div style={{ fontSize: "14pt", fontWeight: "bold" }}>
                    {isFullYear ? `VÀ KẾ HOẠCH NĂM ${selYear + 1}` : `VÀ KẾ HOẠCH THÁNG ${nextMonthLabel}/${nextYear}`}
                  </div>
                </div>

                <div className="rp-icc-sec-title">
                  {isFullYear ? `I. BÁO CÁO KẾT QUẢ HOẠT ĐỘNG NĂM ${selYear}` : `I. BÁO CÁO KẾT QUẢ HOẠT ĐỘNG THÁNG ${monthLabel}/${selYear}`}
                </div>

                {reportItems.map((item, idx) => {
                  if (!item.reportInclude) return null;
                  if (item.isGroup) {
                    if (item.title.toLowerCase().includes("kế hoạch công tác tháng tới") || item.title.toLowerCase().includes("kế hoạch tháng tới")) {
                      return null;
                    }
                    return (
                      <div key={item.id} className="rp-icc-sub-title">
                        {item.title}
                      </div>
                    );
                  }

                  if (item.category === "ke_hoach") return null;

                  // Bóc tách ngày tháng giờ địa điểm (hỗ trợ nhiều ngày)
                  const fullMeta = formatTaskTimeDateLoc(item);

                  // Làm sạch mô tả
                  let cleanDesc = (item.description || "").trim();
                  cleanDesc = cleanDesc.replace(/Trích xuất từ Lịch công tác ICC Online\s*/gi, "").trim();
                  cleanDesc = cleanDesc.replace(/^\((Cả ngày|\d{1,2}:\d{2})\)$/i, "").trim();
                  cleanDesc = cleanDesc.replace(/^:\s*/, "").trim();

                  return (
                    <div key={item.id} className="rp-icc-indent">
                      + {item.title}
                      {fullMeta && <span style={{ color: "#334155" }}> {fullMeta}</span>}
                      {cleanDesc && cleanDesc !== item.title ? `: ${cleanDesc}` : ""}
                    </div>
                  );
                })}

                <div className="rp-icc-sec-title" style={{ marginTop: "16px" }}>
                  {isFullYear ? `II. KẾ HOẠCH CÔNG TÁC NĂM ${selYear + 1}` : `II. KẾ HOẠCH CÔNG TÁC THÁNG ${nextMonthLabel} NĂM ${nextYear}`}
                </div>

                {planNotes && planNotes.trim() ? (
                  planNotes.split("\n").map((line, idx) => {
                    const trimmed = line.trim();
                    if (!trimmed) return null;
                    return (
                      <div key={idx} className="rp-icc-p">
                        {trimmed}
                      </div>
                    );
                  })
                ) : reportItems.some((i) => i.reportInclude && !i.isGroup && i.category === "ke_hoach") ? (
                  reportItems
                    .filter((i) => i.reportInclude && !i.isGroup && i.category === "ke_hoach")
                    .map((pTask, idx) => (
                      <div key={pTask.id} className="rp-icc-p">
                        {idx + 1}. {pTask.title}
                      </div>
                    ))
                ) : (
                  <>
                    <div className="rp-icc-p">1. Tác nghiệp chụp ảnh các sự kiện định kỳ và đoàn công tác theo sự phân công của Lãnh đạo.</div>
                    <div className="rp-icc-p">2. Sản xuất tin bài tuyên truyền hoạt động đào tạo, NCKH đăng tải trên website Trường.</div>
                    <div className="rp-icc-p">3. Tham gia sinh hoạt Chi bộ định kỳ và hoàn thành tốt nhiệm vụ của người Đảng viên.</div>
                  </>
                )}

                <div className="rp-icc-sec-title" style={{ marginTop: "16px" }}>
                  III. MỘT SỐ KIẾN NGHỊ - ĐỀ XUẤT
                </div>
                <div className="rp-icc-p">
                  {suggestions || "- Kính đề nghị Ban Giám đốc tiếp tục tạo điều kiện thuận lợi để bản thân hoàn thành tốt nhiệm vụ."}
                </div>

                {/* ─── CHÂN TRANG: NƠI NHẬN & CHỮ KÝ 2 HOẶC 3 CỘT CHUẨN NGHỊ ĐỊNH 30 ─── */}
                {config.showApprover ? (
                  <table className="rp-icc-sig-tbl">
                    <tbody>
                      <tr>
                        <td style={{ width: "36%", fontSize: "11pt", verticalAlign: "top" }}>
                          <b><i>Nơi nhận:</i></b><br />
                          {(config.recipients || "- Ban Giám đốc ICC (để b/c);\n- Lưu: VT, Hồ sơ cá nhân.")
                            .split("\n")
                            .map((line, i) => (
                              <span key={i}>
                                {line}<br />
                              </span>
                            ))}
                        </td>
                        <td style={{ width: "32%", textAlign: "center", verticalAlign: "top" }}>
                          <b>{config.creatorSignLabel || "NGƯỜI BÁO CÁO"}</b><br />
                          <i>{config.creatorSignNote || "(Ký và ghi rõ họ tên)"}</i>
                          <div style={{ height: "55px" }} />
                          <b>{config.creatorName.trim() || accountDisplayName}</b>
                        </td>
                        <td style={{ width: "32%", textAlign: "center", verticalAlign: "top" }}>
                          <b>{config.approverTitle || "GIÁM ĐỐC"}</b><br />
                          <i>{config.approverSignNote || "(Ký và ghi rõ họ tên)"}</i>
                          <div style={{ height: "55px" }} />
                          <b>{config.approverName || ""}</b>
                        </td>
                      </tr>
                    </tbody>
                  </table>
                ) : (
                  <table className="rp-icc-sig-tbl">
                    <tbody>
                      <tr>
                        <td style={{ width: "45%", fontSize: "11pt", verticalAlign: "top" }}>
                          <b><i>Nơi nhận:</i></b><br />
                          {(config.recipients || "- Ban Giám đốc ICC (để b/c);\n- Lưu: VT, Hồ sơ cá nhân.")
                            .split("\n")
                            .map((line, i) => (
                              <span key={i}>
                                {line}<br />
                              </span>
                            ))}
                        </td>
                        <td style={{ width: "55%", textAlign: "center", verticalAlign: "top" }}>
                          <b>{config.creatorSignLabel || "NGƯỜI BÁO CÁO"}</b><br />
                          <i>{config.creatorSignNote || "(Ký và ghi rõ họ tên)"}</i>
                          <div style={{ height: "55px" }} />
                          <b>{config.creatorName.trim() || accountDisplayName}</b>
                        </td>
                      </tr>
                    </tbody>
                  </table>
                )}
              </div>
            ) : (
              /* ─── XEM TRƯỚC DẠNG BẢNG CHI TIẾT ─── */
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
                  <p>Số: {isFullYear ? `NAM-${selYear}` : monthLabel}/{config.suffix}</p>
                  <p>TP. Hồ Chí Minh, ngày {now.getDate()} tháng {now.getMonth() + 1} năm {now.getFullYear()}</p>
                </div>

                <h1 className="rp-paper-title">
                  {isFullYear ? `BÁO CÁO CÔNG VIỆC NĂM ${selYear}` : `BÁO CÁO CÔNG VIỆC THÁNG ${monthLabel}/${selYear}`}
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
                      <p className="rp-sig-name">{config.creatorName.trim() || accountDisplayName}</p>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </main>
      {/* ═══ TOAST NOTIFICATION ═══ */}
      {toast && (
        <div
          style={{
            position: "fixed",
            bottom: "24px",
            right: "24px",
            zIndex: 10002,
            display: "flex",
            alignItems: "center",
            gap: "10px",
            padding: "10px 16px",
            borderRadius: "6px",
            background:
              toast.type === "success"
                ? "#15803d"
                : toast.type === "error"
                ? "#dc2626"
                : toast.type === "warning"
                ? "#d97706"
                : "#1d4ed8",
            color: "#ffffff",
            boxShadow: "0 4px 14px rgba(0, 0, 0, 0.15)",
            fontSize: "13px",
            fontWeight: "600",
            maxWidth: "420px",
            animation: "toast-slide-in 0.25s cubic-bezier(0.16, 1, 0.3, 1)",
          }}
        >
          <div style={{ flex: 1 }}>{toast.message}</div>
          <button
            onClick={() => setInternalToast(null)}
            style={{
              background: "none",
              border: "none",
              color: "rgba(255, 255, 255, 0.8)",
              cursor: "pointer",
              padding: "0 4px",
              fontSize: "16px",
              fontWeight: "700",
            }}
            type="button"
          >
            ×
          </button>
        </div>
      )}

      {/* ═══ MODAL LỊCH SỬ PHIÊN BẢN (24 GIỜ QUA) ═══ */}
      {historyModalOpen && (
        <div
          className="rp-panel-overlay rp-panel-open"
          style={{ zIndex: 10001, display: "flex", alignItems: "center", justifyContent: "center", padding: "16px" }}
          onClick={() => setHistoryModalOpen(false)}
        >
          <div
            style={{
              background: "#ffffff",
              borderRadius: "8px",
              maxWidth: "680px",
              width: "100%",
              maxHeight: "85vh",
              display: "flex",
              flexDirection: "column",
              boxShadow: "0 10px 30px rgba(15, 23, 42, 0.18)",
              overflow: "hidden",
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                padding: "16px 20px",
                borderBottom: "1px solid #e2e8f0",
                background: "#f8fafc",
              }}
            >
              <div>
                <h3 style={{ margin: 0, fontSize: "16px", fontWeight: "800", color: "#0f172a" }}>
                  Lịch sử Phiên bản Báo cáo Tháng (24h qua)
                </h3>
                <p style={{ margin: "2px 0 0", fontSize: "12px", color: "#64748b" }}>
                  Lưu các mốc chỉnh sửa gần đây để hoàn tác khi cần.
                </p>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <button
                  type="button"
                  style={{
                    padding: "5px 10px",
                    borderRadius: "6px",
                    border: "1px solid #cbd5e1",
                    background: "#fff",
                    color: "#1e3a8a",
                    fontSize: "12px",
                    fontWeight: 700,
                    cursor: "pointer",
                  }}
                  onClick={() => {
                    takeSnapshot("Lưu thủ công mốc hiện tại");
                    showToast("Đã tạo mốc phiên bản thành công!", "success");
                  }}
                  title="Tạo mốc lưu phiên bản ngay bây giờ"
                >
                  + Tạo mốc lưu ngay
                </button>
                <button
                  className="rp-panel-close-btn"
                  onClick={() => setHistoryModalOpen(false)}
                  type="button"
                >
                  ×
                </button>
              </div>
            </div>

            <div style={{ flex: 1, overflowY: "auto", padding: "16px 20px", display: "flex", flexDirection: "column", gap: "10px" }}>
              {snapshots.length === 0 ? (
                <div style={{ textAlign: "center", padding: "30px 10px", color: "#64748b", fontSize: "13px" }}>
                  Chưa có phiên bản nào được ghi nhận trong 24 giờ qua. Mốc lưu đầu tiên sẽ tự động tạo khi bạn tùy chỉnh.
                </div>
              ) : (
                snapshots.map((snap, idx) => {
                  const isCurrent = idx === 0;
                  const snapIds = new Set(snap.items.map((i) => i.id));
                  const mStr = String(selMonth + 1).padStart(2, "0");
                  const yStr = String(selYear);
                  const foreignTasksCount = allTasks.filter((t) => {
                    const dateStr = t.endDate || t.startDate || t.dueDate || "";
                    if (!dateStr.startsWith(`${yStr}-${mStr}`)) return false;
                    return !snapIds.has(t.id);
                  }).length;

                  return (
                    <div
                      key={snap.id}
                      style={{
                        borderRadius: "8px",
                        border: isCurrent ? "1px solid #93c5fd" : "1px solid #e2e8f0",
                        background: isCurrent ? "#f0f9ff" : "#ffffff",
                        padding: "12px 14px",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: "12px",
                        flexWrap: "wrap",
                      }}
                    >
                      <div style={{ flex: 1, minWidth: "240px" }}>
                        <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "3px" }}>
                          <span style={{ fontSize: "13px", fontWeight: 700, color: "#0f172a" }}>
                            {snap.timeStr}
                          </span>
                          <span style={{ fontSize: "11px", color: "#64748b" }}>
                            {snap.dateStr}
                          </span>
                          <span
                            style={{
                              fontSize: "11px",
                              fontWeight: 600,
                              padding: "2px 7px",
                              borderRadius: "4px",
                              background: isCurrent ? "#dbeafe" : "#f1f5f9",
                              color: isCurrent ? "#1d4ed8" : "#475569",
                            }}
                          >
                            {snap.label}
                          </span>
                          {isCurrent && (
                            <span style={{ fontSize: "10.5px", fontWeight: 700, padding: "1px 5px", borderRadius: "3px", background: "#bbf7d0", color: "#15803d" }}>
                              Hiện tại
                            </span>
                          )}
                        </div>

                        <div style={{ fontSize: "12px", color: "#64748b" }}>
                          <span>{snap.itemCount} mục công việc (chọn in: <strong>{snap.activeCount}</strong>)</span>
                          {snap.planNotes ? <span> &bull; Có kế hoạch</span> : null}
                          {snap.suggestions ? <span> &bull; Có đề xuất</span> : null}
                        </div>

                        {foreignTasksCount > 0 && !isCurrent && (
                          <div style={{ marginTop: "4px", fontSize: "11px", color: "#b45309" }}>
                            Phát hiện <strong>{foreignTasksCount}</strong> công việc mới nạp ngoài phiên bản này.
                          </div>
                        )}
                      </div>

                      <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                        {foreignTasksCount > 0 && !isCurrent && (
                          <button
                            type="button"
                            style={{
                              padding: "5px 9px",
                              borderRadius: "6px",
                              border: "1px solid #fecaca",
                              background: "#fff1f2",
                              color: "#be123c",
                              fontSize: "11.5px",
                              fontWeight: 600,
                              cursor: "pointer",
                            }}
                            onClick={() => handleDeleteForeignTasks(snap)}
                            title="Xóa các công việc không thuộc nhóm dữ liệu hiện tại"
                          >
                            Xóa {foreignTasksCount} task lạ
                          </button>
                        )}

                        <button
                          type="button"
                          style={{
                            padding: "6px 12px",
                            borderRadius: "6px",
                            border: "1px solid #1e3a8a",
                            background: isCurrent ? "#f8fafc" : "#1e3a8a",
                            color: isCurrent ? "#1e3a8a" : "#ffffff",
                            fontSize: "12px",
                            fontWeight: 700,
                            cursor: isCurrent ? "default" : "pointer",
                            opacity: isCurrent ? 0.7 : 1,
                          }}
                          disabled={isCurrent}
                          onClick={() => {
                            restoreSnapshot(snap);
                            setHistoryModalOpen(false);
                          }}
                        >
                          {isCurrent ? "Đang áp dụng" : "Khôi phục"}
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <div style={{ padding: "12px 20px", borderTop: "1px solid #e2e8f0", background: "#f8fafc", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span style={{ fontSize: "11.5px", color: "#64748b" }}>
                Phím tắt: <strong>Ctrl + Z</strong> (hoặc Cmd + Z) để hoàn tác tức thì.
              </span>
              <button
                type="button"
                className="rp-btn-sm"
                onClick={() => setHistoryModalOpen(false)}
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
