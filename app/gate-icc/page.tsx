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
    </IccGateShell>
  );
}
