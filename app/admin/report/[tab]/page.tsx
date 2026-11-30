import ReportHubClient, { ReportHubTab } from "../_components/ReportHubClient";

const VALID_TABS: ReportHubTab[] = ["personal", "photo", "news", "union", "overview"];

export function generateStaticParams() {
  return VALID_TABS.map((tab) => ({ tab }));
}

type Props = {
  params: Promise<{ tab: string }>;
};

export default async function ReportSubRoutePage({ params }: Props) {
  const { tab } = await params;
  const activeTab: ReportHubTab = VALID_TABS.includes(tab as ReportHubTab)
    ? (tab as ReportHubTab)
    : "personal";

  return <ReportHubClient initialTab={activeTab} />;
}
