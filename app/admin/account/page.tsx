'use client';

import '../business/business.css';
import { onAuthStateChanged, type User } from 'firebase/auth';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { getFirebaseAuth } from '@/lib/firebase';
import { extractFirebaseErrorCode } from '@/app/components/IccGateShell';
import { useAppNotify } from '@/app/components/AppNotificationProvider';
import {
  STAFF_MODULE_OPTIONS,
  STAFF_ROLE_LABELS,
  changeOwnPasswordAndSync,
  evaluatePasswordStrength,
  fetchMyStaffProfile,
  sendStaffPasswordReset,
  updateOwnDisplayNameAndProfile,
  type IccStaffRecord,
} from '@/lib/staff-management-service';

export default function AdminAccountPage() {
  const appNotify = useAppNotify();

  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Partial<IccStaffRecord> | null>(null);
  const [loadingProfile, setLoadingProfile] = useState(true);

  const [fullName, setFullName] = useState('');
  const [savingName, setSavingName] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrentPw, setShowCurrentPw] = useState(false);
  const [showNewPw, setShowNewPw] = useState(false);
  const [changingPw, setChangingPw] = useState(false);
  const [sendingReset, setSendingReset] = useState(false);

  useEffect(() => {
    const auth = getFirebaseAuth();
    return onAuthStateChanged(auth, async (u) => {
      setUser(u);
      if (!u) {
        setLoadingProfile(false);
        return;
      }
      setLoadingProfile(true);
      try {
        const res = await fetchMyStaffProfile(u);
        setProfile(res.profile);
        setFullName(
          res.profile?.fullName ||
            u.displayName ||
            (u.email ? u.email.split('@')[0] : '')
        );
      } finally {
        setLoadingProfile(false);
      }
    });
  }, []);

  const isPasswordProvider = useMemo(() => {
    const ids = user?.providerData?.map((p) => p?.providerId) || [];
    return ids.includes('password');
  }, [user]);

  const strength = useMemo(() => evaluatePasswordStrength(newPassword), [newPassword]);

  const handleSaveName = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (!fullName.trim()) {
      appNotify.toast.warn('Vui lòng nhập họ và tên hiển thị.');
      return;
    }
    setSavingName(true);
    try {
      await updateOwnDisplayNameAndProfile({ user, fullName });
      setProfile((prev) => ({ ...(prev || {}), fullName: fullName.trim() }));
      appNotify.toast.success('Đã cập nhật họ tên hiển thị.');
    } catch (err) {
      appNotify.toast.error(
        err instanceof Error ? err.message : 'Không cập nhật được họ tên lúc này.'
      );
    } finally {
      setSavingName(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (!currentPassword) {
      appNotify.toast.warn('Vui lòng nhập mật khẩu hiện tại.');
      return;
    }
    if (newPassword.length < 6) {
      appNotify.toast.warn('Mật khẩu mới phải có tối thiểu 6 ký tự.');
      return;
    }
    if (newPassword !== confirmPassword) {
      appNotify.toast.warn('Mật khẩu xác nhận không khớp với mật khẩu mới.');
      return;
    }

    setChangingPw(true);
    try {
      await changeOwnPasswordAndSync({
        user,
        currentPassword,
        newPassword,
        fullName,
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setProfile((prev) => ({
        ...(prev || {}),
        mustChangePassword: false,
        passwordChangedAt: new Date().toISOString(),
      }));
      if (typeof window !== 'undefined') {
        window.dispatchEvent(
          new CustomEvent('icc:staff-profile-updated', { detail: { mustChangePassword: false } })
        );
      }
      appNotify.toast.success('Đổi mật khẩu thành công. Lần đăng nhập sau hãy dùng mật khẩu mới.');
    } catch (err) {
      const code = extractFirebaseErrorCode(err);
      if (code === 'auth/wrong-password' || code === 'auth/invalid-credential') {
        appNotify.toast.error('Mật khẩu hiện tại chưa chính xác.');
      } else if (code === 'auth/weak-password') {
        appNotify.toast.error('Mật khẩu mới quá yếu theo chuẩn Firebase (tối thiểu 6 ký tự).');
      } else if (code === 'auth/too-many-requests') {
        appNotify.toast.error('Thử sai quá nhiều lần. Vui lòng đợi ít phút rồi thử lại.');
      } else if (code === 'auth/requires-recent-login') {
        appNotify.toast.warn('Phiên đăng nhập đã cũ, vui lòng đăng xuất và đăng nhập lại trước khi đổi mật khẩu.');
      } else {
        appNotify.toast.error(
          err instanceof Error ? err.message : 'Không thể đổi mật khẩu lúc này.'
        );
      }
    } finally {
      setChangingPw(false);
    }
  };

  const handleSendResetLink = async () => {
    if (!user?.email) return;
    setSendingReset(true);
    try {
      await sendStaffPasswordReset(user.email);
      appNotify.toast.success(`Đã gửi liên kết đặt lại mật khẩu tới ${user.email}.`);
    } catch (err) {
      appNotify.toast.error(
        err instanceof Error ? err.message : 'Không gửi được email đặt lại mật khẩu.'
      );
    } finally {
      setSendingReset(false);
    }
  };

  const passwordChangedText = profile?.passwordChangedAt
    ? new Date(profile.passwordChangedAt).toLocaleString('vi-VN')
    : null;

  return (
    <div className="biz-wrap">
      <header className="biz-header">
        <div className="biz-title-group">
          <h1>Tài khoản &amp; Bảo mật Cá nhân</h1>
          <span className="biz-subtitle-pill">{user?.email || 'Chuyên viên ICC'}</span>
        </div>
        <div className="biz-header-actions">
          <Link href="/admin/dashboard/" className="biz-btn">
            &larr; Về Bảng điều hành
          </Link>
        </div>
      </header>

      {profile?.mustChangePassword && isPasswordProvider && (
        <div
          style={{
            padding: '12px 14px',
            borderRadius: 8,
            background: '#fffbeb',
            border: '1px solid #fde68a',
            color: '#92400e',
            fontSize: 13,
            lineHeight: 1.5,
          }}
        >
          <strong>Khuyến nghị bảo mật:</strong> Tài khoản của bạn đang sử dụng mật khẩu cấp ban đầu từ Quản trị
          viên. Vui lòng đổi sang mật khẩu riêng ở biểu mẫu bên dưới để đảm bảo an toàn.
        </div>
      )}

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
          gap: 12,
        }}
      >
        <section className="biz-panel">
          <div className="biz-panel-head">
            <div>
              <h2>Thông tin Tài khoản Nội bộ</h2>
              <p>Hồ sơ định danh gắn với phiên làm việc ICC WorkFlow.</p>
            </div>
          </div>

          <form onSubmit={handleSaveName} style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#334155', marginBottom: 5 }}>
                Email đăng nhập
              </label>
              <input
                type="text"
                value={user?.email || ''}
                readOnly
                style={{
                  width: '100%',
                  padding: '8px 10px',
                  borderRadius: 6,
                  border: '1px solid #e2e8f0',
                  background: '#f8fafc',
                  color: '#475569',
                  fontSize: 13,
                }}
              />
            </div>

            <div>
              <label htmlFor="acc-fullname" style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#334155', marginBottom: 5 }}>
                Họ và tên hiển thị
              </label>
              <input
                id="acc-fullname"
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                disabled={loadingProfile || savingName}
                style={{
                  width: '100%',
                  padding: '8px 10px',
                  borderRadius: 6,
                  border: '1px solid #cbd5e1',
                  background: '#ffffff',
                  color: '#0f172a',
                  fontSize: 13,
                }}
                required
              />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, fontSize: 12.5 }}>
              <div style={{ padding: '10px 12px', borderRadius: 6, background: '#f8fafc', border: '1px solid #e2e8f0' }}>
                <div style={{ color: '#64748b', fontSize: 11, fontWeight: 700, textTransform: 'uppercase' }}>
                  Vai trò
                </div>
                <div style={{ color: '#0f172a', fontWeight: 700, marginTop: 3 }}>
                  {profile?.role ? STAFF_ROLE_LABELS[profile.role] : isPasswordProvider ? 'Chuyên viên ICC' : 'Quản trị cấp cao'}
                </div>
              </div>
              <div style={{ padding: '10px 12px', borderRadius: 6, background: '#f8fafc', border: '1px solid #e2e8f0' }}>
                <div style={{ color: '#64748b', fontSize: 11, fontWeight: 700, textTransform: 'uppercase' }}>
                  Đơn vị
                </div>
                <div style={{ color: '#0f172a', fontWeight: 600, marginTop: 3 }}>
                  {profile?.department || 'ICC - IUH'}
                </div>
              </div>
            </div>

            {Array.isArray(profile?.modules) && profile.modules.length > 0 && (
              <div>
                <div style={{ fontSize: 12, fontWeight: 700, color: '#334155', marginBottom: 6 }}>
                  Phân hệ được phân công
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {profile.modules.map((mId) => {
                    const label = STAFF_MODULE_OPTIONS.find((o) => o.id === mId)?.label || mId;
                    return (
                      <span
                        key={mId}
                        style={{
                          padding: '3px 8px',
                          borderRadius: 4,
                          fontSize: 11.5,
                          fontWeight: 600,
                          background: '#eff6ff',
                          border: '1px solid #bfdbfe',
                          color: '#1d4ed8',
                        }}
                      >
                        {label}
                      </span>
                    );
                  })}
                </div>
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'flex-end', paddingTop: 4 }}>
              <button
                type="submit"
                className="biz-btn biz-btn-primary"
                disabled={savingName || loadingProfile}
              >
                {savingName ? 'Đang lưu...' : 'Lưu họ tên hiển thị'}
              </button>
            </div>
          </form>
        </section>

        <section className="biz-panel">
          <div className="biz-panel-head">
            <div>
              <h2>Đổi Mật khẩu Đăng nhập</h2>
              <p>
                {passwordChangedText
                  ? `Lần đổi gần nhất: ${passwordChangedText}`
                  : 'Chủ động thay đổi mật khẩu do Quản trị viên cấp ban đầu.'}
              </p>
            </div>
          </div>

          {!isPasswordProvider ? (
            <div style={{ padding: 16, fontSize: 13, color: '#475569', lineHeight: 1.6 }}>
              Phiên hiện tại đang xác thực qua <strong>Google Sign-In (Allowlist)</strong> nên mật khẩu được
              quản lý trực tiếp bởi Google Account của bạn.
            </div>
          ) : (
            <form onSubmit={handleChangePassword} style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div>
                <label htmlFor="acc-current-pw" style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#334155', marginBottom: 5 }}>
                  Mật khẩu hiện tại *
                </label>
                <div style={{ display: 'flex', gap: 6 }}>
                  <input
                    id="acc-current-pw"
                    type={showCurrentPw ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="Nhập mật khẩu đang dùng"
                    disabled={changingPw}
                    style={{
                      flex: 1,
                      padding: '8px 10px',
                      borderRadius: 6,
                      border: '1px solid #cbd5e1',
                      fontSize: 13,
                    }}
                    required
                  />
                  <button
                    type="button"
                    className="biz-btn"
                    onClick={() => setShowCurrentPw((v) => !v)}
                  >
                    {showCurrentPw ? 'Ẩn' : 'Hiện'}
                  </button>
                </div>
              </div>

              <div>
                <label htmlFor="acc-new-pw" style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#334155', marginBottom: 5 }}>
                  Mật khẩu mới *
                </label>
                <div style={{ display: 'flex', gap: 6 }}>
                  <input
                    id="acc-new-pw"
                    type={showNewPw ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Tối thiểu 6 ký tự (khuyến nghị chữ hoa, số, ký tự đặc biệt)"
                    disabled={changingPw}
                    style={{
                      flex: 1,
                      padding: '8px 10px',
                      borderRadius: 6,
                      border: '1px solid #cbd5e1',
                      fontSize: 13,
                    }}
                    required
                  />
                  <button
                    type="button"
                    className="biz-btn"
                    onClick={() => setShowNewPw((v) => !v)}
                  >
                    {showNewPw ? 'Ẩn' : 'Hiện'}
                  </button>
                </div>
                <div style={{ fontSize: 11.5, color: '#64748b', marginTop: 4 }}>
                  Độ mạnh: <strong>{strength.label}</strong>
                </div>
              </div>

              <div>
                <label htmlFor="acc-confirm-pw" style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#334155', marginBottom: 5 }}>
                  Xác nhận mật khẩu mới *
                </label>
                <input
                  id="acc-confirm-pw"
                  type={showNewPw ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Nhập lại đúng mật khẩu mới"
                  disabled={changingPw}
                  style={{
                    width: '100%',
                    padding: '8px 10px',
                    borderRadius: 6,
                    border: '1px solid #cbd5e1',
                    fontSize: 13,
                  }}
                  required
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap', paddingTop: 4 }}>
                <button
                  type="button"
                  className="biz-btn"
                  onClick={handleSendResetLink}
                  disabled={sendingReset || changingPw}
                >
                  {sendingReset ? 'Đang gửi...' : 'Quên MK cũ? Gửi link qua email'}
                </button>
                <button
                  type="submit"
                  className="biz-btn biz-btn-primary"
                  disabled={changingPw}
                >
                  {changingPw ? 'Đang cập nhật...' : 'Cập nhật mật khẩu mới'}
                </button>
              </div>
            </form>
          )}
        </section>
      </div>
    </div>
  );
}
