/**
 * Builds randomized issue timelines for the seeder. Each teammate works
 * through their own issues one at a time during working hours, so velocity,
 * cycle time and rollovers come out the way they do for a real team. Every
 * change is a snapshot, so the issue row, its rollovers and its metrics
 * history come from the same events. Nothing is recorded after `now`.
 */
import { faker } from "@faker-js/faker";
import {
  millisecondsInDay,
  millisecondsInHour,
  millisecondsInMinute,
  millisecondsInWeek,
} from "date-fns/constants";

import type { IssueStatus } from "@/lib/status";
import { getCurrentSprint, type Sprint } from "@/server/lib/sprints";
import { WorkCalendar } from "./calendar";

export type CloseReason = "completed" | "not_planned";

/** The `story_history` kinds a seeded timeline can produce. */
export type HistoryKind = "created" | "updated" | "closed" | "rolled_over";

type IssueState = {
  column: IssueStatus;
  sprintNumber: string | null;
  storyPoints: number;
  assigneeIds: string[];
  closeReason: CloseReason | null;
};

export type Snapshot = IssueState & {
  kind: HistoryKind;
  actorId: string | null;
  recordedAt: Date;
};

export type SeedComment = {
  authorId: string;
  content: string;
  createdAt: Date;
  editedAt: Date | null;
};

export type ProjectContext = {
  /** User ids of the project's members. */
  members: string[];
  nextTitle: () => string;
  now: Date;
};

/** A teammate while simulating their work. */
type Worker = {
  id: string;
  /** Multiplies how long their work takes. Below 1 is faster. */
  speed: number;
  timeOff: Set<string>;
  /** When they can start their next issue. */
  freeAt: number;
};

/**
 * Blocks the first issues started between `from` and `to`, one per teammate,
 * so there is always stale work.
 */
type StuckPlan = {
  remaining: number;
  from: number;
  to: number;
  owners: Set<string>;
};

const ms = (date: Date) => date.getTime();
const hours = (count: number) => count * millisecondsInHour;
const days = (count: number) => count * millisecondsInDay;
const sum = (values: number[]) =>
  values.reduce((total, value) => total + value, 0);

const range = <T>(count: number, create: () => T) =>
  Array.from({ length: count }, () => create());

/** A random instant in [from, to], or `from` when the range is empty. */
function between(from: Date | number, to: Date | number) {
  const start = +from;
  const end = +to;
  return end <= start ? new Date(start) : faker.date.between({ from, to });
}

const chance = (probability: number) => faker.datatype.boolean({ probability });

/**
 * Typical working days for an issue of each size, including review. Larger
 * estimates take less time per point.
 */
const WORKDAYS_BY_POINTS: Record<number, number> = {
  0: 0.5,
  1: 1,
  2: 2,
  3: 3,
  5: 5,
  8: 7,
};

function storyPoints() {
  return faker.helpers.weightedArrayElement([
    { weight: 2, value: 1 },
    { weight: 3, value: 2 },
    { weight: 3, value: 3 },
    { weight: 2, value: 5 },
    { weight: 1, value: 8 },
  ]);
}

/** One issue's life as a list of snapshots, oldest first. */
export class SeedIssue {
  readonly id = faker.string.uuid();
  readonly description =
    faker.helpers.maybe(
      () => faker.lorem.paragraphs({ min: 1, max: 3 }, "\n\n"),
      { probability: 0.85 },
    ) ?? null;
  readonly history: Snapshot[];
  readonly rollovers: {
    fromSprint: string;
    toSprint: string;
    rolledAt: Date;
  }[] = [];
  readonly comments: SeedComment[] = [];
  /** The teammate who works on it. */
  ownerId: string | null = null;
  /** When work in progress finishes. Null until work starts and for stuck work. */
  finishAt: Date | null = null;
  /** Waiting on someone else, so its owner works on other issues meanwhile. */
  blocked = false;

