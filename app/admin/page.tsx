'use client';

import Link from 'next/link';
import './business/business.css';
import './dashboard/dashboard.css';
import { onAuthStateChanged } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  onSnapshot,
  query,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { getFirebaseAuth, getFirebaseDb } from '@/lib/firebase';
import { isAuthorizedIccUser } from '@/lib/admin-auth-guard';
import { ICC_CATEGORIES, detectICCCategory, getICCCategoryShortLabel, getICCSectionTitle, mergeMultiDayEvents, normalizeICCCategory } from '@/lib/icc';

type Task = {
  id: string;
  title: string;
  category?: string;
  priority?: string;
  startDate?: string;
  endDate?: string;
  description?: string;
  location?: string;
  collaborator?: string;
  isRecurring?: boolean;
  status?: string;
  createdAt?: string;
  updatedAt?: string;
  completedAt?: string | null;
  subtasks?: { id?: string; title: string; isCompleted?: boolean }[];
};

type TaskStats = {
  overdue: number;
  today: number;
  doneWeek: number;
  total: number;
  doing: number;
  completed: number;
  onTime: number;
  late: number;
  completionRate: number;
  onTimeRate: number;
};

const emptyForm = {
  title: '',
  category: '',
  priority: 'Thường',
  endDate: '',
  description: '',
  location: '',
  collaborator: '',
  isRecurring: false,
};

const emptyStats: TaskStats = {
  overdue: 0,
  today: 0,
  doneWeek: 0,
  total: 0,
  doing: 0,
  completed: 0,
  onTime: 0,
  late: 0,
  completionRate: 0,
  onTimeRate: 0,
};

const priorityOrder: Record<string, number> = {
  'Khẩn cấp': 2,
  'Quan trọng': 1,
  Thường: 0,
};

const normalizeScheduleText = (text = '') =>
  text
    .toLowerCase()
    .replace(/^(chụp hình|chụp ảnh|tin bài|viết bài):\s*/i, '')
    .replace(/\s+/g, ' ')
    .replace(/[.,;:\-]+$/g, '')
    .trim();

const parseEventDateRange = (ev: any): { start: string; end: string } => {
  if (ev?.startDate && ev?.endDate) {
    return {
      start: String(ev.startDate).slice(0, 10),
      end: String(ev.endDate).slice(0, 10),
    };
  }
  if (ev?.date && typeof ev.date === 'string') {
    const toIso = (part: string) => {
      if (!part.includes('/')) return '';
      const [d, m, y] = part.trim().split('/');
      return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
    };
    if (ev.date.includes(' - ')) {
      const [d1, d2] = ev.date.split(' - ');
      const s = toIso(d1);
      const e = toIso(d2) || s;
      if (s) return { start: s, end: e };
    } else if (ev.date.includes('/')) {
      const iso = toIso(ev.date);
      if (iso) return { start: iso, end: iso };
    }
  }
  const today = toLocalDateKey();
  return { start: today, end: today };
};

const findMatchingExistingTask = (ev: any, existingTasks: Task[]): Task | null => {
  const normEv = normalizeScheduleText(ev?.title || '');
  if (!normEv) return null;
  const evRange = parseEventDateRange(ev);

  for (const t of existingTasks) {
    if (normalizeScheduleText(t.title || '') !== normEv) continue;
    const tEnd = (t.endDate || '').slice(0, 10);
    const tStart = (t.startDate || tEnd).slice(0, 10);
    if (!tEnd && !tStart) return t;
    if (
      tEnd === evRange.end ||
      tEnd === evRange.start ||
      tStart === evRange.start ||
      tStart === evRange.end ||
      (tStart && tEnd && evRange.start <= tEnd && evRange.end >= tStart)
    ) {
      return t;
    }
  }
  return null;
};

const CATEGORY_BADGE_STYLES: Record<string, { bg: string; text: string; border: string }> = {
  tot_nghiep: { bg: '#faf5ff', text: '#6b21a8', border: '#d8b4fe' }, // Tím
  tuyen_sinh: { bg: '#fff7ed', text: '#c2410c', border: '#fdba74' }, // Cam
  phoi_hop: { bg: '#f0fdf4', text: '#15803d', border: '#86efac' }, // Lục
  chup_hinh: { bg: '#eff6ff', text: '#1d4ed8', border: '#93c5fd' }, // Xanh dương
  tin_bai: { bg: '#ecfeff', text: '#0e7490', border: '#67e8f9' }, // Cyan
  dang_vien: { bg: '#fff1f2', text: '#be123c', border: '#fda4af' }, // Đỏ hồng
  thiet_bi: { bg: '#f8fafc', text: '#334155', border: '#cbd5e1' }, // Xám đậm
  sang_kien: { bg: '#fefce8', text: '#a16207', border: '#fde047' }, // Vàng
  ke_hoach: { bg: '#f5f3ff', text: '#5b21b6', border: '#c4b5fd' }, // Chàm
  khac: { bg: '#f8fafc', text: '#475569', border: '#cbd5e1' }, // Xám slate
};

