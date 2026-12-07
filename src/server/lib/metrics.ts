/**
 * Sprint and flow metrics calculated from `story_history` snapshots.
 *
 * Counting rules:
 * - An issue is in a sprint while its snapshot has that sprint number and it
 *   is not closed as not planned.
 * - An issue is completed while it is in Done or closed as completed.
 * - Story points are read from the snapshot at the moment being measured, so
 *   later point changes never rewrite a past sprint.
 * - A reopened issue counts as completed in every sprint it ends in Done. Its
 *   cycle time restarts from the next time it enters In Progress.
 * - An issue with several assignees credits its full points to each of them in
 *   per-person totals. The team total still counts the issue once.
 * - Rollovers run on the first request after a sprint ends. They are measured
 *   from the start of the sprint they moved into, so carried-over work is part
 *   of that sprint's commitment. A finished issue reopened after its sprint
 *   ended also moves forward, but counts as scope added when it was reopened.
 * - Anything that depends on history from before tracking began is returned as
 *   null (unavailable), never as zero. Flow metrics for a range that starts
 *   before tracking are measured from when tracking began.
 */
import { millisecondsInDay } from "date-fns/constants";

import type { Sprint } from "./sprints";

export type CloseReason = "completed" | "not_planned" | null;

export type Snapshot = {
  storyId: string;
  kind: string;
  recordedAt: Date;
  column: string;
  sprintNumber: string | null;
  storyPoints: number | null;
  assigneeIds: string[];
  closeReason: CloseReason;
};

/** A snapshot with the time it takes effect for metrics. */
export type TimedSnapshot = Snapshot & { effectiveAt: Date };

export type Rollover = {
  storyId: string;
  fromSprint: string;
  toSprint: string;
  rolledAt: Date;
};

export const isCompleted = (snapshot: Snapshot) =>
  snapshot.closeReason === "completed" ||
  (snapshot.column === "done" && snapshot.closeReason !== "not_planned");

export const inSprint = (snapshot: Snapshot, sprintNumber: string) =>
  snapshot.sprintNumber === sprintNumber &&
  snapshot.closeReason !== "not_planned";

const points = (snapshot: Snapshot) => snapshot.storyPoints ?? 0;

/** Rounds to one decimal place. */
export const round1 = (value: number) => Math.round(value * 10) / 10;

export const toDays = (milliseconds: number) =>
  round1(milliseconds / millisecondsInDay);

/**
 * Groups ordered snapshots by issue. Rollover snapshots take effect when the
 * sprint they moved into started, but never before the issue's prior snapshot.
 */
export function buildTimelines(snapshots: Snapshot[], sprints: Sprint[]) {
  const starts = new Map(
    sprints.map((sprint) => [sprint.sprintNumber, sprint.startDate]),
  );
  const timelines = new Map<string, TimedSnapshot[]>();
  for (const snapshot of snapshots) {
    const timeline = timelines.get(snapshot.storyId) ?? [];
    let effectiveAt = snapshot.recordedAt;
    const start = snapshot.sprintNumber && starts.get(snapshot.sprintNumber);
    const previous = timeline.at(-1);
    if (snapshot.kind === "rolled_over" && start && previous) {
      effectiveAt = new Date(
        Math.min(
          snapshot.recordedAt.getTime(),
          Math.max(start.getTime(), previous.effectiveAt.getTime()),
        ),
      );
    }
    timeline.push({ ...snapshot, effectiveAt });
    timelines.set(snapshot.storyId, timeline);
  }
  return timelines;
}

/** The issue's latest state at `at`, or null if it did not exist yet. */
export function stateAt(timeline: TimedSnapshot[], at: Date) {
  let state: TimedSnapshot | null = null;
  for (const snapshot of timeline) {
    if (snapshot.effectiveAt > at) break;
    state = snapshot;
  }
  return state;
}

type Total = { issues: number; points: number };

const total = (snapshots: Snapshot[]): Total => ({
  issues: snapshots.length,
  points: snapshots.reduce((sum, snapshot) => sum + points(snapshot), 0),
});

/** Every issue's state in a sprint at `at`. */
function sprintStates(
  timelines: Map<string, TimedSnapshot[]>,
  sprintNumber: string,
  at: Date,
) {
  const states = new Map<string, TimedSnapshot>();
  for (const [storyId, timeline] of timelines) {
    const state = stateAt(timeline, at);
    if (state && inSprint(state, sprintNumber)) states.set(storyId, state);
  }
  return states;
}

const ratio = (part: number, whole: number) =>
  whole === 0 ? null : Math.round((part / whole) * 1000) / 1000;

