'use client';

import './union.css';
import { onAuthStateChanged } from 'firebase/auth';
import { addDoc, collection, getDocs } from 'firebase/firestore';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { getFirebaseAuth, getFirebaseDb } from '@/lib/firebase';
import {
  type UnionActivityItem,
  type UnionMember,
  buildUnionReportString,
  exportUnionReportDocx,
} from '@/lib/union-report-exporter';

/* ─── Danh sách Đoàn viên mẫu thực tế tại TT TT&TT (ICC - IUH) ─── */
const DEFAULT_MEMBERS: UnionMember[] = [
  { id: 'm1', name: 'Phan Minh Trí', gender: 'Nam', title: 'Chuyên viên Truyền thông & Media', birthday: '15/11/1990', paidFee: true, isPartyMember: true },
  { id: 'm2', name: 'Nguyễn Văn An', gender: 'Nam', title: 'Tổ trưởng Tổ Công đoàn / Phó Giám đốc', birthday: '20/06/1982', paidFee: true, isPartyMember: true },
  { id: 'm3', name: 'Trần Thị Bích', gender: 'Nữ', title: 'Tổ phó / Nữ công & Thủ quỹ', birthday: '08/03/1988', paidFee: true, isPartyMember: false },
  { id: 'm4', name: 'Lê Hoàng Tuấn', gender: 'Nam', title: 'Chuyên viên Nhiếp ảnh & Media', birthday: '12/11/1992', paidFee: true, isPartyMember: false },
  { id: 'm5', name: 'Phạm Thị Dung', gender: 'Nữ', title: 'Biên tập viên Tin bài & Bản tin', birthday: '22/10/1994', paidFee: true, isPartyMember: true },
  { id: 'm6', name: 'Vũ Đình Khang', gender: 'Nam', title: 'Kỹ thuật viên Thiết bị & Studio', birthday: '05/01/1989', paidFee: true, isPartyMember: false },
  { id: 'm7', name: 'Hoàng Quốc Bảo', gender: 'Nam', title: 'Chuyên viên Video & Dựng phim', birthday: '18/04/1993', paidFee: true, isPartyMember: false },
  { id: 'm8', name: 'Đặng Hồng Hạnh', gender: 'Nữ', title: 'Chuyên viên Đồ họa & Nhận diện', birthday: '30/11/1995', paidFee: true, isPartyMember: false },
];

