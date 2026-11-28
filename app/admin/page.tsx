'use client';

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
import { ICC_CATEGORIES, getICCCategoryShortLabel } from '@/lib/icc';

type Task = {
  id: string;
  title: string;
  category?: string;
  priority?: string;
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
  completionRate: number;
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
  completionRate: 0,
};

const priorityOrder: Record<string, number> = {
  'Khẩn cấp': 2,
  'Quan trọng': 1,
  Thường: 0,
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
  if (task.status === 'completed') return 'completed';
  const dateValue = task.endDate ? task.endDate.slice(0, 10) : '';
  if (dateValue && dateValue < todayKey) return 'overdue';
  return 'doing';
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
    if (effectiveStatus === 'completed') stats.completed += 1;
    if (effectiveStatus === 'overdue') stats.overdue += 1;
    if (dateValue.slice(0, 10) === todayKey && effectiveStatus !== 'completed') stats.today += 1;

    if (effectiveStatus === 'completed' && dateObj && dateObj >= weekStart && dateObj <= weekEnd) {
      stats.doneWeek += 1;
    }
  }

  stats.completionRate = stats.total > 0 ? Math.round((stats.completed / stats.total) * 100) : 0;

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
  const [filterMonth, setFilterMonth] = useState('');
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
    const today = new Date();
    setFilterMonth(`${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`);

    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const action = params.get('action');
      const id = params.get('id');
      const date = params.get('date');
      if (action || id || date) {
        setRouteState({
          action: action || undefined,
          id: id || undefined,
          date: date || undefined,
        });
      }
    }

    let offTasks: (() => void) | undefined;
    let cancelled = false;
    const offAuth = onAuthStateChanged(auth, (user) => {
      offTasks?.();

      if (!user) {
        window.location.href = '/login/';
        return;
      }

      const tasksCol = collection(db, 'users', user.uid, 'tasks');
      const q = query(tasksCol);
      offTasks = onSnapshot(q, async (snapshot) => {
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
      });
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
    }

    if (routeState.action === 'edit' && tasks.length > 0) {
      const task = tasks.find((item) => item.id === routeState.id);
      if (task) {
        openForm(task);
        setRouteState({});
        if (typeof window !== 'undefined') {
          window.history.replaceState(null, '', window.location.pathname);
        }
      }
    }
  }, [routeState, tasks]);

  const stats = useMemo(() => computeStats(tasks, toLocalDateKey()), [tasks]);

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
  }, [tasks, filterMonth, activeFilter, deferredSearchTerm, sortBy]);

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
        ...(editingId ? {} : { status: 'upcoming', createdAt: new Date().toISOString() }),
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
    const isCompleted = task.status === 'completed';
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
    <section className="admin-page">
      {/* Tab bar */}
      <div className="work-tabs" aria-label="Trạng thái công việc">
        {[
          { key: 'doing', label: 'Đang làm', count: counts.doing },
          { key: 'overdue', label: 'Quá hạn', count: counts.overdue },
          { key: 'completed', label: 'Hoàn thành', count: counts.completed },
        ].map((item) => (
          <button
            key={item.key}
            type="button"
            aria-pressed={activeFilter === item.key}
            className={`work-tab ${activeFilter === item.key ? 'active' : ''}`}
            onClick={() => setActiveFilter(item.key as typeof activeFilter)}
          >
            <span className="work-tab-label">{item.label}</span>
            <span className="work-tab-count">{item.count}</span>
          </button>
        ))}
      </div>

      {/* Filter bar */}
      <div className="work-toolbar">
        <div className="work-search" aria-label="Tìm kiếm công việc">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M11 19a8 8 0 1 1 0-16 8 8 0 0 1 0 16Z" />
            <path d="M21 21l-4.2-4.2" />
          </svg>
          <input
            type="search"
            placeholder="Tìm kiếm công việc..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            aria-label="Tìm kiếm công việc"
          />
        </div>

        <div className="work-toolbar-filters">
          <div style={{ display: 'flex', alignItems: 'center', gap: 4, flex: 1, minWidth: 0 }}>
            <input
              className="work-control"
              type="month"
              value={filterMonth}
              onChange={(e) => setFilterMonth(e.target.value)}
              aria-label="Lọc theo tháng"
              title="Lọc theo tháng (xóa để xem tất cả)"
              style={{ width: '100%' }}
            />
            {filterMonth && (
              <button
                type="button"
                className="work-control"
                style={{ padding: '0 10px', minWidth: 'auto', cursor: 'pointer', fontWeight: 'bold' }}
                onClick={() => setFilterMonth('')}
                title="Xem tất cả các tháng"
                aria-label="Xem tất cả các tháng"
              >
                ✕
              </button>
            )}
          </div>

          <select
            className="work-control"
            value={filterCategory}
            onChange={(e) => setFilterCategory(e.target.value)}
            aria-label="Lọc theo nhóm ICC"
            title="Lọc theo nhóm công việc chuẩn ICC"
            style={{ flex: 1, minWidth: 0 }}
          >
            <option value="">Tất cả nhóm việc ICC</option>
            {ICC_CATEGORIES.map((c) => (
              <option key={c.id} value={c.id}>
                {c.shortLabel}
              </option>
            ))}
          </select>

          <select
            className="work-control"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            aria-label="Sắp xếp công việc"
            style={{ flex: 1, minWidth: 0 }}
          >
            <option value="priority_desc">Ưu tiên cao nhất</option>
            <option value="date_asc">Hạn chót gần nhất</option>
            <option value="name_asc">Tên A-Z</option>
          </select>
        </div>

        <button
          type="button"
          className="work-create-button"
          onClick={() => openForm()}
          aria-label="Thêm mới"
          title="Thêm mới"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M12 5v14M5 12h14" />
          </svg>
        </button>
      </div>

      {/* Task list */}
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
            <div style={{ display: 'flex', gap: 10, justifyContent: 'center', marginTop: 12 }}>
              {(searchTerm || filterMonth || filterCategory) && (
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => {
                    setSearchTerm('');
                    setFilterMonth('');
                    setFilterCategory('');
                  }}
                >
                  Xóa bộ lọc
                </button>
              )}
              <button type="button" className="work-empty-action" onClick={() => openForm()}>
                Tạo công việc
              </button>
            </div>
          </div>
        ) : (
          filteredTasks.map((task, index) => {
            const totalSubtasks = task.subtasks?.length || 0;
            const doneSubtasks = task.subtasks?.filter((s) => s.isCompleted).length || 0;

            return (
              <article key={task.id || `task-${index}`} className={`work-card ${cardStatusClass(task)}`}>
                <div className="work-card-top">
                  <div className="work-card-title-wrap">
                    <span className="work-card-kicker">{task.priority || 'Thường'}</span>
                    <h3 className="work-card-title">{task.title}</h3>
                  </div>
                </div>

                <p className="work-card-desc">{task.description || 'Chưa có mô tả'}</p>

                <div className="work-card-meta">
                  {task.category ? (
                    <span
                      className="work-chip"
                      style={{
                        fontWeight: 700,
                        color: '#0369a1',
                        backgroundColor: '#f0f9ff',
                        borderColor: '#bae6fd',
                      }}
                      title="Nhóm công việc theo chuẩn Báo cáo ICC"
                    >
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
                </div>

                <div className="work-card-actions">
                  <button type="button" className="work-action work-action-primary" onClick={() => toggleTask(task)}>
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                      {task.status === 'completed' ? (
                        <>
                          <path d="M20 12a8 8 0 1 1-2.34-5.66" />
                          <path d="M20 6v6h-6" />
                        </>
                      ) : (
                        <path d="M20 6 9 17l-5-5" />
                      )}
                    </svg>
                    <span>{task.status === 'completed' ? 'Bỏ hoàn thành' : 'Hoàn thành'}</span>
                  </button>
                  <button
                    type="button"
                    className="work-action"
                    onClick={() => openForm(task)}
                    aria-label="Sửa công việc"
                    title="Sửa"
                  >
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                      <path d="M4 20h4l10.5-10.5a2 2 0 0 0-4-4L4 16v4Z" />
                      <path d="M13.5 6.5 17.5 10.5" />
                    </svg>
                  </button>
                  <button
                    type="button"
                    className="work-action work-action-danger"
                    onClick={() => setDeleteId(task.id)}
                    aria-label="Xóa công việc"
                    title="Xóa"
                  >
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                      <path d="M4 7h16" />
                      <path d="M9 7V5.5A1.5 1.5 0 0 1 10.5 4h3A1.5 1.5 0 0 1 15 5.5V7" />
                      <path d="M7 7l1 13h8l1-13" />
                      <path d="M10 11v5M14 11v5" />
                    </svg>
                  </button>
                </div>
              </article>
            );
          })
        )}
      </div>

      {/* Dialog: Create / Edit */}
      {open ? (
        <div
          className="dialog-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget && !isSaving) setOpen(false);
          }}
        >
          <div className="dialog-card">
            <div className="dialog-head">
              <h3 className="dialog-title">{editingId ? 'Sửa công việc' : 'Tạo công việc'}</h3>
              <button
                type="button"
                className="btn btn-secondary"
                disabled={isSaving}
                onClick={() => setOpen(false)}
              >
                Đóng
              </button>
            </div>

            {formError && (
              <div style={{ padding: '8px 12px', background: '#fee2e2', color: '#b91c1c', borderRadius: 8, fontSize: 13, fontWeight: 600 }}>
                {formError}
              </div>
            )}

            <div className="dialog-grid">
              <input
                className="input"
                placeholder="Tiêu đề (bắt buộc)"
                value={form.title}
                disabled={isSaving}
                onChange={(e) => {
                  setForm((prev) => ({ ...prev, title: e.target.value }));
                  if (formError) setFormError(null);
                }}
              />

              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <label style={{ fontSize: 13, fontWeight: 600, color: '#334155' }}>
                  Nhóm công việc theo khuôn chuẩn ICC (Báo cáo tháng):
                </label>
                <select
                  className="input"
                  value={form.category}
                  disabled={isSaving}
                  onChange={(e) => setForm((prev) => ({ ...prev, category: e.target.value }))}
                  style={{
                    width: '100%',
                    fontWeight: form.category ? 600 : 400,
                    color: form.category ? '#0369a1' : '#64748b',
                    borderColor: form.category ? '#7dd3fc' : undefined,
                    backgroundColor: form.category ? '#f0f9ff' : undefined,
                  }}
                >
                  <option value="">-- Chọn nhóm khuôn chuẩn ICC (Tự động đưa vào báo cáo) --</option>
                  <optgroup label="1. Hoạt động truyền thông">
                    <option value="chup_hinh">📸 1. Chụp hình sự kiện &amp; đoàn công tác</option>
                    <option value="tin_bai">✍️ 1. Bài viết tin tức đăng website trường</option>
                  </optgroup>
                  <optgroup label="2. Hoạt động hỗ trợ tuyển sinh">
                    <option value="tuyen_sinh">🎯 2. Hoạt động hỗ trợ tuyển sinh</option>
                  </optgroup>
                  <optgroup label="3. Tổ chức sự kiện tại trường">
                    <option value="tot_nghiep">🎓 3. Chụp hình Lễ tốt nghiệp &amp; Sự kiện trường</option>
                  </optgroup>
                  <optgroup label="4. Phối hợp với các đơn vị">
                    <option value="phoi_hop">🤝 4. Hoạt động phối hợp với các đơn vị trong trường</option>
                  </optgroup>
                  <optgroup label="5. Đảng viên &amp; Việc khác">
                    <option value="dang_vien">🚩 5. Công tác Đảng viên &amp; Chi bộ</option>
                    <option value="thiet_bi">🛠️ 5. Quản trị thiết bị, Studio &amp; Kỹ thuật</option>
                    <option value="sang_kien">💡 5. Sáng kiến, giải pháp phát triển</option>
                  </optgroup>
                  <optgroup label="Kế hoạch &amp; Khác">
                    <option value="ke_hoach">📅 Kế hoạch công tác tháng tới</option>
                    <option value="khac">📌 Công việc thường xuyên / Việc khác</option>
                  </optgroup>
                </select>
              </div>

              <div className="dialog-two-col">
                <select
                  className="input"
                  value={form.priority}
                  disabled={isSaving}
                  onChange={(e) => setForm((prev) => ({ ...prev, priority: e.target.value }))}
                >
                  <option>Thường</option>
                  <option>Quan trọng</option>
                  <option>Khẩn cấp</option>
                </select>
                <input
                  className="input"
                  type="date"
                  value={form.endDate}
                  disabled={isSaving}
                  onChange={(e) => setForm((prev) => ({ ...prev, endDate: e.target.value }))}
                />
              </div>
              <input
                className="input"
                placeholder="Mô tả"
                value={form.description}
                disabled={isSaving}
                onChange={(e) => setForm((prev) => ({ ...prev, description: e.target.value }))}
              />
              <div className="dialog-two-col">
                <input
                  className="input"
                  placeholder="Địa điểm"
                  value={form.location}
                  disabled={isSaving}
                  onChange={(e) => setForm((prev) => ({ ...prev, location: e.target.value }))}
                />
                <input
                  className="input"
                  placeholder="Người phối hợp"
                  value={form.collaborator}
                  disabled={isSaving}
                  onChange={(e) => setForm((prev) => ({ ...prev, collaborator: e.target.value }))}
                />
              </div>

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
                  Thêm
                </button>
              </div>

              {subtasks.map((item, idx) => (
                <div key={`${item.title}-${idx}`} className="subtask-row">
                  <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', flex: 1, textDecoration: item.isCompleted ? 'line-through' : 'none', opacity: item.isCompleted ? 0.6 : 1 }}>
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
                    className="btn btn-secondary"
                    style={{ minHeight: 30, padding: '0 8px', fontSize: 12 }}
                    disabled={isSaving}
                    onClick={() => setSubtasks((prev) => prev.filter((_, i) => i !== idx))}
                    title="Xóa bước này"
                  >
                    ✕
                  </button>
                </div>
              ))}

              <label className="check-row">
                <input
                  type="checkbox"
                  checked={form.isRecurring}
                  disabled={isSaving}
                  onChange={(e) => setForm((prev) => ({ ...prev, isRecurring: e.target.checked }))}
                />
                <span>Lặp lại hằng tháng</span>
              </label>

              <div className="dialog-actions">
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
                >
                  {isSaving ? 'Đang lưu...' : 'Lưu'}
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
    </section>
  );
}