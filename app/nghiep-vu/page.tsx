'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { ADMIN_GATE_PATH } from '@/lib/admin-auth-guard';

export default function NghiepVuRedirectPage() {
  const router = useRouter();

  useEffect(() => {
    router.replace(ADMIN_GATE_PATH);
  }, [router]);

  return null;
}