const toLocalDateKey = (date = new Date()) =>
  [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-');

const parseDate = (value?: string) => {
  if (!value) return null;
  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (match) {
    return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  }
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
};

const getWeekBounds = (source: Date) => {
  const weekStart = new Date(source);
  const dayIndex = source.getDay() === 0 ? 6 : source.getDay() - 1;
  weekStart.setDate(source.getDate() - dayIndex);
  weekStart.setHours(0, 0, 0, 0);

  const weekEnd = new Date(weekStart);
  weekEnd.setDate(weekStart.getDate() + 6);
  weekEnd.setHours(23, 59, 59, 999);

  return { weekStart, weekEnd };
};

export const getEffectiveTaskStatus = (task: Task, todayKey = toLocalDateKey()): 'doing' | 'overdue' | 'completed' => {
  if (task.status === 'completed' || task.status === 'done') return 'completed';
  const dateValue = task.endDate ? task.endDate.slice(0, 10) : '';
  if (dateValue && dateValue < todayKey) return 'overdue';
  return 'doing';
};

/**
 * So sánh thời điểm hoàn thành thực tế với hạn chót để đánh giá đúng tiến độ hay trễ hạn.
 */
const getTaskCompletionTimeliness = (
  task: Task
): { onTime: boolean; delayDays: number } | null => {
  if (task.status !== 'completed' && task.status !== 'done') return null;
  const dueKey = task.endDate ? task.endDate.slice(0, 10) : '';
  if (!dueKey || !task.completedAt) {
    return { onTime: true, delayDays: 0 };
  }
  const doneDateObj = new Date(task.completedAt);
  if (Number.isNaN(doneDateObj.getTime())) {
    return { onTime: true, delayDays: 0 };
  }
  const doneKey = toLocalDateKey(doneDateObj);
  if (doneKey <= dueKey) {
    return { onTime: true, delayDays: 0 };
  }
  const dueParsed = parseDate(dueKey);
  const doneParsed = parseDate(doneKey);
  const delayDays =
    dueParsed && doneParsed
      ? Math.max(1, Math.round((doneParsed.getTime() - dueParsed.getTime()) / 86_400_000))
      : 1;
  return { onTime: false, delayDays };
};

const computeStats = (docs: Task[], todayKey: string): TaskStats => {
  const stats = { ...emptyStats };
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const { weekStart, weekEnd } = getWeekBounds(today);

  for (const task of docs) {
    const effectiveStatus = getEffectiveTaskStatus(task, todayKey);
    const dateValue = task.endDate ?? '';
    const dateObj = parseDate(dateValue);

    stats.total += 1;
    if (effectiveStatus === 'doing') stats.doing += 1;
    if (effectiveStatus === 'completed') {
      stats.completed += 1;
      const timeliness = getTaskCompletionTimeliness(task);
      if (timeliness?.onTime === false) {
        stats.late += 1;
      } else {
        stats.onTime += 1;
      }
    }
    if (effectiveStatus === 'overdue') stats.overdue += 1;
    if (dateValue.slice(0, 10) === todayKey && effectiveStatus !== 'completed') stats.today += 1;

    if (effectiveStatus === 'completed' && dateObj && dateObj >= weekStart && dateObj <= weekEnd) {
      stats.doneWeek += 1;
    }
  }

  stats.completionRate = stats.total > 0 ? Math.round((stats.completed / stats.total) * 100) : 0;
  stats.onTimeRate = stats.completed > 0 ? Math.round((stats.onTime / stats.completed) * 100) : 0;

  return stats;
};

const formatDateLabel = (value?: string) => {
  if (!value) return '';
  const parsed = parseDate(value);
  if (!parsed) return value;
  return new Intl.DateTimeFormat('vi-VN', {
    weekday: 'short',
    day: '2-digit',
    month: '2-digit',
  }).format(parsed);
};

export default function AdminPage() {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterMonth, setFilterMonth] = useState(() => {
    const today = new Date();
    return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`;
  });
  const [filterCategory, setFilterCategory] = useState('');
  const [sortBy, setSortBy] = useState('priority_desc');
  const [activeFilter, setActiveFilter] = useState<'doing' | 'overdue' | 'completed'>('doing');
  const [subtasks, setSubtasks] = useState<{ title: string; isCompleted: boolean }[]>([]);
  const [subtaskInput, setSubtaskInput] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [routeState, setRouteState] = useState<{ action?: string; id?: string; date?: string }>({});
  const [loaded, setLoaded] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Paste / Import Modal States
  const [pasteModalOpen, setPasteModalOpen] = useState(false);
  const [pasteInputText, setPasteInputText] = useState('');
  const [parsedEvents, setParsedEvents] = useState<any[]>([]);
  const [pasteFilterCategory, setPasteFilterCategory] = useState<string>('ALL');
  const [pasteSearchQuery, setPasteSearchQuery] = useState<string>('');
  const [importStatus, setImportStatus] = useState<'completed' | 'doing'>('completed');
  const [extImportMeta, setExtImportMeta] = useState<{ skippedByExtension?: number; totalScanned?: number } | null>(null);
  const [autoSkipDuplicates, setAutoSkipDuplicates] = useState(true);
  const [hideDuplicates, setHideDuplicates] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 4000);
  };

  const auth = useMemo(() => getFirebaseAuth(), []);
  const db = useMemo(() => getFirebaseDb(), []);
  const deferredSearchTerm = useDeferredValue(searchTerm);

  // Subtask memory cache to prevent N+1 queries on every snapshot update
  const subtasksCacheRef = useRef<Map<string, { id?: string; title: string; isCompleted?: boolean }[]>>(new Map());

  // Handle ESC key to dismiss dialogs
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (open) setOpen(false);
        if (deleteId) setDeleteId(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, deleteId]);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const action = params.get('action');
      const id = params.get('id');
      const date = params.get('date');

      // Handle import_icc payload or paste trigger (hỗ trợ cả URL Search Query, URL Hash và window.name để tránh lỗi HTTP 431)
      let rawImport = params.get('import_icc');
      if (!rawImport) {
        if (window.location.hash) {
          const hashClean = window.location.hash.replace(/^#/, '');
          const hashParams = new URLSearchParams(hashClean);
          rawImport = hashParams.get('import_icc') || hashParams.get('import_data');
        }
        if (!rawImport && window.name && window.name.startsWith('ICC_IMPORT:')) {
          rawImport = window.name.replace('ICC_IMPORT:', '');
          window.name = '';
        }
      }
      const openPaste = params.get('paste');

      queueMicrotask(() => {
        if (action || id || date) {
          setRouteState({
            action: action || undefined,
            id: id || undefined,
            date: date || undefined,
          });
        }

        if (rawImport) {
          try {
            const parsed = JSON.parse(decodeURIComponent(rawImport));
            const rawList = Array.isArray(parsed)
              ? parsed
              : Array.isArray(parsed?.events)
              ? parsed.events
              : [];
            if (!Array.isArray(parsed) && parsed && typeof parsed === 'object') {
              setExtImportMeta({
                skippedByExtension: typeof parsed.skippedByExtension === 'number' ? parsed.skippedByExtension : 0,
                totalScanned: typeof parsed.totalScanned === 'number' ? parsed.totalScanned : rawList.length,
              });
            } else {
              setExtImportMeta(null);
            }

            if (rawList.length > 0) {
              const merged = mergeMultiDayEvents(rawList);
              setParsedEvents(
                merged.map((e) => ({
                  ...e,
                  category: normalizeICCCategory(e.category, e.title),
                }))
              );
              setAutoSkipDuplicates(true);
              setPasteModalOpen(true);
              showToast(
                `Đã nhận ${merged.length} sự kiện từ Lịch ICC Online (hệ thống tự động đối soát tránh trùng lặp).`
              );
            }
            window.history.replaceState(null, '', window.location.pathname);
          } catch (e) {
            console.error('Lỗi đọc dữ liệu import_icc:', e);
          }
        } else if (openPaste === '1' || openPaste === 'true') {
          setPasteModalOpen(true);
          window.history.replaceState(null, '', window.location.pathname);
        }
      });
    }

    let offTasks: (() => void) | undefined;
    let cancelled = false;
    const offAuth = onAuthStateChanged(auth, (user) => {
      offTasks?.();

      if (!isAuthorizedIccUser(user) || !user) {
        if (!user) window.location.href = '/';
        return;
      }

      const tasksCol = collection(db, 'users', user.uid, 'tasks');
      const q = query(tasksCol);
      offTasks = onSnapshot(
        q,
        async (snapshot) => {
          try {
            const currentDocs = snapshot.docs;
            const currentDocIds = new Set(currentDocs.map((d) => d.id));

            // Clean cache of removed tasks
            for (const cachedId of subtasksCacheRef.current.keys()) {
              if (!currentDocIds.has(cachedId)) {
                subtasksCacheRef.current.delete(cachedId);
              }
            }

            // Check which docs were added or modified in this snapshot
            const changes = snapshot.docChanges();
            const modifiedOrAddedIds = new Set(
              changes
                .filter((c) => c.type === 'added' || c.type === 'modified')
                .map((c) => c.doc.id)
            );

            const loadedTasks = await Promise.all(
              currentDocs.map(async (item) => {
                const task = { ...(item.data() as Task), id: item.id };
                // Use cached subtasks if unmodified and already in cache
                if (subtasksCacheRef.current.has(item.id) && !modifiedOrAddedIds.has(item.id)) {
                  task.subtasks = subtasksCacheRef.current.get(item.id);
                } else {
                  const subtasksCol = collection(db, 'users', user.uid, 'tasks', item.id, 'subtasks');
                  const subtasksSnap = await getDocs(subtasksCol);
                  const fetchedSubtasks = subtasksSnap.docs.map((sub) => ({ ...(sub.data() as any), id: sub.id }));
                  subtasksCacheRef.current.set(item.id, fetchedSubtasks);
                  task.subtasks = fetchedSubtasks;
                }
                return task;
              }),
            );

            if (!cancelled) {
              const taskMap = new Map<string, Task>();
              for (const item of loadedTasks) {
                if (item.id) {
                  taskMap.set(item.id, item);
                }
              }
              const uniqueTasks = Array.from(taskMap.values());
              setTasks(uniqueTasks.filter((task) => !task.isRecurring || task.endDate));
              setLoaded(true);
            }
          } catch (err) {
            console.error('[AdminPage] Error loading tasks:', err);
            if (!cancelled) setLoaded(true);
          }
        },
        (err) => {
          console.warn('[AdminPage] Snapshot listener error:', err.code || err.message);
          if (!cancelled) setLoaded(true);
        }
      );
    });

    return () => {
      cancelled = true;
      offTasks?.();
      offAuth();
    };
  }, [auth, db]);

  // Handle URL route actions once, then clear to prevent loop resets
  useEffect(() => {
    if (routeState.action === 'new') {
      queueMicrotask(() => {
        setEditingId(null);
        setForm({ ...emptyForm, endDate: routeState.date || toLocalDateKey() });
        setSubtasks([]);
        setSubtaskInput('');
        setFormError(null);
        setOpen(true);
        setRouteState({});
        if (typeof window !== 'undefined') {
          window.history.replaceState(null, '', window.location.pathname);
        }
      });
    }

    if (routeState.action === 'edit' && tasks.length > 0) {
      const task = tasks.find((item) => item.id === routeState.id);
      if (task) {
        queueMicrotask(() => {
          setFormError(null);
          setEditingId(task.id);
          setForm({
            title: task.title || '',
            category: task.category || '',
            priority: task.priority || 'Thường',
            endDate: task.endDate || '',
            description: task.description || '',
            location: task.location || '',
            collaborator: task.collaborator || '',
            isRecurring: !!task.isRecurring,
          });
          setSubtasks(task.subtasks?.filter(Boolean).map((item) => ({ title: item.title, isCompleted: !!item.isCompleted })) || []);
          setSubtaskInput('');
          setOpen(true);
          setRouteState({});
          if (typeof window !== 'undefined') {
            window.history.replaceState(null, '', window.location.pathname);
          }
        });
      }
    }
  }, [routeState, tasks]);

  const periodTasks = useMemo(
    () =>
      filterMonth
        ? tasks.filter((task) => (task.endDate || '').startsWith(filterMonth))
        : tasks,
    [tasks, filterMonth]
  );

  const stats = useMemo(() => computeStats(periodTasks, toLocalDateKey()), [periodTasks]);

  const filteredTasks = useMemo(() => {
    const todayKey = toLocalDateKey();
    let list = [...tasks];

    if (filterMonth) {
      list = list.filter((task) => (task.endDate || '').startsWith(filterMonth));
    }

    if (filterCategory) {
      list = list.filter((task) => task.category === filterCategory);
    }

    list = list.filter((task) => {
      const effectiveStatus = getEffectiveTaskStatus(task, todayKey);
      return effectiveStatus === activeFilter;
    });

    if (deferredSearchTerm) {
      const term = deferredSearchTerm.toLowerCase();
      list = list.filter((task) => task.title.toLowerCase().includes(term));
    }

    list.sort((a, b) => {
      if (sortBy === 'name_asc') return a.title.localeCompare(b.title, 'vi');
      const dateA = a.endDate ? a.endDate.slice(0, 10) : '9999-99-99';
      const dateB = b.endDate ? b.endDate.slice(0, 10) : '9999-99-99';
      if (sortBy === 'date_asc') {
        const cmp = dateA.localeCompare(dateB);
        if (cmp !== 0) return cmp;
        return a.title.localeCompare(b.title, 'vi');
      }
      // default: priority_desc
      const diff = (priorityOrder[b.priority || 'Thường'] || 0) - (priorityOrder[a.priority || 'Thường'] || 0);
      if (diff !== 0) return diff;
      const cmp = dateA.localeCompare(dateB);
      if (cmp !== 0) return cmp;
      return a.title.localeCompare(b.title, 'vi');
    });

    return list;
  }, [tasks, filterMonth, filterCategory, activeFilter, deferredSearchTerm, sortBy]);

  const counts = useMemo(() => {
    const todayKey = toLocalDateKey();
    const result = { doing: 0, overdue: 0, completed: 0 };
    const monthTasks = filterMonth
      ? tasks.filter((task) => (task.endDate || '').startsWith(filterMonth))
      : tasks;
    monthTasks.forEach((task) => {
      const effectiveStatus = getEffectiveTaskStatus(task, todayKey);
      result[effectiveStatus] += 1;
    });
    return result;
  }, [tasks, filterMonth]);

  /* ── Phân tích dữ liệu lịch từ Clipboard / Text dán vào ── */
  const parseClipboardSchedule = (rawText: string) => {
    const text = rawText.trim();
    if (!text) return [];

    // 1. Thử parse nếu là JSON
    if (text.startsWith('[') && text.endsWith(']')) {
      try {
        const parsed = JSON.parse(text);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed.map((e) => ({
            ...e,
            checked: true,
            category: normalizeICCCategory(e.category, e.title),
          }));
        }
      } catch (e) {}
    }

    // 2. Parse text bảng sao chép trực tiếp từ web ICC
    const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
    const result: any[] = [];
    let curDate = '';
    let curDay = '';

    for (const line of lines) {
      if (
        line.toUpperCase().includes('THỜI GIAN') &&
        line.toUpperCase().includes('NỘI DUNG')
      ) {
        continue;
      }

      const dateMatch = line.match(/(\d{1,2}\/\d{1,2}\/\d{4})/);
      if (dateMatch) {
        curDate = dateMatch[1];
        const dayMatch = line.match(/(Thứ\s*[^\(\n\+]+|CN|Chủ\s*nhật)/i);
        if (dayMatch) curDay = dayMatch[1].trim();
      }

      const timeMatch = line.match(/(\b\d{1,2}:\d{2}\b|Cả ngày)/i);
      const timeStr = timeMatch ? timeMatch[1] : '';

      const parts = line.split(/\t+|\s{3,}/).map((p) => p.trim()).filter(Boolean);
      let title = '';
      let loc = '';

      for (const p of parts) {
        if (p === curDate || p === curDay || p === timeStr || p === `(${curDate})`) continue;
        if (['(null)', 'Sân trường', 'Văn phòng', 'Hội trường A', 'Hội trường E'].includes(p)) {
          loc = p === '(null)' ? '' : p;
        } else if (p.length > title.length && !p.match(/^\d{1,2}:\d{2}$/)) {
          title = p;
        }
      }

      if (title && title.length > 3 && title.toUpperCase() !== 'NỘI DUNG') {
        result.push({
          date: curDate,
          day: curDay,
          time: timeStr || 'Cả ngày',
          title,
          loc,
          assignee: auth.currentUser?.displayName || 'Cán bộ ICC',
          category: normalizeICCCategory(undefined, title),
          checked: true,
        });
      }
    }

    return mergeMultiDayEvents(result);
  };

  const handleReadClipboard = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) {
        setPasteInputText(text);
        const parsed = parseClipboardSchedule(text);
        if (parsed.length > 0) {
          setParsedEvents(parsed);
          showToast(`Đã nhận diện thành công ${parsed.length} sự kiện từ bộ nhớ tạm!`);
        } else {
          showToast('Chưa tìm thấy dòng sự kiện nào trong bộ nhớ tạm.');
        }
      }
    } catch (err) {
      showToast('Vui lòng dán trực tiếp nội dung vào ô bên dưới.');
    }
  };

  const duplicateMatches = useMemo(
    () => parsedEvents.map((ev) => findMatchingExistingTask(ev, tasks)),
    [parsedEvents, tasks]
  );

  const isEventChecked = (ev: any, idx: number): boolean => {
    if (typeof ev?.manualChecked === 'boolean') return ev.manualChecked;
    if (autoSkipDuplicates && duplicateMatches[idx]) return false;
    return ev?.checked !== false;
  };

  const handleConfirmImport = async () => {
    const user = auth.currentUser;
    if (!user) return;
    const selected = parsedEvents.filter((ev, idx) => isEventChecked(ev, idx));
    if (!selected.length) {
      showToast('Vui lòng chọn ít nhất 1 công việc mới để nhập.');
      return;
    }

    setIsSaving(true);
    try {
      const batch = writeBatch(db);
      const tasksCol = collection(db, 'users', user.uid, 'tasks');
      const nowIso = new Date().toISOString();

      for (const ev of selected) {
        let startFormatted = nowIso.slice(0, 10);
        let endFormatted = nowIso.slice(0, 10);

        if (ev.startDate && ev.endDate) {
          startFormatted = ev.startDate;
          endFormatted = ev.endDate;
        } else if (ev.date) {
          if (ev.date.includes(' - ')) {
            const [d1, d2] = ev.date.split(' - ');
            if (d1.includes('/')) {
              const [d, m, y] = d1.split('/');
              startFormatted = `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
            }
            if (d2.includes('/')) {
              const [d, m, y] = d2.split('/');
              endFormatted = `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
            }
          } else if (ev.date.includes('/')) {
            const [d, m, y] = ev.date.split('/');
            startFormatted = `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
            endFormatted = startFormatted;
          }
        }

        const taskRef = doc(tasksCol);
        batch.set(taskRef, {
          title: ev.title,
          category: ev.category || 'khac',
          priority: 'Quan trọng',
          startDate: startFormatted,
          endDate: endFormatted,
          location: ev.loc || ev.location || '',
          collaborator: ev.assignee || ev.collaborator || user.displayName || 'Cán bộ ICC',
          description: `Trích xuất từ Lịch công tác ICC Online (${ev.time || 'Cả ngày'})`,
          status: importStatus,
          isRecurring: false,
          createdAt: nowIso,
          updatedAt: nowIso,
          completedAt: importStatus === 'completed' ? nowIso : null,
        });
      }

      await batch.commit();

      setPasteModalOpen(false);
      setParsedEvents([]);
      setPasteInputText('');
      setExtImportMeta(null);
      setHideDuplicates(false);

      if (importStatus === 'completed') {
        setActiveFilter('completed');
      } else {
        const todayKey = toLocalDateKey();
        const hasOverdue = selected.some((e) => {
          if (e.date && e.date.includes('/')) {
            const [d, m, y] = e.date.split('/');
            return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}` < todayKey;
          }
          return false;
        });
        if (hasOverdue) {
          setActiveFilter('overdue');
        } else {
          setActiveFilter('doing');
        }
      }

      showToast(`Đã nạp thành công ${selected.length} công việc vào ICC WorkFlow!`);
    } catch (err: any) {
      console.error('[AdminPage] Error importing tasks:', err);
      showToast('Lỗi khi lưu danh sách công việc.');
    } finally {
      setIsSaving(false);
    }
  };

  const openForm = (task?: Task) => {
    setFormError(null);
    if (task) {
      setEditingId(task.id);
      setForm({
        title: task.title || '',
        category: task.category || '',
        priority: task.priority || 'Thường',
        endDate: task.endDate || '',
        description: task.description || '',
        location: task.location || '',
        collaborator: task.collaborator || '',
        isRecurring: !!task.isRecurring,
      });
      setSubtasks(task.subtasks?.filter(Boolean).map((item) => ({ title: item.title, isCompleted: !!item.isCompleted })) || []);
    } else {
      setEditingId(null);
      setForm({ ...emptyForm, endDate: toLocalDateKey() });
      setSubtasks([]);
    }

    setSubtaskInput('');
    setOpen(true);
  };

  const handleAddSubtask = () => {
    if (!subtaskInput.trim()) return;
    setSubtasks((prev) => [...prev, { title: subtaskInput.trim(), isCompleted: false }]);
    setSubtaskInput('');
  };

  const saveTask = async () => {
    const user = auth.currentUser;
    if (!user) return;
    if (!form.title.trim()) {
      setFormError('Vui lòng nhập tiêu đề công việc.');
      return;
    }

    setIsSaving(true);
    setFormError(null);

    try {
      const payload = {
        title: form.title.trim(),
        category: form.category || '',
        priority: form.priority,
        endDate: form.endDate,
        description: form.description.trim(),
        location: form.location.trim(),
        collaborator: form.collaborator.trim(),
        isRecurring: form.isRecurring,
        updatedAt: new Date().toISOString(),
        ...(editingId ? {} : { status: 'doing', createdAt: new Date().toISOString() }),
      };

      const taskRef = editingId
        ? doc(db, 'users', user.uid, 'tasks', editingId)
        : doc(collection(db, 'users', user.uid, 'tasks'));

      const batch = writeBatch(db);
      if (editingId) batch.update(taskRef, payload);
      else batch.set(taskRef, payload);

      if (editingId) {
        const subCol = collection(db, 'users', user.uid, 'tasks', editingId, 'subtasks');
        const snaps = await getDocs(subCol);
        snaps.forEach((item) => batch.delete(item.ref));
      }

      subtasks.forEach((subtask) => {
        batch.set(doc(collection(taskRef, 'subtasks')), subtask);
      });

      await batch.commit();

      // Pre-populate memory cache
      subtasksCacheRef.current.set(taskRef.id, [...subtasks]);
      setOpen(false);
    } catch (err) {
      console.error('[AdminPage] Error saving task:', err);
      setFormError('Không thể lưu công việc. Vui lòng thử lại.');
    } finally {
      setIsSaving(false);
    }
  };

  const toggleTask = async (task: Task) => {
    const user = auth.currentUser;
    if (!user) return;
    const isCompleted = task.status === 'completed' || task.status === 'done';
    try {
      await updateDoc(doc(db, 'users', user.uid, 'tasks', task.id), {
        status: isCompleted ? 'doing' : 'completed',
        completedAt: isCompleted ? null : new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });
    } catch (err) {
      console.error('[AdminPage] Error updating task status:', err);
    }
  };

  const removeTask = async () => {
    const user = auth.currentUser;
    if (!user || !deleteId) return;
    setIsDeleting(true);
    try {
      const taskRef = doc(db, 'users', user.uid, 'tasks', deleteId);
      const subCol = collection(db, 'users', user.uid, 'tasks', deleteId, 'subtasks');
      const snaps = await getDocs(subCol);
      const batch = writeBatch(db);
      snaps.forEach((item) => batch.delete(item.ref));
      batch.delete(taskRef);
      await batch.commit();

      subtasksCacheRef.current.delete(deleteId);
      setDeleteId(null);
    } catch (err) {
      console.error('[AdminPage] Error deleting task:', err);
    } finally {
      setIsDeleting(false);
    }
  };

  const cardStatusClass = (task: Task) => {
    return getEffectiveTaskStatus(task);
  };

  return (
    <div className="biz-wrap">
      {toastMessage && <div className="biz-toast">{toastMessage}</div>}

      <header className="biz-header biz-header-title-hide">
        <div className="biz-title-group">
          <h1>Cập nhật công việc</h1>
        </div>
      </header>

      <section className="biz-panel">
        <div className="biz-panel-top">
          <div className="biz-tabs" role="tablist" aria-label="Trạng thái công việc">
            {[
              { key: 'doing', label: 'Đang làm', count: counts.doing },
              { key: 'overdue', label: 'Quá hạn', count: counts.overdue },
              { key: 'completed', label: 'Hoàn thành', count: counts.completed },
            ].map((item) => (
              <button
                key={item.key}
                type="button"
                aria-pressed={activeFilter === item.key}
                className={`biz-tab ${activeFilter === item.key ? 'active' : ''}`}
                onClick={() => setActiveFilter(item.key as typeof activeFilter)}
              >
                {item.label} ({item.count})
              </button>
            ))}
            <Link href="/admin/journal/" className="biz-tab" style={{ textDecoration: 'none' }}>
              Nhật ký
            </Link>
            <Link href="/admin/templates/" className="biz-tab" style={{ textDecoration: 'none' }}>
              Việc định kỳ
            </Link>
            <Link href="/admin/report/personal/" className="biz-tab" style={{ textDecoration: 'none' }}>
              Báo cáo Cá nhân &rarr;
            </Link>
          </div>

          <div className="biz-stat-strip" aria-label="Thống kê cá nhân">
            <div className="biz-stat-pill">
              <span>Tổng việc:</span>
              <strong>{stats.total}</strong>
            </div>
            <div className="biz-stat-pill">
              <span>Hôm nay:</span>
              <strong style={{ color: '#21409a' }}>{stats.today}</strong>
            </div>
            <div className="biz-stat-pill">
              <span>Tuần này xong:</span>
              <strong style={{ color: '#15803d' }}>{stats.doneWeek}</strong>
            </div>
            <div className="biz-stat-pill">
              <span>Tỷ lệ xong:</span>
              <strong>{stats.completionRate}%</strong>
            </div>
            <div
              className="biz-stat-pill"
              title="Tỷ lệ công việc hoàn thành trước hoặc đúng hạn chót"
            >
              <span>Đúng tiến độ:</span>
              <strong
                style={{
                  color:
                    stats.completed === 0
                      ? '#475569'
                      : stats.onTimeRate >= 80
                      ? '#15803d'
                      : '#b45309',
                }}
              >
                {stats.completed > 0 ? `${stats.onTimeRate}%` : '--'}
              </strong>
            </div>
          </div>
        </div>

        <div className="biz-panel-body">
          {stats.total > 0 && (
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: 5,
                marginBottom: 10,
                padding: '7px 10px',
                background: '#f8fafc',
                border: '1px solid #e2e8f0',
                borderRadius: 6,
              }}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: 8,
                  fontSize: 12,
                  color: '#334155',
                }}
              >
                <span>
                  <strong>Tiến độ {filterMonth ? `tháng ${filterMonth.split('-').reverse().join('/')}` : 'tổng thể'}:</strong>{' '}
                  Hoàn thành <strong>{stats.completed}/{stats.total}</strong> đầu việc ({stats.completionRate}%)
                </span>
                <span>
                  Đúng hạn: <strong style={{ color: '#15803d' }}>{stats.onTime}</strong>
                  {stats.late > 0 ? (
                    <>
                      {' '}· Trễ hạn: <strong style={{ color: '#b91c1c' }}>{stats.late}</strong>
                    </>
                  ) : null}
                  {stats.overdue > 0 ? (
                    <>
                      {' '}· Quá hạn chưa xong: <strong style={{ color: '#dc2626' }}>{stats.overdue}</strong>
                    </>
                  ) : null}
                </span>
              </div>
              <div
                style={{
                  height: 5,
                  width: '100%',
                  borderRadius: 999,
                  background: '#e2e8f0',
                  overflow: 'hidden',
                }}
                aria-hidden="true"
              >
                <div
                  style={{
                    height: '100%',
                    width: `${stats.completionRate}%`,
                    background: stats.completionRate >= 80 ? '#16a34a' : '#21409a',
                    transition: 'width 0.25s ease',
                  }}
                />
              </div>
            </div>
          )}
          <div className="biz-filters">
            <input
              type="search"
              className="biz-input biz-search"
              placeholder="Tìm kiếm công việc..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              aria-label="Tìm kiếm công việc"
            />

            <div className="admin-month-filter">
              <input
                className="biz-input"
                type="month"
                value={filterMonth}
                onChange={(e) => setFilterMonth(e.target.value)}
                aria-label="Lọc theo tháng"
                title="Lọc theo tháng (xóa để xem tất cả)"
              />
              {filterMonth && (
                <button
                  type="button"
                  className="biz-btn admin-clear-month"
                  onClick={() => setFilterMonth('')}
                  title="Xem tất cả các tháng"
                  aria-label="Xem tất cả các tháng"
                >
                  &times;
                </button>
              )}
            </div>

            <select
              className="biz-select"
              value={filterCategory}
              onChange={(e) => setFilterCategory(e.target.value)}
              aria-label="Lọc theo nhóm ICC"
              title="Lọc theo nhóm công việc chuẩn ICC"
            >
              <option value="">Tất cả nhóm ICC</option>
              {ICC_CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.shortLabel}
                </option>
              ))}
            </select>

            <select
              className="biz-select"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              aria-label="Sắp xếp công việc"
            >
              <option value="priority_desc">Ưu tiên cao nhất</option>
              <option value="date_asc">Hạn chót gần nhất</option>
              <option value="name_asc">Tên A-Z</option>
            </select>

            <div className="admin-filter-actions">
              <button
                type="button"
                className="biz-btn"
                onClick={() => {
                  setPasteInputText('');
                  setParsedEvents([]);
                  setExtImportMeta(null);
                  setPasteModalOpen(true);
                }}
                title="Dán lịch công tác bôi đen từ ICC Online (Ctrl+V)"
              >
                Dán lịch ICC
              </button>
              <button
                type="button"
                className="biz-btn biz-btn-primary"
                onClick={() => openForm()}
              >
                + Tạo việc
              </button>
            </div>
          </div>

          <div className="work-list">
            {!loaded ? (
              <div className="work-skeleton">
                <div className="work-skeleton-card" />
                <div className="work-skeleton-card" />
                <div className="work-skeleton-card" />
              </div>
            ) : filteredTasks.length === 0 ? (
              <div className="work-empty">
                <div className="work-empty-icon" aria-hidden="true">
                  <svg viewBox="0 0 24 24">
                    <path d="M8 4h8a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z" />
                    <path d="M9 9h6M9 13h6M9 17h4" />
                  </svg>
                </div>
                <h3 className="work-empty-title">Không có công việc phù hợp</h3>
                <p className="work-empty-copy">Hãy đổi từ khóa, tháng hoặc trạng thái để xem kết quả khác.</p>
                <div style={{ display: 'flex', gap: 10, justifyContent: 'center', marginTop: 8 }}>
                  {(searchTerm || filterMonth || filterCategory) && (
                    <button
                      type="button"
                      className="biz-btn"
                      onClick={() => {
                        setSearchTerm('');
                        setFilterMonth('');
                        setFilterCategory('');
                      }}
                    >
                      Xóa bộ lọc
                    </button>
                  )}
                  <button type="button" className="biz-btn biz-btn-primary" onClick={() => openForm()}>
                    + Tạo công việc
                  </button>
                </div>
              </div>
            ) : (
              filteredTasks.map((task, index) => {
                const totalSubtasks = task.subtasks?.length || 0;
                const doneSubtasks = task.subtasks?.filter((s) => s.isCompleted).length || 0;
                const timeliness = getTaskCompletionTimeliness(task);

                return (
                  <article key={task.id || `task-${index}`} className={`work-card ${cardStatusClass(task)}`}>
                    <div className="work-card-top">
                      <div className="work-card-title-wrap">
                        <span className="work-card-kicker">{getICCCategoryShortLabel(task.category) || 'Công việc'}</span>
                        <h3 className="work-card-title">{task.title}</h3>
                      </div>
                    </div>

                    <p className="work-card-desc">{task.description || 'Chưa có mô tả'}</p>

                    <div className="work-card-meta">
                      {task.category ? (
                        <span className="biz-badge is-info" title="Nhóm công việc theo chuẩn Báo cáo ICC">
                          {getICCCategoryShortLabel(task.category)}
                        </span>
                      ) : null}
                      {task.endDate ? <span className="work-chip">{formatDateLabel(task.endDate)}</span> : null}
                      {task.location ? <span className="work-chip">{task.location}</span> : null}
                      {task.collaborator ? <span className="work-chip">{task.collaborator}</span> : null}
                      {totalSubtasks > 0 ? (
                        <span className="work-chip" title={`${doneSubtasks}/${totalSubtasks} bước đã hoàn thành`}>
                          {doneSubtasks}/{totalSubtasks} bước con
                        </span>
                      ) : null}
                      {timeliness ? (
                        <span
                          className={`biz-badge ${timeliness.onTime ? 'biz-tag-success' : 'biz-tag-danger'}`}
                          title={
                            timeliness.onTime
                              ? 'Hoàn thành trước hoặc đúng hạn chót'
                              : `Hoàn thành sau hạn chót ${timeliness.delayDays} ngày`
                          }
                        >
                          {timeliness.onTime ? 'Đúng hạn' : `Trễ ${timeliness.delayDays} ngày`}
                        </span>
                      ) : null}
                    </div>

                    <div className="work-card-actions">
                      <button type="button" className="biz-btn biz-btn-primary admin-btn-sm" onClick={() => toggleTask(task)}>
                        {task.status === 'completed' || task.status === 'done' ? 'Bỏ hoàn thành' : 'Hoàn thành'}
                      </button>
                      <button
                        type="button"
                        className="biz-btn admin-btn-sm"
                        onClick={() => openForm(task)}
                        aria-label="Sửa công việc"
                      >
                        Chỉnh sửa
                      </button>
                      <button
                        type="button"
                        className="biz-btn biz-btn-danger admin-btn-sm"
                        onClick={() => setDeleteId(task.id)}
                        aria-label="Xóa công việc"
                      >
                        Xóa
                      </button>
                    </div>
                  </article>
                );
              })
            )}
          </div>
        </div>
      </section>

      {/* Dialog: Create / Edit */}
      {open ? (
        <div
          className="dialog-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget && !isSaving) setOpen(false);
          }}
        >
          <div className="task-dialog-card">
            <div className="task-modal-header">
              <div className="task-modal-header-left">
                <div className="task-modal-header-icon">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M12 20h9" />
                    <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" />
                  </svg>
                </div>
                <div>
                  <h3 className="task-modal-title">{editingId ? 'Chỉnh sửa công việc' : 'Tạo công việc mới'}</h3>
                  <p className="task-modal-subtitle">Phân loại chuẩn ICC &bull; Tự động đưa vào báo cáo tháng</p>
                </div>
              </div>
              <button
                type="button"
                className="task-modal-close"
                disabled={isSaving}
                onClick={() => setOpen(false)}
                title="Đóng hộp thoại"
                aria-label="Đóng"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M18 6 6 18M6 6l12 12" />
                </svg>
              </button>
            </div>

            {formError && (
              <div style={{ padding: '8px 12px', background: '#fee2e2', color: '#b91c1c', borderRadius: 8, fontSize: 13, fontWeight: 600, marginBottom: 12 }}>
                {formError}
              </div>
            )}

            <div className="dialog-grid">
              {/* Tiêu đề công việc */}
              <div className="task-form-section">
                <label className="task-form-label">
                  Tiêu đề công việc <span style={{ color: '#ef4444' }}>*</span>
                </label>
                <input
                  className="input"
                  placeholder="Ví dụ: Chụp hình Lễ khai giảng, Viết bài hội thảo..."
                  value={form.title}
                  disabled={isSaving}
                  onChange={(e) => {
                    setForm((prev) => ({ ...prev, title: e.target.value }));
                    if (formError) setFormError(null);
                  }}
                  autoFocus
                />
              </div>

              {/* Phân loại nhóm việc ICC */}
              <div className="task-form-section">
                <div className="task-form-label">
                  <span>Nhóm công việc</span>
                  {form.category && (
                    <button
                      type="button"
                      style={{ background: 'none', border: 'none', color: '#64748b', fontSize: 12, cursor: 'pointer', textDecoration: 'underline' }}
                      onClick={() => setForm((prev) => ({ ...prev, category: '' }))}
                    >
                      Bỏ chọn
                    </button>
                  )}
                </div>

                {/* Quick-Pick Pill Grid */}
                <div className="task-pill-grid">
                  {ICC_CATEGORIES.map((cat) => {
                    const isSelected = form.category === cat.id;
                    return (
                      <button
                        type="button"
                        key={cat.id}
                        className={`task-pill ${isSelected ? 'active' : ''}`}
                        disabled={isSaving}
                        onClick={() =>
                          setForm((prev) => ({
                            ...prev,
                            category: isSelected ? '' : cat.id,
                          }))
                        }
                        title={cat.label}
                      >
                        {cat.shortLabel}
                      </button>
                    );
                  })}
                </div>

                {/* Dynamic Feedback on Monthly Report Destination */}
                <div className="task-category-feedback">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
                    <circle cx="12" cy="12" r="10" />
                    <path d="M12 16v-4M12 8h.01" />
                  </svg>
                  <span>
                    <b>Mục báo cáo tháng:</b>{' '}
                    {form.category
                      ? getICCSectionTitle(form.category)
                      : 'Chưa phân loại (mặc định đưa vào mục 1. Hoạt động truyền thông)'}
                  </span>
                </div>
              </div>

              {/* Hạn hoàn thành & Địa điểm */}
              <div className="dialog-two-col">
                <div className="task-form-section">
                  <label className="task-form-label">Hạn hoàn thành (Ngày)</label>
                  <input
                    className="input"
                    type="date"
                    value={form.endDate}
                    disabled={isSaving}
                    onChange={(e) => setForm((prev) => ({ ...prev, endDate: e.target.value }))}
                  />
                </div>
                <div className="task-form-section">
                  <label className="task-form-label">Địa điểm diễn ra</label>
                  <input
                    className="input"
                    placeholder="Hội trường E2, NC3, Sân trường nhà A..."
                    value={form.location}
                    disabled={isSaving}
                    onChange={(e) => setForm((prev) => ({ ...prev, location: e.target.value }))}
                  />
                </div>
              </div>

              {/* Người phối hợp */}
              <div className="task-form-section">
                <label className="task-form-label">Người phối hợp / Đơn vị phối hợp</label>
                <input
                  className="input"
                  placeholder="Đồng nghiệp, CTV, Khoa/Viện..."
                  value={form.collaborator}
                  disabled={isSaving}
                  onChange={(e) => setForm((prev) => ({ ...prev, collaborator: e.target.value }))}
                />
              </div>

              {/* Mô tả chi tiết */}
              <div className="task-form-section">
                <label className="task-form-label">Mô tả chi tiết / Ghi chú</label>
                <input
                  className="input"
                  placeholder="Ghi chú chi tiết về sự kiện, nội dung tác nghiệp..."
                  value={form.description}
                  disabled={isSaving}
                  onChange={(e) => setForm((prev) => ({ ...prev, description: e.target.value }))}
                />
              </div>

              {/* Checklist các bước thực hiện */}
              <div className="task-form-section">
                <label className="task-form-label">
                  <span>Các bước thực hiện (Checklist)</span>
                  {subtasks.length > 0 && (
                    <span style={{ fontSize: 12, color: '#64748b', fontWeight: 500 }}>
                      Hoàn thành {subtasks.filter((s) => s.isCompleted).length}/{subtasks.length}
                    </span>
                  )}
                </label>

                <div className="subtask-builder">
                  <input
                    className="input"
                    placeholder="Tên bước... (Enter để thêm)"
                    value={subtaskInput}
                    disabled={isSaving}
                    onChange={(e) => setSubtaskInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddSubtask();
                      }
                    }}
                  />
                  <button
                    type="button"
                    className="btn btn-secondary"
                    disabled={isSaving}
                    onClick={handleAddSubtask}
                  >
                    Thêm bước
                  </button>
                </div>

                {subtasks.length > 0 && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 4 }}>
                    {subtasks.map((item, idx) => (
                      <div key={`${item.title}-${idx}`} className="task-subtask-row">
                        <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', flex: 1, textDecoration: item.isCompleted ? 'line-through' : 'none', opacity: item.isCompleted ? 0.6 : 1, fontSize: 13 }}>
                          <input
                            type="checkbox"
                            checked={item.isCompleted}
                            disabled={isSaving}
                            onChange={(e) => {
                              const checked = e.target.checked;
                              setSubtasks((prev) => prev.map((s, i) => (i === idx ? { ...s, isCompleted: checked } : s)));
                            }}
                          />
                          <span>{item.title}</span>
                        </label>
                        <button
                          type="button"
                          className="task-subtask-del"
                          disabled={isSaving}
                          onClick={() => setSubtasks((prev) => prev.filter((_, i) => i !== idx))}
                          title="Xóa bước này"
                          aria-label="Xóa bước này"
                        >
                          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M18 6 6 18M6 6l12 12" />
                          </svg>
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Định kỳ hằng tháng */}
              <label className="check-row" style={{ marginTop: 2 }}>
                <input
                  type="checkbox"
                  checked={form.isRecurring}
                  disabled={isSaving}
                  onChange={(e) => setForm((prev) => ({ ...prev, isRecurring: e.target.checked }))}
                />
                <span style={{ fontSize: 13, fontWeight: 500 }}>Lặp lại hằng tháng (Công việc thường kỳ)</span>
              </label>

              {/* Actions */}
              <div className="dialog-actions" style={{ marginTop: 12, paddingTop: 12, borderTop: '1px solid #f1f5f9' }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={isSaving}
                  onClick={() => setOpen(false)}
                >
                  Hủy
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={isSaving}
                  onClick={saveTask}
                  style={{ minWidth: 110, justifyContent: 'center' }}
                >
                  {isSaving ? 'Đang lưu...' : editingId ? 'Cập nhật' : 'Tạo việc'}
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {/* Dialog: Delete confirm */}
      {deleteId ? (
        <div
          className="dialog-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget && !isDeleting) setDeleteId(null);
          }}
        >
          <div className="dialog-card dialog-card-small">
            <h3 className="dialog-title">Xóa công việc này?</h3>
            <p style={{ margin: '8px 0 16px', fontSize: 14, color: '#64748b' }}>
              Thao tác này sẽ xóa công việc và toàn bộ các bước con. Không thể hoàn tác.
            </p>
            <div className="dialog-actions">
              <button
                type="button"
                className="btn btn-secondary"
                disabled={isDeleting}
                onClick={() => setDeleteId(null)}
              >
                Hủy
              </button>
              <button
                type="button"
                className="btn btn-primary"
                disabled={isDeleting}
                onClick={removeTask}
              >
                {isDeleting ? 'Đang xóa...' : 'Đồng ý'}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* Toast Notification handled via biz-toast above */}

      {/* ═══ MODAL DÁN & NHẬP LỊCH ICC ONLINE ═══ */}
      {pasteModalOpen && (() => {
        const hasParsed = parsedEvents.length > 0;
        const dupCount = duplicateMatches.filter(Boolean).length;
        const newCount = parsedEvents.length - dupCount;
        const visibleEvents = parsedEvents.filter((ev, idx) => {
          const matchCat = pasteFilterCategory === 'ALL' || (ev.category || 'khac') === pasteFilterCategory;
          const matchQuery = !pasteSearchQuery.trim() || ev.title.toLowerCase().includes(pasteSearchQuery.toLowerCase());
          const matchHideDup = !hideDuplicates || !duplicateMatches[idx];
          return matchCat && matchQuery && matchHideDup;
        });
        const selectedCount = parsedEvents.filter((ev, idx) => isEventChecked(ev, idx)).length;

        return (
          <div className="dialog-backdrop" onClick={(e) => e.target === e.currentTarget && setPasteModalOpen(false)}>
            <div
              className="dialog-card"
              style={{
                maxWidth: hasParsed ? 1040 : 580,
                width: hasParsed ? 'min(95vw, 1040px)' : 'min(92vw, 580px)',
                maxHeight: '92vh',
                overflowY: 'auto',
                transition: 'max-width 0.28s cubic-bezier(0.16, 1, 0.3, 1), width 0.28s cubic-bezier(0.16, 1, 0.3, 1)',
              }}
            >
              <div className="dialog-head" style={{ paddingBottom: 12, borderBottom: '1px solid #e2e8f0' }}>
                <h3 className="dialog-title" style={{ fontSize: 18, fontWeight: 700, color: '#0f172a', margin: 0 }}>
                  Dán &amp; Nhập lịch ICC Online
                </h3>
                <button type="button" className="btn btn-secondary" onClick={() => setPasteModalOpen(false)}>
                  Đóng
                </button>
              </div>

              <div style={{ fontSize: 14, color: '#334155', lineHeight: 1.6, display: 'flex', flexDirection: 'column', gap: 14, paddingTop: 14 }}>
                {/* Khối hướng dẫn và nhập liệu */}
                <div style={{ background: '#f8fafc', padding: 14, borderRadius: 12, border: '1px solid #e2e8f0', display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <div>
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={handleReadClipboard}
                      style={{ width: '100%', justifyContent: 'center', padding: '10px 16px', fontSize: 14, fontWeight: 700 }}
                    >
                      Dán từ Clipboard
                    </button>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, margin: '2px 0' }}>
                    <div style={{ flex: 1, height: 1, background: '#e2e8f0' }} />
                    <span style={{ fontSize: 12, color: '#94a3b8', fontWeight: 600, textTransform: 'uppercase' }}>hoặc</span>
                    <div style={{ flex: 1, height: 1, background: '#e2e8f0' }} />
                  </div>
                  <textarea
                    className="input"
                    rows={hasParsed ? 2 : 3}
                    placeholder="Dán trực tiếp (Ctrl+V) bảng lịch đã sao chép từ ICC vào đây..."
                    value={pasteInputText}
                    onChange={(e) => {
                      const val = e.target.value;
                      setPasteInputText(val);
                      const parsed = parseClipboardSchedule(val);
                      if (parsed.length > 0) setParsedEvents(parsed);
                    }}
                    style={{ width: '100%', fontFamily: 'monospace', fontSize: 12.5, padding: 10, borderRadius: 8 }}
                  />
                </div>

                {/* Danh sách xem trước chi tiết (Review Grid) */}
                {parsedEvents.length > 0 && (
                  <div style={{ padding: 14, background: '#ffffff', borderRadius: 8, border: '1px solid #cbd5e1', display: 'flex', flexDirection: 'column', gap: 10 }}>
                    {/* Smart Deduplication Status Banner */}
                    {(dupCount > 0 || (extImportMeta?.skippedByExtension ?? 0) > 0) && (
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 10,
                          flexWrap: 'wrap',
                          padding: '9px 12px',
                          borderRadius: 6,
                          background: '#eff6ff',
                          border: '1px solid #bfdbfe',
                          fontSize: 12.5,
                          color: '#1e3a8a',
                        }}
                      >
                        <div>
                          <strong>Đối soát trùng lặp tự động:</strong>{' '}
                          {extImportMeta?.skippedByExtension ? (
                            <span>Tiện ích đã lọc trước {extImportMeta.skippedByExtension} việc đã gửi; </span>
                          ) : null}
                          {dupCount > 0 ? (
                            <span>
                              hệ thống phát hiện <strong>{dupCount}</strong> việc đã có trên phần mềm (chỉ giữ <strong>{newCount}</strong> việc mới).
                            </span>
                          ) : (
                            <span>tất cả {newCount} sự kiện nhận được đều là việc mới.</span>
                          )}
                        </div>
                        {dupCount > 0 && (
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12, fontWeight: 600, cursor: 'pointer' }}>
                              <input
                                type="checkbox"
                                checked={autoSkipDuplicates}
                                onChange={(e) => {
                                  const next = e.target.checked;
                                  setAutoSkipDuplicates(next);
                                  setParsedEvents((prev) => prev.map((ev) => ({ ...ev, manualChecked: undefined })));
                                }}
                                style={{ accentColor: '#21409a' }}
                              />
                              Bỏ qua mục trùng
                            </label>
                            <button
                              type="button"
                              className="biz-btn admin-btn-sm"
                              onClick={() => setHideDuplicates((prev) => !prev)}
                            >
                              {hideDuplicates ? 'Hiện cả mục trùng' : `Ẩn ${dupCount} mục trùng`}
                            </button>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Toolbar điều khiển danh sách */}
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <span style={{ fontWeight: 800, fontSize: 14, color: '#0f172a' }}>
                          Đã nhận diện {parsedEvents.length} công việc
                        </span>
                        <span className="biz-badge is-gray">
                          Hiển thị {visibleEvents.length}
                        </span>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        {/* Ô tìm kiếm nhanh */}
                        <input
                          type="text"
                          className="biz-input"
                          placeholder="Tìm nhanh theo tên công việc..."
                          value={pasteSearchQuery}
                          onChange={(e) => setPasteSearchQuery(e.target.value)}
                          style={{ padding: '4px 10px', fontSize: 12.5, height: 32, width: 210 }}
                        />

                        {/* Nút chọn/bỏ chọn */}
                        <button
                          type="button"
                          className="biz-btn admin-btn-sm"
                          onClick={() => {
                            const allSelected = parsedEvents.every((ev, idx) => isEventChecked(ev, idx));
                            setParsedEvents(parsedEvents.map((e) => ({ ...e, manualChecked: !allSelected, checked: !allSelected })));
                          }}
                        >
                          {parsedEvents.every((ev, idx) => isEventChecked(ev, idx)) ? 'Bỏ chọn tất cả' : 'Chọn tất cả'}
                        </button>

                        {/* Đổi nhóm hàng loạt cho các dòng đang chọn */}
                        <select
                          className="biz-select"
                          defaultValue=""
                          onChange={(e) => {
                            const newCat = e.target.value;
                            if (!newCat) return;
                            const updated = parsedEvents.map((ev, idx) =>
                              isEventChecked(ev, idx) ? { ...ev, category: newCat } : ev
                            );
                            setParsedEvents(updated);
                            showToast(`Đã chuyển các mục đã chọn sang nhóm mới!`);
                            e.target.value = '';
                          }}
                          style={{ padding: '4px 8px', fontSize: 12, height: 32, color: '#475569' }}
                          title="Đổi nhóm hàng loạt cho các việc đang được tick chọn"
                        >
                          <option value="" disabled>
                            Đổi nhóm các mục chọn...
                          </option>
                          {ICC_CATEGORIES.map((c) => (
                            <option key={c.id} value={c.id}>
                              Sang: {c.shortLabel}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    {/* Dải Badges tương tác: Nhấp để lọc nhanh theo từng nhóm việc */}
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center', borderTop: '1px solid #f1f5f9', paddingTop: 8 }}>
                      <button
                        type="button"
                        onClick={() => setPasteFilterCategory('ALL')}
                        style={{
                          padding: '4px 10px',
                          borderRadius: 6,
                          border: pasteFilterCategory === 'ALL' ? '1px solid #21409a' : '1px solid #cbd5e1',
                          background: pasteFilterCategory === 'ALL' ? '#21409a' : '#f8fafc',
                          color: pasteFilterCategory === 'ALL' ? '#ffffff' : '#334155',
                          fontWeight: 700,
                          fontSize: 12,
                          cursor: 'pointer',
                        }}
                      >
                        Tất cả ({parsedEvents.length})
                      </button>

                      {ICC_CATEGORIES.map((cat) => {
                        const count = parsedEvents.filter((e) => (e.category || 'khac') === cat.id).length;
                        if (count === 0) return null;
                        const isAct = pasteFilterCategory === cat.id;
                        const badge = CATEGORY_BADGE_STYLES[cat.id] || { bg: '#f1f5f9', text: '#475569', border: '#cbd5e1' };
                        return (
                          <button
                            type="button"
                            key={cat.id}
                            onClick={() => setPasteFilterCategory(isAct ? 'ALL' : cat.id)}
                            style={{
                              padding: '4px 10px',
                              borderRadius: 6,
                              border: isAct ? `2px solid ${badge.text}` : `1px solid ${badge.border}`,
                              background: isAct ? badge.text : badge.bg,
                              color: isAct ? '#ffffff' : badge.text,
                              fontWeight: 700,
                              fontSize: 12,
                              cursor: 'pointer',
                            }}
                            title={`Nhấp để lọc danh sách chỉ hiển thị nhóm ${cat.shortLabel}`}
                          >
                            {cat.shortLabel} ({count})
                          </button>
                        );
                      })}
                    </div>

                    {/* Bảng danh sách công việc rộng rãi */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 380, overflowY: 'auto', paddingRight: 4 }}>
                      {visibleEvents.length === 0 ? (
                        <div style={{ padding: 24, textAlign: 'center', color: '#94a3b8', fontStyle: 'italic' }}>
                          Không tìm thấy công việc nào khớp với bộ lọc hiện tại.
                        </div>
                      ) : (
                        visibleEvents.map((ev) => {
                          const realIdx = parsedEvents.indexOf(ev);
                          const dupTask = realIdx >= 0 ? duplicateMatches[realIdx] : null;
                          const rowChecked = realIdx >= 0 ? isEventChecked(ev, realIdx) : false;
                          const curCat = ev.category || 'khac';
                          const badgeStyle = CATEGORY_BADGE_STYLES[curCat] || { bg: '#f8fafc', text: '#475569', border: '#cbd5e1' };

                          return (
                            <div
                              key={realIdx}
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: 12,
                                padding: '9px 12px',
                                background: rowChecked ? '#ffffff' : '#f8fafc',
                                borderRadius: 6,
                                border: dupTask ? '1px dashed #cbd5e1' : rowChecked ? '1px solid #cbd5e1' : '1px dashed #cbd5e1',
                                fontSize: 13,
                                opacity: rowChecked ? 1 : 0.68,
                              }}
                            >
                              <input
                                type="checkbox"
                                checked={rowChecked}
                                onChange={(e) => {
                                  const updated = [...parsedEvents];
                                  if (realIdx >= 0) {
                                    updated[realIdx] = {
                                      ...updated[realIdx],
                                      checked: e.target.checked,
                                      manualChecked: e.target.checked,
                                    };
                                    setParsedEvents(updated);
                                  }
                                }}
                                style={{ width: 17, height: 17, accentColor: '#21409a', cursor: 'pointer', flexShrink: 0 }}
                              />

                              {/* Ngày & Thứ */}
                              <div style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 102, flexShrink: 0 }}>
                                <span style={{ fontWeight: 700, color: '#21409a', fontSize: 12.5, whiteSpace: 'nowrap' }}>
                                  {ev.date}
                                </span>
                                {ev.day && (
                                  <span style={{ fontSize: 11, color: '#64748b', fontWeight: 600 }}>
                                    {ev.day}
                                  </span>
                                )}
                              </div>

                              {/* Giờ */}
                              <span style={{ padding: '2px 7px', borderRadius: 4, background: '#f1f5f9', fontWeight: 600, fontSize: 11.5, color: '#334155', whiteSpace: 'nowrap', flexShrink: 0 }}>
                                {ev.time}
                              </span>

                              {/* Tên công việc đầy đủ */}
                              <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 3 }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                                  <span style={{ color: '#0f172a', fontWeight: 600, lineHeight: 1.4, wordBreak: 'break-word' }}>
                                    {ev.title}
                                  </span>
                                  {dupTask ? (
                                    <span className="biz-badge is-gray" title="Đã tồn tại trong danh sách công việc cá nhân">
                                      Đã có trên phần mềm
                                    </span>
                                  ) : (
                                    <span className="biz-badge is-info">Việc mới</span>
                                  )}
                                </div>
                                {ev.loc && (
                                  <span style={{ fontSize: 11.5, color: '#64748b' }}>
                                    Địa điểm: <b>{ev.loc}</b>
                                  </span>
                                )}
                              </div>

                              {/* Dropdown chọn nhóm việc */}
                              <select
                                className="biz-select"
                                value={curCat}
                                onChange={(e) => {
                                  const updated = [...parsedEvents];
                                  if (realIdx >= 0) {
                                    updated[realIdx].category = e.target.value;
                                    setParsedEvents(updated);
                                  }
                                }}
                                style={{
                                  padding: '4px 8px',
                                  fontSize: 12,
                                  height: 30,
                                  width: 155,
                                  fontWeight: 700,
                                  borderRadius: 6,
                                  background: badgeStyle.bg,
                                  color: badgeStyle.text,
                                  border: `1px solid ${badgeStyle.border}`,
                                  cursor: 'pointer',
                                  flexShrink: 0,
                                }}
                                title="Nhấp để đổi nhóm phân loại ICC"
                              >
                                {ICC_CATEGORIES.map((c) => (
                                  <option key={c.id} value={c.id}>
                                    {c.shortLabel}
                                  </option>
                                ))}
                              </select>
                            </div>
                          );
                        })
                      )}
                    </div>

                    {/* Lựa chọn trạng thái nạp */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6, paddingTop: 10, borderTop: '1px dashed #cbd5e1' }}>
                      <span style={{ fontWeight: 700, fontSize: 13, color: '#1e293b' }}>
                        Trạng thái khi nhập vào hệ thống:
                      </span>
                      <div style={{ display: 'flex', gap: 20 }}>
                        <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13, cursor: 'pointer', fontWeight: importStatus === 'completed' ? 700 : 400, color: '#1e3a8a' }}>
                          <input
                            type="radio"
                            name="importStatus"
                            value="completed"
                            checked={importStatus === 'completed'}
                            onChange={() => setImportStatus('completed')}
                          />
                          Đánh dấu Hoàn thành ngay (Để làm Báo cáo tháng &amp; Nhật ký)
                        </label>
                        <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13, cursor: 'pointer', fontWeight: importStatus === 'doing' ? 700 : 400, color: '#0f172a' }}>
                          <input
                            type="radio"
                            name="importStatus"
                            value="doing"
                            checked={importStatus === 'doing'}
                            onChange={() => setImportStatus('doing')}
                          />
                          Đang làm (Để theo dõi tiến độ)
                        </label>
                      </div>
                    </div>
                  </div>
                )}

                {/* Chân trang Modal */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid #e2e8f0', paddingTop: 12 }}>
                  <span style={{ fontSize: 13, color: '#64748b', fontWeight: 600 }}>
                    {parsedEvents.length > 0
                      ? `Đang chọn: ${selectedCount} / ${parsedEvents.length} công việc`
                      : ''}
                  </span>

                  <div style={{ display: 'flex', gap: 8, marginLeft: 'auto' }}>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={() => setPasteModalOpen(false)}
                      style={{ padding: '8px 16px' }}
                    >
                      Hủy
                    </button>
                    <button
                      type="button"
                      className="btn btn-primary"
                      disabled={isSaving || selectedCount === 0}
                      onClick={handleConfirmImport}
                      style={{ minWidth: 180, justifyContent: 'center', padding: '8px 18px', fontWeight: 700 }}
                    >
                      {isSaving
                        ? 'Đang nhập...'
                        : `Xác nhận nhập (${selectedCount} việc)`}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Mobile FAB */}
      <button
        type="button"
        className="admin-fab"
        aria-label="Thêm mới"
        onClick={() => openForm()}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 5v14M5 12h14" />
        </svg>
      </button>
    </div>
  );
}