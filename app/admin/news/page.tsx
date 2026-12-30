'use client';

import '../business/business.css';
import './news.css';
import Link from 'next/link';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { addDoc, collection, doc, getDocs, writeBatch } from 'firebase/firestore';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { isAuthorizedIccUser } from '@/lib/admin-auth-guard';
import { sanitizePublicHttpUrl } from '@/lib/event-booking-constants';
import { getFirebaseAuth, getFirebaseDb } from '@/lib/firebase';
import { fetchLiveJsonData } from '@/lib/live-data-fetcher';

export interface IUHNewsItem {
  id: string;
  title: string;
  date: string;
  display_date: string;
  link: string;
  thumbnail: string;
  type: 'tin_tuc' | 'thong_bao' | 'nghien_cuu' | 'hop_tac';
  type_label: string;
  views?: number;
  scenario_id?: string;
  category?: string;
  scenario_name?: string;
  tags?: string[];
}

const PILLARS_LIST = [
  'Tất cả trụ cột',
  '1. Đào tạo & ĐBCL',
  '2. Tuyển sinh & Khảo thí',
  '3. Nghiên cứu & ĐMST',
  '4. Hợp tác Doanh nghiệp',
  '5. Hợp tác Quốc tế',
  '6. CSVC & Chuyển đổi số',
  '7. Đoàn - Hội & Sinh viên',
  '8. Đảng bộ & Công đoàn',
  '9. Xếp hạng & Thành tựu',
  '10. Dấu ấn 70 năm & Trách nhiệm XH',
];

