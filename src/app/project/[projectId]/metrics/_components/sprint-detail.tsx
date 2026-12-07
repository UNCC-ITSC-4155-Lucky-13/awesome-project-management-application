"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  LabelList,
  Line,
  LineChart,
  XAxis,
  YAxis,
} from "recharts";

import { SelectField } from "@/app/_components/select-field";
import { Typography } from "@/app/_components/typography";
import { UserAvatar } from "@/app/_components/user-avatar";
import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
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
import { api } from "@/trpc/react";

import { ChartCard, ChartMessage, ChartSkeleton } from "./chart-card";
import {
  formatDay,
  formatPoints,
  REFERENCE,
  SERIES,
  shortSprint,
  type Overview,
  type SprintMetrics,
} from "./format";

type BurndownPoint = NonNullable<SprintMetrics["burndown"]>[number];

const burndownConfig = {
  remaining: { label: "Remaining", theme: SERIES.result },
  scope: { label: "Total scope", theme: SERIES.comparison },
  ideal: { label: "Ideal", color: REFERENCE },
} satisfies ChartConfig;

function Burndown({ data }: { data: SprintMetrics }) {
  if (!data.burndown) {
    return (
      <ChartMessage kind="unavailable">
        This sprint started before issue history was recorded.
      </ChartMessage>
    );
  }
  const rows = data.burndown.map((point) => ({
    ...point,
    day: formatDay(point.date),
  }));
  return (
    <ChartContainer config={burndownConfig} className="aspect-auto h-64">
      <LineChart
        accessibilityLayer
        data={rows}
        margin={{ top: 8, left: 4, right: 12 }}
      >
        <CartesianGrid vertical={false} />
        <XAxis
          dataKey="day"
          tickLine={false}
          axisLine={false}
          minTickGap={24}
        />
        <YAxis tickLine={false} axisLine={false} width={32} />
        <ChartTooltip content={<ChartTooltipContent indicator="line" />} />
        <ChartLegend content={<ChartLegendContent />} />
        <Line
          dataKey="ideal"
          stroke="var(--color-ideal)"
          strokeWidth={2}
          strokeDasharray="4 4"
          dot={false}
        />
        <Line
          dataKey="scope"
          type="stepAfter"
          stroke="var(--color-scope)"
          strokeWidth={2}
          dot={false}
        />
        <Line
          dataKey="remaining"
          type="stepAfter"
          stroke="var(--color-remaining)"
          strokeWidth={2}
          dot={{ r: 3 }}
          activeDot={{ r: 5 }}
        />
      </LineChart>
    </ChartContainer>
  );
}

function ScopeSummary({ totals }: { totals: SprintMetrics["totals"] }) {
  if (!totals) return null;
  const items = [
    { label: "Committed", total: totals.committed },
    { label: "Added", total: totals.added },
    { label: "Removed", total: totals.removed },
    { label: "Completed", total: totals.completed },
    { label: "Remaining", total: totals.remaining },
  ];
  return (
    <dl className="grid grid-cols-3 gap-2 sm:grid-cols-5">
      {items.map((item) => (
        <div key={item.label} className="rounded-lg border p-2.5">
          <dt>
            <Typography variant="meta" as="span">
              {item.label}
            </Typography>
          </dt>
          <dd>
            <Typography variant="h3" as="span" className="tabular-nums">
              {formatPoints(item.total.points)}
            </Typography>
            <Typography variant="meta" as="span" className="block">
              {item.total.issues} {item.total.issues === 1 ? "issue" : "issues"}
            </Typography>
          </dd>
        </div>
      ))}
    </dl>
  );
}

const peopleConfig = {
  current: { label: "This sprint", theme: SERIES.result },
  previous: { label: "Previous sprint", theme: SERIES.comparison },
} satisfies ChartConfig;

function PointsByPerson({ data }: { data: SprintMetrics }) {
  if (!data.sprint.available) {
    return (
      <ChartMessage kind="unavailable">
        This sprint started before issue history was recorded.
      </ChartMessage>
    );
  }
  if (data.contributors.length === 0) {
    return (
      <ChartMessage kind="empty">
        No issues were completed in this sprint
        {data.previousSprint ? " or the one before" : ""}.
      </ChartMessage>
    );
  }
  const rows = data.contributors.map((row) => ({
    name: row.user?.name ?? "Unassigned",
    current: row.current.points,
    previous: row.previous?.points ?? null,
  }));
  return (
    <ChartContainer
      config={peopleConfig}
      className="aspect-auto"
      style={{ height: Math.max(160, rows.length * 56 + 48) }}
    >
      <BarChart
        accessibilityLayer
        data={rows}
        layout="vertical"
        margin={{ left: 4, right: 32 }}
        barGap={2}
      >
        <CartesianGrid horizontal={false} />
        <YAxis
          dataKey="name"
          type="category"
          tickLine={false}
          axisLine={false}
          width={112}
        />
        <XAxis type="number" tickLine={false} axisLine={false} hide />
        <ChartTooltip content={<ChartTooltipContent />} />
        <ChartLegend content={<ChartLegendContent />} />
        <Bar
          dataKey="current"
          fill="var(--color-current)"
          radius={[0, 4, 4, 0]}
        >
          <LabelList
            dataKey="current"
            position="right"
            className="fill-foreground text-xs"
          />
        </Bar>
        {data.previousSprint?.available && (
          <Bar
            dataKey="previous"
            fill="var(--color-previous)"
            radius={[0, 4, 4, 0]}
          >
            <LabelList
              dataKey="previous"
              position="right"
              className="fill-foreground text-xs"
            />
          </Bar>
        )}
      </BarChart>
    </ChartContainer>
  );
}

