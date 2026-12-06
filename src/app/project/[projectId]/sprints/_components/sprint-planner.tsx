"use client";

import {
  ChevronDownIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
} from "lucide-react";
import { useParams } from "next/navigation";
import { useMemo, useState } from "react";

import { IssueCard } from "@/app/_components/issue-card";
import { IssueDropZone } from "@/app/_components/issue-drop-zone";
import { Typography } from "@/app/_components/typography";
import { useUpdateIssue } from "@/app/_components/use-update-issue";
import { ViewRenderer } from "@/app/_components/view-renderer";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import {
  formatSprintLabel,
  getInclusiveSprintEndDate,
  getSprintCalendarDate,
  isPastSprint,
} from "@/lib/sprint";
import { api, type RouterOutputs } from "@/trpc/react";
import type { ViewConfiguration } from "@/server/db/schema";

type Story = RouterOutputs["story"]["list"][number];
type Sprint = RouterOutputs["sprint"]["listSprints"][number];
type Member = RouterOutputs["member"]["list"][number];

const RANGE_OPTIONS = [
  { value: "3-6", label: "3 past / 6 future", pastCount: 3, futureCount: 6 },
  { value: "6-12", label: "6 past / 12 future", pastCount: 6, futureCount: 12 },
  {
    value: "12-24",
    label: "12 past / 24 future",
    pastCount: 12,
    futureCount: 24,
  },
] as const;

// The default Board view's layout: one column per status, scrolling sideways.
const SPRINTS_DISABLED_VIEW: ViewConfiguration = {
  grouping: { column: "status", row: null },
};

const STATUS_COLUMNS = [
  { value: "backlog", label: "Backlog" },
  { value: "todo", label: "To do" },
  { value: "in_progress", label: "In progress" },
  { value: "done", label: "Done" },
] as const;

// Takes calendar dates from getSprintCalendarDate/getInclusiveSprintEndDate.
const formatDate = (date: Date) =>
  new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);

function getSprintIssues(issues: Story[], sprintNumber: string) {
  return issues.filter((issue) => issue.sprintNumber === sprintNumber);
}

function getPoints(issues: Story[]) {
  return issues.reduce((total, issue) => total + (issue.storyPoints ?? 0), 0);
}

function StatusColumn({
  label,
  issues,
  members,
  pendingIssueId,
  onDropIssue,
}: {
  label: string;
  issues: Story[];
  members: Member[];
  pendingIssueId: string | undefined;
  onDropIssue: (issueId: string) => void;
}) {
  return (
    <IssueDropZone
      onDropIssue={onDropIssue}
      className="min-h-32 rounded-xl border border-dashed p-3 pb-5"
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <Typography variant="h6" as="h4">
          {label}
        </Typography>
        <Badge variant="secondary">{issues.length}</Badge>
      </div>
      <div className="space-y-3">
        {issues.length > 0 ? (
          issues.map((issue) => (
            <IssueCard
              key={issue.id}
              issue={issue}
              members={members}
              draggable
              showSprint={false}
              pending={pendingIssueId === issue.id}
            />
          ))
        ) : (
          <Typography variant="caption">Drop issues here</Typography>
        )}
      </div>
    </IssueDropZone>
  );
}

function SprintSection({
  sprint,
  issues,
  members,
  current,
  past,
  pendingIssueId,
  onDropIssue,
}: {
  sprint: Sprint;
  issues: Story[];
  members: Member[];
  current: boolean;
  past: boolean;
  pendingIssueId: string | undefined;
  onDropIssue: (issueId: string, column: string) => void;
}) {
  const label = formatSprintLabel(sprint.sprintNumber) ?? sprint.sprintNumber;

  return (
    <section
      aria-labelledby={`sprint-${sprint.sprintNumber}`}
      className={past ? "scroll-mt-6 opacity-75" : "scroll-mt-6"}
    >
      {current && (
        <div className="text-primary mb-4 flex items-center gap-3">
          <div className="bg-primary/40 h-px flex-1" />
          <Typography variant="caption" as="span" className="font-semibold">
            Current sprint
          </Typography>
          <div className="bg-primary/40 h-px flex-1" />
        </div>
      )}
      <Card>
        <CardHeader className="border-b">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <Typography
                variant="h3"
                as="h2"
                id={`sprint-${sprint.sprintNumber}`}
              >
                {label}
              </Typography>
              <Typography variant="caption">
                {formatDate(getSprintCalendarDate(sprint.startDate))} -{" "}
                {formatDate(getInclusiveSprintEndDate(sprint.endDate))}
              </Typography>
            </div>
            <div className="flex gap-2">
              <Badge variant="outline">{issues.length} issues</Badge>
              <Badge variant="secondary">{getPoints(issues)} points</Badge>
            </div>
          </div>
        </CardHeader>
        <CardContent
          role="region"
          aria-label="Sprint status categories"
          tabIndex={0}
          className="relative w-full min-w-0 overflow-x-auto pt-4 pb-4"
        >
          <div className="grid w-full grid-cols-[repeat(4,minmax(16rem,1fr))] gap-4">
            {STATUS_COLUMNS.map((column) => {
              const columnIssues = issues.filter(
                (issue) => issue.column === column.value,
              );
              return (
                <StatusColumn
                  key={column.value}
                  label={column.label}
                  issues={columnIssues}
                  members={members}
                  pendingIssueId={pendingIssueId}
                  onDropIssue={(issueId) => onDropIssue(issueId, column.value)}
                />
              );
            })}
          </div>
        </CardContent>
      </Card>
    </section>
  );
}