export type SprintTotals = {
  /** In the sprint when it started, including work carried into it. */
  committed: Total;
  /** Joined after the sprint started, at points when joining. */
  added: Total;
  /** Left the sprint before it ended, at points when leaving. */
  removed: Total;
  completed: Total;
  /** Committed work that was completed, at its committed points. */
  completedCommitted: Total;
  /** Unfinished when the sprint ended, or so far for the current sprint. */
  remaining: Total;
  /** Completed committed points / committed points. */
  commitmentRate: number | null;
  /** Remaining points / all points in the sprint at the end. */
  carryoverRate: number | null;
};

/**
 * Work that joined or left a sprint after it started. Each move counts, so an
 * issue added and removed mid-sprint shows in both totals.
 */
function scopeChanges(
  timelines: Map<string, TimedSnapshot[]>,
  sprint: Sprint,
  end: Date,
) {
  const added = new Map<string, number>();
  const removed = new Map<string, number>();
  for (const [storyId, timeline] of timelines) {
    let previous = stateAt(timeline, sprint.startDate);
    for (const snapshot of timeline) {
      if (snapshot.effectiveAt <= sprint.startDate) continue;
      if (snapshot.effectiveAt > end) break;
      const was = previous !== null && inSprint(previous, sprint.sprintNumber);
      const is = inSprint(snapshot, sprint.sprintNumber);
      if (!was && is) {
        added.set(storyId, (added.get(storyId) ?? 0) + points(snapshot));
      } else if (was && !is) {
        removed.set(storyId, (removed.get(storyId) ?? 0) + points(previous!));
      }
      previous = snapshot;
    }
  }
  const sum = (moves: Map<string, number>): Total => ({
    issues: moves.size,
    points: [...moves.values()].reduce((total, value) => total + value, 0),
  });
  return { added: sum(added), removed: sum(removed) };
}

/** Totals for one sprint measured at its end, or at `now` while it runs. */
export function summarizeSprint(
  timelines: Map<string, TimedSnapshot[]>,
  sprint: Sprint,
  now: Date,
): SprintTotals {
  const end = new Date(Math.min(sprint.endDate.getTime() - 1, now.getTime()));
  const atStart = sprintStates(
    timelines,
    sprint.sprintNumber,
    sprint.startDate,
  );
  const atEnd = sprintStates(timelines, sprint.sprintNumber, end);
  const endStates = [...atEnd.values()];
  const completed = endStates.filter(isCompleted);
  const remaining = endStates.filter((state) => !isCompleted(state));
  const committed = total([...atStart.values()]);
  // Measured at committed points so re-estimates cannot push it past 100%.
  const completedCommitted = total(
    [...atStart.values()].filter((state) => {
      const final = atEnd.get(state.storyId);
      return final !== undefined && isCompleted(final);
    }),
  );
  const remainingTotal = total(remaining);
  const endTotal = total(endStates);
  return {
    committed,
    ...scopeChanges(timelines, sprint, end),
    completed: total(completed),
    completedCommitted,
    remaining: remainingTotal,
    commitmentRate: ratio(completedCommitted.points, committed.points),
    carryoverRate: ratio(remainingTotal.points, endTotal.points),
  };
}

/** Issues carried into a sprint, with points as they were when moved. */
export function rolledInto(
  timelines: Map<string, TimedSnapshot[]>,
  rollovers: Rollover[],
  sprintNumber: string,
) {
  return rollovers
    .filter((rollover) => rollover.toSprint === sprintNumber)
    .map((rollover) => {
      const state = stateAt(
        timelines.get(rollover.storyId) ?? [],
        rollover.rolledAt,
      );
      return {
        storyId: rollover.storyId,
        fromSprint: rollover.fromSprint,
        points: state ? points(state) : null,
      };
    });
}

export type BurndownPoint = {
  date: Date;
  /** All points in the sprint. */
  scope: number;
  remaining: number;
  completed: number;
  /** Straight line from the committed points to zero. */
  ideal: number;
};

/** Remaining points at each day boundary of a sprint, up to `now`. */
export function burndown(
  timelines: Map<string, TimedSnapshot[]>,
  sprint: Sprint,
  now: Date,
): BurndownPoint[] {
  const length = sprint.endDate.getTime() - sprint.startDate.getTime();
  const days = Math.max(1, Math.round(length / millisecondsInDay));
  const committed = total([
    ...sprintStates(timelines, sprint.sprintNumber, sprint.startDate).values(),
  ]).points;
  const series: BurndownPoint[] = [];
  for (let day = 0; day <= days; day++) {
    const date = new Date(
      Math.min(
        sprint.startDate.getTime() + day * millisecondsInDay,
        sprint.endDate.getTime() - 1,
      ),
    );
    if (date > now) break;
    const states = [
      ...sprintStates(timelines, sprint.sprintNumber, date).values(),
    ];
    const done = total(states.filter(isCompleted)).points;
    const scope = total(states).points;
    series.push({
      date,
      scope,
      remaining: scope - done,
      completed: done,
      ideal: round1(committed * (1 - day / days)),
    });
  }
  return series;
}

