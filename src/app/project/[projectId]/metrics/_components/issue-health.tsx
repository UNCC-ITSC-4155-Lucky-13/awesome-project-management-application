"use client";

import Link from "next/link";
import { useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  LabelList,
  XAxis,
  YAxis,
} from "recharts";

import { StatusIcon } from "@/app/_components/status-icon";
import { AvatarStack } from "@/app/_components/user-avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { statusLabel } from "@/lib/status";

import { ChartCard, ChartMessage } from "./chart-card";
import { formatDays, issueHref, SERIES, type IssueHealth } from "./format";

const ageConfig = {
  issues: { label: "Open issues", theme: SERIES.result },
} satisfies ChartConfig;

const statusConfig = {
  median: { label: "Median days in status", theme: SERIES.result },
} satisfies ChartConfig;

const PREVIEW_ROWS = 8;

type Issue = IssueHealth["issues"][number];

/** Open issues ordered by one of the day counts, with links. */
function IssueList({
  projectId,
  issues,
  sortBy,
}: {
  projectId: string;
  issues: Issue[];
  sortBy: "ageDays" | "daysInStatus";
}) {
  const [expanded, setExpanded] = useState(false);
  const sorted = [...issues].sort((a, b) => b[sortBy] - a[sortBy]);
  const visible = expanded ? sorted : sorted.slice(0, PREVIEW_ROWS);
  return (
    <div className="space-y-2">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Issue</TableHead>
            <TableHead>Status</TableHead>
            <TableHead className="text-right">
              {sortBy === "ageDays" ? "Age" : "In status"}
            </TableHead>
            <TableHead className="hidden 2xl:table-cell">Assignees</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {visible.map((issue) => (
            <TableRow key={issue.id}>
              <TableCell className="max-w-44 truncate">
                <Link
                  href={issueHref(projectId, issue.id)}
                  className="underline-offset-4 hover:underline"
                >
                  {issue.name}
                </Link>
              </TableCell>
              <TableCell>
                <span className="flex items-center gap-1.5">
                  <StatusIcon status={issue.status} />
                  {statusLabel(issue.status)}
                  {issue.stale && <Badge variant="outline">Stale</Badge>}
                </span>
              </TableCell>
              <TableCell className="text-right tabular-nums">
                {formatDays(issue[sortBy])}
              </TableCell>
              <TableCell className="hidden 2xl:table-cell">
                {issue.assignees.length > 0 ? (
                  <AvatarStack users={issue.assignees} />
                ) : (
                  <span className="text-muted-foreground">Unassigned</span>
                )}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      {sorted.length > PREVIEW_ROWS && (
        <Button
          variant="ghost"
          size="sm"
          aria-expanded={expanded}
          onClick={() => setExpanded((value) => !value)}
        >
          {expanded ? "Show fewer" : `Show all ${sorted.length} issues`}
        </Button>
      )}
    </div>
  );
}

/** How long open issues have existed. */
export function IssueAgeCard({
  health,
  projectId,
}: {
  health: IssueHealth;
  projectId: string;
}) {
  return (
    <ChartCard
      title="Issue age"
      description="Days since each open, unfinished issue was created."
      table={
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Age</TableHead>
              <TableHead className="text-right">Issues</TableHead>
              <TableHead className="text-right">Points</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {health.ageBuckets.map((bucket) => (
              <TableRow key={bucket.label}>
                <TableCell>{bucket.label}</TableCell>
                <TableCell className="text-right tabular-nums">
                  {bucket.issues}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {bucket.points}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      }
    >
      {health.issues.length === 0 ? (
        <ChartMessage kind="empty">There are no open issues.</ChartMessage>
      ) : (
        <>
          <ChartContainer config={ageConfig} className="aspect-auto h-48">
            <BarChart
              accessibilityLayer
              data={health.ageBuckets}
              margin={{ top: 20, left: 4, right: 4 }}
            >
              <CartesianGrid vertical={false} />
              <XAxis
                dataKey="label"
                tickLine={false}
                axisLine={false}
                interval={0}
              />
              <YAxis
                tickLine={false}
                axisLine={false}
                width={32}
                allowDecimals={false}
              />
              <ChartTooltip content={<ChartTooltipContent />} />
              <Bar
                dataKey="issues"
                fill="var(--color-issues)"
                radius={[4, 4, 0, 0]}
              >
                <LabelList
                  dataKey="issues"
                  position="top"
                  className="fill-foreground text-xs"
                />
              </Bar>
            </BarChart>
          </ChartContainer>
          <IssueList
            projectId={projectId}
            issues={health.issues}
            sortBy="ageDays"
          />
        </>
      )}
    </ChartCard>
  );
}

/** How long open issues have sat in their current status. */
export function TimeInStatusCard({
  health,
  projectId,
}: {
  health: IssueHealth;
  projectId: string;
}) {
  const data = health.byStatus.map((status) => ({
    ...status,
    label: statusLabel(status.status),
  }));
  return (
    <ChartCard
      title="Time in status"
      description={`Days since each open issue last changed status. The list shows Todo and In Progress work, which is stale after ${formatDays(health.staleAfterDays)}.`}
      table={
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Issues</TableHead>
              <TableHead className="text-right">Median</TableHead>
              <TableHead className="text-right">85th percentile</TableHead>
              <TableHead className="text-right">Stale</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.map((status) => (
              <TableRow key={status.status}>
                <TableCell>{status.label}</TableCell>
                <TableCell className="text-right tabular-nums">
                  {status.issues}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {status.median === null ? "—" : formatDays(status.median)}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {status.p85 === null ? "—" : formatDays(status.p85)}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {status.stale}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      }
    >
      {health.issues.length === 0 ? (
        <ChartMessage kind="empty">There are no open issues.</ChartMessage>
      ) : (
        <>
          <ChartContainer config={statusConfig} className="aspect-auto h-48">
            <BarChart
              accessibilityLayer
              data={data}
              margin={{ top: 20, left: 4, right: 4 }}
            >
              <CartesianGrid vertical={false} />
              <XAxis dataKey="label" tickLine={false} axisLine={false} />
              <YAxis tickLine={false} axisLine={false} width={32} unit="d" />
              <ChartTooltip content={<ChartTooltipContent />} />
              <Bar
                dataKey="median"
                fill="var(--color-median)"
                radius={[4, 4, 0, 0]}
              >
                <LabelList
                  dataKey="median"
                  position="top"
                  className="fill-foreground text-xs"
                  formatter={(value: unknown) =>
                    typeof value === "number" ? `${value}d` : "—"
                  }
                />
              </Bar>
            </BarChart>
          </ChartContainer>
          {/* Backlog time is just age, so list the planned and started work. */}
          <IssueList
            projectId={projectId}
            issues={health.issues.filter((issue) => issue.status !== "backlog")}
            sortBy="daysInStatus"
          />
        </>
      )}
    </ChartCard>
  );
}
