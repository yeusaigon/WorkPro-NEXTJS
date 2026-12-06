'use client';

import ReportSectionShell from '../_components/ReportSectionShell';
import PersonalMonthlyReport from '../_components/PersonalMonthlyReport';

export default function PersonalReportPage() {
  return (
    <ReportSectionShell sectionId="personal">
      {(ctx) => <PersonalMonthlyReport {...ctx} />}
    </ReportSectionShell>
  );
}
