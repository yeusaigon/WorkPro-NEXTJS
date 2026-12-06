'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { getFirebaseAuth } from '@/lib/firebase';
import { ADMIN_GATE_PATH } from '@/lib/admin-auth-guard';
import { extractFirebaseErrorCode } from '@/app/components/IccGateShell';
import { useAppNotify } from '@/app/components/AppNotificationProvider';
import {
  DEFAULT_IUH_UNITS,
  subscribeIuhUnitsDirectory,
  type IuhUnitItem,
} from '@/lib/iuh-units-service';
import {
  DEFAULT_STAFF_MODULES,
  STAFF_DOMAIN,
  STAFF_MODULE_OPTIONS,
  STAFF_ROLE_LABELS,
  deleteStaffDirectoryEntry,
  evaluatePasswordStrength,
  fetchAllStaffUsers,
  generateInitialPassword,
  isValidIuhStaffEmail,
  normalizeStaffEmail,
  provisionStaffUser,
  sendStaffPasswordReset,
  suggestEmailLocalFromName,
  syncLocalDraftsToDirectory,
  updateStaffDirectoryProfile,
  upsertStaffDirectoryRecord,
  type IccStaffRecord,
  type StaffModuleScope,
  type StaffRole,
} from '@/lib/staff-management-service';

interface HandoutSummary {
  fullName: string;
  email: string;
  password: string;
  mustChangePassword: boolean;
  rulesBlocked: boolean;
}

const FIRESTORE_STAFF_RULE_SNIPPET = `    function staffDocPath() {
      return /databases/$(database)/documents/icc_staff_users/$(request.auth.token.email.lower());
    }

    function isStaffAccountDisabled() {
      return request.auth.token.email != null
        && exists(staffDocPath())
        && get(staffDocPath()).data.status == 'disabled';
    }

    // Thay trong isIccStaff(): thêm && !isStaffAccountDisabled() cho password user
    match /icc_staff_users/{staffEmail} {
      allow read: if isSuperAdmin() || (
        request.auth != null
        && request.auth.token.email != null
        && request.auth.token.email.lower() == staffEmail
      );
      allow create, delete: if isSuperAdmin();
      allow update: if isSuperAdmin() || (
        request.auth != null
        && request.auth.token.email != null
        && request.auth.token.email.lower() == staffEmail
        && request.resource.data.diff(resource.data).affectedKeys().hasOnly([
          'uid', 'mustChangePassword', 'passwordChangedAt', 'lastLoginAt', 'updatedAt', 'fullName'
        ])
        && request.resource.data.status == resource.data.status
        && request.resource.data.role == resource.data.role
        && request.resource.data.email == resource.data.email
      );
    }`;

