"use client";

import Link from "next/link";
import {
  Bar,
  BarChart,
  CartesianGrid,
  LabelList,
  ReferenceLine,
  XAxis,
  YAxis,
} from "recharts";

import { Typography } from "@/app/_components/typography";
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

import { ChartCard, ChartMessage } from "./chart-card";
import {
  formatDay,
  formatPercent,
  formatPoints,
  issueHref,
  longSprint,
  REFERENCE,
  SERIES,
  shortSprint,
  type Overview,
} from "./format";

type Sprint = Overview["sprints"][number];

const velocityConfig = {
  committed: { label: "Committed", theme: SERIES.comparison },
  completed: { label: "Completed", theme: SERIES.result },
} satisfies ChartConfig;

const carryoverConfig = {
  points: { label: "Carried-over points", theme: SERIES.comparison },
} satisfies ChartConfig;

/** Two-line axis tick that marks sprints without history. */
function SprintTick({
  x,
  y,
  payload,
  sprints,
}: {
  x?: number;
  y?: number;
  payload?: { value: string };
  sprints: Sprint[];
}) {
  const sprint = sprints.find((item) => item.sprintNumber === payload?.value);
  if (!sprint) return null;
  return (
    <g transform={`translate(${x},${y})`}>
      <text
        dy={12}
        textAnchor="middle"
        className="fill-muted-foreground text-xs"
      >
        {shortSprint(sprint.sprintNumber)}
      </text>
      <text
        dy={26}
        textAnchor="middle"
        className="fill-muted-foreground text-[10px]"
      >
        {!sprint.available
          ? "No history"
          : sprint.isCurrent
            ? "In progress"
            : formatDay(sprint.startDate)}
      </text>
    </g>
  );
}

function NoSprints({ sprintsEnabled }: { sprintsEnabled: boolean }) {
  return (
    <ChartMessage kind="empty">
      {sprintsEnabled
        ? "No sprint has started in this range."
        : "Sprints are turned off for this project."}
    </ChartMessage>
  );
}

