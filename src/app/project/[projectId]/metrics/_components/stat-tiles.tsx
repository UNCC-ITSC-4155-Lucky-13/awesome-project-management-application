import { type ReactNode } from "react";

import { Typography } from "@/app/_components/typography";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

import {
  formatDays,
  formatPercent,
  formatPoints,
  longSprint,
  type IssueHealth,
  type Overview,
} from "./format";

function StatTile({
  label,
  value,
  detail,
}: {
  label: string;
  /** Null shows that the value is unavailable, not zero. */
  value: ReactNode | null;
  detail: ReactNode;
}) {
  return (
    <Card size="sm">
      <CardContent className="space-y-1">
        <Typography variant="caption" as="h3">
          {label}
        </Typography>
        <Typography
          variant="h1"
          as="p"
          className={value === null ? "text-muted-foreground" : "tabular-nums"}
        >
          {value ?? "No data"}
        </Typography>
        <Typography variant="meta">{detail}</Typography>
      </CardContent>
    </Card>
  );
}

/** Headline numbers for the selected range. */
export function StatTiles({
  overview,
  health,
}: {
  overview: Overview | undefined;
  health: IssueHealth | undefined;
}) {
  if (!overview || !health) {
    return (
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3" aria-busy="true">
        {Array.from({ length: 6 }, (_, index) => (
          <Skeleton key={index} className="h-28 rounded-xl" />
        ))}
      </div>
    );
  }
  const { velocity, flow } = overview;
  // The most recent finished sprint with history.
  const lastFinished = overview.sprints
    .filter((sprint) => !sprint.isCurrent && sprint.totals)
    .at(-1);
  const totals = lastFinished?.totals;
  const stale = health.byStatus.reduce((sum, status) => sum + status.stale, 0);
  const wip = health.byStatus.find((status) => status.status === "in_progress");

  return (
    <section
      aria-label="Key metrics"
      className="grid grid-cols-2 gap-3 md:grid-cols-3"
    >
      <StatTile
        label="Average velocity"
        value={
          velocity.averagePoints === null
            ? null
            : formatPoints(velocity.averagePoints)
        }
        detail={
          velocity.sprintCount
            ? `Per sprint, over ${velocity.sprintCount} finished ${velocity.sprintCount === 1 ? "sprint" : "sprints"}`
            : "Needs a finished sprint with history"
        }
      />
      <StatTile
        label="Commitment met"
        value={
          totals?.commitmentRate == null
            ? null
            : formatPercent(totals.commitmentRate)
        }
        detail={
          totals && lastFinished
            ? `${longSprint(lastFinished.sprintNumber)}: ${totals.completedCommitted.points} of ${formatPoints(totals.committed.points)} committed`
            : "Needs a finished sprint with committed points"
        }
      />
      <StatTile
        label="Carryover"
        value={
          totals?.carryoverRate == null
            ? null
            : formatPercent(totals.carryoverRate)
        }
        detail={
          totals
            ? `${formatPoints(totals.remaining.points)} unfinished at sprint end`
            : "Needs a finished sprint with history"
        }
      />
      <StatTile
        label="Median cycle time"
        value={
          flow?.cycleTime.median == null
            ? null
            : formatDays(flow.cycleTime.median)
        }
        detail={
          flow?.cycleTime.p85 == null
            ? "From In Progress to Done"
            : `85% finish within ${formatDays(flow.cycleTime.p85)}`
        }
      />
      <StatTile
        label="Throughput"
        value={
          flow
            ? `${flow.throughput.issues} ${flow.throughput.issues === 1 ? "issue" : "issues"}`
            : null
        }
        detail={
          flow
            ? `${formatPoints(flow.throughput.points)} completed in this range`
            : "No history recorded for this range"
        }
      />
      <StatTile
        label="Stale issues"
        value={stale}
        detail={`No status change in over ${formatDays(health.staleAfterDays)} · ${wip?.issues ?? 0} in progress`}
      />
    </section>
  );
}
