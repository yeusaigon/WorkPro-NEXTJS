'use client';

import './templates.css';
import { onAuthStateChanged } from 'firebase/auth';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { useEffect, useMemo, useState } from 'react';
import { getFirebaseAuth, getFirebaseDb } from '@/lib/firebase';

type Task = {
  id: string;
  title: string;
  description?: string;
  priority?: string;
  collaborator?: string;
  deletedAt?: { toDate?: () => Date } | string | null;
  isRecurring?: boolean;
  createdAt?: string;
  updatedAt?: string;
};

type TabKey = 'active' | 'trash' | 'guide';

const INITIAL_FORM = {
  title: '',
  priority: 'Thường',
  collaborator: '',
  description: '',
};

export default function TemplatesPage() {
  const [templates, setTemplates] = useState<Task[]>([]);
  const [trashed, setTrashed] = useState<Task[]>([]);
  const [activeTab, setActiveTab] = useState<TabKey>('active');
  const [reportMonth, setReportMonth] = useState('');
  const [toast, setToast] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Search, Filter & Sort
  const [searchTerm, setSearchTerm] = useState('');
  const [filterPriority, setFilterPriority] = useState('all');
  const [sortBy, setSortBy] = useState<'newest' | 'oldest' | 'title-asc' | 'title-desc'>('newest');

  // Multi-selection
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  // Modals
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState(INITIAL_FORM);

  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [editForm, setEditForm] = useState(INITIAL_FORM);

  const [activeTask, setActiveTask] = useState<Task | null>(null);
  const [reportDescription, setReportDescription] = useState('');

  const [batchReportModalOpen, setBatchReportModalOpen] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<{ id: string; permanent: boolean } | null>(null);
  const [confirmModal, setConfirmModal] = useState<{
    action: 'empty-trash' | 'restore-all';
    title: string;
    message: string;
  } | null>(null);

  const auth = useMemo(() => getFirebaseAuth(), []);
  const db = useMemo(() => getFirebaseDb(), []);

  useEffect(() => {
    const current = new Date();
    setReportMonth(`${current.getFullYear()}-${String(current.getMonth() + 1).padStart(2, '0')}`);

    let offTasks: (() => void) | undefined;
    const offAuth = onAuthStateChanged(auth, (user) => {
      offTasks?.();

      if (!user) {
        window.location.href = '/login/';
        return;
      }

      const tasksCol = collection(db, 'users', user.uid, 'tasks');
      const q = query(tasksCol, where('isRecurring', '==', true));
      offTasks = onSnapshot(q, (snapshot) => {
        const activeMap = new Map<string, Task>();
        const trashMap = new Map<string, Task>();

        snapshot.forEach((item) => {
          const data = { ...(item.data() as Task), id: item.id };
          if (data.deletedAt) trashMap.set(item.id, data);
          else activeMap.set(item.id, data);
        });

        setTemplates(Array.from(activeMap.values()));
        setTrashed(Array.from(trashMap.values()));
      });
    });

    return () => {
      offTasks?.();
      offAuth();
    };
  }, [auth, db]);

  const showToast = (message: string) => {
    setToast(message);
    window.setTimeout(() => setToast(''), 2500);
  };

  // Filter & Sort memo
  const filteredTemplates = useMemo(() => {
    return templates
      .filter((task) => {
        if (filterPriority !== 'all' && (task.priority || 'Thường') !== filterPriority) {
          return false;
        }
        if (searchTerm.trim()) {
          const term = searchTerm.toLowerCase();
          const matchTitle = task.title?.toLowerCase().includes(term);
          const matchDesc = task.description?.toLowerCase().includes(term);
          const matchCollab = task.collaborator?.toLowerCase().includes(term);
          return matchTitle || matchDesc || matchCollab;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'title-asc') {
          return (a.title || '').localeCompare(b.title || '', 'vi');
        }
        if (sortBy === 'title-desc') {
          return (b.title || '').localeCompare(a.title || '', 'vi');
        }
        const timeA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
        const timeB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
        if (sortBy === 'oldest') {
          return timeA - timeB;
        }
        return timeB - timeA;
      });
  }, [templates, filterPriority, searchTerm, sortBy]);

  // Selection handlers
  const handleSelectAll = () => {
    if (selectedIds.length === filteredTemplates.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(filteredTemplates.map((t) => t.id));
    }
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  // Create Template
  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const user = auth.currentUser;
    if (!user || !createForm.title.trim()) return;

    try {
      setIsSubmitting(true);
      await addDoc(collection(db, 'users', user.uid, 'tasks'), {
        title: createForm.title.trim(),
        priority: createForm.priority,
        collaborator: createForm.collaborator.trim(),
        description: createForm.description.trim(),
        isRecurring: true,
        status: 'pending',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });

      setIsCreateOpen(false);
      setCreateForm(INITIAL_FORM);
      showToast('Đã tạo công việc định kỳ mới.');
    } catch (err) {
      console.error(err);
      showToast('Có lỗi xảy ra khi tạo mới.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Open Edit Modal
  const openEdit = (task: Task) => {
    setEditingTask(task);
    setEditForm({
      title: task.title || '',
      priority: task.priority || 'Thường',
      collaborator: task.collaborator || '',
      description: task.description || '',
    });
  };

  // Save Edit
  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    const user = auth.currentUser;
    if (!user || !editingTask || !editForm.title.trim()) return;

    try {
      setIsSubmitting(true);
      await updateDoc(doc(db, 'users', user.uid, 'tasks', editingTask.id), {
        title: editForm.title.trim(),
        priority: editForm.priority,
        collaborator: editForm.collaborator.trim(),
        description: editForm.description.trim(),
        updatedAt: new Date().toISOString(),
      });

      setEditingTask(null);
      showToast('Đã cập nhật công việc định kỳ.');
    } catch (err) {
      console.error(err);
      showToast('Có lỗi xảy ra khi cập nhật.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Duplicate template
  const handleDuplicate = async (task: Task) => {
    const user = auth.currentUser;
    if (!user) return;

    try {
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      const { id, deletedAt, ...rest } = task;
      await addDoc(collection(db, 'users', user.uid, 'tasks'), {
        ...rest,
        title: `${task.title} (Bản sao)`,
        isRecurring: true,
        status: 'pending',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });
      showToast(`Đã nhân bản "${task.title}".`);
    } catch (err) {
      console.error(err);
      showToast('Không thể nhân bản.');
    }
  };

  // Open single add to report
  const openSingleAddReport = (task: Task) => {
    setActiveTask(task);
    setReportDescription(task.description || '');
  };

  // Add single instance to report
  const addReportInstance = async () => {
    const user = auth.currentUser;
    if (!user || !activeTask || !reportMonth) return;

    try {
      setIsSubmitting(true);
      const [year, month] = reportMonth.split('-').map(Number);
      const startDate = new Date(year, month - 1, 1).toISOString().split('T')[0];
      const endDate = new Date(year, month, 0).toISOString().split('T')[0];

      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      const { id, deletedAt, ...rest } = activeTask;
      await addDoc(collection(db, 'users', user.uid, 'tasks'), {
        ...rest,
        description: reportDescription,
        isRecurring: false,
        status: 'completed',
        startDate,
        endDate,
        createdAt: new Date().toISOString(),
        masterTaskId: activeTask.id,
        instanceDate: reportMonth,
      });

      setActiveTask(null);
      showToast(`Đã thêm vào báo cáo tháng ${month}/${year}.`);
    } catch (err) {
      console.error(err);
      showToast('Có lỗi xảy ra khi thêm vào báo cáo.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Batch add to report
  const handleBatchAddToReport = async () => {
    const user = auth.currentUser;
    if (!user || selectedIds.length === 0 || !reportMonth) return;

    try {
      setIsSubmitting(true);
      const [year, month] = reportMonth.split('-').map(Number);
      const startDate = new Date(year, month - 1, 1).toISOString().split('T')[0];
      const endDate = new Date(year, month, 0).toISOString().split('T')[0];

      const selectedTasks = templates.filter((t) => selectedIds.includes(t.id));
      const batch = writeBatch(db);

      selectedTasks.forEach((task) => {
        // eslint-disable-next-line @typescript-eslint/no-unused-vars
        const { id, deletedAt, ...rest } = task;
        const newDocRef = doc(collection(db, 'users', user.uid, 'tasks'));
        batch.set(newDocRef, {
          ...rest,
          isRecurring: false,
          status: 'completed',
          startDate,
          endDate,
          createdAt: new Date().toISOString(),
          masterTaskId: task.id,
          instanceDate: reportMonth,
        });
      });

      await batch.commit();
      setSelectedIds([]);
      setBatchReportModalOpen(false);
      showToast(`Đã thêm ${selectedTasks.length} công việc vào báo cáo tháng ${month}/${year}.`);
    } catch (err) {
      console.error(err);
      showToast('Có lỗi khi thêm hàng loạt vào báo cáo.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Delete & Trash
  const handleDelete = async () => {
    const user = auth.currentUser;
    if (!user || !deleteTarget) return;

    try {
      setIsSubmitting(true);
      const ref = doc(db, 'users', user.uid, 'tasks', deleteTarget.id);
      if (deleteTarget.permanent) {
        await deleteDoc(ref);
        showToast('Đã xóa vĩnh viễn.');
      } else {
        await updateDoc(ref, { deletedAt: new Date() });
        setSelectedIds((prev) => prev.filter((id) => id !== deleteTarget.id));
        showToast('Đã chuyển vào thùng rác.');
      }
      setDeleteTarget(null);
    } catch (err) {
      console.error(err);
      showToast('Có lỗi khi xóa.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const restoreTemplate = async (id: string) => {
    const user = auth.currentUser;
    if (!user) return;

    await updateDoc(doc(db, 'users', user.uid, 'tasks', id), { deletedAt: null });
    showToast('Đã khôi phục công việc.');
  };

  // Trash Batch Actions
  const handleEmptyTrash = async () => {
    const user = auth.currentUser;
    if (!user || trashed.length === 0) return;

    try {
      setIsSubmitting(true);
      const batch = writeBatch(db);
      trashed.forEach((item) => {
        batch.delete(doc(db, 'users', user.uid, 'tasks', item.id));
      });
      await batch.commit();
      setConfirmModal(null);
      showToast('Đã dọn sạch thùng rác.');
    } catch (err) {
      console.error(err);
      showToast('Có lỗi khi dọn sạch thùng rác.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRestoreAll = async () => {
    const user = auth.currentUser;
    if (!user || trashed.length === 0) return;

    try {
      setIsSubmitting(true);
      const batch = writeBatch(db);
      trashed.forEach((item) => {
        batch.update(doc(db, 'users', user.uid, 'tasks', item.id), { deletedAt: null });
      });
      await batch.commit();
      setConfirmModal(null);
      showToast('Đã khôi phục tất cả công việc.');
    } catch (err) {
      console.error(err);
      showToast('Có lỗi khi khôi phục.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const tabCounts: Record<TabKey, number> = {
    active: templates.length,
    trash: trashed.length,
    guide: 0,
  };

  const tabs: { key: TabKey; label: string }[] = [
    { key: 'active', label: 'Công việc định kỳ' },
    { key: 'trash', label: 'Thùng rác' },
    { key: 'guide', label: 'Hướng dẫn' },
  ];

  return (
    <section className="templates-page">
      {/* Navigation Tabs */}
      <div className="work-tabs">
        {tabs.map((tab) => (
          <button
            key={tab.key}
            type="button"
            className={`work-tab${activeTab === tab.key ? ' active' : ''}`}
            onClick={() => {
              setActiveTab(tab.key);
              setSelectedIds([]);
            }}
          >
            <span className="work-tab-label">{tab.label}</span>
            {tab.key !== 'guide' && (
              <span className="work-tab-count">{tabCounts[tab.key]}</span>
            )}
          </button>
        ))}
      </div>

      {/* Active Tab Content */}
      {activeTab === 'active' && (
        <>
          {/* Toolbar */}
          <div className="templates-toolbar">
            <div className="templates-toolbar-left">
              {/* Search Box */}
              <div className="templates-search-wrap">
                <svg className="templates-search-icon" viewBox="0 0 24 24" fill="none">
                  <path
                    d="M21 21l-4.35-4.35M19 11a8 8 0 1 1-16 0 8 8 0 0 1 16 0z"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
                <input
                  type="text"
                  className="input templates-search-input"
                  placeholder="Tìm kiếm công việc định kỳ..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                />
                {searchTerm && (
                  <button
                    type="button"
                    className="templates-search-clear"
                    onClick={() => setSearchTerm('')}
                    title="Xóa tìm kiếm"
                    aria-label="Xóa tìm kiếm"
                    style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}
                  >
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M18 6 6 18M6 6l12 12" />
                    </svg>
                  </button>
                )}
              </div>

              {/* Priority Filter */}
              <select
                className="templates-filter-select"
                value={filterPriority}
                onChange={(e) => setFilterPriority(e.target.value)}
                aria-label="Lọc theo mức độ ưu tiên"
              >
                <option value="all">Tất cả mức độ</option>
                <option value="Khẩn cấp">Khẩn cấp</option>
                <option value="Quan trọng">Quan trọng</option>
                <option value="Thường">Thường</option>
              </select>

              {/* Sort By */}
              <select
                className="templates-filter-select"
                value={sortBy}
                onChange={(e) =>
                  setSortBy(e.target.value as 'newest' | 'oldest' | 'title-asc' | 'title-desc')
                }
                aria-label="Sắp xếp"
              >
                <option value="newest">Mới nhất</option>
                <option value="oldest">Cũ nhất</option>
                <option value="title-asc">Tên (A-Z)</option>
                <option value="title-desc">Tên (Z-A)</option>
              </select>
            </div>

            <div className="templates-toolbar-right">
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  setCreateForm(INITIAL_FORM);
                  setIsCreateOpen(true);
                }}
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
                  <path d="M12 5v14M5 12h14" />
                </svg>
                <span>Tạo mẫu định kỳ</span>
              </button>
            </div>
          </div>

          {/* Selection & Counter Bar */}
          {templates.length > 0 && (
            <div className="templates-meta-bar">
              <label className="templates-select-all">
                <input
                  type="checkbox"
                  checked={
                    filteredTemplates.length > 0 &&
                    selectedIds.length === filteredTemplates.length
                  }
                  onChange={handleSelectAll}
                />
                <span>Chọn tất cả ({filteredTemplates.length})</span>
              </label>

              <div className="templates-meta-stats">
                <span>
                  Hiển thị: <strong>{filteredTemplates.length}</strong> / {templates.length} mẫu
                </span>
              </div>
            </div>
          )}

          {/* List of Templates */}
          {filteredTemplates.length === 0 ? (
            <div className="templates-empty">
              <div className="templates-empty-icon" aria-hidden="true">
                <svg viewBox="0 0 24 24">
                  <path d="M7 7h10l-2-2" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                  <path d="M17 17H7l2 2" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                  <path d="M17 7a5 5 0 0 1 0 10" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                  <path d="M7 17a5 5 0 0 1 0-10" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                </svg>
              </div>
              <h3 className="templates-empty-title">
                {searchTerm || filterPriority !== 'all'
                  ? 'Không tìm thấy mẫu công việc phù hợp'
                  : 'Chưa có công việc định kỳ nào'}
              </h3>
              <p className="work-empty-copy">
                {searchTerm || filterPriority !== 'all'
                  ? 'Thử thay đổi từ khóa tìm kiếm hoặc bỏ bớt bộ lọc.'
                  : 'Tạo công việc định kỳ mới để dùng lại hàng tháng cho các báo cáo.'}
              </p>
              {!searchTerm && filterPriority === 'all' && (
                <button
                  type="button"
                  className="btn btn-primary"
                  style={{ marginTop: '8px' }}
                  onClick={() => {
                    setCreateForm(INITIAL_FORM);
                    setIsCreateOpen(true);
                  }}
                >
                  + Tạo mẫu đầu tiên
                </button>
              )}
            </div>
          ) : (
            <div className="templates-list">
              {filteredTemplates.map((task) => {
                const isSelected = selectedIds.includes(task.id);
                const priorityClass =
                  task.priority === 'Khẩn cấp'
                    ? 'priority-badge-urgent'
                    : task.priority === 'Quan trọng'
                    ? 'priority-badge-important'
                    : 'priority-badge-normal';

                return (
                  <article
                    key={task.id}
                    className={`templates-card${isSelected ? ' is-selected' : ''}`}
                  >
                    <div className="templates-card-top">
                      <div className="templates-card-title-wrap">
                        <label className="templates-card-checkbox">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => toggleSelect(task.id)}
                            aria-label={`Chọn ${task.title}`}
                          />
                        </label>
                        <h4 className="templates-card-title">{task.title}</h4>
                      </div>

                      <div className="templates-badges">
                        <span className={`priority-badge ${priorityClass}`}>
                          {task.priority || 'Thường'}
                        </span>
                        <span className="templates-recurring-badge">Định kỳ</span>
                      </div>
                    </div>

                    <p className="templates-card-desc">
                      {task.description || 'Không có mô tả chi tiết.'}
                    </p>

                    {task.collaborator && (
                      <div className="templates-card-meta">
                        <span className="templates-meta-item">
                          <svg viewBox="0 0 24 24">
                            <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
                            <circle cx="9" cy="7" r="4" />
                            <path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
                          </svg>
                          Phối hợp: <strong>{task.collaborator}</strong>
                        </span>
                      </div>
                    )}

                    <div className="templates-card-actions">
                      <button
                        type="button"
                        className="work-action work-action-primary"
                        onClick={() => openSingleAddReport(task)}
                      >
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor">
                          <path d="M12 5v14M5 12h14" />
                        </svg>
                        + Thêm vào báo cáo
                      </button>

                      <button
                        type="button"
                        className="work-action"
                        onClick={() => openEdit(task)}
                      >
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor">
                          <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
                          <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
                        </svg>
                        Chỉnh sửa
                      </button>

                      <button
                        type="button"
                        className="work-action"
                        onClick={() => handleDuplicate(task)}
                        title="Tạo một bản sao từ mẫu này"
                      >
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor">
                          <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
                          <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                        </svg>
                        Nhân bản
                      </button>

                      <button
                        type="button"
                        className="work-action work-action-danger"
                        onClick={() => setDeleteTarget({ id: task.id, permanent: false })}
                      >
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor">
                          <path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                        </svg>
                        Xóa
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {/* Floating Action Bar for Multi-selection */}
          {selectedIds.length > 0 && (
            <div className="templates-floating-bar">
              <div className="templates-floating-count">
                <span>Đã chọn</span>
                <span className="templates-floating-badge">{selectedIds.length}</span>
                <span>mẫu</span>
              </div>
              <div className="templates-floating-actions">
                <button
                  type="button"
                  className="templates-floating-btn-clear"
                  onClick={() => setSelectedIds([])}
                >
                  Bỏ chọn
                </button>
                <button
                  type="button"
                  className="templates-floating-btn-add"
                  onClick={() => setBatchReportModalOpen(true)}
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                    <path d="M12 5v14M5 12h14" />
                  </svg>
                  Thêm vào báo cáo tháng
                </button>
              </div>
            </div>
          )}
        </>
      )}

      {/* Trash Tab Content */}
      {activeTab === 'trash' && (
        <>
          {trashed.length > 0 && (
            <div className="templates-trash-toolbar">
              <div className="templates-trash-info">
                Có <strong>{trashed.length}</strong> công việc trong thùng rác (tự động xóa sau 90 ngày).
              </div>
              <div className="templates-trash-actions">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() =>
                    setConfirmModal({
                      action: 'restore-all',
                      title: 'Khôi phục tất cả',
                      message: 'Bạn có chắc chắn muốn khôi phục toàn bộ công việc trong thùng rác?',
                    })
                  }
                >
                  Khôi phục tất cả
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  style={{ color: '#dc2626', borderColor: 'rgba(239, 68, 68, 0.3)' }}
                  onClick={() =>
                    setConfirmModal({
                      action: 'empty-trash',
                      title: 'Dọn sạch thùng rác',
                      message: 'Thao tác này sẽ xóa vĩnh viễn toàn bộ công việc trong thùng rác và không thể phục hồi.',
                    })
                  }
                >
                  Dọn sạch thùng rác
                </button>
              </div>
            </div>
          )}

          {trashed.length === 0 ? (
            <div className="templates-empty">
              <div className="templates-empty-icon" aria-hidden="true">
                <svg viewBox="0 0 24 24">
                  <path d="M4 7h16M10 11v6M14 11v6M5 7l1 12a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2l1-12M9 7V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v3" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </div>
              <h3 className="templates-empty-title">Thùng rác trống</h3>
              <p className="work-empty-copy">Không có mẫu công việc nào bị xóa.</p>
            </div>
          ) : (
            <div className="templates-list">
              {trashed.map((task) => {
                let deletedTime = Date.now();
                if (
                  task.deletedAt &&
                  typeof task.deletedAt === 'object' &&
                  'toDate' in task.deletedAt &&
                  typeof task.deletedAt.toDate === 'function'
                ) {
                  deletedTime = task.deletedAt.toDate().getTime();
                } else if (typeof task.deletedAt === 'string') {
                  const parsed = new Date(task.deletedAt).getTime();
                  if (!Number.isNaN(parsed)) deletedTime = parsed;
                }
                const daysLeft = Math.max(
                  0,
                  Math.ceil((deletedTime + 90 * 24 * 60 * 60 * 1000 - Date.now()) / (1000 * 60 * 60 * 24))
                );

                return (
                  <div key={task.id} className="templates-card templates-card-trashed">
                    <div>
                      <div className="templates-trashed-title">{task.title}</div>
                      <div className="templates-trashed-days">Tự động xóa vĩnh viễn sau {daysLeft} ngày.</div>
                    </div>
                    <div className="templates-card-actions" style={{ borderTop: 'none', paddingTop: 0 }}>
                      <button
                        type="button"
                        className="work-action"
                        onClick={() => restoreTemplate(task.id)}
                      >
                        Khôi phục
                      </button>
                      <button
                        type="button"
                        className="work-action work-action-danger"
                        onClick={() => setDeleteTarget({ id: task.id, permanent: true })}
                      >
                        Xóa vĩnh viễn
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* Guide Tab Content */}
      {activeTab === 'guide' && (
        <div className="templates-guide">
          <div className="templates-guide-card">
            <div className="templates-guide-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none">
                <path d="M7 7h10l-2-2" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M17 17H7l2 2" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M17 7a5 5 0 0 1 0 10" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                <path d="M7 17a5 5 0 0 1 0-10" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
              </svg>
            </div>
            <h3 className="templates-guide-title">Công việc định kỳ là gì?</h3>
            <p className="templates-guide-text">
              Công việc định kỳ là những công việc <strong>lặp lại định kỳ hàng tháng</strong> trong báo cáo và nhật ký của bạn.
              Thay vì phải nhập lại cùng một nội dung mỗi tháng, bạn tạo mẫu một lần và dùng tính năng <strong>&ldquo;Thêm vào báo cáo&rdquo;</strong> để sao chép nhanh vào tháng cần báo cáo.
            </p>

            <h4 className="templates-guide-subtitle">Tạo công việc định kỳ</h4>
            <p className="templates-guide-text">
              Bấm nút <strong>&ldquo;+ Tạo mẫu định kỳ&rdquo;</strong> ngay trên thanh công cụ của trang này, hoặc tạo công việc mới tại trang <strong>Cập nhật công việc</strong> và bật tùy chọn <strong>&ldquo;Định kỳ&rdquo;</strong>.
            </p>

            <h4 className="templates-guide-subtitle">Thêm hàng loạt vào báo cáo</h4>
            <p className="templates-guide-text">
              Bạn có thể đánh dấu <strong>checkbox</strong> ở các công việc muốn thêm, thanh hành động nổi ở cuối màn hình sẽ xuất hiện cho phép bạn thêm tất cả các công việc đã chọn vào báo cáo tháng chỉ với một lần bấm.
            </p>

            <h4 className="templates-guide-subtitle">Nhân bản mẫu dễ dàng</h4>
            <p className="templates-guide-text">
              Nếu bạn có một công việc định kỳ có cấu trúc tương tự công việc hiện có, hãy dùng nút <strong>&ldquo;Nhân bản&rdquo;</strong> để sao chép nhanh và chỉnh sửa lại nội dung cần thiết.
            </p>

            <h4 className="templates-guide-subtitle">Tiết kiệm tối đa thời gian</h4>
            <p className="templates-guide-text">
              Chỉ cần thiết lập danh sách công việc thường kỳ một lần, mỗi tháng bạn chỉ mất chưa đầy 30 giây để hoàn thiện đầy đủ nội dung báo cáo công việc tháng!
            </p>
          </div>
        </div>
      )}

      {/* Modal: Create Template */}
      {isCreateOpen && (
        <div className="dialog-backdrop" onClick={() => setIsCreateOpen(false)}>
          <div className="dialog-card" onClick={(e) => e.stopPropagation()}>
            <div className="dialog-head">
              <h2 className="dialog-title">Tạo mẫu công việc định kỳ mới</h2>
            </div>
            <form onSubmit={handleCreate} className="dialog-grid">
              <div className="form-group">
                <label className="form-label">
                  Tiêu đề công việc <span className="form-label-required">*</span>
                </label>
                <input
                  type="text"
                  className="input"
                  placeholder="Ví dụ: Kiểm kê định kỳ trang thiết bị..."
                  value={createForm.title}
                  onChange={(e) => setCreateForm({ ...createForm, title: e.target.value })}
                  required
                  autoFocus
                />
              </div>

              <div className="form-row">
                <div className="form-group">
                  <label className="form-label">Mức độ ưu tiên</label>
                  <select
                    className="input"
                    value={createForm.priority}
                    onChange={(e) => setCreateForm({ ...createForm, priority: e.target.value })}
                  >
                    <option value="Thường">Thường</option>
                    <option value="Quan trọng">Quan trọng</option>
                    <option value="Khẩn cấp">Khẩn cấp</option>
                  </select>
                </div>

                <div className="form-group">
                  <label className="form-label">Người / Đơn vị phối hợp</label>
                  <input
                    type="text"
                    className="input"
                    placeholder="Ví dụ: Phòng CNTT, BP Quản trị..."
                    value={createForm.collaborator}
                    onChange={(e) => setCreateForm({ ...createForm, collaborator: e.target.value })}
                  />
                </div>
              </div>

              <div className="form-group">
                <label className="form-label">Mô tả / Nội dung chi tiết</label>
                <textarea
                  className="input"
                  rows={4}
                  placeholder="Nhập chi tiết nội dung công việc định kỳ..."
                  value={createForm.description}
                  onChange={(e) => setCreateForm({ ...createForm, description: e.target.value })}
                />
              </div>

              <div className="dialog-actions">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setIsCreateOpen(false)}
                  disabled={isSubmitting}
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={isSubmitting || !createForm.title.trim()}
                >
                  {isSubmitting ? 'Đang tạo...' : 'Tạo mẫu công việc'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Edit Template */}
      {editingTask && (
        <div className="dialog-backdrop" onClick={() => setEditingTask(null)}>
          <div className="dialog-card" onClick={(e) => e.stopPropagation()}>
            <div className="dialog-head">
              <h2 className="dialog-title">Chỉnh sửa mẫu công việc định kỳ</h2>
            </div>
            <form onSubmit={handleSaveEdit} className="dialog-grid">
              <div className="form-group">
                <label className="form-label">
                  Tiêu đề công việc <span className="form-label-required">*</span>
                </label>
                <input
                  type="text"
                  className="input"
                  value={editForm.title}
                  onChange={(e) => setEditForm({ ...editForm, title: e.target.value })}
                  required
                />
              </div>

              <div className="form-row">
                <div className="form-group">
                  <label className="form-label">Mức độ ưu tiên</label>
                  <select
                    className="input"
                    value={editForm.priority}
                    onChange={(e) => setEditForm({ ...editForm, priority: e.target.value })}
                  >
                    <option value="Thường">Thường</option>
                    <option value="Quan trọng">Quan trọng</option>
                    <option value="Khẩn cấp">Khẩn cấp</option>
                  </select>
                </div>

                <div className="form-group">
                  <label className="form-label">Người / Đơn vị phối hợp</label>
                  <input
                    type="text"
                    className="input"
                    value={editForm.collaborator}
                    onChange={(e) => setEditForm({ ...editForm, collaborator: e.target.value })}
                  />
                </div>
              </div>

              <div className="form-group">
                <label className="form-label">Mô tả / Nội dung chi tiết</label>
                <textarea
                  className="input"
                  rows={4}
                  value={editForm.description}
                  onChange={(e) => setEditForm({ ...editForm, description: e.target.value })}
                />
              </div>

              <div className="dialog-actions">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setEditingTask(null)}
                  disabled={isSubmitting}
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={isSubmitting || !editForm.title.trim()}
                >
                  {isSubmitting ? 'Đang lưu...' : 'Lưu thay đổi'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Single Add to Report */}
      {activeTask && (
        <div className="dialog-backdrop" onClick={() => setActiveTask(null)}>
          <div className="dialog-card dialog-card-small" onClick={(e) => e.stopPropagation()}>
            <div className="dialog-head">
              <h2 className="dialog-title">Thêm vào báo cáo tháng</h2>
            </div>
            <div className="dialog-grid">
              <div className="form-group">
                <label className="form-label">Công việc được chọn:</label>
                <div style={{ fontWeight: 700, fontSize: '15px' }}>{activeTask.title}</div>
              </div>

              <div className="form-group">
                <label className="form-label">Chọn tháng báo cáo:</label>
                <input
                  className="input"
                  type="month"
                  value={reportMonth}
                  onChange={(e) => setReportMonth(e.target.value)}
                />
              </div>

              <div className="form-group">
                <label className="form-label">Mô tả / Nội dung thực hiện trong tháng:</label>
                <textarea
                  className="input"
                  rows={4}
                  value={reportDescription}
                  onChange={(e) => setReportDescription(e.target.value)}
                />
              </div>

              <div className="dialog-actions">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setActiveTask(null)}
                  disabled={isSubmitting}
                >
                  Hủy
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={addReportInstance}
                  disabled={isSubmitting}
                >
                  {isSubmitting ? 'Đang thêm...' : 'Xác nhận thêm'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Batch Add to Report */}
      {batchReportModalOpen && (
        <div className="dialog-backdrop" onClick={() => setBatchReportModalOpen(false)}>
          <div className="dialog-card dialog-card-small" onClick={(e) => e.stopPropagation()}>
            <div className="dialog-head">
              <h2 className="dialog-title">Thêm hàng loạt vào báo cáo</h2>
            </div>
            <div className="dialog-grid">
              <p style={{ margin: 0, fontSize: '14px', color: 'var(--muted)' }}>
                Bạn đang chọn <strong>{selectedIds.length}</strong> công việc định kỳ để thêm vào báo cáo.
              </p>

              <div className="form-group">
                <label className="form-label">Chọn tháng báo cáo:</label>
                <input
                  className="input"
                  type="month"
                  value={reportMonth}
                  onChange={(e) => setReportMonth(e.target.value)}
                />
              </div>

              <div className="dialog-actions">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setBatchReportModalOpen(false)}
                  disabled={isSubmitting}
                >
                  Hủy
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={handleBatchAddToReport}
                  disabled={isSubmitting}
                >
                  {isSubmitting ? 'Đang thêm...' : `Thêm ${selectedIds.length} việc vào báo cáo`}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Delete Confirmation */}
      {deleteTarget && (
        <div className="dialog-backdrop" onClick={() => setDeleteTarget(null)}>
          <div className="dialog-card dialog-card-small" onClick={(e) => e.stopPropagation()}>
            <div className="dialog-head">
              <h2 className="dialog-title">Xác nhận hành động</h2>
            </div>
            <div className="dialog-grid">
              <p style={{ margin: 0, fontSize: '14px', color: 'var(--text)' }}>
                {deleteTarget.permanent
                  ? 'Bạn có chắc chắn muốn xóa vĩnh viễn công việc này? Thao tác này không thể hoàn tác.'
                  : 'Chuyển công việc định kỳ này vào thùng rác?'}
              </p>
              <div className="dialog-actions">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setDeleteTarget(null)}
                  disabled={isSubmitting}
                >
                  Hủy
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  style={deleteTarget.permanent ? { background: '#dc2626' } : {}}
                  onClick={handleDelete}
                  disabled={isSubmitting}
                >
                  {deleteTarget.permanent ? 'Xóa vĩnh viễn' : 'Đồng ý'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Empty Trash / Restore All Confirmation */}
      {confirmModal && (
        <div className="dialog-backdrop" onClick={() => setConfirmModal(null)}>
          <div className="dialog-card dialog-card-small" onClick={(e) => e.stopPropagation()}>
            <div className="dialog-head">
              <h2 className="dialog-title">{confirmModal.title}</h2>
            </div>
            <div className="dialog-grid">
              <p style={{ margin: 0, fontSize: '14px', color: 'var(--text)' }}>
                {confirmModal.message}
              </p>
              <div className="dialog-actions">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setConfirmModal(null)}
                  disabled={isSubmitting}
                >
                  Hủy
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  style={confirmModal.action === 'empty-trash' ? { background: '#dc2626' } : {}}
                  onClick={confirmModal.action === 'empty-trash' ? handleEmptyTrash : handleRestoreAll}
                  disabled={isSubmitting}
                >
                  Xác nhận
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Toast Notification */}
      {toast && <div className="toast">{toast}</div>}
    </section>
  );
}