'use client';

import ReportSectionShell from '../_components/ReportSectionShell';
import LedScreenReport from '../_components/LedScreenReport';

export default function LedReportPage() {
  return (
    <ReportSectionShell sectionId="led">
      {(ctx) => <LedScreenReport {...ctx} />}
    </ReportSectionShell>
  );
}
