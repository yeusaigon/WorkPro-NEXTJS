'use client';

import ReportSectionShell from '../_components/ReportSectionShell';
import NewsWebsiteReport from '../_components/NewsWebsiteReport';

export default function NewsReportPage() {
  return (
    <ReportSectionShell sectionId="news">
      {(ctx) => <NewsWebsiteReport {...ctx} />}
    </ReportSectionShell>
  );
}