  constructor(
    readonly name: string,
    readonly creatorId: string,
    createdAt: Date,
    state: Partial<IssueState>,
    private readonly now: Date,
  ) {
    this.history = [
      {
        kind: "created",
        actorId: creatorId,
        recordedAt: createdAt,
        column: "backlog",
        sprintNumber: null,
        storyPoints: storyPoints(),
        assigneeIds: [],
        closeReason: null,
        ...state,
      },
    ];
  }

  get state() {
    return this.history.at(-1)!;
  }

  get createdAt() {
    return this.history[0]!.recordedAt;
  }

  /** When the status last changed. */
  get lastMovedAt() {
    let movedAt = this.createdAt;
    for (const [index, snapshot] of this.history.entries())
      if (index > 0 && snapshot.column !== this.history[index - 1]!.column)
        movedAt = snapshot.recordedAt;
    return movedAt;
  }

  /** Closing is always the last change, so its time is the last snapshot's. */
  get closedAt() {
    return this.state.closeReason ? this.state.recordedAt : null;
  }

  /** Someone involved in the issue, credited with a change. */
  actor() {
    const people = this.state.assigneeIds.length
      ? this.state.assigneeIds
      : [this.creatorId];
    return faker.helpers.arrayElement(people);
  }

  /**
   * Records a change at `when`, or just after the previous one if `when` is
   * earlier. Returns false without recording when the issue is closed or the
   * change would happen after `now`. Done means closed, like in the app:
   * moving to Done closes the issue as completed, and closing moves it to Done.
   */
  record(
    kind: HistoryKind,
    when: Date,
    change: Partial<IssueState>,
    actorId: string | null = this.actor(),
  ) {
    if (this.state.closeReason) return false;
    const time = Math.max(
      ms(when),
      ms(this.state.recordedAt) + millisecondsInMinute,
    );
    if (time > ms(this.now)) return false;
    const closing = change.column === "done" || change.closeReason;
    this.history.push({
      ...this.state,
      ...change,
      ...(closing
        ? { column: "done", closeReason: change.closeReason ?? "completed" }
        : {}),
      kind: closing ? "closed" : kind,
      actorId,
      recordedAt: new Date(time),
    });
    return true;
  }
}

function createIssue(
  context: ProjectContext,
  createdAt: Date,
  state: Partial<IssueState> = {},
) {
  return new SeedIssue(
    context.nextTitle(),
    faker.helpers.arrayElement(context.members),
    createdAt,
    state,
    context.now,
  );
}

function createWorkers(
  context: ProjectContext,
  calendar: WorkCalendar,
  from: Date,
): Worker[] {
  return context.members.map((id) => ({
    id,
    speed: faker.number.float({ min: 0.9, max: 1.3 }),
    timeOff: calendar.timeOff(from, context.now),
    freeAt: ms(from),
  }));
}

/** Blocks the first two issues two different people started 16 to 40 days ago. */
const stuckPlan = (now: number): StuckPlan => ({
  remaining: 2,
  from: now - days(40),
  to: now - days(16),
  owners: new Set(),
});

/**
 * `worker` starts the issue at `at` and is busy until it finishes. A blocked
 * issue waits on someone else, so the worker moves on after half a day.
 * Returns false when `at` is after `now`.
 */
function startWork(
  issue: SeedIssue,
  worker: Worker,
  at: number,
  calendar: WorkCalendar,
  stuck: StuckPlan,
  options: { slowdown?: number; change?: Partial<IssueState> } = {},
) {
  if (
    !issue.record(
      "updated",
      new Date(at),
      { column: "in_progress", ...options.change },
      worker.id,
    )
  )
    return false;
  const started = ms(issue.state.recordedAt);
  const forced =
    stuck.remaining > 0 &&
    !stuck.owners.has(worker.id) &&
    started >= stuck.from &&
    started <= stuck.to;
  if (forced) {
    stuck.remaining--;
    stuck.owners.add(worker.id);
  }
  if (forced || chance(0.03)) {
    issue.blocked = true;
    issue.finishAt = forced
      ? null
      : new Date(started + days(faker.number.float({ min: 15, max: 30 })));
    worker.freeAt = calendar.add(started, 0.5, worker.timeOff);
    return true;
  }
  const workdays =
    (WORKDAYS_BY_POINTS[issue.state.storyPoints] ?? issue.state.storyPoints) *
    worker.speed *
    (options.slowdown ?? 1) *
    faker.number.float({ min: 0.7, max: 1.4 });
  issue.finishAt = new Date(calendar.add(started, workdays, worker.timeOff));
  worker.freeAt =
    ms(issue.finishAt) + hours(faker.number.float({ min: 0.5, max: 3 }));
  return true;
}

