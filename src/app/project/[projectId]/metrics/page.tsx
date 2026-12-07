import { ChartColumnIcon } from "lucide-react";

import { PageContainer, PageHeader } from "@/app/_components/page-header";
import { RolloverTable } from "./_components/rollover-table";

export default async function Page({
  params,
}: {
  params: Promise<{ projectId: string }>;
}) {
  const { projectId } = await params;
  return (
    <PageContainer>
      <PageHeader title="Metrics" icon={<ChartColumnIcon />} />
      <RolloverTable projectId={projectId} />
    </PageContainer>
  );
}
