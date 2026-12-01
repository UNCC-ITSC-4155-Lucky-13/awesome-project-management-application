import { Typography } from "@/app/_components/typography";
import { ProjectSettings } from "./_components/project-settings";

export default async function Page({
  params,
}: {
  params: Promise<{ projectId: string }>;
}) {
  const { projectId } = await params;
  return (
    <div className="mx-auto w-full max-w-2xl space-y-6">
      <Typography variant="h1">Project settings</Typography>
      <Typography variant="subtitle">
        Manage project details and sprint scheduling.
      </Typography>
      <ProjectSettings key={projectId} projectId={projectId} />
    </div>
  );
}
