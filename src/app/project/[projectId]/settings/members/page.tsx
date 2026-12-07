import { UsersIcon } from "lucide-react";

import { PageContainer, PageHeader } from "@/app/_components/page-header";
import { getSession } from "@/server/better-auth/server";

import { ProjectMembers } from "./_components/project-members";

export default async function Page({
  params,
}: {
  params: Promise<{ projectId: string }>;
}) {
  const { projectId } = await params;
  const session = await getSession();

  return (
    <PageContainer>
      <PageHeader title="Members" icon={<UsersIcon />} />
      <ProjectMembers projectId={projectId} currentUserId={session?.user.id} />
    </PageContainer>
  );
}