function formatDateTimeShort(iso: string | null | undefined): string {
  if (!iso) return 'Chưa có';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Chưa có';
  return d.toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function SystemAdminUsersPage() {
  const appNotify = useAppNotify();

  const [users, setUsers] = useState<IccStaffRecord[]>([]);
  const [iuhUnits, setIuhUnits] = useState<IuhUnitItem[]>(DEFAULT_IUH_UNITS);
  const [loading, setLoading] = useState(true);
  const [rulesBlocked, setRulesBlocked] = useState(false);

  // Filters
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'disabled' | 'pending_pw'>('all');

  // Create form state
  const [createExpanded, setCreateExpanded] = useState(true);
  const [fullName, setFullName] = useState('');
  const [emailInput, setEmailInput] = useState('');
  const [emailManuallyEdited, setEmailManuallyEdited] = useState(false);
  const [allowExternalDomain, setAllowExternalDomain] = useState(false);
  const [department, setDepartment] = useState('Trung tâm Thông tin - Truyền thông (ICC)');
  const [password, setPassword] = useState(() => generateInitialPassword(10));
  const [showPassword, setShowPassword] = useState(true);
  const [role, setRole] = useState<StaffRole>('staff');
  const [modules, setModules] = useState<StaffModuleScope[]>(DEFAULT_STAFF_MODULES);
  const [mustChangePassword, setMustChangePassword] = useState(true);
  const [note, setNote] = useState('');
  const [creating, setCreating] = useState(false);
  const [existingEmailOffer, setExistingEmailOffer] = useState<string | null>(null);

  // Handout Modal (1-time display after creation)
  const [handout, setHandout] = useState<HandoutSummary | null>(null);

  // Edit Modal
  const [editingUser, setEditingUser] = useState<IccStaffRecord | null>(null);
  const [editFullName, setEditFullName] = useState('');
  const [editDepartment, setEditDepartment] = useState('');
  const [editRole, setEditRole] = useState<StaffRole>('staff');
  const [editModules, setEditModules] = useState<StaffModuleScope[]>([]);
  const [editMustChangePassword, setEditMustChangePassword] = useState(false);
  const [editNote, setEditNote] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  const [busyEmail, setBusyEmail] = useState<string | null>(null);
  const [syncingDrafts, setSyncingDrafts] = useState(false);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchAllStaffUsers();
      setUsers(res.items);
      setRulesBlocked(res.rulesBlocked);
    } catch (err) {
      appNotify.toast.error(
        err instanceof Error ? err.message : 'Không tải được danh sách người dùng từ Firestore.'
      );
    } finally {
      setLoading(false);
    }
  }, [appNotify]);

  useEffect(() => {
    let active = true;
    const unsubUnits = subscribeIuhUnitsDirectory((list) => {
      setIuhUnits(list.filter((u) => u.active));
    });
    fetchAllStaffUsers()
      .then((res) => {
        if (!active) return;
        setUsers(res.items);
        setRulesBlocked(res.rulesBlocked);
      })
      .catch((err) => {
        if (!active) return;
        appNotify.toast.error(
          err instanceof Error ? err.message : 'Không tải được danh sách người dùng từ Firestore.'
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
      unsubUnits();
    };
  }, [appNotify]);

  const handleFullNameChange = (value: string) => {
    setFullName(value);
    if (!emailManuallyEdited) {
      const local = suggestEmailLocalFromName(value);
      setEmailInput(local ? `${local}${STAFF_DOMAIN}` : '');
    }
  };

  const handleEmailChange = (value: string) => {
    setEmailManuallyEdited(true);
    setEmailInput(value);
    setExistingEmailOffer(null);
  };

  const toggleCreateModule = (modId: StaffModuleScope) => {
    setModules((prev) =>
      prev.includes(modId) ? prev.filter((item) => item !== modId) : [...prev, modId]
    );
  };

  const toggleEditModule = (modId: StaffModuleScope) => {
    setEditModules((prev) =>
      prev.includes(modId) ? prev.filter((item) => item !== modId) : [...prev, modId]
    );
  };

  const normalizedPreviewEmail = normalizeStaffEmail(emailInput);
  const passwordStrength = useMemo(() => evaluatePasswordStrength(password), [password]);

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setExistingEmailOffer(null);

    const cleanEmail = normalizeStaffEmail(emailInput);
    if (!fullName.trim()) {
      appNotify.toast.warn('Vui lòng nhập họ và tên chuyên viên.');
      return;
    }
    if (!isValidIuhStaffEmail(cleanEmail, allowExternalDomain)) {
      appNotify.toast.warn('Email phải có định dạng hoten@iuh.edu.vn.');
      return;
    }
    if (password.length < 6) {
      appNotify.toast.warn('Mật khẩu cấp ban đầu phải có tối thiểu 6 ký tự.');
      return;
    }

    setCreating(true);
    try {
      const actorEmail = getFirebaseAuth().currentUser?.email || 'super-admin@icc';
      const createdPass = password;
      const result = await provisionStaffUser(
        {
          email: cleanEmail,
          fullName: fullName.trim(),
          department,
          password: createdPass,
          role,
          modules,
          mustChangePassword,
          note,
          allowExternalDomain,
        },
        actorEmail
      );

      setRulesBlocked(result.rulesBlocked);
      setUsers((prev) => [
        result.record,
        ...prev.filter((item) => item.email !== result.record.email),
      ]);

      setHandout({
        fullName: result.record.fullName,
        email: result.record.email,
        password: createdPass,
        mustChangePassword: result.record.mustChangePassword,
        rulesBlocked: result.rulesBlocked,
      });

      appNotify.toast.success(`Đã cấp tài khoản ${result.record.email} thành công.`);

      // Reset form cho người tiếp theo
      setFullName('');
      setEmailInput('');
      setEmailManuallyEdited(false);
      setNote('');
      setPassword(generateInitialPassword(10));
    } catch (err) {
      const code = extractFirebaseErrorCode(err);
      if (code === 'auth/email-already-in-use') {
        setExistingEmailOffer(cleanEmail);
        appNotify.toast.warn(
          `Email ${cleanEmail} đã tồn tại trên Firebase Auth. Bạn có thể ghi nhận vào danh bạ hoặc gửi email đặt lại mật khẩu.`
        );
      } else if (code === 'auth/weak-password') {
        appNotify.toast.error('Mật khẩu quá yếu theo yêu cầu bảo mật Firebase (tối thiểu 6 ký tự).');
      } else if (code === 'auth/invalid-email') {
        appNotify.toast.error('Địa chỉ email không hợp lệ.');
      } else if (code === 'auth/operation-not-allowed') {
        appNotify.toast.error('Phương thức Email/Password chưa được bật trên Firebase Console.');
      } else {
        appNotify.toast.error(
          err instanceof Error ? err.message : 'Không thể tạo tài khoản người dùng lúc này.'
        );
      }
    } finally {
      setCreating(false);
    }
  };

  const handleAttachExistingEmail = async () => {
    if (!existingEmailOffer) return;
    setCreating(true);
    try {
      const actorEmail = getFirebaseAuth().currentUser?.email || 'super-admin@icc';
      const saved = await upsertStaffDirectoryRecord({
        email: existingEmailOffer,
        uid: '',
        fullName: fullName.trim() || existingEmailOffer.split('@')[0],
        department: department.trim() || 'Trung tâm Thông tin - Truyền thông (ICC)',
        role,
        modules,
        status: 'active',
        mustChangePassword,
        passwordChangedAt: null,
        lastLoginAt: null,
        createdBy: actorEmail,
        note: note.trim() || 'Đồng bộ từ tài khoản Firebase Auth có sẵn',
      });
      setUsers((prev) => [saved, ...prev.filter((item) => item.email !== saved.email)]);
      setExistingEmailOffer(null);
      appNotify.toast.success(`Đã ghi nhận ${saved.email} vào danh bạ quản trị.`);
    } catch (err) {
      appNotify.toast.error(
        err instanceof Error
          ? err.message
          : 'Không thể ghi danh bạ (kiểm tra đã cập nhật firestore.rules chưa).'
      );
    } finally {
      setCreating(false);
    }
  };

  const handleSyncLocalDrafts = async () => {
    setSyncingDrafts(true);
    try {
      const actorEmail = getFirebaseAuth().currentUser?.email || 'super-admin@icc';
      const count = await syncLocalDraftsToDirectory(actorEmail);
      await loadUsers();
      appNotify.toast.success(
        count > 0
          ? `Đã đồng bộ ${count} tài khoản lên Firestore icc_staff_users.`
          : 'Danh bạ Firestore đã sẵn sàng và đồng bộ.'
      );
    } catch {
      appNotify.toast.error(
        'Vẫn chưa ghi được icc_staff_users. Hãy kiểm tra bạn đã Publish file firestore.rules mới trên Firebase Console chưa.'
      );
    } finally {
      setSyncingDrafts(false);
    }
  };

  const handleCopyText = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      appNotify.toast.success(`Đã sao chép ${label}.`);
    } catch {
      appNotify.toast.warn('Trình duyệt chặn clipboard tự động, vui lòng bôi đen và copy thủ công.');
    }
  };

  const handleToggleStatus = async (item: IccStaffRecord) => {
    const nextStatus = item.status === 'disabled' ? 'active' : 'disabled';
    const ok = await appNotify.confirm({
      title: nextStatus === 'disabled' ? 'Xác nhận khóa tài khoản' : 'Mở khóa tài khoản',
      message:
        nextStatus === 'disabled'
          ? `Tạm khóa tài khoản ${item.email}? Người dùng này sẽ bị chặn đăng nhập và không thể đọc/ghi dữ liệu nghiệp vụ cho đến khi mở lại.`
          : `Mở khóa lại quyền truy cập cho ${item.email}?`,
      confirmLabel: nextStatus === 'disabled' ? 'Khóa tài khoản' : 'Mở khóa',
      tone: nextStatus === 'disabled' ? 'danger' : 'primary',
    });
    if (!ok) return;

    setBusyEmail(item.email);
    try {
      await updateStaffDirectoryProfile(item.email, { status: nextStatus });
      setUsers((prev) =>
        prev.map((u) => (u.email === item.email ? { ...u, status: nextStatus } : u))
      );
      appNotify.toast.success(
        nextStatus === 'disabled'
          ? `Đã tạm khóa ${item.email}.`
          : `Đã kích hoạt lại ${item.email}.`
      );
    } catch (err) {
      appNotify.toast.error(
        err instanceof Error ? err.message : 'Không cập nhật được trạng thái tài khoản.'
      );
    } finally {
      setBusyEmail(null);
    }
  };

  const handleSendResetEmail = async (item: IccStaffRecord) => {
    const ok = await appNotify.confirm({
      title: 'Gửi email đặt lại mật khẩu',
      message: `Gửi email chứa liên kết tự đặt lại mật khẩu từ Firebase Auth tới ${item.email}?`,
      confirmLabel: 'Gửi email',
    });
    if (!ok) return;

    setBusyEmail(item.email);
    try {
      await sendStaffPasswordReset(item.email);
      appNotify.toast.success(`Đã gửi email đặt lại mật khẩu tới ${item.email}.`);
    } catch (err) {
      appNotify.toast.error(
        err instanceof Error ? err.message : 'Không thể gửi email đặt lại mật khẩu.'
      );
    } finally {
      setBusyEmail(null);
    }
  };

  const handleDeleteEntry = async (item: IccStaffRecord) => {
    const ok = await appNotify.confirm({
      title: 'Xóa khỏi danh bạ quản trị',
      message: `Xóa ${item.fullName} (${item.email}) khỏi danh bạ quản trị? Lưu ý: thao tác này xóa hồ sơ danh bạ trên Firestore; để xóa hoàn toàn UID khỏi Firebase Auth bạn thực hiện thêm trong Firebase Console > Authentication.`,
      confirmLabel: 'Xóa danh bạ',
      tone: 'danger',
    });
    if (!ok) return;

    setBusyEmail(item.email);
    try {
      await deleteStaffDirectoryEntry(item.email);
      setUsers((prev) => prev.filter((u) => u.email !== item.email));
      appNotify.toast.success(`Đã xóa ${item.email} khỏi danh bạ.`);
    } catch (err) {
      appNotify.toast.error(err instanceof Error ? err.message : 'Lỗi khi xóa hồ sơ danh bạ.');
    } finally {
      setBusyEmail(null);
    }
  };

  const openEditModal = (item: IccStaffRecord) => {
    setEditingUser(item);
    setEditFullName(item.fullName || '');
    setEditDepartment(item.department || '');
    setEditRole(item.role || 'staff');
    setEditModules(Array.isArray(item.modules) ? item.modules : DEFAULT_STAFF_MODULES);
    setEditMustChangePassword(Boolean(item.mustChangePassword));
    setEditNote(item.note || '');
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    if (!editFullName.trim()) {
      appNotify.toast.warn('Họ và tên không được để trống.');
      return;
    }

    setSavingEdit(true);
    try {
      const updates = {
        fullName: editFullName.trim(),
        department: editDepartment.trim() || 'Trung tâm Thông tin - Truyền thông (ICC)',
        role: editRole,
        modules: editModules,
        mustChangePassword: editMustChangePassword,
        note: editNote.trim(),
      };
      await updateStaffDirectoryProfile(editingUser.email, updates);
      setUsers((prev) =>
        prev.map((u) => (u.email === editingUser.email ? { ...u, ...updates } : u))
      );
      setEditingUser(null);
      appNotify.toast.success(`Đã cập nhật thông tin & quyền hạn cho ${editingUser.email}.`);
    } catch (err) {
      appNotify.toast.error(err instanceof Error ? err.message : 'Không thể lưu thay đổi.');
    } finally {
      setSavingEdit(false);
    }
  };

  const stats = useMemo(() => {
    const activeCount = users.filter((u) => u.status !== 'disabled').length;
    const disabledCount = users.filter((u) => u.status === 'disabled').length;
    const changedPwCount = users.filter((u) => Boolean(u.passwordChangedAt)).length;
    return { total: users.length, activeCount, disabledCount, changedPwCount };
  }, [users]);

  const filteredUsers = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return users.filter((item) => {
      if (statusFilter === 'active' && item.status === 'disabled') return false;
      if (statusFilter === 'disabled' && item.status !== 'disabled') return false;
      if (statusFilter === 'pending_pw' && item.passwordChangedAt) return false;
      if (!q) return true;
      const hay = [item.fullName, item.email, item.department, STAFF_ROLE_LABELS[item.role], item.note]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [users, searchTerm, statusFilter]);

  const loginGateUrl =
    typeof window !== 'undefined' ? `${window.location.origin}${ADMIN_GATE_PATH}` : ADMIN_GATE_PATH;

  return (
    <div className="sa-wrap">
      <header className="sa-header">
        <div className="sa-title-group">
          <h1>Quản lý Người dùng ICC</h1>
          <span className="sa-pill">{stats.total} tài khoản</span>
        </div>
        <div className="sa-header-actions">
          <button
            type="button"
            className="sa-btn"
            onClick={() => setCreateExpanded((v) => !v)}
          >
            {createExpanded ? 'Thu gọn form tạo' : '+ Cấp tài khoản mới'}
          </button>
          <button type="button" className="sa-btn" onClick={loadUsers} disabled={loading}>
            {loading ? 'Đang tải...' : 'Làm mới'}
          </button>
        </div>
      </header>

      {rulesBlocked && (
        <div className="sa-alert sa-alert-warn" role="status">
          <div style={{ flex: 1, minWidth: 260 }}>
            <strong>Lưu ý đồng bộ Firestore Rules (`icc_staff_users`):</strong> Tài khoản{' '}
            <span className="sa-mono">hoten@iuh.edu.vn</span> vẫn tạo được trực tiếp trên Firebase Auth để
            người dùng đăng nhập và tự đổi mật khẩu ngay lập tức. Tuy nhiên, để lưu danh bạ tập trung và
            bật tính năng khóa/mở quyền từ Firestore, hãy cập nhật nội dung mới trong file{' '}
            <span className="sa-mono">firestore.rules</span> lên Firebase Console.
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="sa-btn sa-btn-sm"
              onClick={() => handleCopyText(FIRESTORE_STAFF_RULE_SNIPPET, 'đoạn Firestore Rules')}
            >
              Sao chép Rules
            </button>
            <button
              type="button"
              className="sa-btn sa-btn-sm sa-btn-primary"
              onClick={handleSyncLocalDrafts}
              disabled={syncingDrafts}
            >
              {syncingDrafts ? 'Đang đồng bộ...' : 'Kiểm tra & Đồng bộ'}
            </button>
          </div>
        </div>
      )}

      <section className="sa-kpi-grid" aria-label="Thống kê người dùng">
        <div className="sa-kpi-card">
          <span className="sa-kpi-label">Tổng tài khoản cấp</span>
          <span className="sa-kpi-value is-navy">{stats.total}</span>
          <span className="sa-kpi-sub">Định dạng chuẩn @iuh.edu.vn</span>
        </div>
        <div className="sa-kpi-card">
          <span className="sa-kpi-label">Đang hoạt động</span>
          <span className="sa-kpi-value">{stats.activeCount}</span>
          <span className="sa-kpi-sub">Được phép truy cập /admin/</span>
        </div>
        <div className="sa-kpi-card">
          <span className="sa-kpi-label">Đã tạm khóa</span>
          <span className="sa-kpi-value">{stats.disabledCount}</span>
          <span className="sa-kpi-sub">Bị chặn tại cổng &amp; Firestore</span>
        </div>
        <div className="sa-kpi-card">
          <span className="sa-kpi-label">Đã tự đổi mật khẩu</span>
          <span className="sa-kpi-value is-navy">{stats.changedPwCount}</span>
          <span className="sa-kpi-sub">Người dùng tự cập nhật từ /admin/</span>
        </div>
      </section>

      {createExpanded && (
        <section className="sa-card" aria-label="Cấp tài khoản nhân sự mới">
          <div className="sa-card-head">
            <div>
              <h2 className="sa-card-title">Cấp tài khoản Chuyên viên ICC mới</h2>
              <p className="sa-card-desc">
                Tạo trực tiếp trên Firebase Auth mà không làm gián đoạn phiên Super Admin. Mật khẩu ban đầu chỉ hiển thị 1 lần để bạn bàn giao cho người dùng.
              </p>
            </div>
            <span className="sa-badge">Chuẩn * @iuh.edu.vn</span>
          </div>

          <form onSubmit={handleCreateUser} className="sa-card-body">
            <div className="sa-form-grid">
              <div className="sa-field">
                <label htmlFor="sa-user-fullname" className="sa-label">
                  Họ và tên nhân sự *
                </label>
                <input
                  id="sa-user-fullname"
                  type="text"
                  className="sa-input"
                  value={fullName}
                  onChange={(e) => handleFullNameChange(e.target.value)}
                  placeholder="Ví dụ: Nguyễn Văn An"
                  required
                />
                <span className="sa-help">
                  Hệ thống tự gợi ý tiền tố email không dấu nếu bạn chưa tự nhập email.
                </span>
              </div>

              <div className="sa-field">
                <label htmlFor="sa-user-email" className="sa-label">
                  Email đăng nhập (hoten@iuh.edu.vn) *
                </label>
                <input
                  id="sa-user-email"
                  type="text"
                  className="sa-input sa-mono"
                  value={emailInput}
                  onChange={(e) => handleEmailChange(e.target.value)}
                  placeholder="nguyenvanan@iuh.edu.vn"
                  required
                />
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <span className="sa-help">
                    {normalizedPreviewEmail
                      ? `Tài khoản tạo: ${normalizedPreviewEmail}`
                      : 'Có thể gõ mỗi tên đăng nhập, tự gắn @iuh.edu.vn'}
                  </span>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11.5, color: '#475569', cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={allowExternalDomain}
                      onChange={(e) => setAllowExternalDomain(e.target.checked)}
                    />
                    <span>Cho phép domain khác</span>
                  </label>
                </div>
              </div>

              <div className="sa-field">
                <label htmlFor="sa-user-password" className="sa-label">
                  Mật khẩu cấp ban đầu *
                </label>
                <div className="sa-password-row">
                  <input
                    id="sa-user-password"
                    type={showPassword ? 'text' : 'password'}
                    className="sa-input sa-mono"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Tối thiểu 6 ký tự"
                    required
                  />
                  <button
                    type="button"
                    className="sa-btn"
                    onClick={() => setShowPassword((v) => !v)}
                  >
                    {showPassword ? 'Ẩn' : 'Hiện'}
                  </button>
                  <button
                    type="button"
                    className="sa-btn"
                    onClick={() => {
                      setPassword(generateInitialPassword(10));
                      setShowPassword(true);
                    }}
                  >
                    Sinh ngẫu nhiên
                  </button>
                </div>
                <span className="sa-help">
                  Độ mạnh: <strong>{passwordStrength.label}</strong> · Không lưu mật khẩu thô lên Firestore.
                </span>
              </div>

              <div className="sa-field">
                <label htmlFor="sa-user-dept" className="sa-label">
                  Đơn vị / Bộ phận công tác
                </label>
                <input
                  id="sa-user-dept"
                  type="text"
                  list="sa-iuh-units-datalist"
                  className="sa-input"
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  placeholder="Trung tâm Thông tin - Truyền thông (ICC)"
                />
                <datalist id="sa-iuh-units-datalist">
                  {iuhUnits.map((u) => (
                    <option key={u.id} value={u.name} />
                  ))}
                </datalist>
                <span className="sa-help">Hiển thị trong hồ sơ chuyên viên và báo cáo.</span>
              </div>

              <div className="sa-field">
                <label htmlFor="sa-user-role" className="sa-label">
                  Vai trò nội bộ
                </label>
                <select
                  id="sa-user-role"
                  className="sa-input"
                  value={role}
                  onChange={(e) => setRole(e.target.value as StaffRole)}
                >
                  {Object.entries(STAFF_ROLE_LABELS).map(([k, label]) => (
                    <option key={k} value={k}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sa-field">
                <label htmlFor="sa-user-note" className="sa-label">
                  Ghi chú cấp phát (tùy chọn)
                </label>
                <input
                  id="sa-user-note"
                  type="text"
                  className="sa-input"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Ví dụ: Đợt test sản phẩm 07/12/2026"
                />
              </div>

              <div className="sa-field is-full">
                <span className="sa-label">Phân hệ phụ trách tham chiếu</span>
                <div className="sa-chip-grid">
                  {STAFF_MODULE_OPTIONS.map((opt) => {
                    const active = modules.includes(opt.id);
                    return (
                      <label
                        key={opt.id}
                        className={`sa-chip-check${active ? ' is-active' : ''}`}
                      >
                        <input
                          type="checkbox"
                          checked={active}
                          onChange={() => toggleCreateModule(opt.id)}
                        />
                        <span>{opt.label}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="sa-field is-full">
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 12.5, fontWeight: 600, color: '#0f172a', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={mustChangePassword}
                    onChange={(e) => setMustChangePassword(e.target.checked)}
                  />
                  <span>
                    Nhắc người dùng đổi mật khẩu riêng sau khi đăng nhập lần đầu (tại mục Tài khoản trong /admin/)
                  </span>
                </label>
              </div>
            </div>

            {existingEmailOffer && (
              <div className="sa-alert sa-alert-info" style={{ marginTop: 12 }}>
                <div>
                  Email <strong className="sa-mono">{existingEmailOffer}</strong> đã có trên Firebase Auth. Bạn
                  có thể đưa tài khoản này vào danh bạ quản trị ngay hoặc gửi email đặt lại mật khẩu cho họ.
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button
                    type="button"
                    className="sa-btn sa-btn-sm sa-btn-primary"
                    onClick={handleAttachExistingEmail}
                    disabled={creating}
                  >
                    Ghi nhận vào danh bạ
                  </button>
                  <button
                    type="button"
                    className="sa-btn sa-btn-sm"
                    onClick={() => sendStaffPasswordReset(existingEmailOffer).then(() => appNotify.toast.success(`Đã gửi email đặt lại mật khẩu tới ${existingEmailOffer}.`))}
                  >
                    Gửi link Reset MK
                  </button>
                </div>
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 14 }}>
              <button type="submit" className="sa-btn sa-btn-primary" disabled={creating}>
                {creating ? 'Đang tạo tài khoản...' : 'Cấp tài khoản người dùng'}
              </button>
            </div>
          </form>
        </section>
      )}

      <section className="sa-card" aria-label="Danh sách tài khoản nội bộ">
        <div className="sa-card-head">
          <div>
            <h2 className="sa-card-title">Danh sách Tài khoản đã cấp</h2>
            <p className="sa-card-desc">
              Theo dõi trạng thái sử dụng, lịch sử tự đổi mật khẩu và phân quyền nhanh theo từng chuyên viên.
            </p>
          </div>
          <div className="sa-header-actions">
            <select
              className="sa-input"
              style={{ width: 175 }}
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
              aria-label="Lọc theo trạng thái"
            >
              <option value="all">Tất cả trạng thái</option>
              <option value="active">Đang hoạt động</option>
              <option value="disabled">Đã tạm khóa</option>
              <option value="pending_pw">Chưa tự đổi mật khẩu</option>
            </select>
            <input
              type="search"
              className="sa-input"
              style={{ width: 240 }}
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Tìm họ tên, email @iuh.edu.vn..."
              aria-label="Tìm người dùng"
            />
          </div>
        </div>

        {loading ? (
          <div className="sa-empty">Đang tải danh sách tài khoản...</div>
        ) : filteredUsers.length === 0 ? (
          <div className="sa-empty">
            {users.length === 0
              ? 'Chưa có tài khoản nào được cấp từ phân hệ này. Sử dụng biểu mẫu phía trên để tạo tài khoản hoten@iuh.edu.vn đầu tiên.'
              : 'Không tìm thấy tài khoản khớp với bộ lọc hiện tại.'}
          </div>
        ) : (
          <div className="sa-table-wrap">
            <table className="sa-table">
              <thead>
                <tr>
                  <th>Nhân sự &amp; Email</th>
                  <th>Vai trò &amp; Bộ phận</th>
                  <th>Phân hệ</th>
                  <th>Trạng thái &amp; Mật khẩu</th>
                  <th>Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {filteredUsers.map((item) => {
                  const isDisabled = item.status === 'disabled';
                  const busy = busyEmail === item.email;
                  return (
                    <tr key={item.email}>
                      <td>
                        <div style={{ fontWeight: 700, color: '#0f172a' }}>{item.fullName}</div>
                        <div className="sa-mono" style={{ marginTop: 2 }}>{item.email}</div>
                        {item.note && (
                          <div style={{ fontSize: 11.5, color: '#64748b', marginTop: 3 }}>
                            {item.note}
                          </div>
                        )}
                      </td>
                      <td>
                        <span className="sa-badge">{STAFF_ROLE_LABELS[item.role] || item.role}</span>
                        <div style={{ fontSize: 12, color: '#475569', marginTop: 4 }}>
                          {item.department || 'ICC - IUH'}
                        </div>
                      </td>
                      <td>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, maxWidth: 220 }}>
                          {(item.modules || []).length === 0 ? (
                            <span className="sa-badge sa-badge-neutral">Chưa gắn phân hệ</span>
                          ) : (
                            item.modules.map((mId) => {
                              const label = STAFF_MODULE_OPTIONS.find((o) => o.id === mId)?.label || mId;
                              return (
                                <span key={mId} className="sa-badge sa-badge-neutral">
                                  {label}
                                </span>
                              );
                            })
                          )}
                        </div>
                      </td>
                      <td>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                          <div>
                            {isDisabled ? (
                              <span className="sa-badge sa-badge-danger">Đã tạm khóa</span>
                            ) : (
                              <span className="sa-badge sa-badge-ok">Đang hoạt động</span>
                            )}
                            {item.pendingRulesSync && (
                              <span className="sa-badge sa-badge-warn" style={{ marginLeft: 4 }}>
                                Chờ đồng bộ Rules
                              </span>
                            )}
                          </div>
                          <div style={{ fontSize: 11.5, color: '#475569' }}>
                            {item.passwordChangedAt
                              ? `Đã tự đổi MK: ${formatDateTimeShort(item.passwordChangedAt)}`
                              : item.mustChangePassword
                                ? 'Chờ đổi MK lần đầu'
                                : 'Đang dùng MK ban đầu'}
                          </div>
                          <div style={{ fontSize: 11.5, color: '#64748b' }}>
                            Đăng nhập gần nhất: {formatDateTimeShort(item.lastLoginAt)}
                          </div>
                        </div>
                      </td>
                      <td>
                        <div className="sa-actions-cell">
                          <button
                            type="button"
                            className="sa-btn sa-btn-sm"
                            onClick={() => openEditModal(item)}
                            disabled={busy || item.pendingRulesSync}
                          >
                            Sửa
                          </button>
                          <button
                            type="button"
                            className="sa-btn sa-btn-sm"
                            onClick={() => handleSendResetEmail(item)}
                            disabled={busy}
                          >
                            Reset MK
                          </button>
                          <button
                            type="button"
                            className={`sa-btn sa-btn-sm ${isDisabled ? 'sa-btn-primary' : 'sa-btn-danger'}`}
                            onClick={() => handleToggleStatus(item)}
                            disabled={busy || item.pendingRulesSync}
                          >
                            {isDisabled ? 'Mở khóa' : 'Khóa'}
                          </button>
                          <button
                            type="button"
                            className="sa-btn sa-btn-sm"
                            onClick={() => handleDeleteEntry(item)}
                            disabled={busy}
                          >
                            Xóa
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {handout && (
        <div
          className="sa-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="sa-handout-title"
          onClick={() => setHandout(null)}
        >
          <div className="sa-modal-card is-wide" onClick={(e) => e.stopPropagation()}>
            <h3 id="sa-handout-title" className="sa-modal-title is-navy">
              Cấp tài khoản thành công · Thông tin bàn giao
            </h3>
            <p className="sa-modal-desc">
              Lưu ý: Mật khẩu ban đầu chỉ hiển thị một lần tại đây để bảo mật. Hãy sao chép gửi cho{' '}
              <strong>{handout.fullName}</strong> trước khi đóng hộp thoại.
            </p>

            <div className="sa-handout-box">
              <div className="sa-handout-row">
                <span>Link đăng nhập:</span>
                <span className="sa-mono">{loginGateUrl}</span>
              </div>
              <div className="sa-handout-row">
                <span>Email:</span>
                <strong className="sa-mono">{handout.email}</strong>
              </div>
              <div className="sa-handout-row">
                <span>Mật khẩu tạm:</span>
                <strong className="sa-mono">{handout.password}</strong>
              </div>
              <div className="sa-handout-row">
                <span>Tự đổi mật khẩu:</span>
                <span>
                  {handout.mustChangePassword
                    ? 'Có nhắc đổi sau đăng nhập lần đầu (/admin/account/)'
                    : 'Tùy chọn tại mục Tài khoản (/admin/account/)'}
                </span>
              </div>
            </div>

            <div className="sa-modal-actions">
              <button
                type="button"
                className="sa-btn"
                onClick={() => handleCopyText(handout.password, 'mật khẩu')}
              >
                Copy mật khẩu
              </button>
              <button
                type="button"
                className="sa-btn sa-btn-primary"
                onClick={() =>
                  handleCopyText(
                    `Chào ${handout.fullName},\nTài khoản dùng thử hệ thống ICC WorkFlow đã được cấp:\n- Đường dẫn đăng nhập: ${loginGateUrl}\n- Email: ${handout.email}\n- Mật khẩu: ${handout.password}\nSau khi đăng nhập, anh/chị có thể chủ động đổi mật khẩu tại mục "Tài khoản & Mật khẩu" ở góc trên hoặc cuối thanh menu.`,
                    'tin nhắn bàn giao'
                  )
                }
              >
                Sao chép tin nhắn bàn giao
              </button>
              <button type="button" className="sa-btn" onClick={() => setHandout(null)}>
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}

      {editingUser && (
        <div
          className="sa-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="sa-edit-user-title"
          onClick={() => setEditingUser(null)}
        >
          <div className="sa-modal-card is-wide" onClick={(e) => e.stopPropagation()}>
            <h3 id="sa-edit-user-title" className="sa-modal-title is-navy">
              Cập nhật hồ sơ &amp; phân quyền ({editingUser.email})
            </h3>
            <form onSubmit={handleSaveEdit}>
              <div className="sa-form-grid">
                <div className="sa-field">
                  <label htmlFor="sa-edit-name" className="sa-label">
                    Họ và tên
                  </label>
                  <input
                    id="sa-edit-name"
                    type="text"
                    className="sa-input"
                    value={editFullName}
                    onChange={(e) => setEditFullName(e.target.value)}
                    required
                  />
                </div>
                <div className="sa-field">
                  <label htmlFor="sa-edit-role" className="sa-label">
                    Vai trò
                  </label>
                  <select
                    id="sa-edit-role"
                    className="sa-input"
                    value={editRole}
                    onChange={(e) => setEditRole(e.target.value as StaffRole)}
                  >
                    {Object.entries(STAFF_ROLE_LABELS).map(([k, label]) => (
                      <option key={k} value={k}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sa-field is-full">
                  <label htmlFor="sa-edit-dept" className="sa-label">
                    Bộ phận công tác
                  </label>
                  <input
                    id="sa-edit-dept"
                    type="text"
                    className="sa-input"
                    value={editDepartment}
                    onChange={(e) => setEditDepartment(e.target.value)}
                  />
                </div>
                <div className="sa-field is-full">
                  <span className="sa-label">Phân hệ phụ trách</span>
                  <div className="sa-chip-grid">
                    {STAFF_MODULE_OPTIONS.map((opt) => {
                      const active = editModules.includes(opt.id);
                      return (
                        <label
                          key={opt.id}
                          className={`sa-chip-check${active ? ' is-active' : ''}`}
                        >
                          <input
                            type="checkbox"
                            checked={active}
                            onChange={() => toggleEditModule(opt.id)}
                          />
                          <span>{opt.label}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
                <div className="sa-field is-full">
                  <label htmlFor="sa-edit-note" className="sa-label">
                    Ghi chú
                  </label>
                  <input
                    id="sa-edit-note"
                    type="text"
                    className="sa-input"
                    value={editNote}
                    onChange={(e) => setEditNote(e.target.value)}
                  />
                </div>
                <div className="sa-field is-full">
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 12.5, fontWeight: 600, color: '#0f172a', cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={editMustChangePassword}
                      onChange={(e) => setEditMustChangePassword(e.target.checked)}
                    />
                    <span>Hiển thị nhắc nhở đổi mật khẩu trong /admin/</span>
                  </label>
                </div>
              </div>

              <div className="sa-modal-actions">
                <button type="button" className="sa-btn" onClick={() => setEditingUser(null)}>
                  Hủy
                </button>
                <button type="submit" className="sa-btn sa-btn-primary" disabled={savingEdit}>
                  {savingEdit ? 'Đang lưu...' : 'Lưu thay đổi'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
