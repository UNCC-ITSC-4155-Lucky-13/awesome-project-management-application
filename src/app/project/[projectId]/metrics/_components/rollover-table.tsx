"use client";

import Link from "next/link";
import { FlagIcon } from "lucide-react";

import { StatusLabel } from "@/app/_components/status-icon";
import { Typography } from "@/app/_components/typography";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { projectHref } from "@/lib/project-navigation";
import { formatSprintLabel } from "@/lib/sprint";
import { api } from "@/trpc/react";

const formatDate = (value: Date) =>
  new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(value);

const sprintLabel = (sprint: string) => formatSprintLabel(sprint) ?? sprint;

/** Every rollover in the project, one row per move, newest first. */
export function RolloverTable({ projectId }: { projectId: string }) {
  const rollovers = api.metrics.rollovers.useQuery({ projectId });
  const rows = rollovers.data ?? [];
  const issueCount = new Set(rows.map((row) => row.storyId)).size;

  return (
    <section className="space-y-4" aria-labelledby="rollovers-heading">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <Typography variant="h2" id="rollovers-heading">
            Rolled-over issues
          </Typography>
          <Typography variant="caption">
            Each time an unfinished issue moved from an ended sprint into the
            next one.
          </Typography>
        </div>
        {rows.length > 0 && (
          <dl className="flex gap-6 text-right">
            <div>
              <dt className="text-muted-foreground text-xs">Rollovers</dt>
              <dd className="text-xl font-semibold tabular-nums">
                {rows.length}
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground text-xs">Issues affected</dt>
              <dd className="text-xl font-semibold tabular-nums">
                {issueCount}
              </dd>
            </div>
          </dl>
        )}
      </div>

      {rollovers.isPending ? (
        <Skeleton className="h-40 w-full" />
      ) : rollovers.isError ? (
        <Typography variant="caption" role="alert">
          Could not load rollovers. Refresh to try again.
        </Typography>
      ) : rows.length === 0 ? (
        <div className="text-muted-foreground rounded-lg border border-dashed p-8 text-center text-sm">
          No issues have rolled over yet.
        </div>
      ) : (
        <div className="rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Issue</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>From</TableHead>
                <TableHead>To</TableHead>
                <TableHead className="text-right">Rolled over</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((row) => (
                <TableRow key={row.id}>
                  <TableCell className="max-w-72">
                    <Link
                      href={`${projectHref(projectId)}/issues/${row.storyId}`}
                      className="flex items-center gap-2 font-medium hover:underline"
                    >
                      <FlagIcon
                        aria-hidden
                        className="size-3.5 shrink-0 fill-amber-500 text-amber-500"
                      />
                      <span className="truncate">{row.storyName}</span>
                    </Link>
                  </TableCell>
                  <TableCell>
                    {row.closedAt ? (
                      <Badge variant="secondary">Closed</Badge>
                    ) : (
                      <StatusLabel status={row.column} />
                    )}
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {sprintLabel(row.fromSprint)}
                  </TableCell>
                  <TableCell>{sprintLabel(row.toSprint)}</TableCell>
                  <TableCell className="text-muted-foreground text-right tabular-nums">
                    {formatDate(row.rolledAt)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </section>
  );
}
