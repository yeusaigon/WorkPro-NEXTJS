'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { PUBLIC_HOME_PATH } from '@/lib/admin-auth-guard';

export default function LegacyLoginRedirectPage() {
  const router = useRouter();

  useEffect(() => {
    router.replace(PUBLIC_HOME_PATH);
  }, [router]);

  return null;
}
