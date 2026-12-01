"use client";

import {
  ChevronDownIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  GripVerticalIcon,
  Loader2Icon,
} from "lucide-react";
import { useParams } from "next/navigation";
import { useMemo, useState } from "react";

import { IssueCard } from "@/app/_components/issue-card";
import { Typography } from "@/app/_components/typography";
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
import { toast } from "@/components/ui/toast";
import { formatSprintLabel, getInclusiveSprintEndDate } from "@/lib/sprint";
import { api, type RouterOutputs } from "@/trpc/react";

type Story = RouterOutputs["story"]["list"][number];
type Sprint = RouterOutputs["sprint"]["listSprints"][number];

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

const STATUS_COLUMNS = [
  { value: "backlog", label: "Backlog" },
  { value: "todo", label: "To do" },
  { value: "in_progress", label: "In progress" },
  { value: "done", label: "Done" },
] as const;

const formatDate = (date: Date) =>
  new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);

function isPastSprint(sprint: Sprint) {
  return sprint.endDate.getTime() <= Date.now();
}

function getSprintIssues(issues: Story[], sprintNumber: string) {
  return issues.filter((issue) => issue.sprintNumber === sprintNumber);
}

function getPoints(issues: Story[]) {
  return issues.reduce((total, issue) => total + (issue.storyPoints ?? 0), 0);
}

function PlannerIssue({ issue, moving }: { issue: Story; moving: boolean }) {
  const [dragging, setDragging] = useState(false);

  return (
    <div
      draggable={!moving}
      onDragStart={(event) => {
        event.dataTransfer.effectAllowed = "move";
        event.dataTransfer.setData("text/plain", issue.id);
        setDragging(true);
      }}
      onDragEnd={() => setDragging(false)}
      className={`cursor-grab active:cursor-grabbing ${
        dragging ? "opacity-50" : ""
      }`}
    >
      <div className="mb-2 flex items-center gap-2" aria-hidden="true">
        <GripVerticalIcon className="text-muted-foreground size-4 shrink-0" />
      </div>
      <IssueCard issue={issue} showSprint={false} />
    </div>
  );
}

function StatusColumn({
  label,
  issues,
  movingId,
  dropTarget,
  onDrop,
}: {
  label: string;
  issues: Story[];
  movingId: string | null;
  dropTarget: string | null;
  onDrop: (event: React.DragEvent<HTMLDivElement>) => void;
}) {
  return (
    <div
      onDragOver={(event) => {
        event.preventDefault();
        event.dataTransfer.dropEffect = "move";
      }}
      onDrop={onDrop}
      className={`min-h-32 rounded-xl border border-dashed p-3 transition-colors ${
        dropTarget ? "border-primary bg-primary/5" : "border-border"
      }`}
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <Typography variant="h6" as="h4">
          {label}
        </Typography>
        <Badge variant="secondary">{issues.length}</Badge>
      </div>
      <div
        role="region"
        aria-label={`${label} issues`}
        tabIndex={0}
        className="flex min-w-0 gap-3 overflow-x-auto pb-3"
      >
        {issues.length > 0 ? (
          issues.map((issue) => (
            <div key={issue.id} className="w-64 shrink-0">
              <PlannerIssue issue={issue} moving={movingId === issue.id} />
            </div>
          ))
        ) : (
          <Typography variant="caption">Drop issues here</Typography>
        )}
      </div>
    </div>
  );
}

