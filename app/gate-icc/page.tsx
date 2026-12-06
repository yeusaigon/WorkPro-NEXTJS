'use client';

import { FormEvent, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
} from 'firebase/auth';
import { getFirebaseAuth } from '@/lib/firebase';
import { isAuthorizedIccUser } from '@/lib/admin-auth-guard';
import {
  fetchMyStaffProfile,
  normalizeStaffEmail,
  sendStaffPasswordReset,
  stampStaffLogin,
} from '@/lib/staff-management-service';
import IccGateShell, {
  IconArrowRight,
  IconEye,
  IconLock,
  IconMail,
  extractFirebaseErrorCode,
  mapFirebaseAuthError,
} from '@/app/components/IccGateShell';

export default function IccGateLoginPage() {
  const router = useRouter();
  const [checkingSession, setCheckingSession] = useState(true);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [resetOpen, setResetOpen] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [sendingReset, setSendingReset] = useState(false);
  const [resetNotice, setResetNotice] = useState('');

  useEffect(() => {
    const auth = getFirebaseAuth();
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (!user || user.isAnonymous) {
        setCheckingSession(false);
        return;
      }

      if (isAuthorizedIccUser(user)) {
        const staffState = await fetchMyStaffProfile(user).catch(() => ({
          profile: null,
          disabled: false,
        }));
        if (staffState.disabled) {
          await signOut(auth);
          setErrorMsg('Tài khoản này đã bị Quản trị viên ICC tạm khóa.');
          setCheckingSession(false);
          return;
        }
        router.replace('/admin/dashboard/');
        return;
      }

      await signOut(auth);
      setErrorMsg(
        'Tài khoản này chưa được cấp quyền truy cập hệ thống điều hành ICC. Vui lòng đăng nhập bằng tài khoản nội bộ.'
      );
      setCheckingSession(false);
    });

    return () => unsubscribe();
  }, [router]);

  const handleEmailLogin = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setErrorMsg('Vui lòng nhập đầy đủ Email và Mật khẩu nội bộ.');
      return;
    }

    setSubmitting(true);
    setErrorMsg('');

    try {
      const auth = getFirebaseAuth();
      const credential = await signInWithEmailAndPassword(auth, trimmedEmail, password);
      if (!isAuthorizedIccUser(credential.user)) {
        await signOut(auth);
        setErrorMsg('Tài khoản chưa được cấp quyền vào khu vực điều hành ICC.');
        return;
      }
      const staffState = await fetchMyStaffProfile(credential.user).catch(() => ({
        profile: null,
        disabled: false,
      }));
      if (staffState.disabled) {
        await signOut(auth);
        setErrorMsg('Tài khoản này đã bị Quản trị viên ICC tạm khóa. Vui lòng liên hệ đầu mối quản trị.');
        return;
      }
      void stampStaffLogin(credential.user);
      router.replace('/admin/dashboard/');
    } catch (err: unknown) {
      const msg = mapFirebaseAuthError(extractFirebaseErrorCode(err));
      if (msg) setErrorMsg(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleForgotPassword = async () => {
    const targetEmail = normalizeStaffEmail(resetEmail || email);
    if (!targetEmail || !targetEmail.includes('@')) {
      setErrorMsg('Vui lòng nhập địa chỉ email hoten@iuh.edu.vn để nhận liên kết đặt lại mật khẩu.');
      return;
    }
    setSendingReset(true);
    setErrorMsg('');
    setResetNotice('');
    try {
      await sendStaffPasswordReset(targetEmail);
      setResetNotice(
        `Đã gửi email đặt lại mật khẩu tới ${targetEmail} (nếu tài khoản tồn tại trong hệ thống).`
      );
    } catch (err: unknown) {
      const msg = mapFirebaseAuthError(extractFirebaseErrorCode(err));
      if (msg) setErrorMsg(msg);
    } finally {
      setSendingReset(false);
    }
  };

  return (
    <IccGateShell
      checkingSession={checkingSession}
      badgeText="CỔNG ĐIỀU HÀNH NỘI BỘ"
      title="ICC WorkFlow"
      subtitle="Trung tâm Thông tin - Truyền thông IUH"
      errorMsg={errorMsg}
    >
      <form onSubmit={handleEmailLogin} className="gate-form" noValidate>
        <div className="gate-field">
          <label htmlFor="icc-email" className="gate-label">
            Email tài khoản nội bộ
          </label>
          <div className="gate-input-wrap">
            <IconMail />
            <input
              id="icc-email"
              type="email"
              autoComplete="email"
              placeholder="hovaten@iuh.edu.vn"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="gate-input"
              disabled={submitting}
              required
            />
          </div>
        </div>

        <div className="gate-field">
          <label htmlFor="icc-password" className="gate-label">
            Mật khẩu
          </label>
          <div className="gate-input-wrap">
            <IconLock />
            <input
              id="icc-password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              placeholder="Nhập mật khẩu được cấp"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="gate-input gate-input-password"
              disabled={submitting}
              required
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              className="gate-eye-btn"
              aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
            >
              <IconEye off={showPassword} />
            </button>
          </div>
        </div>

        <button type="submit" disabled={submitting} className="gate-submit-btn">
          <span>{submitting ? 'Đang xác thực...' : 'Đăng nhập hệ thống'}</span>
          {!submitting && <IconArrowRight />}
        </button>
      </form>

      <div style={{ marginTop: 12, textAlign: 'center' }}>
        <button
          type="button"
          onClick={() => {
            setResetOpen((v) => !v);
            setResetNotice('');
            if (!resetEmail && email) setResetEmail(email);
          }}
          style={{
            background: 'none',
            border: 0,
            padding: 0,
            color: '#21409a',
            fontSize: 12.5,
            fontWeight: 600,
            cursor: 'pointer',
            textDecoration: 'underline',
          }}
        >
          {resetOpen ? 'Ẩn khôi phục mật khẩu' : 'Quên mật khẩu? Gửi liên kết đặt lại qua email'}
        </button>
      </div>

      {resetOpen && (
        <div
          style={{
            marginTop: 10,
            padding: 12,
            borderRadius: 8,
            background: '#f8fafc',
            border: '1px solid #cbd5e1',
            display: 'flex',
            flexDirection: 'column',
            gap: 8,
          }}
        >
          <label htmlFor="icc-reset-email" style={{ fontSize: 12, fontWeight: 700, color: '#334155' }}>
            Nhập email tài khoản (@iuh.edu.vn)
          </label>
          <input
            id="icc-reset-email"
            type="email"
            placeholder="hoten@iuh.edu.vn"
            value={resetEmail}
            onChange={(e) => setResetEmail(e.target.value)}
            style={{
              width: '100%',
              padding: '8px 10px',
              borderRadius: 6,
              border: '1px solid #cbd5e1',
              fontSize: 13,
              background: '#ffffff',
            }}
          />
          <button
            type="button"
            onClick={handleForgotPassword}
            disabled={sendingReset}
            className="gate-submit-btn"
            style={{ minHeight: 36, fontSize: 13 }}
          >
            <span>{sendingReset ? 'Đang gửi email...' : 'Gửi email đặt lại mật khẩu'}</span>
          </button>
          {resetNotice && (
            <p style={{ margin: 0, fontSize: 12, color: '#047857', lineHeight: 1.45 }}>
              {resetNotice}
            </p>
          )}
        </div>
      )}

      <p className="gate-footnote">
        Tài khoản do Quản trị viên ICC cấp phát nội bộ. Sau khi đăng nhập có thể tự đổi mật khẩu.
      </p>
    </IccGateShell>
  );
}