export default function NewsPage() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [allItems, setAllItems] = useState<IUHNewsItem[]>([]);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Filters
  const [selectedYear, setSelectedYear] = useState<number>(() => new Date().getFullYear());
  const [selectedMonth, setSelectedMonth] = useState<number>(() => new Date().getMonth() + 1);
  const yearOptions = useMemo(() => {
    const maxYear = Math.max(2027, new Date().getFullYear() + 1);
    return Array.from({ length: maxYear - 2024 + 1 }, (_, idx) => maxYear - idx);
  }, []);
  const [typeFilter, setTypeFilter] = useState<'all' | 'tin_tuc' | 'thong_bao' | 'nghien_cuu' | 'hop_tac'>('all');
  const [selectedPillar, setSelectedPillar] = useState<string>('Tất cả trụ cột');
  const [searchTerm, setSearchTerm] = useState('');
  const [sortBy, setSortBy] = useState<'date_desc' | 'date_asc' | 'views_desc' | 'views_asc'>('date_desc');
  const [includeViewsInReport, setIncludeViewsInReport] = useState(true);

  // Selection for batch actions
  const [selectedItemIds, setSelectedItemIds] = useState<Set<string>>(new Set());

  // Tracking items already added to user's Firebase tasks
  const [addedTaskKeys, setAddedTaskKeys] = useState<Set<string>>(new Set());
  const [addingId, setAddingId] = useState<string | null>(null);
  const [isBatchAdding, setIsBatchAdding] = useState(false);

  // Preview Modal
  const [openPreviewModal, setOpenPreviewModal] = useState(false);
  const [previewText, setPreviewText] = useState('');

  const auth = useMemo(() => getFirebaseAuth(), []);
  const db = useMemo(() => getFirebaseDb(), []);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3200);
  };

  /* ── 1. Auth & Load User ── */
  useEffect(() => {
    return onAuthStateChanged(auth, (u) => {
      if (!isAuthorizedIccUser(u)) {
        router.replace('/');
        return;
      }
      setUser(u);
    });
  }, [auth, router]);

  /* ── 2. Check existing tasks in Firebase to mark already added news ── */
  const checkExistingTasks = useCallback(
    async (userId: string) => {
      try {
        const tasksCol = collection(db, 'users', userId, 'tasks');
        const snap = await getDocs(tasksCol);
        const addedSet = new Set<string>();

        snap.docs.forEach((d) => {
          const data = d.data();
          const title = (data.title || '').trim().toLowerCase();
          const desc = (data.description || '').trim().toLowerCase();
          // Match by title or link in description
          addedSet.add(title);
          if (data.endDate) {
            addedSet.add(`${data.endDate}_${title.slice(0, 25)}`);
          }
          if (desc.includes('iuh.edu.vn')) {
            addedSet.add(desc);
          }
        });

        setAddedTaskKeys(addedSet);
      } catch (err) {
        console.error('Lỗi kiểm tra task:', err);
      }
    },
    [db]
  );

  /* ── 3. Load News Data (Live GitHub Raw + Local Fallback) ── */
  const loadNewsData = useCallback(async (forceRefresh = false) => {
    setLoading(true);
    try {
      const mergedData = await fetchLiveJsonData<IUHNewsItem>('iuh_news.json', { forceRefresh });
      setAllItems(mergedData);
    } catch (err) {
      console.error('Lỗi nạp tin tức:', err);
      showToast('Không thể tải dữ liệu tin tức IUH.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const raf = requestAnimationFrame(() => {
      void loadNewsData(false);
    });
    return () => cancelAnimationFrame(raf);
  }, [loadNewsData]);

  useEffect(() => {
    if (!user) return;
    const raf = requestAnimationFrame(() => {
      void checkExistingTasks(user.uid);
    });
    return () => cancelAnimationFrame(raf);
  }, [user, checkExistingTasks]);

  /* ── 4. Filter News by Month, Type, Pillar, Search ── */
  const monthKey = `${selectedYear}-${String(selectedMonth).padStart(2, '0')}`;

  const filteredItems = useMemo(() => {
    const list = allItems.filter((item) => {
      // Month filter
      if (selectedMonth > 0 && !item.date.startsWith(monthKey)) {
        return false;
      }

      // Type filter
      if (typeFilter !== 'all' && item.type !== typeFilter) {
        return false;
      }

      // Pillar filter
      if (selectedPillar !== 'Tất cả trụ cột' && item.category !== selectedPillar) {
        return false;
      }

      // Search keyword
      if (searchTerm.trim()) {
        const q = searchTerm.toLowerCase();
        const matchesTitle = item.title.toLowerCase().includes(q);
        const matchesDate = item.display_date.includes(q);
        const matchesScenario = item.scenario_name ? item.scenario_name.toLowerCase().includes(q) : false;
        if (!matchesTitle && !matchesDate && !matchesScenario) return false;
      }

      return true;
    });

    // Sắp xếp
    list.sort((a, b) => {
      if (sortBy === 'views_desc') {
        return (b.views || 0) - (a.views || 0);
      }
      if (sortBy === 'views_asc') {
        return (a.views || 0) - (b.views || 0);
      }
      if (sortBy === 'date_asc') {
        return a.date.localeCompare(b.date);
      }
      return b.date.localeCompare(a.date);
    });

    return list;
  }, [allItems, monthKey, selectedMonth, typeFilter, selectedPillar, searchTerm, sortBy]);

  // Statistics for current month
  const monthStats = useMemo(() => {
    const monthItems = allItems.filter((item) => item.date.startsWith(monthKey));
    const newsCount = monthItems.filter((i) => i.type === 'tin_tuc').length;
    const tbCount = monthItems.filter((i) => i.type === 'thong_bao').length;
    const ncCount = monthItems.filter((i) => i.type === 'nghien_cuu').length;
    const htCount = monthItems.filter((i) => i.type === 'hop_tac').length;
    const totalViews = monthItems.reduce((acc, i) => acc + (i.views || 0), 0);
    const avgViews = monthItems.length > 0 ? Math.round(totalViews / monthItems.length) : 0;
    
    let topItem: IUHNewsItem | null = null;
    for (const i of monthItems) {
      if (!topItem || (i.views || 0) > (topItem.views || 0)) {
        topItem = i;
      }
    }

    return {
      total: monthItems.length,
      newsCount,
      tbCount,
      ncCount,
      htCount,
      totalViews,
      avgViews,
      topItem: topItem as IUHNewsItem | null,
    };
  }, [allItems, monthKey]);

  /* ── 5. Helper Check if Item is Added ── */
  const isItemAdded = useCallback(
    (item: IUHNewsItem) => {
      const titleLower = item.title.toLowerCase();
      const prefTitle = `cập nhật tin tức trên website iuh: ${titleLower}`;
      const dateKey = `${item.date}_${titleLower.slice(0, 25)}`;

      return (
        addedTaskKeys.has(titleLower) ||
        addedTaskKeys.has(prefTitle) ||
        addedTaskKeys.has(dateKey) ||
        Array.from(addedTaskKeys).some((k) => k.includes(item.link.toLowerCase()))
      );
    },
    [addedTaskKeys]
  );

  /* ── 6. 1-Click Add News Article to User's Tasks ── */
  const handleAddToTasks = async (item: IUHNewsItem) => {
    if (!user) {
      showToast('Vui lòng đăng nhập để nạp tin bài vào Báo cáo tháng!');
      return;
    }

    setAddingId(item.id);
    try {
      const taskPayload = {
        title: item.title,
        category: 'tin_bai', // Nhóm 1B chuẩn ICC: "Sản xuất tin bài tuyên truyền website IUH"
        priority: 'Quan trọng',
        endDate: item.date,
        location: 'Website IUH (iuh.edu.vn)',
        collaborator: '',
        description: `Bài viết xuất bản trên Cổng thông tin IUH: ${item.link}${item.views ? ` (${item.views.toLocaleString('vi-VN')} lượt xem)` : ''}. Phân loại: ${item.type_label}. ${item.scenario_name ? `Kịch bản: ${item.scenario_name}` : ''}`.trim(),
        status: 'done', // Đánh dấu hoàn thành để hiển thị ngay trong Báo cáo tháng Mục I.1
        isRecurring: false,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      const tasksCol = collection(db, 'users', user.uid, 'tasks');
      await addDoc(tasksCol, taskPayload);

      setAddedTaskKeys((prev) => new Set([...prev, item.title.toLowerCase(), item.link.toLowerCase()]));
      showToast(`Đã đưa tin bài "${item.title.slice(0, 35)}..." vào Báo cáo tháng!`);
    } catch (err) {
      console.error('Lỗi thêm tin bài:', err);
      showToast('Không thể nạp tin bài. Vui lòng thử lại!');
    } finally {
      setAddingId(null);
    }
  };

  /* ── 7. Toggle Selection for Batch Actions ── */
  const handleToggleSelect = (id: string) => {
    setSelectedItemIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleSelectAll = (select: boolean) => {
    if (select) {
      setSelectedItemIds(new Set(filteredItems.map((i) => i.id)));
    } else {
      setSelectedItemIds(new Set());
    }
  };

  /* ── 8. Batch Add Selected Items to User's Tasks ── */
  const handleBatchAddToTasks = async () => {
    if (!user) {
      showToast('Vui lòng đăng nhập để nạp vào Báo cáo!');
      return;
    }

    const selectedList = filteredItems.filter((i) => selectedItemIds.has(i.id));
    if (selectedList.length === 0) {
      showToast('Vui lòng chọn ít nhất một bài viết!');
      return;
    }

    setIsBatchAdding(true);
    try {
      const tasksCol = collection(db, 'users', user.uid, 'tasks');
      const nowIso = new Date().toISOString();
      const batch = writeBatch(db);
      let count = 0;

      for (const item of selectedList) {
        if (!isItemAdded(item)) {
          batch.set(doc(tasksCol), {
            title: item.title,
            category: 'tin_bai',
            priority: 'Quan trọng',
            endDate: item.date,
            location: 'Website IUH (iuh.edu.vn)',
            description: `Bài viết xuất bản trên Cổng thông tin IUH: ${item.link}${item.views ? ` (${item.views.toLocaleString('vi-VN')} lượt xem)` : ''}. Phân loại: ${item.type_label}. ${item.scenario_name ? `Kịch bản: ${item.scenario_name}` : ''}`.trim(),
            status: 'done',
            isRecurring: false,
            createdAt: nowIso,
            updatedAt: nowIso,
          });
          count++;
        }
      }

      if (count > 0) {
        await batch.commit();
        await checkExistingTasks(user.uid);
        showToast(`Đã nạp thành công ${count} tin bài vào Báo cáo tháng!`);
      } else {
        showToast('Tất cả tin bài đã chọn đều đã có trong Báo cáo tháng.');
      }
      setSelectedItemIds(new Set());
    } catch (err) {
      console.error('Lỗi nạp hàng loạt:', err);
      showToast('Có lỗi xảy ra khi nạp tin bài hàng loạt.');
    } finally {
      setIsBatchAdding(false);
    }
  };

  /* ── 9. Build Report String for News Items ── */
  const buildReportString = useCallback((items: IUHNewsItem[], withViews: boolean = includeViewsInReport) => {
    if (items.length === 0) return '';
    return items
      .map((i) => {
        const viewPart = withViews && i.views !== undefined ? ` - ${i.views.toLocaleString('vi-VN')} lượt xem` : '';
        return `+ ${i.title} (${i.display_date}${viewPart})`;
      })
      .join('\n');
  }, [includeViewsInReport]);

  const handleOpenPreviewModal = () => {
    const selectedList = filteredItems.filter((i) => selectedItemIds.has(i.id));
    const targetList = selectedList.length > 0 ? selectedList : filteredItems;
    setPreviewText(buildReportString(targetList, includeViewsInReport));
    setOpenPreviewModal(true);
  };

  const handleCopyReportString = () => {
    const selectedList = filteredItems.filter((i) => selectedItemIds.has(i.id));
    const targetList = selectedList.length > 0 ? selectedList : filteredItems;
    const text = buildReportString(targetList, includeViewsInReport);
    navigator.clipboard.writeText(text);
    showToast(`Đã sao chép ${targetList.length} dòng tin bài vào bộ nhớ tạm!`);
  };

  return (
    <div className="biz-wrap">
      {toastMessage && <div className="biz-toast">{toastMessage}</div>}

      <header className="biz-header biz-header-title-hide">
        <div className="biz-title-group">
          <h1>Tin tức &amp; truyền thông</h1>
        </div>
      </header>

      <section className="biz-panel">
        <div className="biz-panel-top">
          <div className="biz-tabs" role="tablist">
            <button type="button" className="biz-tab active">
              Tin bài Cổng IUH ({filteredItems.length})
            </button>
            <Link
              href="/admin/report/news/"
              className="biz-tab"
              style={{ textDecoration: 'none' }}
              title="Mở Báo cáo Tin tức & truyền thông"
            >
              Báo cáo &amp; Thống kê &rarr;
            </Link>
          </div>

          <div className="biz-stat-strip" aria-label="Lọc nhanh chuyên mục">
            <button
              type="button"
              className={`biz-stat-pill ${typeFilter === 'all' ? 'active' : ''}`}
              onClick={() => setTypeFilter('all')}
            >
              <span>Tất cả:</span>
              <strong>{monthStats.total}</strong>
            </button>
            <button
              type="button"
              className={`biz-stat-pill ${typeFilter === 'tin_tuc' ? 'active' : ''}`}
              onClick={() => setTypeFilter('tin_tuc')}
            >
              <span>Tin tức:</span>
              <strong style={{ color: '#21409a' }}>{monthStats.newsCount}</strong>
            </button>
            <button
              type="button"
              className={`biz-stat-pill ${typeFilter === 'thong_bao' ? 'active' : ''}`}
              onClick={() => setTypeFilter('thong_bao')}
            >
              <span>Thông báo:</span>
              <strong style={{ color: '#b45309' }}>{monthStats.tbCount}</strong>
            </button>
            <button
              type="button"
              className={`biz-stat-pill ${typeFilter === 'nghien_cuu' ? 'active' : ''}`}
              onClick={() => setTypeFilter('nghien_cuu')}
            >
              <span>NCKH:</span>
              <strong style={{ color: '#6d28d9' }}>{monthStats.ncCount}</strong>
            </button>
            <button
              type="button"
              className={`biz-stat-pill ${typeFilter === 'hop_tac' ? 'active' : ''}`}
              onClick={() => setTypeFilter('hop_tac')}
            >
              <span>Hợp tác:</span>
              <strong style={{ color: '#15803d' }}>{monthStats.htCount}</strong>
            </button>
          </div>
        </div>

        <div className="biz-panel-body">
          {/* Control & Filters Row matching Business / LED / Schedule */}
          <div className="biz-filters">
            <select
              className="biz-select"
              value={selectedMonth}
              onChange={(e) => {
                setSelectedMonth(Number(e.target.value));
                setSelectedItemIds(new Set());
              }}
              title="Chọn tháng"
            >
              <option value={0}>Tất cả các tháng</option>
              {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                <option key={m} value={m}>
                  Tháng {m < 10 ? `0${m}` : m}
                </option>
              ))}
            </select>

            <select
              className="biz-select"
              value={selectedYear}
              onChange={(e) => setSelectedYear(Number(e.target.value))}
              title="Chọn năm"
            >
              {yearOptions.map((y) => (
                <option key={y} value={y}>
                  Năm {y}
                </option>
              ))}
            </select>

            <select
              className="biz-select news-select-pillar"
              value={selectedPillar}
              onChange={(e) => setSelectedPillar(e.target.value)}
              title="Lọc theo Trụ cột chiến lược IUH"
            >
              {PILLARS_LIST.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>

            <select
              className="biz-select news-select-sort"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'date_desc' | 'date_asc' | 'views_desc' | 'views_asc')}
              title="Sắp xếp danh sách tin bài"
            >
              <option value="date_desc">Mới nhất</option>
              <option value="date_asc">Cũ nhất</option>
              <option value="views_desc">Xem nhiều nhất</option>
              <option value="views_asc">Xem ít nhất</option>
            </select>

            <input
              type="search"
              className="biz-input biz-search"
              placeholder="Tìm tin bài, ngày đăng..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />

            <button
              type="button"
              className="biz-btn biz-btn-primary"
              onClick={() => loadNewsData(true)}
              disabled={loading}
              title="Tải lại dữ liệu tin tức mới nhất từ Website IUH"
            >
              {loading ? 'Đang tải...' : 'Làm mới tin bài'}
            </button>
          </div>

          {/* Metrics & Quick Report String Bar */}
          <div className="biz-banner" style={{ marginBottom: 12 }}>
            <div className="news-banner-info">
              {monthStats.totalViews > 0 ? (
                <span className="news-banner-views-pill">
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                    <path d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                  </svg>
                  <b>{monthStats.totalViews.toLocaleString('vi-VN')}</b> lượt xem
                  <span className="news-banner-avg">(TB: {monthStats.avgViews.toLocaleString('vi-VN')}/bài)</span>
                </span>
              ) : (
                <span className="news-banner-avg">
                  {monthStats.total} bài viết trong kỳ
                </span>
              )}
              {monthStats.topItem && monthStats.topItem.views ? (
                <span className="news-banner-top" title={monthStats.topItem.title}>
                  Nổi bật: <b>{monthStats.topItem.title}</b> ({monthStats.topItem.views.toLocaleString('vi-VN')} lượt)
                </span>
              ) : null}
            </div>

            <div className="news-banner-actions">
              <label className="news-checkbox-inline">
                <input
                  type="checkbox"
                  checked={includeViewsInReport}
                  onChange={(e) => setIncludeViewsInReport(e.target.checked)}
                />
                <span>Kèm lượt xem</span>
              </label>
              <button
                type="button"
                className="biz-btn"
                onClick={handleCopyReportString}
                title="Sao chép danh sách tin bài theo định dạng chuẩn Báo cáo tháng"
              >
                Sao chép chuỗi
              </button>
              <button
                type="button"
                className="biz-btn"
                onClick={handleOpenPreviewModal}
                title="Xem trước nội dung chuỗi tin bài đưa vào Báo cáo"
              >
                Xem trước
              </button>
            </div>
          </div>

          {/* ─── 4. News Cards List ─── */}
          {loading ? (
            <div style={{ padding: 20, fontSize: 13, color: '#64748b', textAlign: 'center' }}>
              Đang tải dữ liệu tin tức và thông báo từ Web IUH...
            </div>
          ) : filteredItems.length === 0 ? (
            <div style={{ padding: 24, fontSize: 13, color: '#64748b', textAlign: 'center', border: '1px dashed #cbd5e1', borderRadius: 8 }}>
              Không tìm thấy bài viết nào trong Tháng {selectedMonth}/{selectedYear} phù hợp với bộ lọc hiện tại.
            </div>
          ) : (
            <div className="news-cards-list">
              <div className="news-list-selectbar">
                <label className="news-checkbox-inline">
                  <input
                    type="checkbox"
                    checked={selectedItemIds.size > 0 && selectedItemIds.size === filteredItems.length}
                    onChange={(e) => handleSelectAll(e.target.checked)}
                  />
                  <span>Chọn tất cả ({filteredItems.length} bài)</span>
                </label>
                <span>
                  Đã chọn <b>{selectedItemIds.size}</b> bài viết
                </span>
              </div>

              {filteredItems.map((item, idx) => {
                const isAdded = isItemAdded(item);
                const isAdding = addingId === item.id;
                const isSelected = selectedItemIds.has(item.id);

                return (
                  <div key={`${item.id}_${idx}`} className="news-card">
                    {/* Checkbox */}
                    <input
                      type="checkbox"
                      className="news-card-checkbox"
                      checked={isSelected}
                      onChange={() => handleToggleSelect(item.id)}
                      title="Chọn bài viết"
                    />

                    {/* Thumbnail */}
                    <div className="news-card-thumb-wrapper">
                      <img
                        src={item.thumbnail}
                        alt={item.title}
                        className="news-card-thumb"
                        onError={(e) => {
                          e.currentTarget.onerror = null;
                          e.currentTarget.src = '/iuh-logo.svg';
                        }}
                      />
                    </div>

                    {/* Content */}
                    <div className="news-card-content">
                      <div className="news-card-meta">
                        <span className="news-date-badge">{item.display_date}</span>
                        <span className={`news-type-badge ${item.type}`}>
                          {item.type_label}
                        </span>
                        {item.views !== undefined && (
                          <span className="news-views-badge" title="Lượt xem trên Cổng thông tin IUH">
                            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                              <path d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                              <path d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                            </svg>
                            {item.views.toLocaleString('vi-VN')} lượt xem
                          </span>
                        )}
                        {item.category && (
                          <span className="news-pillar-badge">{item.category}</span>
                        )}
                      </div>

                      <h3 className="news-card-title">
                        <a href={sanitizePublicHttpUrl(item.link) || '#'} target="_blank" rel="noopener noreferrer" title="Bấm để mở bài viết trên Website IUH">
                          {item.title}
                        </a>
                      </h3>
                    </div>

                    {/* Action Buttons */}
                    <div className="news-card-actions">
                      <a
                        href={sanitizePublicHttpUrl(item.link) || '#'}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="news-btn-open"
                        title="Mở bài viết trên web IUH"
                      >
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
                          <polyline points="15 3 21 3 21 9" />
                          <line x1="10" y1="14" x2="21" y2="3" />
                        </svg>
                      </a>

                      {isAdded ? (
                        <span className="news-badge-claimed">
                          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M20 6 9 17l-5-5" />
                          </svg>
                          Đã vào báo cáo
                        </span>
                      ) : (
                        <button
                          type="button"
                          className="news-btn-claim"
                          disabled={isAdding}
                          onClick={() => handleAddToTasks(item)}
                          title="Nạp bài viết này vào danh sách công việc và Báo cáo tháng Mục I.1"
                        >
                          {isAdding ? 'Đang nạp...' : '+ Đưa vào Báo cáo'}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* ─── 5. Floating Batch Action Bar (When items are selected) ─── */}
      {selectedItemIds.size > 0 && (
        <div className="news-batch-bar">
          <span className="news-batch-info">
            Đã chọn <b>{selectedItemIds.size}</b> bài viết trên Website IUH
          </span>

          <div className="news-batch-actions">
            <button
              type="button"
              className="news-batch-btn news-batch-btn-secondary"
              onClick={() => setSelectedItemIds(new Set())}
            >
              Hủy chọn
            </button>

            <button
              type="button"
              className="news-batch-btn news-batch-btn-secondary"
              onClick={handleOpenPreviewModal}
            >
              Xem trước chuỗi
            </button>

            <button
              type="button"
              className="news-batch-btn news-batch-btn-secondary"
              onClick={handleCopyReportString}
            >
              Sao chép ({selectedItemIds.size})
            </button>

            <button
              type="button"
              className="news-batch-btn news-batch-btn-primary"
              disabled={isBatchAdding}
              onClick={handleBatchAddToTasks}
              title="Nạp tất cả bài viết đã chọn vào Báo cáo tháng của bạn"
            >
              {isBatchAdding ? 'Đang nạp...' : `Nạp vào Báo cáo tháng (${selectedItemIds.size})`}
            </button>
          </div>
        </div>
      )}

      {/* ─── 6. Preview Modal ─── */}
      {openPreviewModal && (
        <div className="biz-modal-backdrop" onClick={() => setOpenPreviewModal(false)}>
          <div className="biz-modal" style={{ maxWidth: 720 }} onClick={(e) => e.stopPropagation()}>
            <div className="biz-modal-head">
              <h3>Xem trước chuỗi Tin bài (Đưa vào Báo cáo tháng Mục I.1)</h3>
              <button
                type="button"
                className="biz-btn"
                onClick={() => setOpenPreviewModal(false)}
              >
                Đóng
              </button>
            </div>

            <div className="biz-modal-body">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 }}>
                <p style={{ margin: 0, fontSize: 13, color: '#475569' }}>
                  Đoạn văn này sẽ được đưa vào Mục I.1 của Báo cáo tháng:
                </p>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12.5, color: '#21409a', fontWeight: 600, cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={includeViewsInReport}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      setIncludeViewsInReport(checked);
                      const selectedList = filteredItems.filter((i) => selectedItemIds.has(i.id));
                      const targetList = selectedList.length > 0 ? selectedList : filteredItems;
                      setPreviewText(buildReportString(targetList, checked));
                    }}
                    style={{ width: 14, height: 14, accentColor: '#21409a' }}
                  />
                  Đính kèm số lượt xem
                </label>
              </div>
              <textarea
                className="news-modal-textarea"
                value={previewText}
                onChange={(e) => setPreviewText(e.target.value)}
                rows={8}
              />
            </div>

            <div className="biz-modal-foot">
              <button
                type="button"
                className="biz-btn"
                onClick={() => {
                  navigator.clipboard.writeText(previewText);
                  showToast('Đã sao chép vào bộ nhớ tạm!');
                }}
              >
                Sao chép văn bản
              </button>

              <button
                type="button"
                className="biz-btn biz-btn-primary"
                onClick={() => {
                  setOpenPreviewModal(false);
                  router.push('/admin/report/news/');
                }}
              >
                Đến trang Báo cáo Tin tức &amp; truyền thông &rarr;
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
