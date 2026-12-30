'use client';

import { useEffect, useMemo, useState } from 'react';
import { getFirebaseAuth } from '@/lib/firebase';
import { useAppNotify } from '@/app/components/AppNotificationProvider';
import {
  DEFAULT_IUH_UNITS,
  IUH_UNIT_CATEGORY_LABELS,
  getIuhUnitsDirectory,
  inferUnitCategory,
  saveIuhUnitsDirectory,
  type IuhUnitCategory,
  type IuhUnitItem,
} from '@/lib/iuh-units-service';

export default function SystemAdminUnitsPage() {
  const appNotify = useAppNotify();

  const [units, setUnits] = useState<IuhUnitItem[]>(DEFAULT_IUH_UNITS);
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);

  const [searchTerm, setSearchTerm] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | IuhUnitCategory>('all');

  const [newName, setNewName] = useState('');
  const [newCategory, setNewCategory] = useState<IuhUnitCategory>('khoa_vien');
  const [batchOpen, setBatchOpen] = useState(false);
  const [batchText, setBatchText] = useState('');

  useEffect(() => {
    let active = true;
    getIuhUnitsDirectory()
      .then((list) => {
        if (!active) return;
        setUnits(list);
        setLoaded(true);
      })
      .catch(() => {
        if (active) setLoaded(true);
      });
    return () => {
      active = false;
    };
  }, []);

  const stats = useMemo(() => {
    const activeCount = units.filter((u) => u.active).length;
    const khoaCount = units.filter((u) => u.category === 'khoa_vien').length;
    const centerCount = units.filter((u) => u.category === 'trung_tam').length;
    const deptCount = units.filter((u) => u.category === 'phong_ban').length;
    return { total: units.length, activeCount, khoaCount, centerCount, deptCount };
  }, [units]);

  const filteredUnits = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return units.filter((u) => {
      if (categoryFilter !== 'all' && u.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        u.name.toLowerCase().includes(q) ||
        IUH_UNIT_CATEGORY_LABELS[u.category].toLowerCase().includes(q)
      );
    });
  }, [units, searchTerm, categoryFilter]);

  const handleAddOne = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) {
      appNotify.toast.warn('Vui lòng nhập tên Khoa / Viện / Trung tâm.');
      return;
    }
    if (units.some((u) => u.name.trim().toLowerCase() === trimmed.toLowerCase())) {
      appNotify.toast.warn(`Đơn vị "${trimmed}" đã có trong danh mục.`);
      return;
    }
    const nextItem: IuhUnitItem = {
      id: `unit-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: trimmed,
      category: newCategory,
      active: true,
      order: units.length + 1,
    };
    setUnits((prev) => [...prev, nextItem]);
    setNewName('');
    setDirty(true);
    appNotify.toast.info(`Đã thêm "${trimmed}" vào danh sách. Bấm "Lưu danh mục" để hoàn tất.`);
  };

  const handleBatchAdd = () => {
    const lines = batchText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) {
      appNotify.toast.warn('Vui lòng dán ít nhất 1 tên đơn vị (mỗi dòng 1 đơn vị).');
      return;
    }
    const existingKeys = new Set(units.map((u) => u.name.trim().toLowerCase()));
    const added: IuhUnitItem[] = [];
    lines.forEach((line, idx) => {
      const key = line.toLowerCase();
      if (existingKeys.has(key)) return;
      existingKeys.add(key);
      added.push({
        id: `batch-${Date.now()}-${idx}`,
        name: line,
        category: inferUnitCategory(line),
        active: true,
        order: units.length + added.length + 1,
      });
    });

    if (added.length === 0) {
      appNotify.toast.info('Tất cả các dòng đều đã tồn tại trong danh mục.');
      return;
    }
    setUnits((prev) => [...prev, ...added]);
    setBatchText('');
    setBatchOpen(false);
    setDirty(true);
    appNotify.toast.success(`Đã thêm ${added.length} đơn vị mới. Nhớ bấm Lưu để áp dụng toàn hệ thống.`);
  };

  const handleUpdateItem = (id: string, patch: Partial<IuhUnitItem>) => {
    setUnits((prev) => prev.map((u) => (u.id === id ? { ...u, ...patch } : u)));
    setDirty(true);
  };

  const handleRemoveItem = (item: IuhUnitItem) => {
    setUnits((prev) => prev.filter((u) => u.id !== item.id));
    setDirty(true);
  };

  const handleRestoreDefaults = async () => {
    const ok = await appNotify.confirm({
      title: 'Khôi phục danh mục gốc IUH',
      message: 'Khôi phục đủ 45 Khoa / Viện / Phòng ban / Trung tâm mặc định của IUH?',
      confirmLabel: 'Khôi phục 45 đơn vị',
    });
    if (!ok) return;
    setUnits(DEFAULT_IUH_UNITS);
    setDirty(true);
    appNotify.toast.info('Đã nạp lại 45 đơn vị chuẩn. Bấm Lưu để áp dụng.');
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const currentUser = getFirebaseAuth().currentUser;
      const actor = currentUser?.displayName || currentUser?.email || 'Super Admin ICC';
      const saved = await saveIuhUnitsDirectory(units, actor);
      setUnits(saved);
      setDirty(false);
      appNotify.toast.success(`Đã lưu ${saved.length} đơn vị.`);
    } catch (err) {
      appNotify.toast.error(
        err instanceof Error ? `Không lưu được danh mục (${err.message}).` : 'Không lưu được danh mục đơn vị.'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="sa-wrap">
      <header className="sa-header">
        <div className="sa-title-group">
          <h1>Danh mục Khoa / Viện / Trung tâm IUH</h1>
          <span className="sa-pill">{stats.total} đơn vị</span>
          {dirty && <span className="sa-pill sa-pill-warn">Chưa lưu thay đổi</span>}
        </div>
        <div className="sa-header-actions">
          <button
            type="button"
            className="sa-btn"
            onClick={() => setBatchOpen((v) => !v)}
          >
            {batchOpen ? 'Đóng nhập nhanh' : 'Dán nhiều dòng'}
          </button>
          <button type="button" className="sa-btn" onClick={handleRestoreDefaults}>
            Khôi phục mặc định
          </button>
          <button
            type="button"
            className="sa-btn sa-btn-primary"
            onClick={handleSave}
            disabled={saving || !loaded}
          >
            {saving ? 'Đang lưu...' : 'Lưu danh mục'}
          </button>
        </div>
      </header>

      <section className="sa-kpi-grid" aria-label="Thống kê danh mục đơn vị">
        <div className="sa-kpi-card">
          <span className="sa-kpi-label">Tổng đơn vị</span>
          <span className="sa-kpi-value is-navy">{stats.total}</span>
          <span className="sa-kpi-sub">{stats.activeCount} đang hiển thị</span>
        </div>
        <div className="sa-kpi-card">
          <span className="sa-kpi-label">Khoa &amp; Viện</span>
          <span className="sa-kpi-value">{stats.khoaCount}</span>
        </div>
        <div className="sa-kpi-card">
          <span className="sa-kpi-label">Phòng / Ban</span>
          <span className="sa-kpi-value">{stats.deptCount}</span>
        </div>
        <div className="sa-kpi-card">
          <span className="sa-kpi-label">Trung tâm</span>
          <span className="sa-kpi-value is-navy">{stats.centerCount}</span>
        </div>
      </section>

      {batchOpen && (
        <section className="sa-card">
          <div className="sa-card-head">
            <div>
              <h2 className="sa-card-title">Dán danh sách đơn vị (mỗi dòng 1 tên)</h2>
            </div>
          </div>
          <div className="sa-card-body">
            <textarea
              className="sa-textarea"
              style={{ minHeight: 110 }}
              value={batchText}
              onChange={(e) => setBatchText(e.target.value)}
              placeholder={'Khoa Công nghệ mới\nTrung tâm Đổi mới Sáng tạo'}
            />
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 10 }}>
              <button type="button" className="sa-btn sa-btn-primary" onClick={handleBatchAdd}>
                Nạp vào danh sách
              </button>
            </div>
          </div>
        </section>
      )}

      <section className="sa-card">
        <div className="sa-card-head">
          <div>
            <h2 className="sa-card-title">Thêm 1 đơn vị mới</h2>
          </div>
        </div>
        <form onSubmit={handleAddOne} className="sa-card-body">
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'flex-end' }}>
            <div className="sa-field" style={{ flex: 2, minWidth: 240 }}>
              <label htmlFor="unit-add-name" className="sa-label">
                Tên Khoa / Viện / Trung tâm / Đơn vị
              </label>
              <input
                id="unit-add-name"
                type="text"
                className="sa-input"
                value={newName}
                onChange={(e) => {
                  const val = e.target.value;
                  setNewName(val);
                  if (val.trim()) setNewCategory(inferUnitCategory(val));
                }}
                placeholder="Ví dụ: Viện Nghiên cứu và Phát triển Công nghệ..."
              />
            </div>
            <div className="sa-field" style={{ flex: 1, minWidth: 190 }}>
              <label htmlFor="unit-add-cat" className="sa-label">
                Khối đơn vị
              </label>
              <select
                id="unit-add-cat"
                className="sa-input"
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value as IuhUnitCategory)}
              >
                {Object.entries(IUH_UNIT_CATEGORY_LABELS).map(([k, lbl]) => (
                  <option key={k} value={k}>
                    {lbl}
                  </option>
                ))}
              </select>
            </div>
            <button type="submit" className="sa-btn sa-btn-primary" style={{ minHeight: 36 }}>
              + Thêm vào danh mục
            </button>
          </div>
        </form>
      </section>

      <section className="sa-card">
        <div className="sa-card-head">
          <div>
            <h2 className="sa-card-title">Danh sách đơn vị ({filteredUnits.length})</h2>
          </div>
          <div className="sa-header-actions">
            <select
              className="sa-input"
              style={{ width: 190 }}
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as typeof categoryFilter)}
              aria-label="Lọc theo khối đơn vị"
            >
              <option value="all">Tất cả khối đơn vị</option>
              {Object.entries(IUH_UNIT_CATEGORY_LABELS).map(([k, lbl]) => (
                <option key={k} value={k}>
                  {lbl}
                </option>
              ))}
            </select>
            <input
              type="search"
              className="sa-input"
              style={{ width: 220 }}
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Tìm tên Khoa / Viện / Trung tâm..."
              aria-label="Tìm đơn vị"
            />
          </div>
        </div>

        <div className="sa-table-wrap">
          <table className="sa-table">
            <thead>
              <tr>
                <th style={{ width: 48 }}>#</th>
                <th>Tên đơn vị chuẩn</th>
                <th style={{ width: 210 }}>Khối phân loại</th>
                <th style={{ width: 130 }}>Hiển thị</th>
                <th style={{ width: 90 }}>Xóa</th>
              </tr>
            </thead>
            <tbody>
              {filteredUnits.map((item, idx) => (
                <tr key={item.id}>
                  <td style={{ color: '#64748b', fontWeight: 600 }}>{idx + 1}</td>
                  <td>
                    <input
                      type="text"
                      className="sa-input"
                      value={item.name}
                      onChange={(e) => handleUpdateItem(item.id, { name: e.target.value })}
                    />
                  </td>
                  <td>
                    <select
                      className="sa-input"
                      value={item.category}
                      onChange={(e) =>
                        handleUpdateItem(item.id, { category: e.target.value as IuhUnitCategory })
                      }
                    >
                      {Object.entries(IUH_UNIT_CATEGORY_LABELS).map(([k, lbl]) => (
                        <option key={k} value={k}>
                          {lbl}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td>
                    <button
                      type="button"
                      className={`sa-btn sa-btn-sm ${item.active ? 'sa-btn-primary' : ''}`}
                      onClick={() => handleUpdateItem(item.id, { active: !item.active })}
                    >
                      {item.active ? 'Đang bật' : 'Đang ẩn'}
                    </button>
                  </td>
                  <td>
                    <button
                      type="button"
                      className="sa-btn sa-btn-sm sa-btn-danger"
                      onClick={() => handleRemoveItem(item)}
                    >
                      Xóa
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
