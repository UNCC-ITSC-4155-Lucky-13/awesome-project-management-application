"use client";

import { keepPreviousData } from "@tanstack/react-query";
import { CalendarDaysIcon, CalendarSearchIcon } from "lucide-react";
import { useParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";

import { BoardColumn } from "@/app/_components/board-column";
import { IssueCard } from "@/app/_components/issue-card";
import { PageActions, PageHeader } from "@/app/_components/page-header";
import { QuickAddIssue } from "@/app/_components/quick-add-issue";
import { StatusIcon } from "@/app/_components/status-icon";
import { Typography } from "@/app/_components/typography";
import { useUpdateIssue } from "@/app/_components/use-update-issue";
import { ViewRenderer } from "@/app/_components/view-renderer";
import { useMediaQuery } from "@/hooks/use-media-query";
import { applyBacklogFilter, useBacklogFilter } from "./backlog-filter";
import { UnscheduledIssues } from "./unscheduled-issues";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Skeleton } from "@/components/ui/skeleton";
import { ISSUE_STATUSES } from "@/lib/status";
import {
  formatSprintLabel,
  getInclusiveSprintEndDate,
  getSprintCalendarDate,
  isPastSprint,
} from "@/lib/sprint";
import { cn } from "@/lib/utils";
import { api, type RouterOutputs } from "@/trpc/react";
import type { ViewConfiguration } from "@/server/db/schema";

type Story = RouterOutputs["story"]["list"][number];
type Sprint = RouterOutputs["sprint"]["listSprints"][number];
type Member = RouterOutputs["member"]["list"][number];

/** How many sprints to add each time the list reaches an end. */
const PAGE = 6;
const MAX_WINDOW = 500;

// With sprints off, show every issue on a status board instead.
const SPRINTS_DISABLED_VIEW: ViewConfiguration = {
  grouping: { column: "status", row: null },
};

// Takes calendar dates from getSprintCalendarDate/getInclusiveSprintEndDate.
const formatDate = (date: Date) =>
  new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);

const sprintElementId = (sprintNumber: string) => `sprint-${sprintNumber}`;

/** Top bar height plus a gap, in px. */
const SCROLL_OFFSET = 64;

function scrollToSprint(sprintNumber: string, behavior: ScrollBehavior) {
  const section = document.getElementById(sprintElementId(sprintNumber));
  if (!section) return;
  // On narrow screens the unscheduled issues are pinned above the sprints.
  const pinned = document
    .querySelector("[data-pinned-unscheduled]")
    ?.getBoundingClientRect().height;
  section.style.scrollMarginTop = `${SCROLL_OFFSET + (pinned ?? 0)}px`;
  section.scrollIntoView({ block: "start", behavior });
}

/** Tracks whether the returned element is near the viewport. */
function useNearViewport(enabled: boolean) {
  const ref = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    const element = ref.current;
    if (!element || !enabled) return;
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[entries.length - 1];
        if (entry) setNear(entry.isIntersecting);
      },
      { rootMargin: "400px 0px" },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [enabled]);
  return [ref, near] as const;
}

function SprintSection({
  projectId,
  sprint,
  issues,
  members,
  current,
  pendingIssueId,
  onDropIssue,
}: {
  projectId: string;
  sprint: Sprint;
  issues: Story[];
  members: Member[];
  current: boolean;
  pendingIssueId: string | undefined;
  onDropIssue: (issueId: string, column: string) => void;
}) {
  const past = isPastSprint(sprint);
  const label = formatSprintLabel(sprint.sprintNumber) ?? sprint.sprintNumber;
  const points = issues.reduce(
    (total, issue) => total + (issue.storyPoints ?? 0),
    0,
  );

  return (
    <section
      id={sprintElementId(sprint.sprintNumber)}
      aria-labelledby={`${sprintElementId(sprint.sprintNumber)}-title`}
      className={cn("w-max space-y-3", past && "opacity-70")}
    >
      <header className="sticky left-0 flex w-fit flex-wrap items-baseline gap-x-3 gap-y-1">
        <Typography
          variant="h2"
          id={`${sprintElementId(sprint.sprintNumber)}-title`}
        >
          {label}
        </Typography>
        <Typography variant="caption" as="span">
          {formatDate(getSprintCalendarDate(sprint.startDate))} –{" "}
          {formatDate(getInclusiveSprintEndDate(sprint.endDate))}
        </Typography>
        {current && <Badge>Current</Badge>}
        {past && <Badge variant="secondary">Ended</Badge>}
        <Typography variant="caption" as="span" className="tabular-nums">
          {issues.length} {issues.length === 1 ? "issue" : "issues"} · {points}{" "}
          pts
        </Typography>
      </header>
      <div className="flex gap-3">
        {past && issues.length === 0 && (
          <Typography variant="caption" className="sticky left-0">
            No issues in this sprint.
          </Typography>
        )}
        {ISSUE_STATUSES.map((status) => {
          const columnIssues = issues.filter(
            (issue) => issue.column === status.key,
          );
          // Backlog means "no sprint", so a sprint only shows that column
          // while something in it still has that status. Ended sprints only
          // show the columns that hold issues.
          if (columnIssues.length === 0 && (past || status.key === "backlog")) {
            return null;
          }
          return (
            <BoardColumn
              key={status.key}
              title={status.label}
              icon={<StatusIcon status={status.key} />}
              count={columnIssues.length}
              onDropIssue={(issueId) => onDropIssue(issueId, status.key)}
              footer={
                past ? undefined : (
                  <QuickAddIssue
                    projectId={projectId}
                    column={status.key}
                    sprintNumber={sprint.sprintNumber}
                  />
                )
              }
            >
              {columnIssues.map((issue) => (
                <IssueCard
                  key={issue.id}
                  issue={issue}
                  members={members}
                  draggable
                  showStatus={false}
                  showSprint={false}
                  pending={pendingIssueId === issue.id}
                />
              ))}
            </BoardColumn>
          );
        })}
      </div>
    </section>
  );
}

