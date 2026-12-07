import { ChartColumnIcon } from "lucide-react";

import { PageContainer, PageHeader } from "@/app/_components/page-header";

import { MetricsDashboard } from "./_components/metrics-dashboard";

export default async function Page({
  params,
}: {
  params: Promise<{ projectId: string }>;
}) {
  const { projectId } = await params;
  return (
    <PageContainer className="max-w-6xl">
      <PageHeader title="Metrics" icon={<ChartColumnIcon />} />
      <MetricsDashboard key={projectId} projectId={projectId} />
    </PageContainer>
  );
}
