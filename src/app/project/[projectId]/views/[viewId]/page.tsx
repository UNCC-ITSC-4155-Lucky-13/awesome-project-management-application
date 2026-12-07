"use client";

import { useParams } from "next/navigation";

import { PageHeader } from "@/app/_components/page-header";
import { Typography } from "@/app/_components/typography";
import { ViewIcon } from "@/app/_components/view-icon";
import { ViewRenderer } from "@/app/_components/view-renderer";
import { ViewSettings } from "@/app/_components/view-settings";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/trpc/react";

export default function ViewPage() {
  const { projectId, viewId } = useParams<{
    projectId: string;
    viewId: string;
  }>();
  const view = api.view.getById.useQuery(
    { projectId, id: viewId },
    { retry: false },
  );

  if (view.isLoading) {
    return <Skeleton className="h-64 w-72 rounded-xl" />;
  }

  if (!view.data) {
    return (
      <div className="py-16 text-center" role="alert">
        <PageHeader title="View not found" />
        <Typography variant="h2">View not found</Typography>
        <Typography variant="caption" className="mt-1">
          It may have been deleted, or it belongs to someone else.
        </Typography>
      </div>
    );
  }

  return (
    <div key={view.data.id}>
      <PageHeader
        title={view.data.name}
        icon={<ViewIcon icon={view.data.icon} />}
      />
      <ViewSettings
        key={view.data.updatedAt?.toISOString()}
        view={view.data}
        projectId={projectId}
      />
      <ViewRenderer
        projectId={projectId}
        configuration={view.data.configuration}
      />
    </div>
  );
}
