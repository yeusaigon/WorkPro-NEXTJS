'use client';

import ReportSectionShell from '../_components/ReportSectionShell';
import PhotoSpecializedReport from '../_components/PhotoSpecializedReport';

export default function PhotoReportPage() {
  return (
    <ReportSectionShell sectionId="photo">
      {(ctx) => <PhotoSpecializedReport {...ctx} />}
    </ReportSectionShell>
  );
}
