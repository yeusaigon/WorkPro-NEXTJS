'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import { getFirebaseAuth } from '@/lib/firebase';
import { SYSTEM_ADMIN_PATH, isSuperAdminUser } from '@/lib/admin-auth-guard';
import IccGateShell, {
  IconKey,
  extractFirebaseErrorCode,
  mapFirebaseAuthError,
} from '@/app/components/IccGateShell';

export default function IccGateAdminLoginPage() {
  const router = useRouter();
  const [checkingSession, setCheckingSession] = useState(true);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    const auth = getFirebaseAuth();
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (!user || user.isAnonymous) {
        setCheckingSession(false);
        return;
      }

      if (isSuperAdminUser(user)) {
        router.replace(SYSTEM_ADMIN_PATH);
        return;
      }

      await signOut(auth);
      setErrorMsg('Tài khoản Google này không có quyền Quản trị viên hệ thống ICC.');
      setCheckingSession(false);
    });

    return () => unsubscribe();
  }, [router]);

  const handleGoogleAdminLogin = async () => {
    setGoogleLoading(true);
    setErrorMsg('');

    try {
      const auth = getFirebaseAuth();
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      const result = await signInWithPopup(auth, provider);

      if (!isSuperAdminUser(result.user)) {
        await signOut(auth);
        setErrorMsg(
          'Email Google này không nằm trong danh sách Quản trị viên hệ thống được cấp phép.'
        );
        return;
      }

      router.replace(SYSTEM_ADMIN_PATH);
    } catch (err: unknown) {
      const msg = mapFirebaseAuthError(extractFirebaseErrorCode(err));
      if (msg) setErrorMsg(msg);
    } finally {
      setGoogleLoading(false);
    }
  };

  return (
    <IccGateShell
      checkingSession={checkingSession}
      badgeText="QUẢN TRỊ VIÊN HỆ THỐNG"
      title="Quản trị ICC WorkFlow"
      subtitle="Xác thực quyền quản trị (Google Allowlist)"
      errorMsg={errorMsg}
      headingId="gate-admin-heading"
    >
      <button
        type="button"
        onClick={handleGoogleAdminLogin}
        disabled={googleLoading}
        className="gate-submit-btn"
      >
        <IconKey />
        <span>
          {googleLoading ? 'Đang xác thực Google...' : 'Đăng nhập Quản trị (Google Allowlist)'}
        </span>
      </button>

      <p className="gate-footnote">
        Khu vực xác thực dành riêng cho Quản trị viên hệ thống ICC.
      </p>
    </IccGateShell>
  );
}