/* ─── Bộ kịch bản Hoạt động thực tế của Tổ Công đoàn theo các tháng trong năm ─── */
const DEFAULT_ACTIVITIES: Record<number, UnionActivityItem[]> = {
  // Tháng 11: Tháng Nhà giáo VN 20/11, Hội thao CBVC, Sinh nhật
  11: [
    {
      id: 'act-11-1',
      title: 'Họp sinh hoạt Tổ Công đoàn định kỳ tháng 11/2026 và phát động thi đua chào mừng Ngày 20/11',
      date: '05/11/2026',
      category: 'sinh_hoat',
      categoryLabel: 'Sinh hoạt định kỳ',
      status: 'done',
    },
    {
      id: 'act-11-2',
      title: 'Hoàn thành thu và nộp công đoàn phí tháng 11/2026 của 8/8 đoàn viên về Công đoàn Trường',
      date: '10/11/2026',
      category: 'sinh_hoat',
      categoryLabel: 'Công đoàn phí',
      status: 'done',
    },
    {
      id: 'act-11-3',
      title: 'Tổ chức chúc mừng sinh nhật cho 03 đoàn viên có ngày sinh trong tháng 11 (Trí, Tuấn, Hạnh)',
      date: '15/11/2026',
      category: 'cham_lo',
      categoryLabel: 'Chăm lo đời sống',
      cost: 600000,
      status: 'done',
    },
    {
      id: 'act-11-4',
      title: 'Thăm hỏi và trao quà trợ cấp chăm sóc sức khỏe cho thân nhân đoàn viên trong đơn vị',
      date: '18/11/2026',
      category: 'cham_lo',
      categoryLabel: 'Thăm hỏi hiếu hỉ',
      cost: 500000,
      status: 'done',
    },
    {
      id: 'act-11-5',
      title: 'Tham gia thi đấu giải Cầu lông và Kéo co Hội thao CBVC Trường ĐH Công nghiệp TP.HCM năm 2026',
      date: '16/11/2026',
      category: 'phong_trao',
      categoryLabel: 'Phong trào Hội thao',
      status: 'done',
    },
    {
      id: 'act-11-6',
      title: 'Tổ chức hoạt động tri ân, tặng hoa chúc mừng Ban Giám đốc và cán bộ nhân Ngày Nhà giáo VN 20/11',
      date: '20/11/2026',
      category: 'phong_trao',
      categoryLabel: 'Phong trào 20/11',
      status: 'done',
    },
    {
      id: 'act-11-7',
      title: 'Vận động 100% đoàn viên tham gia đóng góp Quỹ Đền ơn đáp nghĩa và Quỹ Vì người nghèo năm 2026',
      date: '22/11/2026',
      category: 'phong_trao',
      categoryLabel: 'Xã hội từ thiện',
      status: 'done',
    },
    {
      id: 'act-11-8',
      title: 'Họp xét và biểu quyết giới thiệu 01 đoàn viên ưu tú cho Chi bộ xem xét bồi dưỡng kết nạp Đảng',
      date: '25/11/2026',
      category: 'thi_dua',
      categoryLabel: 'Bồi dưỡng đoàn viên',
      status: 'done',
    },
  ],
  // Tháng 12: Đánh giá xếp loại thi đua cuối năm, tổng kết công đoàn
  12: [
    {
      id: 'act-12-1',
      title: 'Sinh hoạt Tổ Công đoàn tổng kết hoạt động năm 2026 và phương hướng năm 2027',
      date: '15/12/2026',
      category: 'sinh_hoat',
      categoryLabel: 'Sinh hoạt định kỳ',
      status: 'done',
    },
    {
      id: 'act-12-2',
      title: 'Bình bầu, chấm điểm thi đua Tổ Công đoàn vững mạnh xuất sắc và xét khen thưởng cuối năm',
      date: '20/12/2026',
      category: 'thi_dua',
      categoryLabel: 'Thi đua khen thưởng',
      status: 'done',
    },
    {
      id: 'act-12-3',
      title: 'Thu nộp công đoàn phí tháng 12/2026 và quyết toán tài chính quỹ nội bộ năm 2026',
      date: '10/12/2026',
      category: 'sinh_hoat',
      categoryLabel: 'Công đoàn phí',
      status: 'done',
    },
    {
      id: 'act-12-4',
      title: 'Rà soát danh sách chăm lo Tết Nguyên đán và quà Tết cho con em đoàn viên trong đơn vị',
      date: '24/12/2026',
      category: 'cham_lo',
      categoryLabel: 'Chăm lo Tết',
      status: 'done',
    },
  ],
};