/** Moves an In Progress issue to Done if it finishes before `deadline`. */
function finishWork(issue: SeedIssue, deadline: number) {
  if (
    issue.state.column === "in_progress" &&
    issue.finishAt &&
    ms(issue.finishAt) < deadline
  )
    issue.record("updated", issue.finishAt, { column: "done" });
}

/** Issues outside any sprint. Some were never estimated or were dropped. */
function unscheduledIssues(context: ProjectContext, from: Date, count: number) {
  return range(count, () => {
    const issue = createIssue(
      context,
      between(from, ms(context.now) - hours(1)),
      {
        storyPoints:
          faker.helpers.maybe(() => 0, { probability: 0.3 }) ?? storyPoints(),
        assigneeIds:
          faker.helpers.maybe(
            () => [faker.helpers.arrayElement(context.members)],
            { probability: 0.2 },
          ) ?? [],
      },
    );
    if (chance(0.2))
      issue.record(
        "closed",
        between(ms(issue.createdAt) + days(2), context.now),
        { closeReason: "not_planned" },
      );
    return issue;
  });
}

/**
 * Random runs can leave Todo or In Progress empty. Adds recent issues until
 * each has at least two open issues in `sprintNumber`, so the board always
 * shows active work.
 */
function fillActiveColumns(
  issues: SeedIssue[],
  context: ProjectContext,
  from: number,
  sprintNumber: string | null,
) {
  const now = ms(context.now);
  const open = (column: IssueStatus) =>
    issues.filter(
      (issue) =>
        issue.state.column === column &&
        issue.state.sprintNumber === sprintNumber &&
        !issue.state.closeReason,
    ).length;
  for (const column of ["todo", "in_progress"] as const) {
    for (let count = open(column); count < 2; count++) {
      const issue = createIssue(context, between(from, now - days(1)), {
        column: "todo",
        sprintNumber,
        assigneeIds: [faker.helpers.arrayElement(context.members)],
      });
      if (column === "in_progress")
        issue.record("updated", between(issue.createdAt, now - hours(1)), {
          column: "in_progress",
        });
      issues.push(issue);
    }
  }
}

/** Adds comments from people involved in each issue. */
function finishTimelines(issues: SeedIssue[], context: ProjectContext) {
  for (const issue of issues) {
    const count = faker.helpers.weightedArrayElement([
      { weight: 4, value: 0 },
      { weight: 3, value: 1 },
      { weight: 2, value: 2 },
      { weight: 1, value: 3 },
      { weight: 1, value: 4 },
    ]);
    const latest = Math.min(
      ms(context.now),
      ms(issue.state.recordedAt) + days(3),
    );
    const involved = [
      ...new Set([
        issue.creatorId,
        ...issue.history.flatMap((snapshot) => snapshot.assigneeIds),
      ]),
    ];
    const times = range(count, () => between(issue.createdAt, latest)).sort(
      (a, b) => ms(a) - ms(b),
    );
    for (const createdAt of times) {
      issue.comments.push({
        authorId: faker.helpers.arrayElement(
          chance(0.8) ? involved : context.members,
        ),
        content: faker.lorem.sentences({ min: 1, max: 4 }),
        createdAt,
        editedAt:
          faker.helpers.maybe(
            () =>
              between(
                createdAt,
                Math.min(ms(createdAt) + hours(6), ms(context.now)),
              ),
            { probability: 0.1 },
          ) ?? null,
      });
    }
  }
  return issues;
}

