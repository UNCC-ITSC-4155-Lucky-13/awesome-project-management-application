"use client";

import Link from "next/link";
import {
  CartesianGrid,
  ReferenceLine,
  Scatter,
  ScatterChart,
  XAxis,
  YAxis,
} from "recharts";

import { Typography } from "@/app/_components/typography";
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

import { ChartCard, ChartMessage } from "./chart-card";
import {
  formatDate,
  formatDays,
  formatPoints,
  issueHref,
  REFERENCE,
  SERIES,
  type Overview,
} from "./format";

const config = {
  cycleDays: { label: "Cycle time (days)", theme: SERIES.result },
} satisfies ChartConfig;

const dayLabel = new Intl.DateTimeFormat(undefined, {
  month: "short",
  day: "numeric",
});

function Stat({ label, value }: { label: string; value: number | null }) {
  return (
    <div className="rounded-lg border p-3">
      <dt>
        <Typography variant="meta" as="span">
          {label}
        </Typography>
      </dt>
      <dd>
        <Typography variant="h3" as="span" className="tabular-nums">
          {value === null ? "No data" : formatDays(value)}
        </Typography>
      </dd>
    </div>
  );
}

/** Cycle and lead time for work completed in the range. */
export function FlowCard({
  overview,
  projectId,
}: {
  overview: Overview;
  projectId: string;
}) {
  const { flow } = overview;
  const description =
    "Cycle time runs from first entering In Progress to Done. Lead time runs from creation to Done. Each dot is one completed issue.";
  if (!flow) {
    return (
      <ChartCard title="Cycle and lead time" description={description}>
        <ChartMessage kind="unavailable">
          This range ends before issue history was recorded.
        </ChartMessage>
      </ChartCard>
    );
  }
  const measured = flow.completions
    .filter((item) => item.cycleDays !== null)
    .map((item) => ({
      time: item.completedAt.getTime(),
      cycleDays: item.cycleDays,
      name: item.issue.name,
    }));
  const notes = [
    flow.cycleSkipped > 0 &&
      `${flow.cycleSkipped} went straight to Done without In Progress`,
    flow.cycleUnavailable > 0 &&
      `${flow.cycleUnavailable} started before history was recorded`,
  ].filter(Boolean);

  return (
    <ChartCard
      title="Cycle and lead time"
      description={
        flow.from > overview.range.from
          ? `${description} Measured from ${formatDate(flow.from)}, when history began.`
          : description
      }
      table={
        flow.completions.length > 0 && (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Issue</TableHead>
                <TableHead>Completed</TableHead>
                <TableHead className="text-right">Cycle</TableHead>
                <TableHead className="text-right">Lead</TableHead>
                <TableHead className="text-right">Points</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {flow.completions.map((item) => (
                <TableRow
                  key={`${item.issue.id}-${item.completedAt.getTime()}`}
                >
                  <TableCell className="max-w-56 truncate">
                    <Link
                      href={issueHref(projectId, item.issue.id)}
                      className="underline-offset-4 hover:underline"
                    >
                      {item.issue.name}
                    </Link>
                  </TableCell>
                  <TableCell>{formatDate(item.completedAt)}</TableCell>
                  <TableCell className="text-right tabular-nums">
                    {item.cycleDays !== null
                      ? formatDays(item.cycleDays)
                      : item.cycleStatus === "skipped"
                        ? "Skipped"
                        : "No history"}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {formatDays(item.leadDays)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {formatPoints(item.points)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )
      }
    >
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Median cycle" value={flow.cycleTime.median} />
        <Stat label="85th percentile cycle" value={flow.cycleTime.p85} />
        <Stat label="Median lead" value={flow.leadTime.median} />
        <Stat label="85th percentile lead" value={flow.leadTime.p85} />
      </dl>
      {measured.length === 0 ? (
        <ChartMessage kind="empty">
          No issue moved from In Progress to Done in this range.
        </ChartMessage>
      ) : (
        <ChartContainer config={config} className="aspect-auto h-64">
          <ScatterChart accessibilityLayer margin={{ top: 12, right: 64 }}>
            <CartesianGrid vertical={false} />
            <XAxis
              dataKey="time"
              type="number"
              domain={["dataMin", "dataMax"]}
              tickCount={6}
              tickLine={false}
              axisLine={false}
              tickFormatter={(value: number) => dayLabel.format(value)}
              minTickGap={32}
              padding={{ left: 16, right: 16 }}
            />
            <YAxis
              dataKey="cycleDays"
              type="number"
              tickLine={false}
              axisLine={false}
              width={32}
              unit="d"
            />
            <ChartTooltip
              cursor={false}
              content={
                <ChartTooltipContent
                  hideIndicator
                  labelFormatter={(_, payload) =>
                    String(
                      (payload[0]?.payload as { name?: string } | undefined)
                        ?.name ?? "",
                    )
                  }
                />
              }
            />
            {flow.cycleTime.p85 !== null && (
              <ReferenceLine
                y={flow.cycleTime.p85}
                stroke={REFERENCE}
                strokeDasharray="4 4"
                label={{
                  value: `85%: ${flow.cycleTime.p85}d`,
                  position: "right",
                  className: "fill-muted-foreground text-xs",
                }}
              />
            )}
            <Scatter
              data={measured}
              dataKey="cycleDays"
              fill="var(--color-cycleDays)"
            />
          </ScatterChart>
        </ChartContainer>
      )}
      {notes.length > 0 && (
        <Typography variant="meta">Not shown: {notes.join("; ")}.</Typography>
      )}
    </ChartCard>
  );
}