/** Committed versus completed points per sprint, with average velocity. */
export function VelocityCard({ overview }: { overview: Overview }) {
  const { sprints, velocity } = overview;
  const data = sprints.map((sprint) => ({
    sprintNumber: sprint.sprintNumber,
    committed: sprint.totals?.committed.points ?? null,
    completed: sprint.totals?.completed.points ?? null,
  }));
  const table = sprints.length > 0 && (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Sprint</TableHead>
          <TableHead className="text-right">Committed</TableHead>
          <TableHead className="text-right">Added</TableHead>
          <TableHead className="text-right">Removed</TableHead>
          <TableHead className="text-right">Completed</TableHead>
          <TableHead className="text-right">Commitment met</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {sprints.map((sprint) => (
          <TableRow key={sprint.sprintNumber}>
            <TableCell>
              {longSprint(sprint.sprintNumber)}
              {sprint.isCurrent && " (current)"}
            </TableCell>
            {sprint.totals ? (
              <>
                <TableCell className="text-right tabular-nums">
                  {formatPoints(sprint.totals.committed.points)}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {formatPoints(sprint.totals.added.points)}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {formatPoints(sprint.totals.removed.points)}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {formatPoints(sprint.totals.completed.points)}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {sprint.totals.commitmentRate === null
                    ? "—"
                    : formatPercent(sprint.totals.commitmentRate)}
                </TableCell>
              </>
            ) : (
              <TableCell colSpan={5} className="text-muted-foreground">
                No history recorded for this sprint
              </TableCell>
            )}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );

  return (
    <ChartCard
      title="Velocity"
      description={
        velocity.averagePoints === null
          ? "Points committed at sprint start and completed by sprint end."
          : `Points committed at sprint start and completed by sprint end. Average ${formatPoints(velocity.averagePoints)} per finished sprint.`
      }
      table={table}
    >
      {sprints.length === 0 ? (
        <NoSprints sprintsEnabled={overview.sprintsEnabled} />
      ) : (
        <ChartContainer config={velocityConfig} className="aspect-auto h-72">
          <BarChart
            accessibilityLayer
            data={data}
            margin={{ top: 20, left: 4, right: 4 }}
            barGap={2}
          >
            <CartesianGrid vertical={false} />
            <XAxis
              dataKey="sprintNumber"
              tickLine={false}
              axisLine={false}
              height={36}
              interval={0}
              tick={<SprintTick sprints={sprints} />}
            />
            <YAxis tickLine={false} axisLine={false} width={32} />
            <ChartTooltip
              content={
                <ChartTooltipContent
                  labelFormatter={(value) => longSprint(String(value))}
                />
              }
            />
            <ChartLegend content={<ChartLegendContent />} />
            {velocity.averagePoints !== null && (
              <ReferenceLine
                y={velocity.averagePoints}
                stroke={REFERENCE}
                strokeDasharray="4 4"
                label={{
                  value: `Avg ${velocity.averagePoints}`,
                  position: "insideTopRight",
                  className: "fill-muted-foreground text-xs",
                }}
              />
            )}
            <Bar
              dataKey="committed"
              fill="var(--color-committed)"
              radius={[4, 4, 0, 0]}
            />
            <Bar
              dataKey="completed"
              fill="var(--color-completed)"
              radius={[4, 4, 0, 0]}
            >
              <LabelList
                dataKey="completed"
                position="top"
                className="fill-foreground text-xs"
              />
            </Bar>
          </BarChart>
        </ChartContainer>
      )}
    </ChartCard>
  );
}

/** Work carried into each sprint from the sprint before, with links. */
export function CarryoverCard({
  overview,
  projectId,
}: {
  overview: Overview;
  projectId: string;
}) {
  const { sprints } = overview;
  const data = sprints.map((sprint) => ({
    sprintNumber: sprint.sprintNumber,
    points:
      sprint.rolledIn?.reduce((sum, item) => sum + (item.points ?? 0), 0) ??
      null,
    issues: sprint.rolledIn?.length ?? null,
  }));
  const withRollovers = sprints.filter((sprint) => sprint.rolledIn?.length);

  return (
    <ChartCard
      title="Sprint rollover"
      description="Unfinished issues carried into each sprint from an earlier one."
      table={
        sprints.length > 0 && (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Sprint</TableHead>
                <TableHead className="text-right">Issues</TableHead>
                <TableHead className="text-right">Points</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.map((row) => (
                <TableRow key={row.sprintNumber}>
                  <TableCell>{longSprint(row.sprintNumber)}</TableCell>
                  <TableCell className="text-right tabular-nums">
                    {row.issues ?? "No history"}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {row.points ?? "No history"}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )
      }
    >
      {sprints.length === 0 ? (
        <NoSprints sprintsEnabled={overview.sprintsEnabled} />
      ) : (
        <>
          <ChartContainer config={carryoverConfig} className="aspect-auto h-56">
            <BarChart
              accessibilityLayer
              data={data}
              margin={{ top: 20, left: 4, right: 4 }}
            >
              <CartesianGrid vertical={false} />
              <XAxis
                dataKey="sprintNumber"
                tickLine={false}
                axisLine={false}
                height={36}
                interval={0}
                tick={<SprintTick sprints={sprints} />}
              />
              <YAxis
                tickLine={false}
                axisLine={false}
                width={32}
                allowDecimals={false}
              />
              <ChartTooltip
                content={
                  <ChartTooltipContent
                    labelFormatter={(value) => longSprint(String(value))}
                  />
                }
              />
              <Bar
                dataKey="points"
                fill="var(--color-points)"
                radius={[4, 4, 0, 0]}
              >
                <LabelList
                  dataKey="points"
                  position="top"
                  className="fill-foreground text-xs"
                />
              </Bar>
            </BarChart>
          </ChartContainer>
          {withRollovers.length === 0 ? (
            <Typography variant="caption">
              No issues were carried over in this range.
            </Typography>
          ) : (
            <ul className="space-y-3">
              {withRollovers.map((sprint) => (
                <li key={sprint.sprintNumber}>
                  <Typography variant="h5" as="h3">
                    Into {longSprint(sprint.sprintNumber)}
                  </Typography>
                  <ul className="mt-1 space-y-1">
                    {sprint.rolledIn!.map((item) => (
                      <li
                        key={`${item.issue.id}-${item.fromSprint}`}
                        className="flex items-baseline justify-between gap-3"
                      >
                        <Link
                          href={issueHref(projectId, item.issue.id)}
                          className="truncate text-sm underline-offset-4 hover:underline"
                        >
                          {item.issue.name}
                        </Link>
                        <Typography
                          variant="meta"
                          as="span"
                          className="shrink-0 tabular-nums"
                        >
                          from {shortSprint(item.fromSprint)}
                          {item.points !== null &&
                            ` · ${formatPoints(item.points)}`}
                        </Typography>
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </ChartCard>
  );
}
