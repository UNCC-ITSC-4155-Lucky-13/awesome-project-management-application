"use client";

import { keepPreviousData } from "@tanstack/react-query";
import { InfoIcon, LockIcon } from "lucide-react";
import { useState } from "react";

import { Typography } from "@/app/_components/typography";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/trpc/react";

import { ChartSkeleton } from "./chart-card";
import { FlowCard } from "./flow-card";
import { formatDate } from "./format";
import { IssueAgeCard, TimeInStatusCard } from "./issue-health";
import { RangePicker, type MetricsRange } from "./range-picker";
import { SprintDetail } from "./sprint-detail";
import { CarryoverCard, VelocityCard } from "./sprint-history";
import { StatTiles } from "./stat-tiles";

function Notice({
  title,
  description,
  onRetry,
}: {
  title: string;
  description: string;
  onRetry?: () => void;
}) {
  return (
    <Card role="alert">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <LockIcon aria-hidden className="size-4" />
          {title}
        </CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      {onRetry && (
        <CardFooter>
          <Button variant="outline" onClick={onRetry}>
            Try again
          </Button>
        </CardFooter>
      )}
    </Card>
  );
}

export function MetricsDashboard({ projectId }: { projectId: string }) {
  const project = api.project.getById.useQuery({ projectId });
  const isManager =
    project.data?.role === "owner" || project.data?.role === "admin";
  const [range, setRange] = useState<MetricsRange>({
    kind: "sprints",
    count: 6,
  });
  const [chosenSprint, setChosenSprint] = useState<string | null>(null);

  const overview = api.metrics.overview.useQuery(
    { projectId, range },
    { enabled: isManager, placeholderData: keepPreviousData },
  );
  const health = api.metrics.issueHealth.useQuery(
    { projectId },
    { enabled: isManager },
  );

  if (project.isPending) {
    return (
      <div className="space-y-4" aria-busy="true">
        <Skeleton className="h-9 w-64" />
        <ChartSkeleton className="h-96" />
      </div>
    );
  }
  if (project.isError) {
    return (
      <Notice
        title="Could not load this project"
        description={project.error.message}
        onRetry={() => void project.refetch()}
      />
    );
  }
  if (!isManager) {
    return (
      <Notice
        title="Metrics are for project admins"
        description="Ask a project owner or admin for access to sprint and team metrics."
      />
    );
  }
  const error = overview.error ?? health.error;
  if (error) {
    return (
      <Notice
        title="Could not load metrics"
        description={error.message}
        onRetry={() => {
          void overview.refetch();
          void health.refetch();
        }}
      />
    );
  }

  const data = overview.data;
  // Show the chosen sprint while it is in range, otherwise the latest one.
  const sprintNumber =
    (chosenSprint &&
      data?.sprints.find((sprint) => sprint.sprintNumber === chosenSprint)
        ?.sprintNumber) ??
    data?.sprints.at(-1)?.sprintNumber ??
    null;

  return (
    <div className="space-y-6" aria-busy={overview.isFetching}>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <Typography variant="caption" aria-live="polite">
          {data
            ? `Showing ${formatDate(data.range.from)} – ${formatDate(new Date(data.range.to.getTime() - 1))}`
            : "Loading range…"}
        </Typography>
        <RangePicker
          value={range}
          onChange={setRange}
          sprintsEnabled={project.data.sprintStartDate !== null}
          sprintWeeks={project.data.sprintDuration}
        />
      </div>

      {data?.historyStartedAt && (
        <div
          role="note"
          className="bg-muted/50 flex gap-2 rounded-lg border p-3"
        >
          <InfoIcon
            aria-hidden
            className="text-muted-foreground mt-0.5 size-4 shrink-0"
          />
          <Typography variant="caption">
            Issue history has been recorded since{" "}
            {formatDate(data.historyStartedAt)}. Sprints that started earlier
            show “No history” instead of zero.
          </Typography>
        </div>
      )}

      <StatTiles overview={data} health={health.data} />

      {data ? (
        <>
          <VelocityCard overview={data} />
          {sprintNumber && (
            <div className="grid gap-6 lg:grid-cols-2">
              <SprintDetail
                projectId={projectId}
                overview={data}
                sprintNumber={sprintNumber}
                onSprintChange={setChosenSprint}
              />
            </div>
          )}
          <div className="grid gap-6 lg:grid-cols-2">
            <CarryoverCard overview={data} projectId={projectId} />
            <FlowCard overview={data} projectId={projectId} />
          </div>
        </>
      ) : (
        <ChartSkeleton className="h-72" />
      )}

      {health.data ? (
        <div className="grid gap-6 lg:grid-cols-2">
          <IssueAgeCard health={health.data} projectId={projectId} />
          <TimeInStatusCard health={health.data} projectId={projectId} />
        </div>
      ) : (
        <ChartSkeleton className="h-72" />
      )}
    </div>
  );
}