function SprintSection({
  sprint,
  issues,
  allIssues,
  current,
  past,
  movingId,
  onMove,
}: {
  sprint: Sprint;
  issues: Story[];
  allIssues: Story[];
  current: boolean;
  past: boolean;
  movingId: string | null;
  onMove: (issue: Story, sprintNumber: string | null, column: string) => void;
}) {
  const [dropTarget, setDropTarget] = useState<string | null>(null);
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
                {formatDate(sprint.startDate)} -{" "}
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
          aria-label="Sprint status columns"
          tabIndex={0}
          className="w-full min-w-0 overflow-x-auto pt-4 pb-4"
        >
          <div className="flex w-full gap-4">
            {STATUS_COLUMNS.map((column) => {
              const columnIssues = issues.filter(
                (issue) => issue.column === column.value,
              );
              const target = `${sprint.sprintNumber}:${column.value}`;
              return (
                <div key={column.value} className="min-w-[16rem] flex-1">
                  <StatusColumn
                    label={column.label}
                    issues={columnIssues}
                    movingId={movingId}
                    dropTarget={dropTarget === target ? target : null}
                    onDrop={(event) => {
                      event.preventDefault();
                      const issueId = event.dataTransfer.getData("text/plain");
                      const issue = allIssues.find(
                        (item) => item.id === issueId,
                      );
                      setDropTarget(null);
                      if (issue)
                        onMove(issue, sprint.sprintNumber, column.value);
                    }}
                  />
                </div>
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
  const [movingId, setMovingId] = useState<string | null>(null);
  const [moveError, setMoveError] = useState<string | null>(null);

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
  const utils = api.useUtils();
  const updateStory = api.story.update.useMutation();

  const sprints = useMemo(() => sprintsQuery.data ?? [], [sprintsQuery.data]);
  const issues = issuesQuery.data ?? [];
  const backlog = issues.filter((issue) => issue.sprintNumber === null);
  const currentSprintNumber = currentQuery.data?.sprintNumber;

  const hiddenPastCount = sprints.filter(isPastSprint).length;

  const moveIssue = async (
    issue: Story,
    sprintNumber: string | null,
    column = issue.column,
  ) => {
    if (issue.sprintNumber === sprintNumber && issue.column === column) return;
    const targetSprint = sprints.find(
      (sprint) => sprint.sprintNumber === sprintNumber,
    );
    if (targetSprint && isPastSprint(targetSprint)) {
      toast.add({
        type: "error",
        title: "Cannot move issue",
        description: "You can't move issues to a past sprint.",
      });
      return;
    }
    setMovingId(issue.id);
    setMoveError(null);
    try {
      await updateStory.mutateAsync({ id: issue.id, sprintNumber, column });
      await Promise.all([
        utils.story.list.invalidate({ projectId }),
        utils.sprint.listSprints.invalidate(rangeInput),
      ]);
    } catch {
      setMoveError(`Could not move "${issue.name}". Please try again.`);
    } finally {
      setMovingId(null);
    }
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
            Sprint planning is disabled for this project. All issues are shown
            below.
          </Typography>
        </div>
        {backlog.length === 0 ? (
          <Typography variant="caption">No issues yet.</Typography>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {issues.map((issue) => (
              <IssueCard key={issue.id} issue={issue} />
            ))}
          </div>
        )}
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

      {moveError && (
        <div
          role="alert"
          className="border-destructive/30 bg-destructive/10 text-destructive rounded-lg border px-3 py-2 text-sm"
        >
          {moveError}
        </div>
      )}

      <div
        className={`grid items-start gap-6 ${
          backlogCollapsed
            ? "lg:grid-cols-[3rem_minmax(0,1fr)]"
            : "lg:grid-cols-[18rem_minmax(0,1fr)]"
        }`}
      >
        <aside
          aria-label="Backlog"
          className={
            backlogCollapsed
              ? "flex justify-center"
              : "space-y-3 lg:sticky lg:top-6 lg:max-h-[calc(100vh-3rem)] lg:overflow-y-auto"
          }
          onDragOver={(event) => {
            event.preventDefault();
            event.dataTransfer.dropEffect = "move";
          }}
          onDrop={(event) => {
            event.preventDefault();
            const issue = issues.find(
              (item) => item.id === event.dataTransfer.getData("text/plain"),
            );
            if (issue) void moveIssue(issue, null);
          }}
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
                <PlannerIssue
                  key={issue.id}
                  issue={issue}
                  moving={movingId === issue.id}
                />
              ))
            )}
          </div>
        </aside>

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
                  allIssues={issues}
                  current={sprint.sprintNumber === currentSprintNumber}
                  past={past}
                  movingId={movingId}
                  onMove={(issue, sprintNumber, column) =>
                    void moveIssue(issue, sprintNumber, column)
                  }
                />
              </div>
            );
          })}
        </div>
      </div>
      {updateStory.isPending && (
        <div className="text-muted-foreground flex items-center gap-2 text-sm">
          <Loader2Icon className="size-4 animate-spin" aria-hidden="true" />
          Saving sprint assignment...
        </div>
      )}
    </div>
  );
}