/**
 * Adds issues to a sprint until it holds `target` points, counting `existing`
 * work. Each goes to whoever has the fewest points in the sprint, and about
 * one in ten is shared with a second person.
 */
function planSprint(
  context: ProjectContext,
  sprintNumber: string,
  existing: SeedIssue[],
  target: number,
  createdFrom: number,
  plannedAt: number,
) {
  const load = new Map(context.members.map((id) => [id, 0]));
  for (const issue of existing)
    if (issue.ownerId)
      load.set(
        issue.ownerId,
        load.get(issue.ownerId)! + issue.state.storyPoints,
      );
  let total = sum(existing.map((issue) => issue.state.storyPoints));
  const planned: SeedIssue[] = [];
  while (total < target) {
    const [ownerId] = faker.helpers
      .shuffle([...load])
      .sort((a, b) => a[1] - b[1])[0]!;
    const partners = context.members.filter((id) => id !== ownerId);
    const issue = createIssue(
      context,
      between(createdFrom, plannedAt - hours(2)),
    );
    issue.ownerId = ownerId;
    issue.record("updated", new Date(plannedAt), {
      column: "todo",
      sprintNumber,
      assigneeIds: [
        ownerId,
        ...(chance(0.1) ? [faker.helpers.arrayElement(partners)] : []),
      ].sort(),
    });
    load.set(ownerId, load.get(ownerId)! + issue.state.storyPoints);
    total += issue.state.storyPoints;
    planned.push(issue);
  }
  return planned;
}

/**
 * Each teammate works through their issues in a sprint until `deadline`:
 * unfinished work first, then urgent additions, then the plan in order.
 * Someone who runs out of work more than four days before the deadline pulls
 * a small issue in with `pullIn`.
 */
function workSprint(
  inSprint: SeedIssue[],
  urgent: Set<SeedIssue>,
  pullIn: (worker: Worker, at: number) => SeedIssue | null,
  workers: Worker[],
  calendar: WorkCalendar,
  stuck: StuckPlan,
  start: number,
  deadline: number,
  slowdown: number,
) {
  for (const issue of inSprint) if (issue.blocked) finishWork(issue, deadline);
  const rank = (issue: SeedIssue) =>
    issue.state.column === "in_progress" ? 0 : urgent.has(issue) ? 1 : 2;
  for (const worker of workers) {
    worker.freeAt = Math.max(worker.freeAt, start);
    const queue = inSprint.filter(
      (issue) =>
        issue.ownerId === worker.id &&
        !issue.blocked &&
        (issue.state.column === "todo" || issue.state.column === "in_progress"),
    );
    while (worker.freeAt < deadline) {
      if (!queue.length) {
        const pulled =
          deadline - worker.freeAt > days(4)
            ? pullIn(worker, worker.freeAt)
            : null;
        if (!pulled) break;
        queue.push(pulled);
      }
      const ready = queue.filter(
        (issue) =>
          issue.state.column === "in_progress" ||
          ms(issue.state.recordedAt) <= worker.freeAt,
      );
      if (!ready.length) {
        worker.freeAt = Math.min(
          ...queue.map((issue) => ms(issue.state.recordedAt)),
        );
        continue;
      }
      const next = ready.sort((a, b) => rank(a) - rank(b))[0]!;
      queue.splice(queue.indexOf(next), 1);
      if (next.state.column === "todo") {
        const at = calendar.add(worker.freeAt, 0, worker.timeOff);
        if (
          at >= deadline ||
          !startWork(next, worker, at, calendar, stuck, { slowdown })
        )
          break;
      }
      // Work carried over from the last sprint already set when it finishes.
      finishWork(next, deadline);
    }
  }
}

/**
 * A scrum team. Each sprint commits to a bit less than the average of the
 * last three sprints' completed points, scaled to the days people are in, gains some urgent work, pulls in more
 * when someone runs out, and rolls unfinished issues into the next sprint the
 * way the app does on the first request after a sprint ends. The team speeds
 * up over its first sprints.
 */
