'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { REPORT_CATALOG_MAP, type ReportSectionId } from './_components/ReportCatalog';

const VALID_TABS: ReportSectionId[] = [
  'personal',
  'business',
  'led',
  'photo',
  'news',
  'union',
];

export default function ReportRootRedirectPage() {
  const router = useRouter();

  useEffect(() => {
    const params =
      typeof window !== 'undefined'
        ? new URLSearchParams(window.location.search)
        : new URLSearchParams();
    const rawTab = params.get('tab');
    if (rawTab === 'overview') {
      router.replace('/admin/dashboard/');
      return;
    }

    const targetSection: ReportSectionId =
      rawTab && VALID_TABS.includes(rawTab as ReportSectionId)
        ? (rawTab as ReportSectionId)
        : 'personal';

    const forward = new URLSearchParams();
    const m = params.get('m');
    const y = params.get('y');
    if (m) forward.set('m', m);
    if (y) forward.set('y', y);

    const baseHref = REPORT_CATALOG_MAP[targetSection].href;
    const qs = forward.toString();
    router.replace(qs ? `${baseHref}?${qs}` : baseHref);
  }, [router]);

  return (
    <div style={{ padding: 24, fontSize: 13, color: '#64748b' }}>
      Đang mở phân hệ báo cáo...
    </div>
  );
}
