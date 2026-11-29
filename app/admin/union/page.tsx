'use client';

import './union.css';
import { onAuthStateChanged } from 'firebase/auth';
import { addDoc, collection, deleteDoc, doc, getDocs, updateDoc } from 'firebase/firestore';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { getFirebaseAuth, getFirebaseDb } from '@/lib/firebase';
import {
  type UnionActivityItem,
  type UnionMember,
  buildUnionReportString,
  exportUnionReportDocx,
} from '@/lib/union-report-exporter';

export default function UnionPage() {
  const [user, setUser] = useState<any>(null);
  const [selectedYear, setSelectedYear] = useState<number>(2026);
  const [selectedMonth, setSelectedMonth] = useState<number>(11);
  const [currentTab, setCurrentTab] = useState<'all' | 'sinh_hoat' | 'cham_lo' | 'phong_trao' | 'thi_dua'>('all');

  // Role mode: 'member' (Cán bộ / Đoàn viên lập Báo cáo cá nhân) | 'leader' (Tổ trưởng Quản trị & Báo cáo cấp trên)
  const [roleMode, setRoleMode] = useState<'member' | 'leader'>('member');
  const [isApplyingTemplate, setIsApplyingTemplate] = useState(false);

  // Xác thực quyền Tổ trưởng qua Mã PIN
  const [isLeaderAuth, setIsLeaderAuth] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return sessionStorage.getItem('union_leader_auth') === 'true';
  });
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState('');

  // Real data lists (NO sample/mock data)
  const [members, setMembers] = useState<UnionMember[]>([]);
  const [activities, setActivities] = useState<UnionActivityItem[]>([]);
  const [selectedItemIds, setSelectedItemIds] = useState<Set<string>>(new Set());

  // Tracking tasks already added to user's Firebase report tasks
  const [addedTaskKeys, setAddedTaskKeys] = useState<Set<string>>(new Set());
  const [addingId, setAddingId] = useState<string | null>(null);
  const [isBatchAdding, setIsBatchAdding] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Modals
  const [openPreviewModal, setOpenPreviewModal] = useState(false);
  const [previewText, setPreviewText] = useState('');

  // Modal: Add Activity
  const [openAddModal, setOpenAddModal] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newDate, setNewDate] = useState('');
  const [newCategory, setNewCategory] = useState<'sinh_hoat' | 'cham_lo' | 'phong_trao' | 'thi_dua'>('sinh_hoat');
  const [newCost, setNewCost] = useState('');

  // Modal: Add Member
  const [openMemberModal, setOpenMemberModal] = useState(false);
  const [newMemberName, setNewMemberName] = useState('');
  const [newMemberGender, setNewMemberGender] = useState<'Nam' | 'Nữ'>('Nam');
  const [newMemberTitle, setNewMemberTitle] = useState('');
  const [newMemberBirthday, setNewMemberBirthday] = useState('');
  const [newMemberParty, setNewMemberParty] = useState(false);

  // Modal: Export Word
  const [openDocxModal, setOpenDocxModal] = useState(false);
  const [signerName, setSignerName] = useState('Tổ trưởng Tổ Công đoàn');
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

  /* ── 3. Load Real Union Activities from Firestore ── */
  const loadActivities = useCallback(
    async (userId: string, year: number, month: number) => {
      try {
        const colRef = collection(db, 'users', userId, 'union_activities');
        const snap = await getDocs(colRef);
        const list: UnionActivityItem[] = [];

        snap.docs.forEach((d) => {
          const data = d.data();
          if (data.year === year && data.month === month) {
            list.push({
              id: d.id,
              title: data.title,
              date: data.date,
              category: data.category,
              categoryLabel: data.categoryLabel,
              cost: data.cost,
              notes: data.notes,
              status: data.status || 'done',
            });
          }
        });

        // Sắp xếp theo ngày
        list.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
        setActivities(list);
      } catch (err) {
        console.error('Lỗi tải hoạt động công đoàn:', err);
      }
    },
    [db]
  );

  /* ── 4. Load Real Union Members from Firestore ── */
  const loadMembers = useCallback(
    async (userId: string) => {
      try {
        const colRef = collection(db, 'users', userId, 'union_members');
        const snap = await getDocs(colRef);
        const list: UnionMember[] = [];

        snap.docs.forEach((d) => {
          const data = d.data();
          list.push({
            id: d.id,
            name: data.name,
            gender: data.gender || 'Nam',
            title: data.title || '',
            birthday: data.birthday || '',
            paidFee: data.paidFee ?? true,
            isPartyMember: data.isPartyMember ?? false,
          });
        });

        setMembers(list);
      } catch (err) {
        console.error('Lỗi tải danh sách đoàn viên:', err);
      }
    },
    [db]
  );

  useEffect(() => {
    if (user) {
      checkExistingTasks(user.uid);
      loadActivities(user.uid, selectedYear, selectedMonth);
      loadMembers(user.uid);
    }
  }, [user, selectedYear, selectedMonth, checkExistingTasks, loadActivities, loadMembers]);

  /* ── 5. Filtered Activities by Tab ── */
  const filteredActivities = useMemo(() => {
    if (currentTab === 'all') return activities;
    return activities.filter((a) => a.category === currentTab);
  }, [activities, currentTab]);

  /* ── 6. Đoàn viên có sinh nhật trong tháng ── */
  const birthdayMembersThisMonth = useMemo(() => {
    const mStr = `/${String(selectedMonth).padStart(2, '0')}/`;
    return members.filter((m) => m.birthday && m.birthday.includes(mStr));
  }, [members, selectedMonth]);

  /* ── 7. Metrics ── */
  const femaleCount = useMemo(() => members.filter((m) => m.gender === 'Nữ').length, [members]);
  const paidCount = useMemo(() => members.filter((m) => m.paidFee).length, [members]);
  const claimedCount = useMemo(() => {
    return activities.filter((a) => addedTaskKeys.has(a.id) || addedTaskKeys.has(a.title.trim().toLowerCase())).length;
  }, [activities, addedTaskKeys]);

  /* ── 8. Single 1-Click "+ Đưa vào Báo cáo" ── */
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

      showToast('Đã đưa vào Báo cáo tháng Mục I.5!');
    } catch (err) {
      console.error('Lỗi khi nạp công việc:', err);
      showToast('Không thể lưu vào Báo cáo tháng.');
    } finally {
      setAddingId(null);
    }
  };

  /* ── 9. Batch Add ── */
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

  /* ── 10. Toggle Member Fee ── */
  const handleToggleFee = async (memberId: string) => {
    const target = members.find((m) => m.id === memberId);
    if (!target) return;
    const newPaid = !target.paidFee;

    setMembers((prev) =>
      prev.map((m) => (m.id === memberId ? { ...m, paidFee: newPaid } : m))
    );

    if (user) {
      try {
        await updateDoc(doc(db, 'users', user.uid, 'union_members', memberId), {
          paidFee: newPaid,
        });
      } catch (e) {
        console.error('Lỗi cập nhật phí:', e);
      }
    }
  };

  /* ── 11. Create Real Activity ── */
  const handleCreateActivity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;

    const catLabels: Record<string, string> = {
      sinh_hoat: 'Sinh hoạt định kỳ',
      cham_lo: 'Chăm lo đời sống',
      phong_trao: 'Phong trào thi đua',
      thi_dua: 'Thi đua khen thưởng',
    };

    const dateVal = newDate.trim() || `${String(selectedMonth).padStart(2, '0')}/${selectedYear}`;

    const newPayload = {
      title: newTitle.trim(),
      date: dateVal,
      category: newCategory,
      categoryLabel: catLabels[newCategory] || 'Hoạt động công đoàn',
      cost: newCost ? Number(newCost) : null,
      year: selectedYear,
      month: selectedMonth,
      status: 'done',
      createdAt: new Date().toISOString(),
    };

    try {
      if (user) {
        const docRef = await addDoc(collection(db, 'users', user.uid, 'union_activities'), newPayload);
        const newItem: UnionActivityItem = {
          id: docRef.id,
          title: newPayload.title,
          date: newPayload.date,
          category: newPayload.category,
          categoryLabel: newPayload.categoryLabel,
          cost: newPayload.cost || undefined,
          status: 'done',
        };
        setActivities((prev) => [newItem, ...prev]);
      }
      setNewTitle('');
      setNewCost('');
      setNewDate('');
      setOpenAddModal(false);
      showToast('Đã thêm hoạt động công đoàn mới!');
    } catch (err) {
      console.error('Lỗi tạo hoạt động:', err);
      showToast('Không thể lưu hoạt động.');
    }
  };

  /* ── 12. Delete Activity ── */
  const handleDeleteActivity = async (activityId: string) => {
    if (!window.confirm('Bạn có chắc chắn muốn xóa hoạt động công đoàn này?')) return;
    try {
      if (user) {
        await deleteDoc(doc(db, 'users', user.uid, 'union_activities', activityId));
      }
      setActivities((prev) => prev.filter((a) => a.id !== activityId));
      setSelectedItemIds((prev) => {
        const next = new Set(prev);
        next.delete(activityId);
        return next;
      });
      showToast('Đã xóa hoạt động.');
    } catch (err) {
      console.error('Lỗi xóa hoạt động:', err);
      showToast('Không thể xóa hoạt động.');
    }
  };

  /* ── 13. Create Real Member ── */
  const handleCreateMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMemberName.trim()) return;

    const payload = {
      name: newMemberName.trim(),
      gender: newMemberGender,
      title: newMemberTitle.trim(),
      birthday: newMemberBirthday.trim(),
      isPartyMember: newMemberParty,
      paidFee: true,
      createdAt: new Date().toISOString(),
    };

    try {
      if (user) {
        const docRef = await addDoc(collection(db, 'users', user.uid, 'union_members'), payload);
        const newM: UnionMember = {
          id: docRef.id,
          name: payload.name,
          gender: payload.gender,
          title: payload.title,
          birthday: payload.birthday,
          paidFee: payload.paidFee,
          isPartyMember: payload.isPartyMember,
        };
        setMembers((prev) => [...prev, newM]);
      }
      setNewMemberName('');
      setNewMemberTitle('');
      setNewMemberBirthday('');
      setOpenMemberModal(false);
      showToast('Đã thêm đoàn viên mới vào tổ!');
    } catch (err) {
      console.error('Lỗi thêm đoàn viên:', err);
      showToast('Không thể lưu đoàn viên.');
    }
  };

  /* ── 14. Delete Member ── */
  const handleDeleteMember = async (memberId: string) => {
    if (!window.confirm('Xóa đoàn viên này khỏi danh sách tổ?')) return;
    try {
      if (user) {
        await deleteDoc(doc(db, 'users', user.uid, 'union_members', memberId));
      }
      setMembers((prev) => prev.filter((m) => m.id !== memberId));
      showToast('Đã xóa đoàn viên.');
    } catch (e) {
      console.error('Lỗi xóa đoàn viên:', e);
    }
  };

  /* ── 14b. Chuyển đổi vai trò & Xác thực Mã PIN Tổ trưởng ── */
  const handleSelectRole = (mode: 'member' | 'leader') => {
    if (mode === 'member') {
      setRoleMode('member');
    } else {
      if (isLeaderAuth) {
        setRoleMode('leader');
      } else {
        setPinInput('');
        setPinError('');
        setAuthModalOpen(true);
      }
    }
  };

  const handleVerifyPin = (e: React.FormEvent) => {
    e.preventDefault();
    const correctPin = typeof window !== 'undefined' ? (localStorage.getItem('union_leader_pin') || '123456') : '123456';
    if (pinInput.trim() === correctPin) {
      setIsLeaderAuth(true);
      if (typeof window !== 'undefined') {
        sessionStorage.setItem('union_leader_auth', 'true');
      }
      setRoleMode('leader');
      setAuthModalOpen(false);
      showToast('Xác thực quyền Tổ trưởng Công đoàn thành công!');
    } else {
      setPinError('Mã PIN không đúng. Mã mặc định là 123456.');
    }
  };

  const handleLockLeader = () => {
    setIsLeaderAuth(false);
    if (typeof window !== 'undefined') {
      sessionStorage.removeItem('union_leader_auth');
    }
    setRoleMode('member');
    showToast('Đã khóa quyền quản trị. Trở về chế độ Đoàn viên.');
  };

  /* ── 14c. Dọn sạch dữ liệu đoàn viên mẫu (khi cần làm sạch) ── */
  const handleClearAllMembers = async () => {
    if (!window.confirm('CẢNH BÁO: Bạn có chắc chắn muốn xóa toàn bộ danh sách đoàn viên hiện có để dọn sạch dữ liệu mẫu?')) return;
    if (!user) return;
    try {
      const colRef = collection(db, 'users', user.uid, 'union_members');
      const snap = await getDocs(colRef);
      for (const d of snap.docs) {
        await deleteDoc(d.ref);
      }
      setMembers([]);
      showToast('Đã dọn sạch toàn bộ dữ liệu đoàn viên!');
    } catch (err) {
      console.error('Lỗi dọn sạch đoàn viên:', err);
      showToast('Không thể xóa dữ liệu đoàn viên.');
    }
  };

  /* ── 14d. Xóa toàn bộ hoạt động trong tháng đang chọn ── */
  const handleClearMonthlyActivities = async () => {
    if (!window.confirm(`Xóa tất cả ${activities.length} hoạt động của Tháng ${selectedMonth}/${selectedYear}?`)) return;
    if (!user) return;
    try {
      for (const act of activities) {
        await deleteDoc(doc(db, 'users', user.uid, 'union_activities', act.id));
      }
      setActivities([]);
      setSelectedItemIds(new Set());
      showToast(`Đã xóa các hoạt động của Tháng ${selectedMonth}/${selectedYear}.`);
    } catch (err) {
      console.error('Lỗi xóa hoạt động tháng:', err);
      showToast('Không thể xóa hoạt động tháng.');
    }
  };

  /* ── 14e. Dọn sạch sẽ 100% toàn bộ dữ liệu mẫu Công đoàn (Đoàn viên & Hoạt động & Tasks) ── */
  const handleWipeAllUnionData = useCallback(async (skipConfirm = false) => {
    if (!user) return;
    if (!skipConfirm && !window.confirm('CẢNH BÁO: Thao tác này sẽ dọn sạch sẽ 100% toàn bộ dữ liệu mẫu trong Tổ Công đoàn (xóa tất cả đoàn viên, các hoạt động và các mục công đoàn đã nạp vào báo cáo). Bạn có chắc chắn muốn thực hiện?')) {
      return;
    }
    try {
      // 1. Xóa toàn bộ union_members
      const memSnap = await getDocs(collection(db, 'users', user.uid, 'union_members'));
      for (const d of memSnap.docs) {
        await deleteDoc(d.ref);
      }
      // 2. Xóa toàn bộ union_activities
      const actSnap = await getDocs(collection(db, 'users', user.uid, 'union_activities'));
      for (const d of actSnap.docs) {
        await deleteDoc(d.ref);
      }
      // 3. Xóa các task công đoàn mẫu trong tasks
      const taskSnap = await getDocs(collection(db, 'users', user.uid, 'tasks'));
      for (const d of taskSnap.docs) {
        const data = d.data();
        if (data.union_act_id || (data.category === 'cong_doan' && data.description?.includes('Hoạt động Tổ Công đoàn'))) {
          await deleteDoc(d.ref);
        }
      }

      setMembers([]);
      setActivities([]);
      setSelectedItemIds(new Set());
      setAddedTaskKeys(new Set());
      showToast('Đã dọn sạch sẽ 100% toàn bộ dữ liệu mẫu Công đoàn thành công!');
    } catch (err) {
      console.error('Lỗi dọn sạch dữ liệu:', err);
      showToast('Không thể dọn sạch dữ liệu.');
    }
  }, [user, db, showToast]);

  /* ── Tự động dọn sạch qua URL query: ?clean=1 hoặc ?wipe=1 ── */
  useEffect(() => {
    if (typeof window === 'undefined' || !user) return;
    const params = new URLSearchParams(window.location.search);
    if (params.get('clean') === '1' || params.get('reset') === '1' || params.get('wipe') === '1') {
      window.history.replaceState({}, '', '/admin/union/');
      handleWipeAllUnionData(true);
    }
  }, [user, handleWipeAllUnionData]);

  /* ── 14c. Áp dụng bộ Mẫu Hoạt động Công đoàn chuẩn tháng (5 hoạt động cốt lõi) ── */
  const handleApplyMonthlyTemplate = async () => {
    if (!user) return;
    setIsApplyingTemplate(true);
    const mStr = String(selectedMonth).padStart(2, '0');
    const templates: Array<{
      title: string;
      date: string;
      category: 'sinh_hoat' | 'cham_lo' | 'phong_trao' | 'thi_dua';
      categoryLabel: string;
      cost: number | null;
      year: number;
      month: number;
      status: 'done';
      createdAt: string;
    }> = [
      {
        title: `Sinh hoạt Tổ Công đoàn định kỳ tháng ${mStr}/${selectedYear}: Đánh giá công tác và triển khai nhiệm vụ`,
        date: `10/${mStr}/${selectedYear}`,
        category: 'sinh_hoat',
        categoryLabel: 'Sinh hoạt định kỳ',
        cost: null,
        year: selectedYear,
        month: selectedMonth,
        status: 'done',
        createdAt: new Date().toISOString(),
      },
      {
        title: `Thu và hoàn thành nộp Công đoàn phí tháng ${mStr}/${selectedYear}`,
        date: `15/${mStr}/${selectedYear}`,
        category: 'sinh_hoat',
        categoryLabel: 'Sinh hoạt định kỳ',
        cost: null,
        year: selectedYear,
        month: selectedMonth,
        status: 'done',
        createdAt: new Date().toISOString(),
      },
      {
        title: `Thăm hỏi, chăm lo đời sống và nắm bắt tâm tư nguyện vọng đoàn viên tháng ${mStr}/${selectedYear}`,
        date: `18/${mStr}/${selectedYear}`,
        category: 'cham_lo',
        categoryLabel: 'Chăm lo đời sống',
        cost: null,
        year: selectedYear,
        month: selectedMonth,
        status: 'done',
        createdAt: new Date().toISOString(),
      },
      {
        title: `Chúc mừng sinh nhật đoàn viên có ngày sinh trong tháng ${mStr}/${selectedYear}`,
        date: `22/${mStr}/${selectedYear}`,
        category: 'cham_lo',
        categoryLabel: 'Chăm lo đời sống',
        cost: null,
        year: selectedYear,
        month: selectedMonth,
        status: 'done',
        createdAt: new Date().toISOString(),
      },
      {
        title: `Tích cực hưởng ứng và tham gia các phong trào thi đua do Công đoàn Trường phát động`,
        date: `25/${mStr}/${selectedYear}`,
        category: 'phong_trao',
        categoryLabel: 'Phong trào thi đua',
        cost: null,
        year: selectedYear,
        month: selectedMonth,
        status: 'done',
        createdAt: new Date().toISOString(),
      },
    ];

    try {
      const addedItems: UnionActivityItem[] = [];
      for (const t of templates) {
        const docRef = await addDoc(collection(db, 'users', user.uid, 'union_activities'), t);
        addedItems.push({
          id: docRef.id,
          title: t.title,
          date: t.date,
          category: t.category,
          categoryLabel: t.categoryLabel,
          status: 'done',
        });
      }
      setActivities((prev) => [...addedItems, ...prev]);
      showToast(`Đã áp dụng mẫu 5 hoạt động công đoàn chuẩn cho tháng ${selectedMonth}/${selectedYear}!`);
    } catch (err) {
      console.error('Lỗi áp dụng mẫu:', err);
      showToast('Không thể áp dụng mẫu hoạt động.');
    } finally {
      setIsApplyingTemplate(false);
    }
  };

  /* ── 15. Export Word .docx ── */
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

  /* ── 16. Preview String ── */
  const handleOpenPreview = () => {
    const list = selectedItemIds.size > 0 ? activities.filter((a) => selectedItemIds.has(a.id)) : activities;
    setPreviewText(buildUnionReportString(list));
    setOpenPreviewModal(true);
  };

  return (
    <section className={`union-container ${roleMode === 'leader' ? 'leader-mode' : 'member-mode'}`}>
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
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <h1>Tổ Công đoàn</h1>
            {roleMode === 'leader' ? (
              <span className="union-leader-indicator">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor">
                  <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
                </svg>
                Quyền Tổ trưởng
              </span>
            ) : (
              <span className="union-member-indicator">
                Góc nhìn Đoàn viên / Cán bộ
              </span>
            )}
          </div>

          {/* Cụm chuyển vai trò: Cán bộ/Đoàn viên vs Tổ trưởng có xác thực */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <div className="union-role-toggle" title="Chọn vai trò tác nghiệp">
              <button
                type="button"
                className={`union-role-btn ${roleMode === 'member' ? 'active' : ''}`}
                onClick={() => handleSelectRole('member')}
              >
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                  <circle cx="12" cy="7" r="4" />
                </svg>
                Đoàn viên / Cán bộ
              </button>
              <button
                type="button"
                className={`union-role-btn ${roleMode === 'leader' ? 'leader-active' : ''}`}
                onClick={() => handleSelectRole('leader')}
              >
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                  <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                </svg>
                Tổ trưởng Công đoàn {isLeaderAuth ? '✓' : '🔒'}
              </button>
            </div>

            {roleMode === 'leader' && (
              <button
                type="button"
                className="union-lock-btn"
                onClick={handleLockLeader}
                title="Khóa quyền quản trị và trở về chế độ Đoàn viên"
              >
                Khóa quyền
              </button>
            )}
          </div>
        </div>

        <div className="union-header-tools">
          {(members.length > 0 || activities.length > 0) && (
            <button
              type="button"
              className="union-danger-btn"
              onClick={() => handleWipeAllUnionData(false)}
              title="Dọn sạch sẽ 100% toàn bộ đoàn viên và hoạt động mẫu trong tài khoản"
              style={{ fontWeight: 700 }}
            >
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
              </svg>
              Dọn sạch toàn bộ dữ liệu mẫu
            </button>
          )}

          {roleMode === 'leader' ? (
            <>
              <button
                type="button"
                className="union-tool-btn"
                onClick={() => setOpenAddModal(true)}
                title="Thêm một hoạt động công đoàn mới của tổ"
              >
                + Thêm hoạt động
              </button>

              <button
                type="button"
                className="union-tool-btn"
                onClick={handleApplyMonthlyTemplate}
                disabled={isApplyingTemplate}
                title="Tự động nạp bộ 5 hoạt động công đoàn chuẩn mực của tháng"
              >
                {isApplyingTemplate ? 'Đang nạp...' : `Mẫu hoạt động tháng ${selectedMonth}`}
              </button>

              <button
                type="button"
                className="union-tool-btn union-tool-btn-primary"
                onClick={() => setOpenDocxModal(true)}
                title="Xuất Báo cáo hoạt động Công đoàn (.docx) nộp Công đoàn Trường"
              >
                Xuất Báo cáo (.docx)
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                className="union-tool-btn"
                onClick={handleOpenPreview}
                disabled={activities.length === 0}
                title="Xem trước chuỗi văn bản nạp vào Báo cáo tháng Mục I.5"
              >
                Xem chuỗi Báo cáo
              </button>

              <Link
                href="/admin/report/"
                className="union-tool-btn union-tool-btn-primary"
                title="Chuyển sang trang Lập Báo cáo tháng cá nhân"
              >
                Báo cáo tháng cá nhân &rarr;
              </Link>
            </>
          )}
        </div>
      </header>

      {/* ─── Banner Hướng dẫn Quy trình theo Vai trò ─── */}
      <div className={`union-process-hint ${roleMode === 'leader' ? 'leader' : ''}`}>
        {roleMode === 'member' ? (
          <div>
            <b>Không gian Đoàn viên / Cán bộ:</b> Bạn có thể xem lịch hoạt động công đoàn của tổ trong tháng, sau đó tích chọn các hoạt động đã tham gia và bấm <b>+ Đưa vào Báo cáo</b> để tự động nạp vào Mục 5 (Công tác Đảng &amp; Đoàn thể) trong Báo cáo tháng cá nhân của bạn.
          </div>
        ) : (
          <div>
            <b>Bàn làm việc Tổ trưởng Công đoàn:</b> Đã xác thực quyền điều hành. Bạn có toàn quyền điểm danh thu nộp Công đoàn phí, quản trị đoàn viên, ban hành các hoạt động của tổ và <b>Xuất file Word Báo cáo (.docx)</b> nộp Ban Thường vụ Công đoàn Trường.
          </div>
        )}
      </div>

      {/* ─── 2. KPI Summary Cards ─── */}
      <div className="union-kpi-grid">
        <div
          className="union-kpi-card"
          style={{ cursor: 'pointer' }}
          onClick={() => setCurrentTab('sinh_hoat')}
          title="Nhấp để xem Bảng danh sách đoàn viên"
        >
          <span className="union-kpi-label">Tổng đoàn viên</span>
          <span className="union-kpi-val">{members.length} đồng chí</span>
          <span className="union-kpi-sub">
            {members.length > 0
              ? `Nữ: ${femaleCount} | Nam: ${members.length - femaleCount}`
              : 'Chưa có danh sách (Nhấp xem tab Đoàn viên)'}
          </span>
        </div>

        <div
          className="union-kpi-card"
          style={{ cursor: 'pointer' }}
          onClick={() => setCurrentTab('sinh_hoat')}
          title="Nhấp để xem tình hình đóng Công đoàn phí"
        >
          <span className="union-kpi-label">Công đoàn phí tháng {selectedMonth}</span>
          <span className="union-kpi-val">{paidCount}/{members.length}</span>
          <span className="union-kpi-sub" style={{ color: paidCount === members.length && members.length > 0 ? '#10b981' : '#f59e0b' }}>
            {members.length === 0
              ? 'Chưa có đoàn viên'
              : paidCount === members.length
              ? 'Hoàn thành 100%'
              : `Còn ${members.length - paidCount} chưa nộp`}
          </span>
        </div>

        <div className="union-kpi-card">
          <span className="union-kpi-label">Sinh nhật tháng {selectedMonth}</span>
          <span className="union-kpi-val">{birthdayMembersThisMonth.length} đoàn viên</span>
          <span className="union-kpi-sub" style={{ color: '#64748b' }}>
            {birthdayMembersThisMonth.length > 0
              ? birthdayMembersThisMonth.map((m) => m.name.split(' ').pop()).join(', ')
              : 'Không có trong tháng'}
          </span>
        </div>

        <div className="union-kpi-card">
          <span className="union-kpi-label">Đã nạp vào Báo cáo cá nhân</span>
          <span className="union-kpi-val">{claimedCount}/{activities.length}</span>
          <span className="union-kpi-sub">
            <Link href="/admin/report/" style={{ color: '#b91c1c', textDecoration: 'underline' }}>
              Mục 5 Báo cáo tháng &rarr;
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
          1. Danh sách đoàn viên &amp; Phí
          <span className="union-tab-badge">
            {members.length > 0 ? `${members.length} đoàn viên` : activities.filter((a) => a.category === 'sinh_hoat').length}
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

      {/* ─── 5. Member & Fee Tracker (Tab 1) ─── */}
      {currentTab === 'sinh_hoat' && (
        <div className="union-table-wrap">
          <div style={{ padding: '10px 14px', background: '#f8fafc', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
            <div>
              <span style={{ fontSize: 13, fontWeight: 700, color: '#0f172a' }}>
                Danh sách theo dõi đóng Công đoàn phí tháng {selectedMonth}/{selectedYear}
              </span>
              <span style={{ fontSize: 11.5, color: '#64748b', marginLeft: 8 }}>
                {roleMode === 'leader' ? '(Chế độ quản trị: Nhấp trạng thái để cập nhật phí)' : '(Chế độ tra cứu danh bạ)'}
              </span>
            </div>
            {roleMode === 'leader' && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                {members.length > 0 && (
                  <button
                    type="button"
                    className="union-danger-btn"
                    onClick={handleClearAllMembers}
                    title="Xóa toàn bộ đoàn viên mẫu hiện có để nhập dữ liệu mới"
                  >
                    Dọn sạch danh bạ
                  </button>
                )}
                <button
                  type="button"
                  className="union-tool-btn union-tool-btn-primary"
                  style={{ minHeight: 30, padding: '0 12px', fontSize: 12 }}
                  onClick={() => setOpenMemberModal(true)}
                >
                  + Thêm đoàn viên
                </button>
              </div>
            )}
          </div>

          {members.length === 0 ? (
            <div style={{ padding: '36px 16px', textAlign: 'center', color: '#64748b', fontSize: 13, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
              <span style={{ fontWeight: 600, color: '#334155' }}>Chưa có danh sách đoàn viên trong tổ.</span>
              <span style={{ maxWidth: 450, fontSize: 12.5, lineHeight: 1.5 }}>
                {roleMode === 'leader'
                  ? 'Bấm nút "+ Thêm đoàn viên" bên trên để thêm từng nhân sự chính thức của tổ vào hệ thống quản lý.'
                  : 'Tổ trưởng Công đoàn chưa khởi tạo danh sách đoàn viên. Vui lòng liên hệ Tổ trưởng để cập nhật.'}
              </span>
              {roleMode === 'leader' && (
                <button
                  type="button"
                  className="union-tool-btn union-tool-btn-primary"
                  onClick={() => setOpenMemberModal(true)}
                  style={{ marginTop: 4 }}
                >
                  + Thêm đoàn viên mới
                </button>
              )}
            </div>
          ) : (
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
                  {roleMode === 'leader' && <th style={{ width: 40 }}></th>}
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
                      {roleMode === 'leader' ? (
                        <button
                          type="button"
                          onClick={() => handleToggleFee(m.id)}
                          title="Nhấp để chuyển trạng thái nộp phí"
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
                      ) : (
                        <span
                          style={{
                            display: 'inline-block',
                            padding: '4px 10px',
                            borderRadius: 6,
                            fontSize: 12,
                            fontWeight: 600,
                            background: m.paidFee ? '#f0fdf4' : '#fef2f2',
                            color: m.paidFee ? '#16a34a' : '#dc2626',
                          }}
                        >
                          {m.paidFee ? 'Đã nộp' : 'Chưa nộp'}
                        </span>
                      )}
                    </td>
                    {roleMode === 'leader' && (
                      <td style={{ textAlign: 'center' }}>
                        <button
                          type="button"
                          onClick={() => handleDeleteMember(m.id)}
                          style={{ background: 'transparent', border: 'none', color: '#94a3b8', cursor: 'pointer', fontSize: 14 }}
                          title="Xóa đoàn viên"
                        >
                          &times;
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* ─── 6. Activities List ─── */}
      <div className="union-list">
        {filteredActivities.length === 0 ? (
          <div
            style={{
              background: '#ffffff',
              border: '1px dashed #cbd5e1',
              borderRadius: 12,
              padding: '36px 20px',
              textAlign: 'center',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: 12,
            }}
          >
            <div style={{ fontWeight: 700, fontSize: 15, color: '#0f172a' }}>
              Chưa có hoạt động công đoàn nào trong Tháng {selectedMonth}/{selectedYear}
            </div>
            <div style={{ fontSize: 13, color: '#64748b', maxWidth: 520, lineHeight: 1.5 }}>
              Bạn có thể sử dụng <b>Mẫu chuẩn 5 hoạt động định kỳ</b> (Sinh hoạt tổ, đóng công đoàn phí, chăm lo sinh nhật, thi đua) để nạp nhanh chỉ với 1 click, hoặc tự tạo hoạt động mới.
            </div>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'center', marginTop: 4 }}>
              <button
                type="button"
                className="union-tool-btn union-tool-btn-primary"
                onClick={handleApplyMonthlyTemplate}
                disabled={isApplyingTemplate}
              >
                {isApplyingTemplate ? 'Đang nạp...' : `Áp dụng mẫu 5 hoạt động chuẩn Tháng ${selectedMonth}`}
              </button>
              {roleMode === 'leader' && (
                <button
                  type="button"
                  className="union-tool-btn"
                  onClick={() => setOpenAddModal(true)}
                >
                  + Thêm hoạt động tùy chỉnh
                </button>
              )}
            </div>
          </div>
        ) : (
          filteredActivities.map((act) => {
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
                    Phân loại báo cáo: Mục 5 (Công tác Đảng viên, Đoàn thể, Công đoàn & các hoạt động khác)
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

                  {roleMode === 'leader' && (
                    <button
                      type="button"
                      onClick={() => handleDeleteActivity(act.id)}
                      style={{
                        background: 'transparent',
                        border: 'none',
                        color: '#94a3b8',
                        cursor: 'pointer',
                        fontSize: 16,
                        padding: '4px',
                      }}
                      title="Xóa hoạt động này"
                    >
                      &times;
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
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

      {/* ─── 8. Modal: Add New Activity ─── */}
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
                    placeholder="VD: Họp sinh hoạt tổ định kỳ, Thăm hỏi đoàn viên ốm đau..."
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

      {/* ─── 9. Modal: Add New Member ─── */}
      {openMemberModal && (
        <div className="union-modal-overlay" onClick={() => setOpenMemberModal(false)}>
          <div className="union-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="union-modal-header">
              <h3>Thêm Đoàn viên vào Tổ Công đoàn</h3>
              <button
                type="button"
                className="union-tool-btn"
                style={{ minHeight: 28, padding: '0 8px' }}
                onClick={() => setOpenMemberModal(false)}
              >
                Đóng
              </button>
            </div>

            <form onSubmit={handleCreateMember}>
              <div className="union-modal-body">
                <div className="union-form-group">
                  <label className="union-form-label">Họ và tên đoàn viên *</label>
                  <input
                    type="text"
                    required
                    className="union-input"
                    placeholder="VD: Nguyễn Văn A"
                    value={newMemberName}
                    onChange={(e) => setNewMemberName(e.target.value)}
                  />
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                  <div className="union-form-group">
                    <label className="union-form-label">Giới tính</label>
                    <select
                      className="union-input"
                      value={newMemberGender}
                      onChange={(e) => setNewMemberGender(e.target.value as any)}
                    >
                      <option value="Nam">Nam</option>
                      <option value="Nữ">Nữ</option>
                    </select>
                  </div>

                  <div className="union-form-group">
                    <label className="union-form-label">Ngày sinh (DD/MM/YYYY)</label>
                    <input
                      type="text"
                      className="union-input"
                      placeholder="15/11/1990"
                      value={newMemberBirthday}
                      onChange={(e) => setNewMemberBirthday(e.target.value)}
                    />
                  </div>
                </div>

                <div className="union-form-group">
                  <label className="union-form-label">Chức vụ / Vị trí công tác</label>
                  <input
                    type="text"
                    className="union-input"
                    placeholder="VD: Chuyên viên Truyền thông, Kỹ thuật viên..."
                    value={newMemberTitle}
                    onChange={(e) => setNewMemberTitle(e.target.value)}
                  />
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 4 }}>
                  <input
                    type="checkbox"
                    id="partyMember"
                    checked={newMemberParty}
                    onChange={(e) => setNewMemberParty(e.target.checked)}
                    style={{ width: 16, height: 16, accentColor: '#b91c1c' }}
                  />
                  <label htmlFor="partyMember" style={{ fontSize: 13, color: '#334155', cursor: 'pointer' }}>
                    Đã là Đảng viên Đảng Cộng sản Việt Nam
                  </label>
                </div>
              </div>

              <div className="union-modal-footer">
                <button
                  type="button"
                  className="union-tool-btn"
                  onClick={() => setOpenMemberModal(false)}
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="union-tool-btn union-tool-btn-primary"
                >
                  Lưu đoàn viên
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ─── 10. Modal: Preview Report String ─── */}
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

      {/* ─── 11. Modal: Export Word .docx ─── */}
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
      {/* ─── 12. Modal: Xác thực Quyền Tổ trưởng Công đoàn ─── */}
      {authModalOpen && (
        <div className="union-modal-overlay" onClick={() => setAuthModalOpen(false)}>
          <div className="union-modal-card" style={{ maxWidth: 420 }} onClick={(e) => e.stopPropagation()}>
            <div className="union-modal-header" style={{ borderBottom: '1px solid #fecaca', background: '#fff5f5' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#b91c1c" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                  <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                </svg>
                <h3 className="union-modal-title" style={{ color: '#991b1b', margin: 0, fontSize: 16 }}>Xác thực Quyền Tổ trưởng</h3>
              </div>
              <button
                type="button"
                className="union-tool-btn"
                style={{ minHeight: 28, padding: '0 8px' }}
                onClick={() => setAuthModalOpen(false)}
              >
                &times;
              </button>
            </div>

            <form onSubmit={handleVerifyPin} style={{ padding: '20px 22px', display: 'flex', flexDirection: 'column', gap: 14 }}>
              <p style={{ margin: 0, fontSize: 13, color: '#475569', lineHeight: 1.5 }}>
                Chế độ <b>Tổ trưởng Công đoàn</b> cho phép điểm danh đoàn phí, quản trị nhân sự và xuất Báo cáo văn bản chính thức nộp Công đoàn Trường. Vui lòng nhập Mã PIN bảo mật để kích hoạt quyền điều hành.
              </p>

              <div className="union-auth-pin-box">
                <input
                  type="password"
                  maxLength={6}
                  autoFocus
                  className="union-pin-input"
                  placeholder="••••••"
                  value={pinInput}
                  onChange={(e) => {
                    setPinInput(e.target.value);
                    setPinError('');
                  }}
                />
                <span style={{ fontSize: 12, color: '#64748b' }}>
                  Mã PIN quản trị mặc định: <b>123456</b>
                </span>
                {pinError && (
                  <span style={{ fontSize: 12.5, color: '#dc2626', fontWeight: 600 }}>
                    {pinError}
                  </span>
                )}
              </div>

              <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', paddingTop: 10, borderTop: '1px solid #f1f5f9' }}>
                <button
                  type="button"
                  className="union-tool-btn"
                  onClick={() => setAuthModalOpen(false)}
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="union-tool-btn union-tool-btn-primary"
                  style={{ background: '#b91c1c', borderColor: '#b91c1c', fontWeight: 700 }}
                  disabled={!pinInput.trim()}
                >
                  Xác nhận mở quyền
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}