export function SprintPlanner() {
  const { projectId } = useParams<{ projectId: string }>();
  const [range, setRange] = useState({ pastCount: 3, futureCount: PAGE });
  const [jumpOpen, setJumpOpen] = useState(false);
  const [target, setTarget] = useState<Date | null>(null);
  const [ready, setReady] = useState(false);

  // Every closed issue, so ended sprints keep their finished work.
  const issuesQuery = api.story.list.useQuery({ projectId, closed: "all" });
  const sprintsQuery = api.sprint.listSprints.useQuery(
    { projectId, ...range },
    { placeholderData: keepPreviousData },
  );
  const currentQuery = api.sprint.getCurrentSprint.useQuery({ projectId });
  const membersQuery = api.member.list.useQuery({ projectId });
  const sprints = useMemo(() => sprintsQuery.data ?? [], [sprintsQuery.data]);
  const { updateIssue, pendingIssueId } = useUpdateIssue({
    projectId,
    sprints,
  });
  const members = membersQuery.data ?? [];
  const issues = issuesQuery.data ?? [];
  const wide = useMediaQuery("(min-width: 64rem)");
  const [backlogFilter, setBacklogFilter] = useBacklogFilter(projectId);
  const backlog = applyBacklogFilter(
    issues.filter((issue) => issue.sprintNumber === null && !issue.closedAt),
    backlogFilter,
  );
  const currentSprintNumber = currentQuery.data?.sprintNumber;
  const hasMorePast =
    range.pastCount < MAX_WINDOW &&
    sprints.length > 0 &&
    // The schedule has no sprints before the first one returned.
    sprints.filter((sprint) => isPastSprint(sprint)).length >= range.pastCount;

  // Start at the current sprint.
  useEffect(() => {
    if (ready || sprintsQuery.isLoading || !sprints.length) return;
    const start =
      currentSprintNumber ??
      sprints.find((sprint) => !isPastSprint(sprint))?.sprintNumber;
    if (start) scrollToSprint(start, "instant");
    // Let the page settle before the edges start loading more.
    const timer = setTimeout(() => setReady(true), 300);
    return () => clearTimeout(timer);
  }, [ready, sprintsQuery.isLoading, sprints, currentSprintNumber]);

  // Jump to a chosen date once its sprint has loaded.
  useEffect(() => {
    if (!target || !sprints.length || sprintsQuery.isFetching) return;
    const first = sprints[0]!;
    const last = sprints[sprints.length - 1]!;
    const match = sprints.find(
      (sprint) => sprint.startDate <= target && target < sprint.endDate,
    );
    if (match) {
      scrollToSprint(match.sprintNumber, "instant");
      setTarget(null);
      return;
    }
    const length = Math.max(
      1,
      first.endDate.getTime() - first.startDate.getTime(),
    );
    if (target < first.startDate && hasMorePast) {
      const extra =
        Math.ceil((first.startDate.getTime() - target.getTime()) / length) + 1;
      setRange((current) => ({
        ...current,
        pastCount: Math.min(MAX_WINDOW, current.pastCount + extra),
      }));
    } else if (target >= last.endDate && range.futureCount < MAX_WINDOW) {
      const extra =
        Math.ceil((target.getTime() - last.endDate.getTime()) / length) + 1;
      setRange((current) => ({
        ...current,
        futureCount: Math.min(MAX_WINDOW, current.futureCount + extra),
      }));
    } else {
      // Outside the schedule: go to the nearest end.
      scrollToSprint(
        (target < first.startDate ? first : last).sprintNumber,
        "instant",
      );
      setTarget(null);
    }
  }, [target, sprints, sprintsQuery.isFetching, hasMorePast, range]);

  const loadMore = (direction: "past" | "future") => {
    if (!ready || sprintsQuery.isFetching) return;
    if (direction === "past" && !hasMorePast) return;
    setRange((current) =>
      direction === "past"
        ? {
            ...current,
            pastCount: Math.min(MAX_WINDOW, current.pastCount + PAGE),
          }
        : {
            ...current,
            futureCount: Math.min(MAX_WINDOW, current.futureCount + PAGE),
          },
    );
  };
  const [topSentinel, nearTop] = useNearViewport(ready);
  const [bottomSentinel, nearBottom] = useNearViewport(ready);
  // Keep loading while an end stays in view. Checking again after each fetch
  // matters: reaching the end mid-fetch fires no new intersection event.
  const fetching = sprintsQuery.isFetching;
  useEffect(() => {
    if (nearBottom && !fetching) loadMore("future");
    if (nearTop && !fetching) loadMore("past");
    // loadMore only reads state that these dependencies already cover.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nearBottom, nearTop, fetching, ready]);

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
      <div className="flex gap-6" aria-busy="true">
        <PageHeader title="Sprints" icon={<CalendarDaysIcon />} />
        <Skeleton className="h-96 w-72 shrink-0 rounded-xl" />
        <div className="flex-1 space-y-3">
          <Skeleton className="h-7 w-64" />
          <Skeleton className="h-64 w-full rounded-xl" />
        </div>
      </div>
    );
  }

  if (issuesQuery.isError || sprintsQuery.isError || currentQuery.isError) {
    return (
      <div role="alert" className="py-12 text-center">
        <PageHeader title="Sprints" icon={<CalendarDaysIcon />} />
        <Typography variant="h2">Unable to load sprints</Typography>
        <Typography variant="caption">
          Refresh the page and try again.
        </Typography>
      </div>
    );
  }

  if (sprints.length === 0) {
    return (
      <>
        <PageHeader title="Issues" icon={<CalendarDaysIcon />} />
        <ViewRenderer
          projectId={projectId}
          configuration={SPRINTS_DISABLED_VIEW}
        />
      </>
    );
  }

  return (
    <>
      <PageHeader title="Sprints" icon={<CalendarDaysIcon />} />
      <PageActions>
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            if (currentSprintNumber)
              scrollToSprint(currentSprintNumber, "smooth");
          }}
          disabled={!currentSprintNumber}
        >
          Today
        </Button>
        <Popover open={jumpOpen} onOpenChange={setJumpOpen}>
          <PopoverTrigger render={<Button variant="outline" size="sm" />}>
            <CalendarSearchIcon aria-hidden />
            Jump to date
          </PopoverTrigger>
          <PopoverContent align="end" className="w-auto p-0">
            <Calendar
              mode="single"
              defaultMonth={new Date()}
              onSelect={(date) => {
                if (!date) return;
                setJumpOpen(false);
                setTarget(date);
              }}
            />
          </PopoverContent>
        </Popover>
      </PageActions>

      <div className="flex flex-col items-start lg:flex-row lg:gap-6">
        <UnscheduledIssues
          layout={wide ? "column" : "bar"}
          projectId={projectId}
          issues={backlog}
          members={members}
          filter={backlogFilter}
          onFilterChange={setBacklogFilter}
          pendingIssueId={pendingIssueId}
          onDropIssue={(issueId) => moveIssue(issueId, { sprintNumber: null })}
        />

        <div className="-mr-4 w-full min-w-0 flex-1 overflow-x-auto pb-6 md:-mr-6">
          <div ref={topSentinel} aria-hidden className="h-px" />
          {sprintsQuery.isFetching && range.pastCount > 3 && (
            <Skeleton className="mb-6 h-7 w-64" />
          )}
          {/* Padding on the content, so the right end keeps a gap when
              scrolled all the way. */}
          <div className="w-max min-w-full space-y-10 pr-4 md:pr-6">
            {sprints.map((sprint) => (
              <SprintSection
                key={sprint.sprintNumber}
                projectId={projectId}
                sprint={sprint}
                issues={issues.filter(
                  (issue) => issue.sprintNumber === sprint.sprintNumber,
                )}
                members={members}
                current={sprint.sprintNumber === currentSprintNumber}
                pendingIssueId={pendingIssueId}
                onDropIssue={(issueId, column) =>
                  moveIssue(issueId, {
                    sprintNumber: sprint.sprintNumber,
                    column,
                  })
                }
              />
            ))}
          </div>
          {/* Room below the last sprint so any sprint can scroll to the top. */}
          <div className="min-h-[calc(100vh-10rem)]">
            <div ref={bottomSentinel} aria-hidden className="h-px" />
            {sprintsQuery.isFetching && <Skeleton className="mt-6 h-7 w-64" />}
          </div>
        </div>
      </div>
    </>
  );
}
