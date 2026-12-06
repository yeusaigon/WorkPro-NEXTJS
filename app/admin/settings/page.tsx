'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { onAuthStateChanged } from 'firebase/auth';
import { getFirebaseAuth } from '@/lib/firebase';
import {
  ADMIN_GATE_PATH,
  isAuthorizedIccUser,
  isSuperAdminUser,
  SYSTEM_ADMIN_PATH,
} from '@/lib/admin-auth-guard';

export default function AdminSettingsRedirectPage() {
  const router = useRouter();

  useEffect(() => {
    const auth = getFirebaseAuth();
    const unsub = onAuthStateChanged(auth, (user) => {
      if (isSuperAdminUser(user)) {
        router.replace(SYSTEM_ADMIN_PATH);
        return;
      }
      if (isAuthorizedIccUser(user)) {
        router.replace('/admin/dashboard/');
        return;
      }
      router.replace(ADMIN_GATE_PATH);
    });
    return () => unsub();
  }, [router]);

  return (
    <div style={{ padding: '48px 24px', textAlign: 'center', fontSize: '0.88rem', color: '#475569' }}>
      Đang điều hướng sang phân hệ phù hợp...
    </div>
  );
}
