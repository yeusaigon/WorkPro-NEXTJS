'use client';

import ReportSectionShell from '../_components/ReportSectionShell';
import BusinessEventsReport from '../_components/BusinessEventsReport';

export default function BusinessReportPage() {
  return (
    <ReportSectionShell sectionId="business">
      {(ctx) => <BusinessEventsReport {...ctx} />}
    </ReportSectionShell>
  );
}