function PeopleTable({ data }: { data: SprintMetrics }) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Person</TableHead>
          <TableHead className="text-right">This sprint</TableHead>
          <TableHead className="text-right">Previous sprint</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {data.contributors.map((row) => (
          <TableRow key={row.user?.id ?? "unassigned"}>
            <TableCell>
              <span className="flex items-center gap-2">
                {row.user && <UserAvatar user={row.user} />}
                {row.user?.name ?? "Unassigned"}
              </span>
            </TableCell>
            <TableCell className="text-right tabular-nums">
              {formatPoints(row.current.points)} · {row.current.issues}{" "}
              {row.current.issues === 1 ? "issue" : "issues"}
            </TableCell>
            <TableCell className="text-right tabular-nums">
              {row.previous
                ? `${formatPoints(row.previous.points)} · ${row.previous.issues} ${row.previous.issues === 1 ? "issue" : "issues"}`
                : "No data"}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

function BurndownTable({ points }: { points: BurndownPoint[] }) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Day</TableHead>
          <TableHead className="text-right">Total scope</TableHead>
          <TableHead className="text-right">Remaining</TableHead>
          <TableHead className="text-right">Completed</TableHead>
          <TableHead className="text-right">Ideal</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {points.map((point) => (
          <TableRow key={point.date.getTime()}>
            <TableCell>{formatDay(point.date)}</TableCell>
            <TableCell className="text-right tabular-nums">
              {formatPoints(point.scope)}
            </TableCell>
            <TableCell className="text-right tabular-nums">
              {formatPoints(point.remaining)}
            </TableCell>
            <TableCell className="text-right tabular-nums">
              {formatPoints(point.completed)}
            </TableCell>
            <TableCell className="text-right tabular-nums">
              {formatPoints(point.ideal)}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

/** Burndown, scope change and per-person results for one chosen sprint. */
export function SprintDetail({
  projectId,
  overview,
  sprintNumber,
  onSprintChange,
}: {
  projectId: string;
  overview: Overview;
  sprintNumber: string | null;
  onSprintChange: (sprintNumber: string) => void;
}) {
  const query = api.metrics.sprint.useQuery(
    { projectId, sprintNumber: sprintNumber ?? "" },
    { enabled: sprintNumber !== null },
  );
  if (!sprintNumber) return null;

  const picker = (
    <SelectField
      id="metrics-sprint"
      label={<span className="sr-only">Sprint</span>}
      value={sprintNumber}
      options={[...overview.sprints].reverse().map((sprint) => ({
        value: sprint.sprintNumber,
        label: `${shortSprint(sprint.sprintNumber)}${sprint.isCurrent ? " (current)" : ""}`,
      }))}
      onChange={onSprintChange}
      className="w-44"
    />
  );
  const data = query.data;
  const previousLabel = data?.previousSprint
    ? shortSprint(data.previousSprint.sprintNumber)
    : null;

  return (
    <>
      <ChartCard
        title="Sprint burndown"
        description={
          data
            ? `${formatDay(data.sprint.startDate)} – ${formatDay(new Date(data.sprint.endDate.getTime() - 1))}. Remaining points at the start of each day; steps up when scope is added.`
            : "Remaining points at the start of each day."
        }
        action={picker}
        table={data?.burndown && <BurndownTable points={data.burndown} />}
      >
        {query.isError ? (
          <ChartMessage kind="error">{query.error.message}</ChartMessage>
        ) : !data ? (
          <ChartSkeleton />
        ) : (
          <>
            <ScopeSummary totals={data.totals} />
            <Burndown data={data} />
          </>
        )}
      </ChartCard>
      <ChartCard
        title="Points by person"
        description={
          previousLabel
            ? `Completed points in ${shortSprint(sprintNumber)} compared with ${previousLabel}. Shared issues count fully for each assignee.`
            : `Completed points in ${shortSprint(sprintNumber)}. Shared issues count fully for each assignee.`
        }
        table={
          data && data.contributors.length > 0 && <PeopleTable data={data} />
        }
      >
        {query.isError ? (
          <ChartMessage kind="error">{query.error.message}</ChartMessage>
        ) : !data ? (
          <ChartSkeleton className="h-40" />
        ) : (
          <PointsByPerson data={data} />
        )}
      </ChartCard>
    </>
  );
}