export default function UnionPage() {
  const [user, setUser] = useState<any>(null);
  const [selectedYear, setSelectedYear] = useState<number>(2026);
  const [selectedMonth, setSelectedMonth] = useState<number>(11);
  const [currentTab, setCurrentTab] = useState<'all' | 'sinh_hoat' | 'cham_lo' | 'phong_trao' | 'thi_dua'>('all');

  const [members, setMembers] = useState<UnionMember[]>(DEFAULT_MEMBERS);
  const [activities, setActivities] = useState<UnionActivityItem[]>(DEFAULT_ACTIVITIES[11] || []);
  const [selectedItemIds, setSelectedItemIds] = useState<Set<string>>(new Set());

  // Tracking tasks already added to user's Firebase tasks
  const [addedTaskKeys, setAddedTaskKeys] = useState<Set<string>>(new Set());
  const [addingId, setAddingId] = useState<string | null>(null);
  const [isBatchAdding, setIsBatchAdding] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Modals
  const [openPreviewModal, setOpenPreviewModal] = useState(false);
  const [previewText, setPreviewText] = useState('');

  const [openAddModal, setOpenAddModal] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newDate, setNewDate] = useState('');
  const [newCategory, setNewCategory] = useState<'sinh_hoat' | 'cham_lo' | 'phong_trao' | 'thi_dua'>('sinh_hoat');
  const [newCost, setNewCost] = useState('');

  const [openDocxModal, setOpenDocxModal] = useState(false);
  const [signerName, setSignerName] = useState('Nguyễn Văn An');
  const [isExportingDocx, setIsExportingDocx] = useState(false);

  const auth = useMemo(() => getFirebaseAuth(), []);
  const db = useMemo(() => getFirebaseDb(), []);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3200);
  };

  /* ── 1. Auth ── */
  useEffect(() => {
    return onAuthStateChanged(auth, (u) => {
      if (!u) {
        window.location.href = '/login/';
        return;
      }
      setUser(u);
    });
  }, [auth]);

  /* ── 2. Check existing tasks in Firebase ── */
  const checkExistingTasks = useCallback(
    async (userId: string) => {
      try {
        const tasksCol = collection(db, 'users', userId, 'tasks');
        const snap = await getDocs(tasksCol);
        const set = new Set<string>();

        snap.docs.forEach((d) => {
          const data = d.data();
          const title = (data.title || '').trim().toLowerCase();
          set.add(title);
          if (data.union_act_id) {
            set.add(data.union_act_id);
          }
        });
        setAddedTaskKeys(set);
      } catch (err) {
        console.error('Lỗi kiểm tra task:', err);
      }
    },
    [db]
  );

  useEffect(() => {
    if (user) {
      checkExistingTasks(user.uid);
    }
  }, [user, checkExistingTasks]);

  /* ── 3. Switch Month activities ── */
  useEffect(() => {
    const list = DEFAULT_ACTIVITIES[selectedMonth] || [
      {
        id: `act-${selectedMonth}-1`,
        title: `Họp sinh hoạt Tổ Công đoàn định kỳ tháng ${String(selectedMonth).padStart(2, '0')}/${selectedYear}`,
        date: `05/${String(selectedMonth).padStart(2, '0')}/${selectedYear}`,
        category: 'sinh_hoat',
        categoryLabel: 'Sinh hoạt định kỳ',
        status: 'done',
      },
      {
        id: `act-${selectedMonth}-2`,
        title: `Thu nộp công đoàn phí tháng ${String(selectedMonth).padStart(2, '0')}/${selectedYear}`,
        date: `10/${String(selectedMonth).padStart(2, '0')}/${selectedYear}`,
        category: 'sinh_hoat',
        categoryLabel: 'Công đoàn phí',
        status: 'done',
      },
      {
        id: `act-${selectedMonth}-3`,
        title: `Thăm hỏi đoàn viên ốm đau, hiếu hỷ và chăm lo quyền lợi người lao động`,
        date: `20/${String(selectedMonth).padStart(2, '0')}/${selectedYear}`,
        category: 'cham_lo',
        categoryLabel: 'Chăm lo đời sống',
        status: 'done',
      },
    ];
    setActivities(list);
    setSelectedItemIds(new Set());
  }, [selectedMonth, selectedYear]);

  /* ── 4. Filtered Activities ── */
  const filteredActivities = useMemo(() => {
    if (currentTab === 'all') return activities;
    return activities.filter((a) => a.category === currentTab);
  }, [activities, currentTab]);

  /* ── 5. Đoàn viên có sinh nhật trong tháng ── */
  const birthdayMembersThisMonth = useMemo(() => {
    const mStr = `/${String(selectedMonth).padStart(2, '0')}/`;
    return members.filter((m) => m.birthday.includes(mStr));
  }, [members, selectedMonth]);

  /* ── 6. Metrics ── */
  const femaleCount = useMemo(() => members.filter((m) => m.gender === 'Nữ').length, [members]);
  const paidCount = useMemo(() => members.filter((m) => m.paidFee).length, [members]);
  const claimedCount = useMemo(() => {
    return activities.filter((a) => addedTaskKeys.has(a.id) || addedTaskKeys.has(a.title.trim().toLowerCase())).length;
  }, [activities, addedTaskKeys]);

  /* ── 7. Single 1-Click "+ Đưa vào Báo cáo" ── */
  const handleAddToTasks = async (act: UnionActivityItem) => {
    if (!user) {
      showToast('Vui lòng đăng nhập trước khi thực hiện.');
      return;
    }
    setAddingId(act.id);
    try {
      const parts = act.date.split('/');
      const isoDate = parts.length === 3 ? `${parts[2]}-${parts[1]}-${parts[0]}` : '';

      await addDoc(collection(db, 'users', user.uid, 'tasks'), {
        title: act.title,
        category: 'cong_doan',
        status: 'done',
        startDate: isoDate,
        endDate: isoDate,
        dueDate: isoDate,
        time: 'Cả ngày',
        location: 'Trung tâm TT&TT',
        description: `Hoạt động Tổ Công đoàn (${act.categoryLabel})`,
        union_act_id: act.id,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });

      setAddedTaskKeys((prev) => {
        const next = new Set(prev);
        next.add(act.id);
        next.add(act.title.trim().toLowerCase());
        return next;
      });

      showToast(`Đã đưa vào Báo cáo tháng Mục I.5!`);
    } catch (err) {
      console.error('Lỗi khi nạp công việc:', err);
      showToast('Không thể lưu vào Báo cáo tháng.');
    } finally {
      setAddingId(null);
    }
  };

  /* ── 8. Batch Add ── */
  const handleBatchAddToTasks = async () => {
    if (!user) return;
    const selectedList = activities.filter((a) => selectedItemIds.has(a.id));
    if (selectedList.length === 0) return;

    setIsBatchAdding(true);
    let count = 0;
    try {
      for (const act of selectedList) {
        const isClaimed = addedTaskKeys.has(act.id) || addedTaskKeys.has(act.title.trim().toLowerCase());
        if (isClaimed) continue;

        const parts = act.date.split('/');
        const isoDate = parts.length === 3 ? `${parts[2]}-${parts[1]}-${parts[0]}` : '';

        await addDoc(collection(db, 'users', user.uid, 'tasks'), {
          title: act.title,
          category: 'cong_doan',
          status: 'done',
          startDate: isoDate,
          endDate: isoDate,
          dueDate: isoDate,
          time: 'Cả ngày',
          location: 'Trung tâm TT&TT',
          description: `Hoạt động Tổ Công đoàn (${act.categoryLabel})`,
          union_act_id: act.id,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        });
        count++;
      }

      await checkExistingTasks(user.uid);
      setSelectedItemIds(new Set());
      showToast(`Đã nạp thành công ${count} hoạt động vào Báo cáo tháng Mục I.5!`);
    } catch (err) {
      console.error('Lỗi nạp hàng loạt:', err);
      showToast('Có lỗi xảy ra khi nạp hàng loạt.');
    } finally {
      setIsBatchAdding(false);
    }
  };

  /* ── 9. Toggle Member Fee ── */
  const handleToggleFee = (memberId: string) => {
    setMembers((prev) =>
      prev.map((m) => (m.id === memberId ? { ...m, paidFee: !m.paidFee } : m))
    );
  };

  /* ── 10. Add New Custom Activity ── */
  const handleCreateActivity = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;

    const catLabels: Record<string, string> = {
      sinh_hoat: 'Sinh hoạt định kỳ',
      cham_lo: 'Chăm lo đời sống',
      phong_trao: 'Phong trào thi đua',
      thi_dua: 'Thi đua khen thưởng',
    };

    const newItem: UnionActivityItem = {
      id: 'act-custom-' + Date.now(),
      title: newTitle.trim(),
      date: newDate || `${String(selectedMonth).padStart(2, '0')}/${selectedYear}`,
      category: newCategory,
      categoryLabel: catLabels[newCategory] || 'Hoạt động công đoàn',
      cost: newCost ? Number(newCost) : undefined,
      status: 'done',
    };

    setActivities((prev) => [newItem, ...prev]);
    setNewTitle('');
    setNewCost('');
    setOpenAddModal(false);
    showToast('Đã thêm hoạt động mới!');
  };

  /* ── 11. Export Word .docx ── */
  const handleDownloadDocx = async () => {
    setIsExportingDocx(true);
    try {
      const blob = await exportUnionReportDocx({
        year: selectedYear,
        month: selectedMonth,
        totalMembers: members.length,
        femaleMembers: femaleCount,
        docDate: `TP. Hồ Chí Minh, ngày 28 tháng ${String(selectedMonth).padStart(2, '0')} năm ${selectedYear}`,
        signName: signerName,
        activities,
        nextMonthPlan: [
          `Tổ chức sinh hoạt Tổ Công đoàn định kỳ tháng tới.`,
          `Thu và hoàn thành nộp công đoàn phí đúng tiến độ.`,
          `Kịp thời nắm bắt tâm tư, thăm hỏi ốm đau và bảo vệ quyền lợi đoàn viên.`,
        ],
      });

      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `Bao_cao_To_Cong_doan_Thang_${String(selectedMonth).padStart(2, '0')}_${selectedYear}.docx`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      setOpenDocxModal(false);
      showToast('Đã xuất file Word Báo cáo Công đoàn thành công!');
    } catch (err) {
      console.error('Lỗi xuất Word:', err);
      showToast('Không thể xuất file Word Báo cáo Công đoàn.');
    } finally {
      setIsExportingDocx(false);
    }
  };

  /* ── 12. Preview String ── */
  const handleOpenPreview = () => {
    const list = selectedItemIds.size > 0 ? activities.filter((a) => selectedItemIds.has(a.id)) : activities;
    setPreviewText(buildUnionReportString(list));
    setOpenPreviewModal(true);
  };

  return (
    <section className="union-container">
      {/* Toast */}
      {toastMessage && (
        <div
          style={{
            position: 'fixed',
            top: 20,
            right: 20,
            zIndex: 9999,
            background: '#b91c1c',
            color: '#fff',
            padding: '10px 18px',
            borderRadius: 10,
            fontWeight: 700,
            boxShadow: '0 4px 14px rgba(185, 28, 28, 0.4)',
          }}
        >
          {toastMessage}
        </div>
      )}

      {/* ─── 1. Header ─── */}
      <header className="union-header">
        <div className="union-header-title">
          <h1>Tổ Công đoàn</h1>
          <span className="union-badge-unit">TT TT&TT - ĐH CÔNG NGHIỆP TP.HCM</span>
        </div>

        <div className="union-header-tools">
          <button
            type="button"
            className="union-tool-btn"
            onClick={() => setOpenAddModal(true)}
            title="Thêm một hoạt động công đoàn mới"
          >
            + Thêm hoạt động
          </button>

          <button
            type="button"
            className="union-tool-btn"
            onClick={handleOpenPreview}
            title="Xem trước chuỗi văn bản nạp vào Báo cáo tháng Mục I.5"
          >
            Xem trước chuỗi Báo cáo
          </button>

          <button
            type="button"
            className="union-tool-btn union-tool-btn-primary"
            onClick={() => setOpenDocxModal(true)}
            title="Xuất Báo cáo hoạt động Công đoàn (.docx) nộp Công đoàn Trường"
          >
            Xuất Báo cáo (.docx)
          </button>
        </div>
      </header>

      {/* ─── 2. KPI Summary Cards ─── */}
      <div className="union-kpi-grid">
        <div className="union-kpi-card">
          <span className="union-kpi-label">Tổng đoàn viên</span>
          <span className="union-kpi-val">{members.length} đồng chí</span>
          <span className="union-kpi-sub">Nữ: {femaleCount} | Nam: {members.length - femaleCount}</span>
        </div>

        <div className="union-kpi-card">
          <span className="union-kpi-label">Công đoàn phí tháng {selectedMonth}</span>
          <span className="union-kpi-val">{paidCount}/{members.length}</span>
          <span className="union-kpi-sub" style={{ color: paidCount === members.length ? '#10b981' : '#f59e0b' }}>
            {paidCount === members.length ? 'Hoàn thành 100%' : `Còn ${members.length - paidCount} chưa nộp`}
          </span>
        </div>

        <div className="union-kpi-card">
          <span className="union-kpi-label">Sinh nhật tháng {selectedMonth}</span>
          <span className="union-kpi-val">{birthdayMembersThisMonth.length} đoàn viên</span>
          <span className="union-kpi-sub" style={{ color: '#64748b' }}>
            {birthdayMembersThisMonth.map((m) => m.name.split(' ').pop()).join(', ') || 'Không có trong tháng'}
          </span>
        </div>

        <div className="union-kpi-card">
          <span className="union-kpi-label">Đã nạp vào Báo cáo tháng</span>
          <span className="union-kpi-val">{claimedCount}/{activities.length}</span>
          <span className="union-kpi-sub">
            <Link href="/admin/report/" style={{ color: '#b91c1c', textDecoration: 'underline' }}>
              Mục I.5 Báo cáo tháng &rarr;
            </Link>
          </span>
        </div>
      </div>

      {/* ─── 3. Filter Bar (Month / Year) ─── */}
      <div className="union-filter-bar">
        <div className="union-month-selector">
          <span style={{ fontSize: 13, fontWeight: 600, color: '#334155' }}>Kỳ báo cáo:</span>
          <select
            className="union-select"
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(Number(e.target.value))}
          >
            {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
              <option key={m} value={m}>
                Tháng {String(m).padStart(2, '0')}
              </option>
            ))}
          </select>

          <select
            className="union-select"
            value={selectedYear}
            onChange={(e) => setSelectedYear(Number(e.target.value))}
          >
            <option value={2026}>Năm 2026</option>
            <option value={2025}>Năm 2025</option>
          </select>
        </div>

        <div style={{ fontSize: 12.5, color: '#64748b' }}>
          Đang hiển thị <b>{filteredActivities.length}</b> hoạt động công đoàn
        </div>
      </div>

      {/* ─── 4. Tabs Navigation ─── */}
      <nav className="union-tabs-nav">
        <button
          type="button"
          className={`union-tab-btn ${currentTab === 'all' ? 'active' : ''}`}
          onClick={() => setCurrentTab('all')}
        >
          Tất cả hoạt động
          <span className="union-tab-badge">{activities.length}</span>
        </button>

        <button
          type="button"
          className={`union-tab-btn ${currentTab === 'sinh_hoat' ? 'active' : ''}`}
          onClick={() => setCurrentTab('sinh_hoat')}
        >
          1. Sinh hoạt & Phí
          <span className="union-tab-badge">
            {activities.filter((a) => a.category === 'sinh_hoat').length}
          </span>
        </button>

        <button
          type="button"
          className={`union-tab-btn ${currentTab === 'cham_lo' ? 'active' : ''}`}
          onClick={() => setCurrentTab('cham_lo')}
        >
          2. Chăm lo & Phúc lợi
          <span className="union-tab-badge">
            {activities.filter((a) => a.category === 'cham_lo').length}
          </span>
        </button>

        <button
          type="button"
          className={`union-tab-btn ${currentTab === 'phong_trao' ? 'active' : ''}`}
          onClick={() => setCurrentTab('phong_trao')}
        >
          3. Phong trào thi đua
          <span className="union-tab-badge">
            {activities.filter((a) => a.category === 'phong_trao').length}
          </span>
        </button>

        <button
          type="button"
          className={`union-tab-btn ${currentTab === 'thi_dua' ? 'active' : ''}`}
          onClick={() => setCurrentTab('thi_dua')}
        >
          4. Bồi dưỡng & Khen thưởng
          <span className="union-tab-badge">
            {activities.filter((a) => a.category === 'thi_dua').length}
          </span>
        </button>
      </nav>

      {/* ─── 5. Special Sub-section for Tab 1: Member Fee Tracker ─── */}
      {currentTab === 'sinh_hoat' && (
        <div className="union-table-wrap">
          <div style={{ padding: '10px 14px', background: '#f8fafc', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: 13, fontWeight: 700, color: '#0f172a' }}>
              Danh sách theo dõi đóng Công đoàn phí tháng {selectedMonth}/{selectedYear}
            </span>
            <span style={{ fontSize: 12, color: '#64748b' }}>
              Bấm vào trạng thái để đánh dấu Đã nộp / Chưa nộp
            </span>
          </div>

          <table className="union-table">
            <thead>
              <tr>
                <th style={{ width: 40 }}>STT</th>
                <th>Họ và tên</th>
                <th>Giới tính</th>
                <th>Chức vụ / Vị trí</th>
                <th>Ngày sinh</th>
                <th>Đảng viên</th>
                <th style={{ textAlign: 'right' }}>Trạng thái phí</th>
              </tr>
            </thead>
            <tbody>
              {members.map((m, idx) => (
                <tr key={m.id}>
                  <td>{idx + 1}</td>
                  <td style={{ fontWeight: 600 }}>{m.name}</td>
                  <td>
                    <span className={`union-badge-gender ${m.gender === 'Nữ' ? 'female' : 'male'}`}>
                      {m.gender}
                    </span>
                  </td>
                  <td style={{ color: '#475569' }}>{m.title}</td>
                  <td>{m.birthday}</td>
                  <td>{m.isPartyMember ? 'Đảng viên' : '-'}</td>
                  <td style={{ textAlign: 'right' }}>
                    <button
                      type="button"
                      onClick={() => handleToggleFee(m.id)}
                      style={{
                        padding: '4px 10px',
                        borderRadius: 6,
                        border: 'none',
                        fontSize: 12,
                        fontWeight: 600,
                        cursor: 'pointer',
                        background: m.paidFee ? '#f0fdf4' : '#fef2f2',
                        color: m.paidFee ? '#16a34a' : '#dc2626',
                      }}
                    >
                      {m.paidFee ? 'Đã nộp' : 'Chưa nộp'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* ─── 6. Activities List ─── */}
      <div className="union-list">
        {filteredActivities.map((act) => {
          const isClaimed = addedTaskKeys.has(act.id) || addedTaskKeys.has(act.title.trim().toLowerCase());
          const isAdding = addingId === act.id;
          const isSelected = selectedItemIds.has(act.id);

          return (
            <div key={act.id} className={`union-item-card ${isClaimed ? 'claimed' : ''}`}>
              <input
                type="checkbox"
                className="union-item-checkbox"
                checked={isSelected}
                onChange={() => {
                  setSelectedItemIds((prev) => {
                    const next = new Set(prev);
                    if (next.has(act.id)) next.delete(act.id);
                    else next.add(act.id);
                    return next;
                  });
                }}
              />

              <div className="union-item-body">
                <div className="union-item-top">
                  <span className="union-pill-category">{act.categoryLabel}</span>
                  <span className="union-pill-date">{act.date}</span>
                  {act.cost && (
                    <span style={{ fontSize: 11.5, color: '#059669', fontWeight: 600 }}>
                      Kinh phí: {act.cost.toLocaleString('vi-VN')} đ
                    </span>
                  )}
                </div>

                <h3 className="union-item-title">{act.title}</h3>
                <p className="union-item-desc">
                  Phân loại: Mục I.5 (Công tác Đảng viên, Đoàn thể, Công đoàn & các hoạt động khác)
                </p>
              </div>

              <div className="union-item-actions">
                {isClaimed ? (
                  <span className="union-btn-claimed" title="Đã có trong danh sách công việc & Báo cáo tháng">
                    Đã có trong Báo cáo
                  </span>
                ) : (
                  <button
                    type="button"
                    className="union-btn-claim"
                    disabled={isAdding}
                    onClick={() => handleAddToTasks(act)}
                    title="Nạp hoạt động này vào danh sách công việc và Báo cáo tháng Mục I.5"
                  >
                    {isAdding ? 'Đang nạp...' : '+ Đưa vào Báo cáo'}
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* ─── 7. Floating Batch Actions Bar ─── */}
      {selectedItemIds.size > 0 && (
        <div className="union-batch-bar">
          <span className="union-batch-info">
            Đã chọn <b>{selectedItemIds.size}</b> hoạt động công đoàn
          </span>

          <div className="union-batch-actions">
            <button
              type="button"
              className="union-batch-btn union-batch-btn-secondary"
              onClick={() => setSelectedItemIds(new Set())}
            >
              Hủy chọn
            </button>

            <button
              type="button"
              className="union-batch-btn union-batch-btn-secondary"
              onClick={handleOpenPreview}
            >
              Xem trước chuỗi
            </button>

            <button
              type="button"
              className="union-batch-btn union-batch-btn-secondary"
              onClick={() => {
                const list = activities.filter((a) => selectedItemIds.has(a.id));
                const text = buildUnionReportString(list);
                navigator.clipboard.writeText(text);
                showToast(`Đã sao chép ${list.length} dòng vào bộ nhớ tạm!`);
              }}
            >
              Sao chép
            </button>

            <button
              type="button"
              className="union-batch-btn union-batch-btn-primary"
              disabled={isBatchAdding}
              onClick={handleBatchAddToTasks}
              title="Nạp tất cả hoạt động đã chọn vào Báo cáo tháng Mục I.5"
            >
              {isBatchAdding ? 'Đang nạp...' : `Nạp vào Báo cáo tháng (${selectedItemIds.size})`}
            </button>
          </div>
        </div>
      )}

      {/* ─── 8. Modal: Add New Custom Activity ─── */}
      {openAddModal && (
        <div className="union-modal-overlay" onClick={() => setOpenAddModal(false)}>
          <div className="union-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="union-modal-header">
              <h3>Thêm hoạt động Công đoàn mới</h3>
              <button
                type="button"
                className="union-tool-btn"
                style={{ minHeight: 28, padding: '0 8px' }}
                onClick={() => setOpenAddModal(false)}
              >
                Đóng
              </button>
            </div>

            <form onSubmit={handleCreateActivity}>
              <div className="union-modal-body">
                <div className="union-form-group">
                  <label className="union-form-label">Tên hoạt động / Nội dung công tác *</label>
                  <input
                    type="text"
                    required
                    className="union-input"
                    placeholder="VD: Thăm hỏi đoàn viên ốm đau, chúc mừng sinh nhật..."
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                  />
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                  <div className="union-form-group">
                    <label className="union-form-label">Phân hệ nghiệp vụ</label>
                    <select
                      className="union-input"
                      value={newCategory}
                      onChange={(e) => setNewCategory(e.target.value as any)}
                    >
                      <option value="sinh_hoat">1. Sinh hoạt định kỳ & Phí</option>
                      <option value="cham_lo">2. Chăm lo đời sống & Phúc lợi</option>
                      <option value="phong_trao">3. Phong trào thi đua & Thiện nguyện</option>
                      <option value="thi_dua">4. Bồi dưỡng đoàn viên & Khen thưởng</option>
                    </select>
                  </div>

                  <div className="union-form-group">
                    <label className="union-form-label">Ngày thực hiện (DD/MM/YYYY)</label>
                    <input
                      type="text"
                      className="union-input"
                      placeholder="15/11/2026"
                      value={newDate}
                      onChange={(e) => setNewDate(e.target.value)}
                    />
                  </div>
                </div>

                <div className="union-form-group">
                  <label className="union-form-label">Kinh phí chi từ Quỹ công đoàn (nếu có)</label>
                  <input
                    type="number"
                    className="union-input"
                    placeholder="VD: 500000"
                    value={newCost}
                    onChange={(e) => setNewCost(e.target.value)}
                  />
                </div>
              </div>

              <div className="union-modal-footer">
                <button
                  type="button"
                  className="union-tool-btn"
                  onClick={() => setOpenAddModal(false)}
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="union-tool-btn union-tool-btn-primary"
                >
                  Lưu hoạt động
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ─── 9. Modal: Preview Report String ─── */}
      {openPreviewModal && (
        <div className="union-modal-overlay" onClick={() => setOpenPreviewModal(false)}>
          <div className="union-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="union-modal-header">
              <h3>Xem trước chuỗi Công đoàn (Đưa vào Báo cáo tháng Mục I.5)</h3>
              <button
                type="button"
                className="union-tool-btn"
                style={{ minHeight: 28, padding: '0 8px' }}
                onClick={() => setOpenPreviewModal(false)}
              >
                Đóng
              </button>
            </div>

            <div className="union-modal-body">
              <p style={{ margin: 0, fontSize: 13, color: '#475569' }}>
                Đoạn văn này sẽ được đưa vào Mục I.5 của Báo cáo tháng (hoặc sao chép để dán vào file Word):
              </p>
              <textarea
                className="union-modal-textarea"
                value={previewText}
                onChange={(e) => setPreviewText(e.target.value)}
                rows={8}
              />
            </div>

            <div className="union-modal-footer">
              <button
                type="button"
                className="union-tool-btn"
                onClick={() => {
                  navigator.clipboard.writeText(previewText);
                  showToast('Đã sao chép vào bộ nhớ tạm!');
                }}
              >
                Sao chép văn bản
              </button>

              <button
                type="button"
                className="union-tool-btn union-tool-btn-primary"
                onClick={() => {
                  setOpenPreviewModal(false);
                  window.location.href = '/admin/report/';
                }}
              >
                Đến trang Lập Báo cáo tháng
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ─── 10. Modal: Export Word .docx ─── */}
      {openDocxModal && (
        <div className="union-modal-overlay" onClick={() => setOpenDocxModal(false)}>
          <div className="union-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="union-modal-header">
              <h3>Xuất Báo cáo hoạt động Tổ Công đoàn (.docx)</h3>
              <button
                type="button"
                className="union-tool-btn"
                style={{ minHeight: 28, padding: '0 8px' }}
                onClick={() => setOpenDocxModal(false)}
              >
                Đóng
              </button>
            </div>

            <div className="union-modal-body">
              <p style={{ margin: 0, fontSize: 13, color: '#475569' }}>
                Hệ thống sẽ tạo file Word (.docx) chuẩn thể thức văn bản hành chính của Công đoàn Trường ĐH Công nghiệp TP.HCM, tổng hợp toàn bộ tình hình đoàn viên, việc thu nộp phí và các hoạt động trong tháng {selectedMonth}/{selectedYear}.
              </p>

              <div className="union-form-group">
                <label className="union-form-label">Tên Tổ trưởng ký duyệt</label>
                <input
                  type="text"
                  className="union-input"
                  value={signerName}
                  onChange={(e) => setSignerName(e.target.value)}
                />
              </div>

              <div style={{ fontSize: 12.5, color: '#64748b' }}>
                File gồm các mục: Tình hình đoàn viên, Kết quả hoạt động 4 mặt công tác, Kế hoạch tháng tới, Nơi nhận và Chữ ký.
              </div>
            </div>

            <div className="union-modal-footer">
              <button
                type="button"
                className="union-tool-btn"
                onClick={() => setOpenDocxModal(false)}
              >
                Hủy
              </button>
              <button
                type="button"
                className="union-tool-btn union-tool-btn-primary"
                disabled={isExportingDocx}
                onClick={handleDownloadDocx}
              >
                {isExportingDocx ? 'Đang tạo file Word...' : 'Tải file Word (.docx)'}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