export type ContributorTotals = Map<string | null, Total>;

/**
 * Completed work per assignee in a sprint. Shared issues credit each assignee
 * in full. Unassigned work is keyed by null.
 */
export function completedByAssignee(
  timelines: Map<string, TimedSnapshot[]>,
  sprint: Sprint,
  now: Date,
): ContributorTotals {
  const end = new Date(Math.min(sprint.endDate.getTime() - 1, now.getTime()));
  const totals: ContributorTotals = new Map();
  for (const state of sprintStates(
    timelines,
    sprint.sprintNumber,
    end,
  ).values()) {
    if (!isCompleted(state)) continue;
    const owners = state.assigneeIds.length ? state.assigneeIds : [null];
    for (const owner of owners) {
      const current = totals.get(owner) ?? { issues: 0, points: 0 };
      totals.set(owner, {
        issues: current.issues + 1,
        points: current.points + points(state),
      });
    }
  }
  return totals;
}

export type Completion = {
  storyId: string;
  completedAt: Date;
  points: number;
  /** Days from first entering In Progress to completion. */
  cycleDays: number | null;
  /**
   * measured: cycle time is known. skipped: the issue never entered In
   * Progress. unavailable: it started before history tracking.
   */
  cycleStatus: "measured" | "skipped" | "unavailable";
  /** Days from creation to completion. */
  leadDays: number;
};

/** Every move into a completed state, in order. */
export function completions(
  timelines: Map<string, TimedSnapshot[]>,
  createdAt: Map<string, Date>,
): Completion[] {
  const result: Completion[] = [];
  for (const [storyId, timeline] of timelines) {
    const created = createdAt.get(storyId)!;
    let completed = false;
    let started: Date | null = null;
    let unknownStart = false;
    for (const [index, snapshot] of timeline.entries()) {
      const nowCompleted = isCompleted(snapshot);
      if (index === 0 && snapshot.kind === "baseline") {
        // The baseline's completion time and In Progress start are unknown.
        completed = nowCompleted;
        unknownStart = snapshot.column === "in_progress";
        continue;
      }
      if (!completed && nowCompleted) {
        const at = snapshot.effectiveAt;
        result.push({
          storyId,
          completedAt: at,
          points: points(snapshot),
          cycleDays: started ? toDays(at.getTime() - started.getTime()) : null,
          cycleStatus: started
            ? "measured"
            : unknownStart
              ? "unavailable"
              : "skipped",
          leadDays: toDays(at.getTime() - created.getTime()),
        });
        started = null;
        unknownStart = false;
      } else if (
        !nowCompleted &&
        snapshot.column === "in_progress" &&
        !started &&
        !unknownStart
      ) {
        started = snapshot.effectiveAt;
      }
      completed = nowCompleted;
    }
  }
  return result.sort(
    (a, b) => a.completedAt.getTime() - b.completedAt.getTime(),
  );
}

export type Distribution = {
  count: number;
  average: number | null;
  median: number | null;
  /** 85% of values are at or below this. */
  p85: number | null;
};

/** Nearest-rank percentile summary. */
export function distribution(values: number[]): Distribution {
  const sorted = [...values].sort((a, b) => a - b);
  const percentile = (fraction: number) =>
    sorted.length
      ? sorted[Math.max(0, Math.ceil(fraction * sorted.length) - 1)]!
      : null;
  return {
    count: sorted.length,
    average: sorted.length
      ? round1(sorted.reduce((sum, value) => sum + value, 0) / sorted.length)
      : null,
    median: percentile(0.5),
    p85: percentile(0.85),
  };
}

export const AGE_BUCKETS = [
  { label: "0–7 days", max: 7 },
  { label: "8–14 days", max: 14 },
  { label: "15–30 days", max: 30 },
  { label: "31–60 days", max: 60 },
  { label: "Over 60 days", max: Infinity },
] as const;

/** Counts and points per age bucket. */
export function bucketByDays(items: { days: number; points: number }[]) {
  return AGE_BUCKETS.map((bucket, index) => {
    const min = index === 0 ? -Infinity : AGE_BUCKETS[index - 1]!.max;
    const matches = items.filter(
      (item) => item.days > min && item.days <= bucket.max,
    );
    return {
      label: bucket.label,
      issues: matches.length,
      points: matches.reduce((sum, item) => sum + item.points, 0),
    };
  });
}