export function SprintPlanner() {
  const { projectId } = useParams<{ projectId: string }>();
  const [range, setRange] = useState("3-6");
  const [backlogCollapsed, setBacklogCollapsed] = useState(false);
  const [showPast, setShowPast] = useState(false);
  const [expandedPast, setExpandedPast] = useState<Set<string>>(new Set());

  const selectedRange =
    RANGE_OPTIONS.find((option) => option.value === range) ?? RANGE_OPTIONS[0];
  const rangeInput = {
    projectId,
    pastCount: selectedRange.pastCount,
    futureCount: selectedRange.futureCount,
  };
  const issuesQuery = api.story.list.useQuery({ projectId });
  const sprintsQuery = api.sprint.listSprints.useQuery(rangeInput);
  const currentQuery = api.sprint.getCurrentSprint.useQuery({ projectId });
  const membersQuery = api.member.list.useQuery({ projectId });
  const sprints = useMemo(() => sprintsQuery.data ?? [], [sprintsQuery.data]);
  const { updateIssue, pendingIssueId } = useUpdateIssue({
    projectId,
    sprints,
  });
  const members = membersQuery.data ?? [];
  const issues = issuesQuery.data ?? [];
  const backlog = issues.filter((issue) => issue.sprintNumber === null);
  const currentSprintNumber = currentQuery.data?.sprintNumber;

  const hiddenPastCount = sprints.filter((sprint) =>
    isPastSprint(sprint),
  ).length;

  const moveIssue = (
    issueId: string,
    changes: { sprintNumber: string | null; column?: string },
  ) => {
    const issue = issues.find((item) => item.id === issueId);
    if (issue) updateIssue(issue, changes);
  };

  if (
    issuesQuery.isLoading ||
    sprintsQuery.isLoading ||
    currentQuery.isLoading
  ) {
    return (
      <div className="space-y-6" aria-busy="true">
        <Skeleton className="h-12 w-72" />
        <div className="grid gap-4 lg:grid-cols-[18rem_1fr]">
          <Skeleton className="h-96" />
          <Skeleton className="h-96" />
        </div>
      </div>
    );
  }

  if (issuesQuery.isError || sprintsQuery.isError || currentQuery.isError) {
    return (
      <Card role="alert">
        <CardContent className="pt-6">
          <Typography variant="h4">Unable to load sprint planning</Typography>
          <Typography variant="caption">
            Refresh the page and try again.
          </Typography>
        </CardContent>
      </Card>
    );
  }

  if (sprints.length === 0) {
    return (
      <div className="space-y-6">
        <div>
          <Typography variant="h1">Issues</Typography>
          <Typography variant="subtitle">
            Sprints are turned off for this project, so all issues are shown by
            status.
          </Typography>
        </div>
        <ViewRenderer
          projectId={projectId}
          configuration={SPRINTS_DISABLED_VIEW}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <Typography variant="h1">Sprint planning</Typography>
          <Typography variant="subtitle">
            Organize work across the backlog and scheduled sprints.
          </Typography>
        </div>
        <div className="flex items-center gap-2">
          <Typography variant="caption" as="span">
            <label htmlFor="sprint-range">Range</label>
          </Typography>
          <Select
            value={range}
            onValueChange={(value) => {
              if (value) setRange(value);
            }}
          >
            <SelectTrigger id="sprint-range" size="sm">
              <SelectValue>
                {(value) =>
                  RANGE_OPTIONS.find((option) => option.value === value)
                    ?.label ?? "Select sprint range"
                }
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              {RANGE_OPTIONS.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div
        className={`grid items-start gap-6 ${
          backlogCollapsed
            ? "lg:grid-cols-[3rem_minmax(0,1fr)]"
            : "lg:grid-cols-[18rem_minmax(0,1fr)]"
        }`}
      >
        <IssueDropZone
          role="complementary"
          aria-label="Backlog"
          onDropIssue={(issueId) => moveIssue(issueId, { sprintNumber: null })}
          className={
            backlogCollapsed
              ? "flex justify-center"
              : "space-y-3 lg:sticky lg:top-6 lg:max-h-[calc(100vh-3rem)] lg:overflow-y-auto"
          }
        >
          {backlogCollapsed && (
            <Button
              type="button"
              variant="outline"
              size="icon"
              aria-label="Expand backlog"
              aria-controls="sprint-backlog-content"
              aria-expanded={false}
              onClick={() => setBacklogCollapsed(false)}
            >
              <ChevronRightIcon />
            </Button>
          )}
          <div
            id="sprint-backlog-content"
            hidden={backlogCollapsed}
            className="space-y-3"
          >
            <div className="flex items-center justify-between">
              <Typography variant="h3" as="h2">
                Backlog
              </Typography>
              <div className="flex items-center gap-2">
                <Badge variant="secondary">{backlog.length}</Badge>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Collapse backlog"
                  aria-controls="sprint-backlog-content"
                  aria-expanded
                  onClick={() => setBacklogCollapsed(true)}
                >
                  <ChevronLeftIcon />
                </Button>
              </div>
            </div>
            <Typography variant="caption">
              Issues without a sprint, including assigned issues.
            </Typography>
            {backlog.length === 0 ? (
              <Card>
                <CardContent className="pt-6">
                  <Typography variant="caption">No backlog issues.</Typography>
                </CardContent>
              </Card>
            ) : (
              backlog.map((issue) => (
                <IssueCard
                  key={issue.id}
                  issue={issue}
                  members={members}
                  draggable
                  showSprint={false}
                  pending={pendingIssueId === issue.id}
                />
              ))
            )}
          </div>
        </IssueDropZone>

        <div className="min-w-0 space-y-6">
          {hiddenPastCount > 0 && (
            <Button
              type="button"
              variant="outline"
              onClick={() => setShowPast((value) => !value)}
              aria-expanded={showPast}
            >
              {showPast ? <ChevronDownIcon /> : <ChevronRightIcon />}
              {showPast ? "Hide past sprints" : "Show past sprints"}
              <Badge variant="secondary">{hiddenPastCount}</Badge>
            </Button>
          )}
          {sprints.map((sprint) => {
            const past = isPastSprint(sprint);
            const expanded = expandedPast.has(sprint.sprintNumber);
            if (past && !showPast && !expanded) {
              return (
                <Button
                  key={sprint.sprintNumber}
                  type="button"
                  variant="ghost"
                  className="mb-2"
                  onClick={() =>
                    setExpandedPast((previous) => {
                      const next = new Set(previous);
                      next.add(sprint.sprintNumber);
                      return next;
                    })
                  }
                  aria-expanded={false}
                >
                  <ChevronRightIcon />
                  {formatSprintLabel(sprint.sprintNumber) ??
                    sprint.sprintNumber}
                </Button>
              );
            }
            return (
              <div key={sprint.sprintNumber}>
                {past && !showPast && expanded && (
                  <Button
                    type="button"
                    variant="ghost"
                    className="mb-2"
                    onClick={() =>
                      setExpandedPast((previous) => {
                        const next = new Set(previous);
                        next.delete(sprint.sprintNumber);
                        return next;
                      })
                    }
                    aria-expanded
                  >
                    <ChevronDownIcon />
                    {formatSprintLabel(sprint.sprintNumber) ??
                      sprint.sprintNumber}
                  </Button>
                )}
                <SprintSection
                  sprint={sprint}
                  issues={getSprintIssues(issues, sprint.sprintNumber)}
                  members={members}
                  current={sprint.sprintNumber === currentSprintNumber}
                  past={past}
                  pendingIssueId={pendingIssueId}
                  onDropIssue={(issueId, column) =>
                    moveIssue(issueId, {
                      sprintNumber: sprint.sprintNumber,
                      column,
                    })
                  }
                />
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
