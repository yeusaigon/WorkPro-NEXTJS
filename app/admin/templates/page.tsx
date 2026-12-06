'use client';

import Link from 'next/link';
import '../business/business.css';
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
import { isAuthorizedIccUser } from '@/lib/admin-auth-guard';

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
  const [reportMonth, setReportMonth] = useState(() => {
    const current = new Date();
    return `${current.getFullYear()}-${String(current.getMonth() + 1).padStart(2, '0')}`;
  });
  const [nowMs] = useState(() => Date.now());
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
    let offTasks: (() => void) | undefined;
    const offAuth = onAuthStateChanged(auth, (user) => {
      offTasks?.();

      if (!isAuthorizedIccUser(user) || !user) {
        if (!user) window.location.href = '/';
        return;
      }

      const tasksCol = collection(db, 'users', user.uid, 'tasks');
      const q = query(tasksCol, where('isRecurring', '==', true));
      offTasks = onSnapshot(
        q,
        (snapshot) => {
          const activeMap = new Map<string, Task>();
          const trashMap = new Map<string, Task>();

          snapshot.forEach((item) => {
            const data = { ...(item.data() as Task), id: item.id };
            if (data.deletedAt) trashMap.set(item.id, data);
            else activeMap.set(item.id, data);
          });

          setTemplates(Array.from(activeMap.values()));
          setTrashed(Array.from(trashMap.values()));
        },
        (err) => {
          console.warn('[TemplatesPage] Snapshot listener error:', err.code || err.message);
        }
      );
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
    <div className="biz-wrap">
      {toast && <div className="biz-toast">{toast}</div>}

      <header className="biz-header biz-header-title-hide">
        <div className="biz-title-group">
          <h1>Việc định kỳ</h1>
        </div>
      </header>

      <section className="biz-panel">
        <div className="biz-panel-top">
          <div className="biz-tabs" role="tablist">
            {tabs.map((tab) => (
              <button
                key={tab.key}
                type="button"
                className={`biz-tab${activeTab === tab.key ? ' active' : ''}`}
                onClick={() => {
                  setActiveTab(tab.key);
                  setSelectedIds([]);
                }}
              >
                {tab.label}
                {tab.key !== 'guide' ? ` (${tabCounts[tab.key]})` : ''}
              </button>
            ))}
            <Link href="/admin/" className="biz-tab" style={{ textDecoration: 'none' }}>
              Cập nhật công việc
            </Link>
            <Link href="/admin/journal/" className="biz-tab" style={{ textDecoration: 'none' }}>
              Nhật ký
            </Link>
            <Link href="/admin/report/personal/" className="biz-tab" style={{ textDecoration: 'none' }}>
              Báo cáo Cá nhân &rarr;
            </Link>
          </div>

          <div className="biz-stat-strip" aria-label="Thống kê mẫu định kỳ">
            <div className="biz-stat-pill">
              <span>Đang dùng:</span>
              <strong style={{ color: '#21409a' }}>{templates.length}</strong>
            </div>
            <div className="biz-stat-pill">
              <span>Thùng rác:</span>
              <strong>{trashed.length}</strong>
            </div>
            {selectedIds.length > 0 && (
              <div className="biz-stat-pill active">
                <span>Đã chọn:</span>
                <strong>{selectedIds.length}</strong>
              </div>
            )}
          </div>
        </div>

        <div className="biz-panel-body">
          {/* Active Tab Content */}
          {activeTab === 'active' && (
            <>
              <div className="biz-filters">
                <div className="templates-search-wrap">
                  <input
                    type="text"
                    className="biz-input biz-search templates-search-input"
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
                    >
                      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M18 6 6 18M6 6l12 12" />
                      </svg>
                    </button>
                  )}
                </div>

                <select
                  className="biz-select"
                  value={filterPriority}
                  onChange={(e) => setFilterPriority(e.target.value)}
                  aria-label="Lọc theo mức độ ưu tiên"
                >
                  <option value="all">Tất cả mức độ</option>
                  <option value="Khẩn cấp">Khẩn cấp</option>
                  <option value="Quan trọng">Quan trọng</option>
                  <option value="Thường">Thường</option>
                </select>

                <select
                  className="biz-select"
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

                <button
                  type="button"
                  className="biz-btn biz-btn-primary"
                  style={{ marginLeft: 'auto' }}
                  onClick={() => {
                    setCreateForm(INITIAL_FORM);
                    setIsCreateOpen(true);
                  }}
                >
                  + Tạo mẫu định kỳ
                </button>
              </div>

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
                  <p className="templates-empty-copy">
                    {searchTerm || filterPriority !== 'all'
                      ? 'Thử thay đổi từ khóa tìm kiếm hoặc bỏ bớt bộ lọc.'
                      : 'Tạo công việc định kỳ mới để dùng lại hàng tháng cho các báo cáo.'}
                  </p>
                  {!searchTerm && filterPriority === 'all' && (
                    <button
                      type="button"
                      className="biz-btn biz-btn-primary"
                      style={{ marginTop: '6px' }}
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
                    const badgeClass =
                      task.priority === 'Khẩn cấp'
                        ? 'is-danger'
                        : task.priority === 'Quan trọng'
                        ? 'is-warn'
                        : 'is-info';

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
                            <span className={`biz-badge ${badgeClass}`}>
                              {task.priority || 'Thường'}
                            </span>
                            <span className="biz-badge is-gray">Định kỳ</span>
                          </div>
                        </div>

                        <p className="templates-card-desc">
                          {task.description || 'Không có mô tả chi tiết.'}
                        </p>

                        {task.collaborator && (
                          <div className="templates-card-meta">
                            <span className="templates-meta-item">
                              Phối hợp: <strong>{task.collaborator}</strong>
                            </span>
                          </div>
                        )}

                        <div className="templates-card-actions">
                          <button
                            type="button"
                            className="biz-btn biz-btn-primary templates-btn-sm"
                            onClick={() => openSingleAddReport(task)}
                          >
                            + Thêm vào báo cáo
                          </button>

                          <button
                            type="button"
                            className="biz-btn templates-btn-sm"
                            onClick={() => openEdit(task)}
                          >
                            Chỉnh sửa
                          </button>

                          <button
                            type="button"
                            className="biz-btn templates-btn-sm"
                            onClick={() => handleDuplicate(task)}
                            title="Tạo một bản sao từ mẫu này"
                          >
                            Nhân bản
                          </button>

                          <button
                            type="button"
                            className="biz-btn biz-btn-danger templates-btn-sm"
                            onClick={() => setDeleteTarget({ id: task.id, permanent: false })}
                          >
                            Xóa
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}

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
                      + Thêm vào báo cáo tháng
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
                      className="biz-btn"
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
                      className="biz-btn biz-btn-danger"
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
                  <p className="templates-empty-copy">Không có mẫu công việc nào bị xóa.</p>
                </div>
              ) : (
                <div className="templates-list">
                  {trashed.map((task) => {
                    let deletedTime = nowMs;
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
                      Math.ceil((deletedTime + 90 * 24 * 60 * 60 * 1000 - nowMs) / (1000 * 60 * 60 * 24))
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
                            className="biz-btn templates-btn-sm"
                            onClick={() => restoreTemplate(task.id)}
                          >
                            Khôi phục
                          </button>
                          <button
                            type="button"
                            className="biz-btn biz-btn-danger templates-btn-sm"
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
                  Chỉ cần thiết lập danh sách công việc thường kỳ một lần, mỗi tháng bạn chỉ mất chưa đầy 30 giây để hoàn thiện đầy đủ nội dung báo cáo công việc tháng.
                </p>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Modal: Create Template */}
      {isCreateOpen && (
        <div className="biz-modal-backdrop" onClick={() => setIsCreateOpen(false)}>
          <div className="biz-modal" onClick={(e) => e.stopPropagation()}>
            <div className="biz-modal-head">
              <h3>Tạo mẫu công việc định kỳ mới</h3>
              <button
                type="button"
                className="biz-modal-close"
                onClick={() => setIsCreateOpen(false)}
                aria-label="Đóng"
              >
                &times;
              </button>
            </div>
            <form onSubmit={handleCreate}>
              <div className="biz-modal-body">
                <div className="biz-field">
                  <label>
                    Tiêu đề công việc <span className="form-label-required">*</span>
                  </label>
                  <input
                    type="text"
                    className="biz-input"
                    placeholder="Ví dụ: Kiểm kê định kỳ trang thiết bị..."
                    value={createForm.title}
                    onChange={(e) => setCreateForm({ ...createForm, title: e.target.value })}
                    required
                    autoFocus
                  />
                </div>

                <div className="biz-field-row">
                  <div className="biz-field">
                    <label>Mức độ ưu tiên</label>
                    <select
                      className="biz-select"
                      value={createForm.priority}
                      onChange={(e) => setCreateForm({ ...createForm, priority: e.target.value })}
                    >
                      <option value="Thường">Thường</option>
                      <option value="Quan trọng">Quan trọng</option>
                      <option value="Khẩn cấp">Khẩn cấp</option>
                    </select>
                  </div>

                  <div className="biz-field">
                    <label>Người / Đơn vị phối hợp</label>
                    <input
                      type="text"
                      className="biz-input"
                      placeholder="Ví dụ: Phòng CNTT, BP Quản trị..."
                      value={createForm.collaborator}
                      onChange={(e) => setCreateForm({ ...createForm, collaborator: e.target.value })}
                    />
                  </div>
                </div>

                <div className="biz-field">
                  <label>Mô tả / Nội dung chi tiết</label>
                  <textarea
                    className="biz-textarea"
                    rows={4}
                    placeholder="Nhập chi tiết nội dung công việc định kỳ..."
                    value={createForm.description}
                    onChange={(e) => setCreateForm({ ...createForm, description: e.target.value })}
                  />
                </div>
              </div>

              <div className="biz-modal-foot">
                <button
                  type="button"
                  className="biz-btn"
                  onClick={() => setIsCreateOpen(false)}
                  disabled={isSubmitting}
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="biz-btn biz-btn-primary"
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
        <div className="biz-modal-backdrop" onClick={() => setEditingTask(null)}>
          <div className="biz-modal" onClick={(e) => e.stopPropagation()}>
            <div className="biz-modal-head">
              <h3>Chỉnh sửa mẫu công việc định kỳ</h3>
              <button
                type="button"
                className="biz-modal-close"
                onClick={() => setEditingTask(null)}
                aria-label="Đóng"
              >
                &times;
              </button>
            </div>
            <form onSubmit={handleSaveEdit}>
              <div className="biz-modal-body">
                <div className="biz-field">
                  <label>
                    Tiêu đề công việc <span className="form-label-required">*</span>
                  </label>
                  <input
                    type="text"
                    className="biz-input"
                    value={editForm.title}
                    onChange={(e) => setEditForm({ ...editForm, title: e.target.value })}
                    required
                  />
                </div>

                <div className="biz-field-row">
                  <div className="biz-field">
                    <label>Mức độ ưu tiên</label>
                    <select
                      className="biz-select"
                      value={editForm.priority}
                      onChange={(e) => setEditForm({ ...editForm, priority: e.target.value })}
                    >
                      <option value="Thường">Thường</option>
                      <option value="Quan trọng">Quan trọng</option>
                      <option value="Khẩn cấp">Khẩn cấp</option>
                    </select>
                  </div>

                  <div className="biz-field">
                    <label>Người / Đơn vị phối hợp</label>
                    <input
                      type="text"
                      className="biz-input"
                      value={editForm.collaborator}
                      onChange={(e) => setEditForm({ ...editForm, collaborator: e.target.value })}
                    />
                  </div>
                </div>

                <div className="biz-field">
                  <label>Mô tả / Nội dung chi tiết</label>
                  <textarea
                    className="biz-textarea"
                    rows={4}
                    value={editForm.description}
                    onChange={(e) => setEditForm({ ...editForm, description: e.target.value })}
                  />
                </div>
              </div>

              <div className="biz-modal-foot">
                <button
                  type="button"
                  className="biz-btn"
                  onClick={() => setEditingTask(null)}
                  disabled={isSubmitting}
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="biz-btn biz-btn-primary"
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
        <div className="biz-modal-backdrop" onClick={() => setActiveTask(null)}>
          <div className="biz-modal" style={{ maxWidth: 480 }} onClick={(e) => e.stopPropagation()}>
            <div className="biz-modal-head">
              <h3>Thêm vào báo cáo tháng</h3>
              <button
                type="button"
                className="biz-modal-close"
                onClick={() => setActiveTask(null)}
                aria-label="Đóng"
              >
                &times;
              </button>
            </div>
            <div className="biz-modal-body">
              <div className="biz-field">
                <label>Công việc được chọn</label>
                <div style={{ fontWeight: 700, fontSize: 14, color: '#0f172a' }}>{activeTask.title}</div>
              </div>

              <div className="biz-field">
                <label>Chọn tháng báo cáo</label>
                <input
                  className="biz-input"
                  type="month"
                  value={reportMonth}
                  onChange={(e) => setReportMonth(e.target.value)}
                />
              </div>

              <div className="biz-field">
                <label>Mô tả / Nội dung thực hiện trong tháng</label>
                <textarea
                  className="biz-textarea"
                  rows={4}
                  value={reportDescription}
                  onChange={(e) => setReportDescription(e.target.value)}
                />
              </div>
            </div>

            <div className="biz-modal-foot">
              <button
                type="button"
                className="biz-btn"
                onClick={() => setActiveTask(null)}
                disabled={isSubmitting}
              >
                Hủy
              </button>
              <button
                type="button"
                className="biz-btn biz-btn-primary"
                onClick={addReportInstance}
                disabled={isSubmitting}
              >
                {isSubmitting ? 'Đang thêm...' : 'Xác nhận thêm'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Batch Add to Report */}
      {batchReportModalOpen && (
        <div className="biz-modal-backdrop" onClick={() => setBatchReportModalOpen(false)}>
          <div className="biz-modal" style={{ maxWidth: 460 }} onClick={(e) => e.stopPropagation()}>
            <div className="biz-modal-head">
              <h3>Thêm hàng loạt vào báo cáo</h3>
              <button
                type="button"
                className="biz-modal-close"
                onClick={() => setBatchReportModalOpen(false)}
                aria-label="Đóng"
              >
                &times;
              </button>
            </div>
            <div className="biz-modal-body">
              <p style={{ margin: 0, fontSize: 13.5, color: '#475569' }}>
                Bạn đang chọn <strong>{selectedIds.length}</strong> công việc định kỳ để thêm vào báo cáo.
              </p>

              <div className="biz-field">
                <label>Chọn tháng báo cáo</label>
                <input
                  className="biz-input"
                  type="month"
                  value={reportMonth}
                  onChange={(e) => setReportMonth(e.target.value)}
                />
              </div>
            </div>

            <div className="biz-modal-foot">
              <button
                type="button"
                className="biz-btn"
                onClick={() => setBatchReportModalOpen(false)}
                disabled={isSubmitting}
              >
                Hủy
              </button>
              <button
                type="button"
                className="biz-btn biz-btn-primary"
                onClick={handleBatchAddToReport}
                disabled={isSubmitting}
              >
                {isSubmitting ? 'Đang thêm...' : `Thêm ${selectedIds.length} việc vào báo cáo`}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Delete Confirmation */}
      {deleteTarget && (
        <div className="biz-modal-backdrop" onClick={() => setDeleteTarget(null)}>
          <div className="biz-modal" style={{ maxWidth: 440 }} onClick={(e) => e.stopPropagation()}>
            <div className="biz-modal-head">
              <h3>Xác nhận hành động</h3>
              <button
                type="button"
                className="biz-modal-close"
                onClick={() => setDeleteTarget(null)}
                aria-label="Đóng"
              >
                &times;
              </button>
            </div>
            <div className="biz-modal-body">
              <p style={{ margin: 0, fontSize: 13.5, color: '#0f172a' }}>
                {deleteTarget.permanent
                  ? 'Bạn có chắc chắn muốn xóa vĩnh viễn công việc này? Thao tác này không thể hoàn tác.'
                  : 'Chuyển công việc định kỳ này vào thùng rác?'}
              </p>
            </div>
            <div className="biz-modal-foot">
              <button
                type="button"
                className="biz-btn"
                onClick={() => setDeleteTarget(null)}
                disabled={isSubmitting}
              >
                Hủy
              </button>
              <button
                type="button"
                className={`biz-btn ${deleteTarget.permanent ? 'biz-btn-danger' : 'biz-btn-primary'}`}
                onClick={handleDelete}
                disabled={isSubmitting}
              >
                {deleteTarget.permanent ? 'Xóa vĩnh viễn' : 'Đồng ý'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Empty Trash / Restore All Confirmation */}
      {confirmModal && (
        <div className="biz-modal-backdrop" onClick={() => setConfirmModal(null)}>
          <div className="biz-modal" style={{ maxWidth: 440 }} onClick={(e) => e.stopPropagation()}>
            <div className="biz-modal-head">
              <h3>{confirmModal.title}</h3>
              <button
                type="button"
                className="biz-modal-close"
                onClick={() => setConfirmModal(null)}
                aria-label="Đóng"
              >
                &times;
              </button>
            </div>
            <div className="biz-modal-body">
              <p style={{ margin: 0, fontSize: 13.5, color: '#0f172a' }}>
                {confirmModal.message}
              </p>
            </div>
            <div className="biz-modal-foot">
              <button
                type="button"
                className="biz-btn"
                onClick={() => setConfirmModal(null)}
                disabled={isSubmitting}
              >
                Hủy
              </button>
              <button
                type="button"
                className={`biz-btn ${confirmModal.action === 'empty-trash' ? 'biz-btn-danger' : 'biz-btn-primary'}`}
                onClick={confirmModal.action === 'empty-trash' ? handleEmptyTrash : handleRestoreAll}
                disabled={isSubmitting}
              >
                Xác nhận
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}