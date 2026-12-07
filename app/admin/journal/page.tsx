'use client';

import { onAuthStateChanged } from 'firebase/auth';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { getFirebaseAuth, getFirebaseDb } from '@/lib/firebase';
import { isAuthorizedIccUser } from '@/lib/admin-auth-guard';
import '../business/business.css';
import './journal.css';

type Task = {
  id: string;
  title: string;
  description?: string;
  collaborator?: string;
  priority?: string;
  endDate?: string;
  dueDate?: string;
};

export default function JournalPage() {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedMonth, setSelectedMonth] = useState<number | 'all'>(() => new Date().getMonth());
  const [selectedYear, setSelectedYear] = useState<number | 'all'>(() => new Date().getFullYear());
  const [loaded, setLoaded] = useState(false);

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
      const q = query(tasksCol, where('status', 'in', ['completed', 'done']));
      offTasks = onSnapshot(
        q,
        (snapshot) => {
          const taskMap = new Map<string, Task>();
          for (const item of snapshot.docs) {
            taskMap.set(item.id, { ...(item.data() as Task), id: item.id });
          }
          setTasks(Array.from(taskMap.values()));
          setLoaded(true);
        },
        (err) => {
          console.warn('[JournalPage] Snapshot listener error:', err.code || err.message);
          setLoaded(true);
        }
      );
    });

    return () => {
      offTasks?.();
      offAuth();
    };
  }, [auth, db]);

  const parseTaskDate = (task: Task) => {
    const raw = task.endDate || task.dueDate;
    if (!raw) return null;
    const parts = raw.slice(0, 10).split('-');
    if (parts.length >= 2) {
      return {
        year: parseInt(parts[0], 10),
        month: parseInt(parts[1], 10) - 1,
      };
    }
    const d = new Date(raw);
    return isNaN(d.getTime()) ? null : { year: d.getFullYear(), month: d.getMonth() };
  };

  const years = useMemo(() => {
    const list = [
      ...new Set(
        tasks
          .map((task) => parseTaskDate(task)?.year)
          .filter((y): y is number => typeof y === 'number' && !Number.isNaN(y)),
      ),
    ].sort((a, b) => b - a);

    const currentYear = new Date().getFullYear();
    if (!list.includes(currentYear)) list.unshift(currentYear);
    return list;
  }, [tasks]);

  const filteredTasks = useMemo(() => {
    let list = [...tasks];

    list = list.filter((task) => {
      const parsed = parseTaskDate(task);
      if (!parsed) return selectedMonth === 'all' && selectedYear === 'all';
      const matchMonth = selectedMonth === 'all' || parsed.month === selectedMonth;
      const matchYear = selectedYear === 'all' || parsed.year === selectedYear;
      return matchMonth && matchYear;
    });

    if (searchTerm) {
      const term = searchTerm.toLowerCase();
      list = list.filter(
        (task) =>
          task.title.toLowerCase().includes(term) ||
          (task.description || '').toLowerCase().includes(term),
      );
    }

    list.sort(
      (a, b) =>
        new Date((b.endDate || b.dueDate || '')).getTime() -
        new Date((a.endDate || a.dueDate || '')).getTime(),
    );
    return list;
  }, [tasks, selectedMonth, selectedYear, searchTerm]);

  const formatDateFull = (value?: string) => {
    if (!value) return '-';
    return new Date(value).toLocaleDateString('vi-VN', {
      weekday: 'long',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
  };

  const formatDateShort = (value?: string) => {
    if (!value) return '-';
    return new Date(value).toLocaleDateString('vi-VN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
  };

  const yearLabel = selectedYear === 'all' ? 'Tất cả năm' : `Năm ${selectedYear}`;
  const monthLabel =
    selectedMonth === 'all'
      ? 'Tất cả tháng'
      : `Tháng ${(selectedMonth as number) + 1}`;
  const periodLabel = selectedMonth === 'all' && selectedYear === 'all'
    ? 'Tất cả thời gian'
    : `${monthLabel}, ${yearLabel}`;

  const urgentCount = filteredTasks.filter((t) => t.priority === 'Khẩn cấp').length;
  const normalCount = filteredTasks.length - urgentCount;

  return (
    <div className="biz-wrap">
      <header className="biz-header biz-header-title-hide">
        <div className="biz-title-group">
          <h1>Nhật ký công việc</h1>
        </div>
      </header>

      <section className="biz-panel">
        <div className="biz-panel-top">
          <div className="biz-tabs" role="tablist">
            <button type="button" className="biz-tab active">
              Nhật ký hoàn thành ({filteredTasks.length})
            </button>
            <Link href="/admin/" className="biz-tab" style={{ textDecoration: 'none' }}>
              Cập nhật công việc
            </Link>
            <Link href="/admin/templates/" className="biz-tab" style={{ textDecoration: 'none' }}>
              Việc định kỳ
            </Link>
            <Link href="/admin/report/personal/" className="biz-tab" style={{ textDecoration: 'none' }}>
              Báo cáo Cá nhân &rarr;
            </Link>
          </div>

          <div className="biz-stat-strip" aria-label="Thống kê nhanh nhật ký">
            <div className="biz-stat-pill">
              <span>Tổng số:</span>
              <strong>{loaded ? filteredTasks.length : '—'}</strong>
            </div>
            <div className="biz-stat-pill">
              <span>Khẩn cấp:</span>
              <strong style={{ color: '#b91c1c' }}>{loaded ? urgentCount : '—'}</strong>
            </div>
            <div className="biz-stat-pill">
              <span>Thường:</span>
              <strong style={{ color: '#21409a' }}>{loaded ? normalCount : '—'}</strong>
            </div>
            <div className="biz-stat-pill">
              <span>Kỳ:</span>
              <strong>{periodLabel}</strong>
            </div>
          </div>
        </div>

        <div className="biz-panel-body">
          <div className="biz-filters">
            <select
              className="biz-select"
              value={selectedYear}
              onChange={(e) => {
                setSelectedYear(e.target.value === 'all' ? 'all' : Number(e.target.value));
              }}
              aria-label="Chọn năm"
            >
              <option value="all">Tất cả năm</option>
              {years.map((year) => (
                <option key={year} value={year}>
                  Năm {year}
                </option>
              ))}
            </select>
            <select
              className="biz-select"
              value={selectedMonth}
              onChange={(e) =>
                setSelectedMonth(e.target.value === 'all' ? 'all' : Number(e.target.value))
              }
              aria-label="Chọn tháng"
            >
              <option value="all">Tất cả tháng</option>
              {Array.from({ length: 12 }).map((_, i) => (
                <option key={i} value={i}>
                  Tháng {i + 1}
                </option>
              ))}
            </select>

            <input
              type="search"
              className="biz-input biz-search"
              placeholder="Tìm tiêu đề, mô tả, người phối hợp..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              aria-label="Tìm kiếm nhật ký"
            />
          </div>

          {!loaded ? (
            <div className="journal-skeleton">
              <div className="journal-skeleton-item" />
              <div className="journal-skeleton-item" />
              <div className="journal-skeleton-item" />
            </div>
          ) : filteredTasks.length === 0 ? (
            <div className="journal-empty">
              <div className="journal-empty-icon" aria-hidden="true">
                <svg viewBox="0 0 24 24">
                  <path d="M9 12h6m-6 4h6m2 5H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5.586a1 1 0 0 1 .707.293l5.414 5.414a1 1 0 0 1 .293.707V19a2 2 0 0 1-2 2z" />
                </svg>
              </div>
              <h3 className="journal-empty-title">Không có nhật ký nào trong {periodLabel.toLowerCase()}</h3>
            </div>
          ) : (
            <>
              <div className="biz-table-wrap journal-desktop-table">
                <table className="biz-table journal-table">
                  <thead>
                    <tr>
                      <th style={{ width: '21%' }}>Ngày hoàn thành</th>
                      <th style={{ width: '27%' }}>Công việc</th>
                      <th style={{ width: '30%' }}>Mô tả</th>
                      <th style={{ width: '10%' }}>Ưu tiên</th>
                      <th style={{ width: '12%' }}>Phối hợp</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredTasks.map((task, index) => (
                      <tr key={task.id || `journal-${index}`}>
                        <td className="journal-cell-date">
                          <span className="journal-date-full">{formatDateFull(task.endDate || task.dueDate)}</span>
                          <span className="journal-date-short">{formatDateShort(task.endDate || task.dueDate)}</span>
                        </td>
                        <td className="journal-cell-title">{task.title}</td>
                        <td className="journal-cell-desc">{task.description || '—'}</td>
                        <td>
                          <span className={`biz-badge ${task.priority === 'Khẩn cấp' ? 'is-danger' : 'is-info'}`}>
                            {task.priority || 'Thường'}
                          </span>
                        </td>
                        <td className="journal-cell-collab">{task.collaborator || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="biz-mobile-cards journal-mobile-list">
                {filteredTasks.map((task, index) => (
                  <article key={`mob-${task.id || index}`} className="biz-mcard">
                    <div className="biz-mcard-top">
                      <span className="journal-mobile-card-date">
                        {formatDateFull(task.endDate || task.dueDate)}
                      </span>
                      <span className={`biz-badge ${task.priority === 'Khẩn cấp' ? 'is-danger' : 'is-info'}`}>
                        {task.priority || 'Thường'}
                      </span>
                    </div>
                    <h4 className="biz-mcard-title">{task.title}</h4>
                    {task.description && (
                      <p className="journal-mobile-card-desc">{task.description}</p>
                    )}
                    {task.collaborator && (
                      <div className="journal-mobile-card-collab">
                        <span>Phối hợp: {task.collaborator}</span>
                      </div>
                    )}
                  </article>
                ))}
              </div>
            </>
          )}
        </div>
      </section>
    </div>
  );
}