export function simulateSprintProject(
  context: ProjectContext,
  sprints: Sprint[],
  createdAt: Date,
) {
  const now = ms(context.now);
  const calendar = new WorkCalendar(createdAt, context.now);
  const workers = createWorkers(context, calendar, createdAt);
  const stuck = stuckPlan(now);
  const issues: SeedIssue[] = [];
  const velocity: number[] = [];
  let carried: SeedIssue[] = [];
  const forecast = () => {
    const recent = velocity.slice(-3);
    return recent.length
      ? sum(recent) / recent.length
      : faker.number.float({ min: 16, max: 20 });
  };

  for (const [index, sprint] of sprints.entries()) {
    const start = ms(sprint.startDate);
    const end = ms(sprint.endDate);
    if (start > now) break;
    const planningAt = start - hours(faker.number.int({ min: 1, max: 20 }));
    // Plan for the days people are in, so holiday sprints commit less.
    const weekdays = ((end - start) / millisecondsInWeek) * 5;
    const available =
      sum(
        workers.map((worker) =>
          calendar.workdays(sprint.startDate, sprint.endDate, worker.timeOff),
        ),
      ) /
      (workers.length * weekdays);
    const planned = planSprint(
      context,
      sprint.sprintNumber,
      carried,
      forecast() * available * faker.number.float({ min: 0.8, max: 0.95 }),
      Math.max(ms(createdAt), start - days(28)),
      planningAt,
    );
    const latestAddition = Math.min(
      start + (end - start) * 0.7,
      now - hours(1),
    );
    const added = range(
      faker.helpers.weightedArrayElement([
        { weight: 3, value: 0 },
        { weight: 4, value: 1 },
        { weight: 2, value: 2 },
        { weight: 1, value: 3 },
      ]),
      () => {
        const ownerId = faker.helpers.arrayElement(context.members);
        const issue = createIssue(
          context,
          between(start + hours(12), latestAddition),
          {
            column: "todo",
            sprintNumber: sprint.sprintNumber,
            storyPoints: faker.helpers.arrayElement([1, 1, 2, 3]),
            assigneeIds: [ownerId],
          },
        );
        issue.ownerId = ownerId;
        return issue;
      },
    );
    const pulled: SeedIssue[] = [];
    const pullIn = (worker: Worker, at: number) => {
      const issue = createIssue(
        context,
        between(Math.max(ms(createdAt), start - days(28)), at - hours(1)),
        { storyPoints: faker.helpers.arrayElement([1, 1, 2, 2, 3]) },
      );
      issue.ownerId = worker.id;
      if (
        !issue.record(
          "updated",
          new Date(at),
          {
            column: "todo",
            sprintNumber: sprint.sprintNumber,
            assigneeIds: [worker.id],
          },
          worker.id,
        )
      )
        return null;
      pulled.push(issue);
      return issue;
    };
    const inSprint = [...carried, ...planned, ...added];
    workSprint(
      inSprint,
      new Set(added),
      pullIn,
      workers,
      calendar,
      stuck,
      start,
      Math.min(end, now),
      Math.max(1, 1.4 - index * 0.1),
    );
    issues.push(...planned, ...added, ...pulled);
    inSprint.push(...pulled);
    if (end > now) break;

    velocity.push(
      sum(
        inSprint
          .filter((issue) => issue.state.closeReason === "completed")
          .map((issue) => issue.state.storyPoints),
      ),
    );
    const next = sprints[index + 1]!;
    carried = [];
    for (const issue of inSprint) {
      if (issue.state.closeReason) continue;
      if (issue.state.column === "todo" && chance(0.2)) {
        // Dropped from the sprint before it ended.
        const droppedAt = between(end - days(3), end - hours(1));
        if (chance(0.8))
          issue.record("updated", droppedAt, {
            column: "backlog",
            sprintNumber: null,
          });
        else issue.record("closed", droppedAt, { closeReason: "not_planned" });
        continue;
      }
      const rolledAt = between(
        end + hours(1),
        Math.min(end + hours(18), now - millisecondsInMinute),
      );
      if (
        issue.record(
          "rolled_over",
          rolledAt,
          { sprintNumber: next.sprintNumber },
          null,
        )
      ) {
        issue.rollovers.push({
          fromSprint: sprint.sprintNumber,
          toSprint: next.sprintNumber,
          rolledAt: issue.state.recordedAt,
        });
        carried.push(issue);
      }
    }
  }

  const current = getCurrentSprint(sprints, context.now);
  if (current)
    fillActiveColumns(
      issues,
      context,
      ms(current.startDate),
      current.sprintNumber,
    );
  // The next sprint is partly planned and the one after barely started.
  const upcoming = sprints.filter((sprint) => ms(sprint.startDate) > now);
  for (const [index, share] of [0.5, 0.2].entries()) {
    const sprint = upcoming[index];
    if (!sprint) break;
    issues.push(
      ...planSprint(
        context,
        sprint.sprintNumber,
        [],
        forecast() * share,
        now - days(28),
        ms(between(now - days(5), now - hours(1))),
      ),
    );
  }
  issues.push(
    ...unscheduledIssues(
      context,
      createdAt,
      faker.number.int({ min: 20, max: 30 }),
    ),
  );
  return finishTimelines(issues, context);
}

