import { SettingsIcon } from "lucide-react";

import { PageContainer, PageHeader } from "@/app/_components/page-header";
import { ProjectSettings } from "./_components/project-settings";

export default async function Page({
  params,
}: {
  params: Promise<{ projectId: string }>;
}) {
  const { projectId } = await params;
  return (
    <PageContainer>
      <PageHeader title="Settings" icon={<SettingsIcon />} />
      <ProjectSettings key={projectId} projectId={projectId} />
    </PageContainer>
  );
}
