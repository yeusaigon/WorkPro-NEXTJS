'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

export default function OverviewReportRedirectPage() {
  const router = useRouter();

  useEffect(() => {
    router.replace('/admin/dashboard/');
  }, [router]);

  return (
    <div style={{ padding: 24, fontSize: 13, color: '#64748b' }}>
      Đang chuyển sang Tổng quan Hệ thống...
    </div>
  );
}