/**
 * A kanban team. New issues are triaged into Todo, and whoever is free next
 * takes the oldest one.
 */
export function simulateKanbanProject(
  context: ProjectContext,
  createdAt: Date,
) {
  const now = ms(context.now);
  const calendar = new WorkCalendar(createdAt, context.now);
  const workers = createWorkers(context, calendar, createdAt);
  const stuck = stuckPlan(now);
  const weeks = (now - ms(createdAt)) / millisecondsInWeek;
  // Issues finished per week: about 4.6 working days a week after holidays
  // and time off, and about 3.25 working days for an average issue.
  const capacity = sum(workers.map((worker) => 4.6 / (3.25 * worker.speed)));
  // About one in eight new issues stays in the backlog, so this keeps Todo
  // stable instead of piling up.
  const issues = range(
    Math.round(weeks * capacity * faker.number.float({ min: 0.9, max: 1 })),
    () => createIssue(context, between(createdAt, now - hours(1))),
  ).sort((a, b) => ms(a.createdAt) - ms(b.createdAt));

  const queue: SeedIssue[] = [];
  for (const issue of issues) {
    if (chance(0.12)) {
      if (chance(0.3))
        issue.record("closed", between(ms(issue.createdAt) + days(1), now), {
          closeReason: "not_planned",
        });
      continue;
    }
    const triagedAt =
      ms(issue.createdAt) + days(faker.number.float({ min: 0.1, max: 4 }));
    if (issue.record("updated", new Date(triagedAt), { column: "todo" }))
      queue.push(issue);
  }
  queue.sort((a, b) => ms(a.state.recordedAt) - ms(b.state.recordedAt));

  for (;;) {
    const worker = workers.reduce((a, b) => (b.freeAt < a.freeAt ? b : a));
    const next = queue[0];
    if (!next || worker.freeAt >= now) break;
    if (ms(next.state.recordedAt) > worker.freeAt) {
      worker.freeAt = ms(next.state.recordedAt);
      continue;
    }
    const at = calendar.add(worker.freeAt, 0, worker.timeOff);
    if (
      !startWork(next, worker, at, calendar, stuck, {
        change: { assigneeIds: [worker.id] },
      })
    ) {
      worker.freeAt = now;
      continue;
    }
    queue.shift();
    next.ownerId = worker.id;
    finishWork(next, now);
  }
  for (const issue of issues) if (issue.blocked) finishWork(issue, now);

  fillActiveColumns(issues, context, now - days(14), null);
  return finishTimelines(issues, context);
}
