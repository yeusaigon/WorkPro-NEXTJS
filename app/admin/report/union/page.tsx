'use client';

import ReportSectionShell from '../_components/ReportSectionShell';
import UnionActivityReport from '../_components/UnionActivityReport';

export default function UnionReportPage() {
  return (
    <ReportSectionShell sectionId="union">
      {(ctx) => <UnionActivityReport {...ctx} />}
    </ReportSectionShell>
  );
}
