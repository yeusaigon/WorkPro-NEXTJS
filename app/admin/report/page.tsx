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
import {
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
} from "docx";
import {
  ICC_CATEGORIES,
  ICC_DEFAULT_SECTIONS,
  getICCCategoryShortLabel,
  getICCSectionTitle,
} from "@/lib/icc";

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
  approverTitle: string;
  approverName: string;
  creatorTitle: string;
  creatorName: string;
  showApprover: boolean;
}

/* ─── Constants: CHUẨN ICC - IUH ─── */

const DEFAULT_CONFIG: ReportConfig = {
  unit: "TRƯỜNG ĐH CÔNG NGHIỆP TP.HCM",
  dept: "TRUNG TÂM THÔNG TIN TRUYỀN THÔNG",
  recipient: "Ban Giám đốc Trung tâm Thông tin - Truyền thông",
  suffix: "BC-TTTT",
  approverTitle: "Giám đốc",
  approverName: "",
  creatorTitle: "Chuyên viên Truyền thông & Media",
  creatorName: "Phan Minh Trí",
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
  const [isExportingWord, setIsExportingWord] = useState(false);
  const [layoutMode, setLayoutMode] = useState<"icc" | "table">("icc");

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
        return { ...DEFAULT_CONFIG, ...parsed };
      }
    } catch {
      /* ignore */
    }
    return DEFAULT_CONFIG;
  });

  const auth = useMemo(() => getFirebaseAuth(), []);
  const db = useMemo(() => getFirebaseDb(), []);

  /* ── Auth ── */
  useEffect(() => {
    return onAuthStateChanged(auth, (u) => {
      if (!u) {
        window.location.href = "/login/";
        return;
      }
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
        items = uniqueSaved
          .map((i) => {
            if (i.isGroup) return i;
            const t = monthTasks.find((x) => x.id === i.id);
            return t
              ? {
                  ...i,
                  category: t.category,
                  description: t.description,
                  collaborator: t.collaborator,
                  startDate: t.startDate,
                  endDate: t.endDate,
                  location: t.location || i.location,
                  time: t.time || i.time,
                  status: t.status,
                  reportInclude: i.reportInclude !== false,
                }
              : null;
          })
          .filter(Boolean) as ReportItem[];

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
            items.push({ id: "grp_new_" + Date.now(), title: "Công việc phát sinh", isGroup: true, reportInclude: true });
            items.push(
              ...uniqueNewTasks.map((t) => ({
                id: t.id,
                title: t.title,
                category: t.category,
                isGroup: false,
                reportInclude: true,
                description: t.description,
                collaborator: t.collaborator,
                startDate: t.startDate,
                endDate: t.endDate,
                location: t.location,
                time: t.time,
                status: t.status,
              }))
            );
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
        
        // Sắp xếp theo ngày
        const sorted = uniqueMonthTasks.sort((a, b) => new Date(a.startDate || a.endDate || "").getTime() - new Date(b.startDate || b.endDate || "").getTime());
        
        // Tự động phân nhóm công việc vào các phần chuẩn ICC
        const sec1Tasks = sorted.filter((t) => !t.category || t.category === "chup_hinh" || t.category === "tin_bai");
        const sec2Tasks = sorted.filter((t) => t.category === "tuyen_sinh");
        const sec3Tasks = sorted.filter((t) => t.category === "tot_nghiep");
        const sec4Tasks = sorted.filter((t) => t.category === "phoi_hop");
        const sec5Tasks = sorted.filter((t) => t.category === "dang_vien" || t.category === "thiet_bi" || t.category === "sang_kien" || t.category === "khac");
        const secKeHoachTasks = sorted.filter((t) => t.category === "ke_hoach");

        const toReportItem = (t: TaskItem): ReportItem => ({
          id: t.id,
          title: t.title,
          category: t.category,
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
    },
    [user, db, selMonth, selYear]
  );

  useEffect(() => {
    if (user) fetchData();
  }, [user, fetchData]);

  const saveLayout = useCallback(async () => {
    if (!user) return;
    const data = reportItems.map((i) => ({
      id: i.id,
      title: i.title,
      isGroup: i.isGroup || false,
      reportInclude: i.reportInclude,
    }));
    await setDoc(doc(db, "users", user.uid, "report_layouts", `${selYear}-${selMonth}`), { items: data });
  }, [user, db, selYear, selMonth, reportItems]);

  const updateConfig = useCallback((key: keyof ReportConfig, value: string | boolean) => {
    setConfig((prev) => {
      const next = { ...prev, [key]: value };
      localStorage.setItem("aworkpro_conf", JSON.stringify(next));
      return next;
    });
  }, []);

  const toggleItem = useCallback(
    (idx: number) => {
      setReportItems((prev) => {
        const next = [...prev];
        next[idx] = { ...next[idx], reportInclude: !next[idx].reportInclude };
        return next;
      });
      setTimeout(() => saveLayout(), 50);
    },
    [saveLayout]
  );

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
        return next;
      });
      dragIdxRef.current = null;
      setTimeout(() => saveLayout(), 50);
    },
    [saveLayout]
  );

  const addGroup = useCallback(() => {
    const title = prompt("Nhập tên nhóm mới (VD: Chụp hình sự kiện & đoàn công tác):");
    if (!title) return;
    setReportItems((prev) => [...prev, { id: "grp_" + Date.now(), title, isGroup: true, reportInclude: true }]);
    setTimeout(() => saveLayout(), 50);
  }, [saveLayout]);

  const deleteGroup = useCallback(
    (idx: number) => {
      setReportItems((prev) => prev.filter((_, i) => i !== idx));
      setTimeout(() => saveLayout(), 50);
    },
    [saveLayout]
  );

  const renameGroup = useCallback(
    (idx: number, oldTitle: string) => {
      const newTitle = prompt("Sửa tên nhóm:", oldTitle);
      if (!newTitle) return;
      setReportItems((prev) => {
        const next = [...prev];
        next[idx] = { ...next[idx], title: newTitle };
        return next;
      });
      setTimeout(() => saveLayout(), 50);
    },
    [saveLayout]
  );

  // Mẫu khung chuẩn ICC nhanh 1-Click: Tự động gom nhóm các việc theo category
  const applyICCPresets = useCallback(() => {
    if (!confirm("Tự động gom nhóm toàn bộ công việc theo khuôn chuẩn ICC?")) return;
    setReportItems((prev) => {
      const currentTasks = prev.filter((i) => !i.isGroup);

      const sec1Tasks = currentTasks.filter((t) => !t.category || t.category === "chup_hinh" || t.category === "tin_bai");
      const sec2Tasks = currentTasks.filter((t) => t.category === "tuyen_sinh");
      const sec3Tasks = currentTasks.filter((t) => t.category === "tot_nghiep");
      const sec4Tasks = currentTasks.filter((t) => t.category === "phoi_hop");
      const sec5Tasks = currentTasks.filter((t) => t.category === "dang_vien" || t.category === "thiet_bi" || t.category === "sang_kien" || t.category === "khac");
      const secKeHoachTasks = currentTasks.filter((t) => t.category === "ke_hoach");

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

      return newItems;
    });
    setTimeout(() => saveLayout(), 50);
  }, [saveLayout]);

  const generateSuggestions = useCallback(() => {
    const activeTasks = reportItems.filter((i) => !i.isGroup && i.reportInclude);
    const overdue = activeTasks.filter((t) => t.status === "overdue").length;
    const completed = activeTasks.filter((t) => t.status === "completed").length;
    setSuggestions(
      `- Hoàn thành tốt các nhiệm vụ tác nghiệp chụp ảnh sự kiện, viết bài đăng website và phục vụ Lễ tốt nghiệp trong tháng ${selMonth + 1}/${selYear}.\n- Đề xuất Ban Giám đốc tiếp tục tạo điều kiện trang bị thêm phụ kiện thẻ nhớ tốc độ cao phục vụ các đợt tác nghiệp lớn sắp tới.`
    );
  }, [reportItems, selMonth, selYear]);

  /* ── Export Word (.docx) trực tiếp trên Web chuẩn ICC ── */
  const handleExportWord = useCallback(async () => {
    setIsExportingWord(true);
    try {
      const monthLabel = String(selMonth + 1).padStart(2, "0");
      const nextMonthLabel = String(selMonth + 2 > 12 ? 1 : selMonth + 2).padStart(2, "0");
      const nextYear = selMonth + 2 > 12 ? selYear + 1 : selYear;
      const now = new Date();
      const dateStr = `TP. Hồ Chí Minh, ngày ${now.getDate()} tháng ${now.getMonth() + 1} năm ${now.getFullYear()}`;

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
                  new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: "TRƯỜNG ĐH CÔNG NGHIỆP TP.HCM", font: "Times New Roman", size: 22 })] }),
                  new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: "TRUNG TÂM THÔNG TIN TRUYỀN THÔNG", font: "Times New Roman", bold: true, size: 22 })] }),
                  new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: "-------------------", font: "Times New Roman", size: 18 })] }),
                  new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: `Số:       /BC-  ${monthLabel} /${selYear}`, font: "Times New Roman", italics: true, size: 22 })] }),
                ],
              }),
              new TableCell({
                width: { size: 52, type: WidthType.PERCENTAGE },
                children: [
                  new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: "CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM", font: "Times New Roman", bold: true, size: 23 })] }),
                  new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: "Độc lập - Tự do - Hạnh phúc", font: "Times New Roman", bold: true, size: 24 })] }),
                  new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: "-----------------------", font: "Times New Roman", size: 18 })] }),
                  new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: dateStr, font: "Times New Roman", italics: true, size: 22 })] }),
                ],
              }),
            ],
          }),
        ],
      });

      const bodyParagraphs: Paragraph[] = [
        new Paragraph({ children: [] }), // Khoảng cách
        new Paragraph({
          alignment: AlignmentType.CENTER,
          children: [new TextRun({ text: `BÁO CÁO HOẠT ĐỘNG THÁNG ${monthLabel}/${selYear}`, bold: true, font: "Times New Roman", size: 28 })],
        }),
        new Paragraph({
          alignment: AlignmentType.CENTER,
          children: [new TextRun({ text: `VÀ KẾ HOẠCH THÁNG ${nextMonthLabel}/${nextYear}`, bold: true, font: "Times New Roman", size: 26 })],
        }),
        new Paragraph({
          alignment: AlignmentType.CENTER,
          children: [new TextRun({ text: `(Người thực hiện: ${config.creatorName} - ${config.creatorTitle})`, italics: true, font: "Times New Roman", size: 23 })],
        }),
        new Paragraph({ children: [] }),
        new Paragraph({
          children: [new TextRun({ text: `I. BÁO CÁO KẾT QUẢ HOẠT ĐỘNG THÁNG ${monthLabel}/${selYear}`, bold: true, font: "Times New Roman", size: 26 })],
        }),
      ];

      // Duyệt qua các items để đưa vào báo cáo
      reportItems.forEach((item) => {
        if (!item.reportInclude) return;
        if (item.isGroup) {
          // Bỏ qua nhóm "Kế hoạch công tác tháng tới" nếu có trong phần I, vì kế hoạch đã nằm riêng ở Phần II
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
          // Nếu việc thuộc kế hoạch tương lai, sẽ được gom riêng vào phần II
          if (item.category === "ke_hoach") return;

          // Bóc tách ngày tháng
          const dateVal = item.startDate || item.endDate;
          let dateStr = "";
          if (dateVal) {
            if (dateVal.includes("/")) {
              const [d, m] = dateVal.split("/");
              dateStr = `${d.padStart(2, "0")}/${m.padStart(2, "0")}`;
            } else {
              const dObj = new Date(dateVal);
              if (!isNaN(dObj.getTime())) {
                dateStr = dObj.toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit" });
              }
            }
          }

          // Bóc tách thời gian giờ từ description hoặc trường time
          let timeStr = item.time || "";
          if (!timeStr && item.description) {
            const timeMatch = item.description.match(/\b(\d{1,2}:\d{2})\b/);
            if (timeMatch) timeStr = timeMatch[1];
          }

          // Bóc tách địa điểm
          const locStr = item.location && item.location.trim() && item.location.trim() !== "-" ? item.location.trim() : "";

          // Tổng hợp thông tin bổ trợ: (Thời gian - Ngày | Địa điểm)
          const metaParts: string[] = [];
          if (timeStr && timeStr !== "Cả ngày") metaParts.push(timeStr);
          if (dateStr) metaParts.push(dateStr);
          const timeDateInfo = metaParts.length ? metaParts.join(", ") : dateStr;

          let fullMeta = "";
          if (timeDateInfo && locStr) {
            fullMeta = ` (${timeDateInfo} - tại ${locStr})`;
          } else if (timeDateInfo) {
            fullMeta = ` (${timeDateInfo})`;
          } else if (locStr) {
            fullMeta = ` (tại ${locStr})`;
          }

          // Làm sạch mô tả: Bỏ các câu tiền tố hệ thống rườm rà như "Trích xuất từ Lịch công tác ICC Online"
          let cleanDesc = (item.description || "").trim();
          cleanDesc = cleanDesc.replace(/Trích xuất từ Lịch công tác ICC Online\s*/gi, "").trim();
          cleanDesc = cleanDesc.replace(/^\((Cả ngày|\d{1,2}:\d{2})\)$/i, "").trim();
          cleanDesc = cleanDesc.replace(/^:\s*/, "").trim();

          const runs: TextRun[] = [
            new TextRun({ text: `+ ${item.title}`, font: "Times New Roman", size: 26 }),
          ];
          if (fullMeta) {
            runs.push(new TextRun({ text: fullMeta, font: "Times New Roman", bold: true, size: 26 }));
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

      // Lấy danh sách nhiệm vụ kế hoạch tháng tới (nếu người dùng có nhập/tạo)
      const plannedTasks = reportItems.filter((item) => item.reportInclude && !item.isGroup && item.category === "ke_hoach");

      // Phần II: Kế hoạch
      bodyParagraphs.push(
        new Paragraph({ children: [] }),
        new Paragraph({
          spacing: { before: 200, after: 100 },
          children: [new TextRun({ text: `II. KẾ HOẠCH CÔNG TÁC THÁNG ${nextMonthLabel} NĂM ${nextYear}`, bold: true, font: "Times New Roman", size: 26 })],
        })
      );

      if (plannedTasks.length > 0) {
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

      // Chữ ký 1x2 không viền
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
        rows: [
          new TableRow({
            children: [
              new TableCell({
                width: { size: 50, type: WidthType.PERCENTAGE },
                children: [
                  new Paragraph({ children: [new TextRun({ text: "Nơi nhận:", bold: true, italics: true, font: "Times New Roman", size: 23 })] }),
                  new Paragraph({ children: [new TextRun({ text: "- Ban Giám đốc ICC (để b/c);", font: "Times New Roman", size: 21 })] }),
                  new Paragraph({ children: [new TextRun({ text: "- Lưu: VT, Hồ sơ cá nhân.", font: "Times New Roman", size: 21 })] }),
                ],
              }),
              new TableCell({
                width: { size: 50, type: WidthType.PERCENTAGE },
                children: [
                  new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: "NGƯỜI BÁO CÁO", bold: true, font: "Times New Roman", size: 24 })] }),
                  new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: "(Ký và ghi rõ họ tên)", italics: true, font: "Times New Roman", size: 22 })] }),
                  new Paragraph({ children: [new TextRun({ text: "" })] }),
                  new Paragraph({ children: [new TextRun({ text: "" })] }),
                  new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: config.creatorName, bold: true, font: "Times New Roman", size: 24 })] }),
                ],
              }),
            ],
          }),
        ],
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
      a.download = `Bao_Cao_Thang_${monthLabel}_${selYear}_${config.creatorName.replace(/\s+/g, "_")}.docx`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error("Lỗi xuất Word:", err);
      alert("Đã xảy ra lỗi khi tạo file Word. Vui lòng thử lại!");
    } finally {
      setIsExportingWord(false);
    }
  }, [reportItems, selMonth, selYear, config, suggestions]);

  /* ── Print / PDF chuẩn Nghị định 30 ── */
  const handlePrint = useCallback(() => {
    const monthLabel = String(selMonth + 1).padStart(2, "0");
    const nextMonthLabel = String(selMonth + 2 > 12 ? 1 : selMonth + 2).padStart(2, "0");
    const nextYear = selMonth + 2 > 12 ? selYear + 1 : selYear;
    const now = new Date();
    const dateStr = `TP. Hồ Chí Minh, ngày ${now.getDate()} tháng ${now.getMonth() + 1} năm ${now.getFullYear()}`;

    let bodyHtml = "";

    if (layoutMode === "icc") {
      // 1. Thể thức Hành chính Liền mạch chuẩn ICC
      bodyHtml += `<div class="sec-title">I. BÁO CÁO KẾT QUẢ HOẠT ĐỘNG THÁNG ${monthLabel}/${selYear}</div>`;
      reportItems.forEach((item) => {
        if (!item.reportInclude) return;
        if (item.isGroup) {
          if (item.title.toLowerCase().includes("kế hoạch công tác tháng tới") || item.title.toLowerCase().includes("kế hoạch tháng tới")) {
            return;
          }
          bodyHtml += `<div class="group-title">${item.title}</div>`;
        } else {
          if (item.category === "ke_hoach") return;

          // Bóc tách ngày tháng
          const dateVal = item.startDate || item.endDate;
          let dateStr = "";
          if (dateVal) {
            if (dateVal.includes("/")) {
              const [d, m] = dateVal.split("/");
              dateStr = `${d.padStart(2, "0")}/${m.padStart(2, "0")}`;
            } else {
              const dObj = new Date(dateVal);
              if (!isNaN(dObj.getTime())) {
                dateStr = dObj.toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit" });
              }
            }
          }

          // Bóc tách giờ
          let timeStr = item.time || "";
          if (!timeStr && item.description) {
            const timeMatch = item.description.match(/\b(\d{1,2}:\d{2})\b/);
            if (timeMatch) timeStr = timeMatch[1];
          }

          // Bóc tách địa điểm
          const locStr = item.location && item.location.trim() && item.location.trim() !== "-" ? item.location.trim() : "";

          const metaParts: string[] = [];
          if (timeStr && timeStr !== "Cả ngày") metaParts.push(timeStr);
          if (dateStr) metaParts.push(dateStr);
          const timeDateInfo = metaParts.length ? metaParts.join(", ") : dateStr;

          let fullMeta = "";
          if (timeDateInfo && locStr) {
            fullMeta = ` <span style="font-weight:600;color:#1e293b;">(${timeDateInfo} - tại ${locStr})</span>`;
          } else if (timeDateInfo) {
            fullMeta = ` <span style="font-weight:600;color:#1e293b;">(${timeDateInfo})</span>`;
          } else if (locStr) {
            fullMeta = ` <span style="font-weight:600;color:#1e293b;">(tại ${locStr})</span>`;
          }

          let cleanDesc = (item.description || "").trim();
          cleanDesc = cleanDesc.replace(/Trích xuất từ Lịch công tác ICC Online\s*/gi, "").trim();
          cleanDesc = cleanDesc.replace(/^\((Cả ngày|\d{1,2}:\d{2})\)$/i, "").trim();
          cleanDesc = cleanDesc.replace(/^:\s*/, "").trim();

          const descText = cleanDesc && cleanDesc !== item.title ? `: ${cleanDesc}` : "";
          bodyHtml += `<p class="item-line">+ <b>${item.title}</b>${fullMeta}${descText}</p>`;
        }
      });

      const plannedTasks = reportItems.filter((item) => item.reportInclude && !item.isGroup && item.category === "ke_hoach");

      bodyHtml += `<div class="sec-title" style="margin-top:16px;">II. KẾ HOẠCH CÔNG TÁC THÁNG ${nextMonthLabel} NĂM ${nextYear}</div>`;
      if (plannedTasks.length > 0) {
        plannedTasks.forEach((pTask, idx) => {
          bodyHtml += `<p class="item-line">${idx + 1}. ${pTask.title}</p>`;
        });
      } else {
        bodyHtml += `<p class="item-line">1. Tác nghiệp chụp ảnh các sự kiện định kỳ và đoàn công tác theo sự phân công của Lãnh đạo.</p>`;
        bodyHtml += `<p class="item-line">2. Sản xuất tin bài tuyên truyền hoạt động đào tạo, NCKH đăng tải trên website Trường.</p>`;
        bodyHtml += `<p class="item-line">3. Tham gia sinh hoạt Chi bộ định kỳ và hoàn thành tốt nhiệm vụ của người Đảng viên.</p>`;
      }

      bodyHtml += `<div class="sec-title" style="margin-top:16px;">III. MỘT SỐ KIẾN NGHỊ - ĐỀ XUẤT</div>`;
      bodyHtml += `<p class="item-line">${suggestions || "- Kính đề nghị Ban Giám đốc tiếp tục tạo điều kiện thuận lợi để bản thân hoàn thành tốt nhiệm vụ."}</p>`;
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
            tableRowsHtml += `<tr><td colspan="5" class="group-cell">${item.title}</td></tr>`;
          }
        } else if (item.reportInclude) {
          const d1 = item.startDate ? new Date(item.startDate).toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit" }) : "";
          const d2 = item.endDate ? new Date(item.endDate).toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit" }) : "";
          const desc = (item.description || "").replace(/- /g, "• ").replace(/\n/g, "<br>");
          tableRowsHtml += `<tr><td class="col-stt">${stt++}</td><td class="col-desc"><b>${item.title}</b>${desc ? `<div class="desc-text">${desc}</div>` : ""}</td><td class="col-date">${d1}</td><td class="col-date">${d2}</td><td class="col-note">${item.collaborator || ""}</td></tr>`;
        }
      });
      bodyHtml += `<div class="sec-title">I. Nội dung chi tiết:</div>`;
      bodyHtml += `<table><thead><tr><th class="col-stt">STT</th><th class="col-desc">Nội dung công việc</th><th class="col-date">Bắt đầu</th><th class="col-date">Kết thúc</th><th class="col-note">Ghi chú/Phối hợp</th></tr></thead><tbody>${tableRowsHtml}</tbody></table>`;
      bodyHtml += `<div class="sec-title">II. Đề xuất/Kiến nghị:</div><div class="suggest-text">${suggestions || "Không có."}</div>`;
    }

    const printHtml = `<!DOCTYPE html><html lang="vi"><head><meta charset="UTF-8"><title>Báo cáo tháng ${monthLabel}/${selYear}</title><style>@page{size:A4;margin:20mm 18mm 20mm 20mm}*{margin:0;padding:0;box-sizing:border-box}body{font-family:'Times New Roman',serif;font-size:13pt;line-height:1.35;color:#000;padding:0}.header-tbl{width:100%;border-collapse:collapse;margin-bottom:16px}.header-tbl td{border:none!important;vertical-align:top;padding:2px}.unit{font-size:11pt;text-align:center}.dept{font-size:11pt;font-weight:700;text-align:center}.country{font-size:11.5pt;font-weight:700;text-align:center}.motto{font-size:12pt;font-weight:700;text-align:center}.line{width:110px;height:1px;background:#000;margin:2px auto 4px auto}.so{font-size:11pt;font-style:italic;text-align:center}.date{font-size:11.5pt;font-style:italic;text-align:center}.title-wrap{text-align:center;margin:16px 0 10px}.title{font-size:14pt;font-weight:700}.subtitle{font-size:13pt;font-weight:700}.author{font-size:12pt;font-style:italic;margin-top:4px}.sec-title{font-weight:700;font-size:13pt;margin:12px 0 4px}.group-title{font-weight:700;font-size:13pt;margin:8px 0 2px}.item-line{margin:3px 0 3px 20px;text-align:justify;font-size:13pt}table{width:100%;border-collapse:collapse;border:1px solid #000;margin:10px 0;font-size:11pt}th{border:1px solid #000;padding:6px;background:#f3f4f6;font-weight:700}td{border:1px solid #000;padding:6px;vertical-align:top}.col-stt{width:40px;text-align:center}.col-desc{text-align:justify}.col-date{width:96px;text-align:center}.col-note{width:112px;text-align:center}.group-cell{font-weight:700;background:#f8fafc;text-align:left}.sig-tbl{width:100%;border-collapse:collapse;margin-top:32px;page-break-inside:avoid}.sig-tbl td{border:none!important;vertical-align:top}</style></head><body><table class="header-tbl"><tr><td style="width:48%"><div class="unit">${config.unit}</div><div class="dept">${config.dept}</div><div class="line"></div><div class="so">Số:       /BC-  ${monthLabel} /${selYear}</div></td><td style="width:52%"><div class="country">CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</div><div class="motto">Độc lập - Tự do - Hạnh phúc</div><div class="line"></div><div class="date">${dateStr}</div></td></tr></table><div class="title-wrap"><div class="title">BÁO CÁO HOẠT ĐỘNG THÁNG ${monthLabel}/${selYear}</div><div class="subtitle">VÀ KẾ HOẠCH THÁNG ${nextMonthLabel}/${nextYear}</div><div class="author">(Người thực hiện: ${config.creatorName} - ${config.creatorTitle})</div></div><div class="body-content">${bodyHtml}</div><table class="sig-tbl"><tr><td style="width:45%;font-size:11pt;"><b><i>Nơi nhận:</i></b><br>- Ban Giám đốc ICC (để b/c);<br>- Lưu: VT, Hồ sơ cá nhân.</td><td style="width:55%;text-align:center;"><b>NGƯỜI BÁO CÁO</b><br><i>(Ký và ghi rõ họ tên)</i><div style="height:55px;"></div><b>${config.creatorName}</b></td></tr></table></body></html>`;

    const printWindow = window.open("", "_blank");
    if (printWindow) {
      printWindow.document.write(printHtml);
      printWindow.document.close();
      printWindow.focus();
      printWindow.onload = () => printWindow.print();
      setTimeout(() => printWindow.print(), 500);
    }
  }, [reportItems, selMonth, selYear, config, suggestions, layoutMode]);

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
              <b>{item.title}</b>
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
            <span className="rp-customize-badge" title={`${activeCount} mục đưa vào báo cáo`}>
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
              <div style={{ display: "flex", gap: "8px" }}>
                <button className="rp-link-btn" onClick={applyICCPresets} type="button" title="Thêm các nhóm theo chuẩn ICC">
                  Khung chuẩn ICC
                </button>
                <button className="rp-link-btn" onClick={addGroup} type="button">
                  + Thêm nhóm
                </button>
              </div>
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

          {/* Section 2: Configuration Accordion */}
          <div className="rp-config-section">
            <button
              className="rp-config-toggle"
              onClick={() => setConfigOpen(!configOpen)}
              type="button"
            >
              <span>Thông tin chung & Người ký (ICC)</span>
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

                <div className="rp-form-group">
                  <label className="rp-form-label">Nơi nhận (Kính gửi)</label>
                  <input
                    className="rp-input"
                    placeholder="Ban Giám đốc Trung tâm Thông tin - Truyền thông"
                    value={config.recipient}
                    onChange={(e) => updateConfig("recipient", e.target.value)}
                  />
                </div>

                <div className="rp-form-group">
                  <label className="rp-form-label">Số hiệu văn bản (vd: BC-TTTT)</label>
                  <input
                    className="rp-input"
                    placeholder="BC-TTTT"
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
                  placeholder="Chức danh duyệt (VD: Giám đốc)"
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
                  placeholder="Chức danh lập (VD: Chuyên viên Truyền thông & Media)"
                  value={config.creatorTitle}
                  onChange={(e) => updateConfig("creatorTitle", e.target.value)}
                />
                <input
                  className="rp-input"
                  placeholder="Tên người lập (VD: Phan Minh Trí)"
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
                Gợi ý tự động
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
            <span>In / PDF</span>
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
                          Số: &nbsp; &nbsp; &nbsp; /BC- &nbsp;{monthLabel} /{selYear}
                        </div>
                      </td>
                      <td style={{ width: "52%", textAlign: "center" }}>
                        <div style={{ fontSize: "11.5pt", fontWeight: "bold" }}>CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</div>
                        <div style={{ fontSize: "12pt", fontWeight: "bold" }}>Độc lập - Tự do - Hạnh phúc</div>
                        <div className="rp-icc-line" />
                        <div style={{ fontSize: "11.5pt", fontStyle: "italic" }}>
                          TP. Hồ Chí Minh, ngày {now.getDate()} tháng {now.getMonth() + 1} năm {now.getFullYear()}
                        </div>
                      </td>
                    </tr>
                  </tbody>
                </table>

                <div style={{ textAlign: "center", margin: "16px 0 12px" }}>
                  <div style={{ fontSize: "14.5pt", fontWeight: "bold" }}>BÁO CÁO HOẠT ĐỘNG THÁNG {monthLabel}/{selYear}</div>
                  <div style={{ fontSize: "14pt", fontWeight: "bold" }}>VÀ KẾ HOẠCH THÁNG {nextMonthLabel}/{nextYear}</div>
                  <div style={{ fontSize: "12pt", fontStyle: "italic", marginTop: "4px" }}>
                    (Người thực hiện: {config.creatorName} - {config.creatorTitle})
                  </div>
                </div>

                <div className="rp-icc-sec-title">I. BÁO CÁO KẾT QUẢ HOẠT ĐỘNG THÁNG {monthLabel}/{selYear}</div>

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

                  // Bóc tách ngày tháng
                  const dateVal = item.startDate || item.endDate;
                  let dateStr = "";
                  if (dateVal) {
                    if (dateVal.includes("/")) {
                      const [d, m] = dateVal.split("/");
                      dateStr = `${d.padStart(2, "0")}/${m.padStart(2, "0")}`;
                    } else {
                      const dObj = new Date(dateVal);
                      if (!isNaN(dObj.getTime())) {
                        dateStr = dObj.toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit" });
                      }
                    }
                  }

                  // Bóc tách giờ
                  let timeStr = item.time || "";
                  if (!timeStr && item.description) {
                    const timeMatch = item.description.match(/\b(\d{1,2}:\d{2})\b/);
                    if (timeMatch) timeStr = timeMatch[1];
                  }

                  // Bóc tách địa điểm
                  const locStr = item.location && item.location.trim() && item.location.trim() !== "-" ? item.location.trim() : "";

                  const metaParts: string[] = [];
                  if (timeStr && timeStr !== "Cả ngày") metaParts.push(timeStr);
                  if (dateStr) metaParts.push(dateStr);
                  const timeDateInfo = metaParts.length ? metaParts.join(", ") : dateStr;

                  let fullMeta = "";
                  if (timeDateInfo && locStr) {
                    fullMeta = ` (${timeDateInfo} - tại ${locStr})`;
                  } else if (timeDateInfo) {
                    fullMeta = ` (${timeDateInfo})`;
                  } else if (locStr) {
                    fullMeta = ` (tại ${locStr})`;
                  }

                  // Làm sạch mô tả
                  let cleanDesc = (item.description || "").trim();
                  cleanDesc = cleanDesc.replace(/Trích xuất từ Lịch công tác ICC Online\s*/gi, "").trim();
                  cleanDesc = cleanDesc.replace(/^\((Cả ngày|\d{1,2}:\d{2})\)$/i, "").trim();
                  cleanDesc = cleanDesc.replace(/^:\s*/, "").trim();

                  return (
                    <div key={item.id} className="rp-icc-indent">
                      + <b>{item.title}</b>
                      {fullMeta && <span style={{ fontWeight: 600, color: "#1e293b" }}>{fullMeta}</span>}
                      {cleanDesc && cleanDesc !== item.title ? `: ${cleanDesc}` : ""}
                    </div>
                  );
                })}

                <div className="rp-icc-sec-title" style={{ marginTop: "16px" }}>
                  II. KẾ HOẠCH CÔNG TÁC THÁNG {nextMonthLabel} NĂM {nextYear}
                </div>

                {reportItems.some((i) => i.reportInclude && !i.isGroup && i.category === "ke_hoach") ? (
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

                <table className="rp-icc-sig-tbl">
                  <tbody>
                    <tr>
                      <td style={{ width: "45%", fontSize: "11pt" }}>
                        <b><i>Nơi nhận:</i></b><br />
                        - Ban Giám đốc ICC (để b/c);<br />
                        - Lưu: VT, Hồ sơ cá nhân.
                      </td>
                      <td style={{ width: "55%", textAlign: "center" }}>
                        <b>NGƯỜI BÁO CÁO</b><br />
                        <i>(Ký và ghi rõ họ tên)</i>
                        <div style={{ height: "55px" }} />
                        <b>{config.creatorName}</b>
                      </td>
                    </tr>
                  </tbody>
                </table>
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
                  <p>Số: {monthLabel}/{config.suffix}</p>
                  <p>TP. Hồ Chí Minh, ngày {now.getDate()} tháng {now.getMonth() + 1} năm {now.getFullYear()}</p>
                </div>

                <h1 className="rp-paper-title">
                  BÁO CÁO CÔNG VIỆC THÁNG {monthLabel}/{selYear}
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
