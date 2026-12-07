import { asc, eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  projectMembers,
  projects,
  stories,
  storyHistory,
  user,
} from "@/server/db/schema";
import {
  createTestCaller,
  db,
  testSession,
} from "../../../../tests/helpers/trpc";

const at = (value: string) =>
  new Date(value.length === 10 ? `${value}T00:00:00Z` : `${value}Z`);
const api = createTestCaller();
const otherId = "other-user";

function callerFor(id: string) {
  return createTestCaller({
    ...testSession,
    user: { ...testSession.user, id, email: `${id}@example.com` },
  });
}

async function addUser(
  projectId: string,
  id: string,
  role: "owner" | "admin" | "member",
) {
  await db
    .insert(user)
    .values({
      id,
      name: `Name ${id}`,
      email: `${id}@example.com`,
      emailVerified: true,
      createdAt: at("2026-01-01"),
      updatedAt: at("2026-01-01"),
    })
    .onConflictDoNothing();
  await db.insert(projectMembers).values({ projectId, userId: id, role });
}

/** Moves the clock, as every write and rollover reads the current time. */
const clock = (value: string) => vi.setSystemTime(at(value));

async function createProject(start: string | null = "2026-04-06") {
  return api.project.create({
    name: "Metrics",
    settings: {
      sprintStartDate: start === null ? null : at(start),
      sprintDuration: 2,
    },
  });
}

const history = (storyId: string) =>
  db
    .select()
    .from(storyHistory)
    .where(eq(storyHistory.storyId, storyId))
    .orderBy(asc(storyHistory.id));

/**
 * Sprint 2026-1 runs Apr 6–20 and 2026-2 runs Apr 20–May 4.
 *
 * A (3 pts) is committed, finished, reopened in sprint 2, then finished again.
 * B (5 pts, raised to 8) is committed but rolls over and is closed as not planned.
 * C (2 pts) is added mid-sprint and finished by two assignees.
 */
async function seedTwoSprints() {
  clock("2026-04-06T00:00:00");
  const project = await createProject();
  await addUser(project.id, otherId, "member");
  const a = await api.story.create({
    projectId: project.id,
    name: "A",
    storyPoints: 3,
    column: "todo",
    sprintNumber: "2026-1",
    assigneeIds: [testSession.user.id],
  });
  const b = await api.story.create({
    projectId: project.id,
    name: "B",
    storyPoints: 5,
    column: "todo",
    sprintNumber: "2026-1",
  });
  clock("2026-04-08T12:00:00");
  await api.story.update({ id: a.id, column: "in_progress" });
  clock("2026-04-10T12:00:00");
  await api.story.update({ id: a.id, column: "done" });
  await api.story.update({ id: b.id, storyPoints: 8 });
  clock("2026-04-12T12:00:00");
  const c = await api.story.create({
    projectId: project.id,
    name: "C",
    storyPoints: 2,
    column: "todo",
    sprintNumber: "2026-1",
  });
  clock("2026-04-15T12:00:00");
  await api.story.update({
    id: c.id,
    column: "done",
    assigneeIds: [testSession.user.id, otherId],
  });
  // The first request after the sprint ends rolls B over.
  clock("2026-04-21T12:00:00");
  await api.sprint.getCurrentSprint({ projectId: project.id });
  clock("2026-04-22T12:00:00");
  await api.story.update({ id: a.id, column: "in_progress" });
  clock("2026-04-25T12:00:00");
  await api.story.update({ id: a.id, column: "done" });
  clock("2026-04-28T12:00:00");
  await api.story.close({ id: b.id, reason: "not_planned" });
  // Later edits must not change finished sprints.
  clock("2026-05-10T12:00:00");
  await api.story.update({ id: a.id, storyPoints: 13 });
  return { project, a, b, c };
}

describe("metrics router", () => {
  beforeEach(() => vi.useFakeTimers({ toFake: ["Date"] }));
  afterEach(() => vi.useRealTimers());

  it("records a history snapshot for each tracked change", async () => {
    const { a, b, c } = await seedTwoSprints();
    // Moving into Done closes the issue and moving out reopens it.
    expect((await history(a.id)).map((row) => row.kind)).toEqual([
      "created",
      "updated",
      "closed",
      "reopened",
      "closed",
      "updated",
    ]);
    expect((await history(b.id)).map((row) => row.kind)).toEqual([
      "created",
      "updated",
      "rolled_over",
      "closed",
    ]);
    const [, rolled] = (await history(b.id)).slice(1);
    expect(rolled).toMatchObject({
      sprintNumber: "2026-2",
      storyPoints: 8,
      actorId: null,
    });
    expect((await history(c.id)).at(-1)).toMatchObject({
      column: "done",
      assigneeIds: [otherId, testSession.user.id].sort(),
    });

    // Renaming does not touch tracked fields, so it adds no snapshot.
    await api.story.update({ id: c.id, name: "Renamed" });
    expect(await history(c.id)).toHaveLength(2);
    await api.story.reopen({ id: b.id });
    expect((await history(b.id)).at(-1)).toMatchObject({
      kind: "reopened",
      closeReason: null,
    });
  });

  it("measures sprints at their boundaries from history", async () => {
    const { project, a, b, c } = await seedTwoSprints();
    const overview = await api.metrics.overview({
      projectId: project.id,
      range: { kind: "sprints", count: 3 },
    });
    expect(overview.range).toEqual({
      from: at("2026-04-06"),
      to: at("2026-05-10T12:00:00"),
    });
    expect(overview.sprintsEnabled).toBe(true);
    expect(overview.historyStartedAt).toBeNull();
    const [first, second, third] = overview.sprints;
    expect(first).toMatchObject({
      sprintNumber: "2026-1",
      isCurrent: false,
      available: true,
      rolledIn: [],
      totals: {
        committed: { issues: 2, points: 8 },
        added: { issues: 1, points: 2 },
        removed: { issues: 0, points: 0 },
        completed: { issues: 2, points: 5 },
        completedCommitted: { issues: 1, points: 3 },
        remaining: { issues: 1, points: 8 },
        commitmentRate: 0.375,
        carryoverRate: 0.615,
      },
    });
    expect(second).toMatchObject({
      sprintNumber: "2026-2",
      totals: {
        // B rolled over and counts from the sprint's start.
        committed: { issues: 1, points: 8 },
        // Reopened A rejoined mid-sprint at its old points.
        added: { issues: 1, points: 3 },
        // B was closed as not planned.
        removed: { issues: 1, points: 8 },
        completed: { issues: 1, points: 3 },
        completedCommitted: { issues: 0, points: 0 },
        remaining: { issues: 0, points: 0 },
        commitmentRate: 0,
        carryoverRate: 0,
      },
    });
    expect(second!.rolledIn).toEqual([
      { issue: { id: b.id, name: "B" }, fromSprint: "2026-1", points: 8 },
      { issue: { id: a.id, name: "A" }, fromSprint: "2026-1", points: 3 },
    ]);
    expect(third).toMatchObject({
      sprintNumber: "2026-3",
      isCurrent: true,
      totals: {
        committed: { issues: 0, points: 0 },
        commitmentRate: null,
        carryoverRate: null,
      },
    });
    // The current sprint is partial, so it is left out of the average.
    expect(overview.velocity).toEqual({ sprintCount: 2, averagePoints: 4 });

    // A reopened issue counts in each sprint it was completed in.
    expect(overview.flow!.completions).toMatchObject([
      {
        issue: { id: a.id, name: "A" },
        completedAt: at("2026-04-10T12:00:00"),
        points: 3,
        cycleDays: 2,
        cycleStatus: "measured",
        leadDays: 4.5,
      },
      {
        issue: { id: c.id, name: "C" },
        cycleDays: null,
        cycleStatus: "skipped",
        leadDays: 3,
      },
      {
        issue: { id: a.id, name: "A" },
        completedAt: at("2026-04-25T12:00:00"),
        cycleDays: 3,
        cycleStatus: "measured",
        leadDays: 19.5,
      },
    ]);
    expect(overview.flow).toMatchObject({
      throughput: { issues: 3, points: 8 },
      cycleTime: { count: 2, average: 2.5, median: 2, p85: 3 },
      leadTime: { count: 3, median: 4.5, p85: 19.5 },
      cycleSkipped: 1,
      cycleUnavailable: 0,
    });
  });

  it("returns burndown, rollover, and per-person totals for a sprint", async () => {
    const { project, b } = await seedTwoSprints();
    const first = await api.metrics.sprint({
      projectId: project.id,
      sprintNumber: "2026-1",
    });
    expect(first.previousSprint).toBeNull();
    expect(first.burndown).toHaveLength(15);
    expect(first.burndown![0]).toEqual({
      date: at("2026-04-06"),
      scope: 8,
      remaining: 8,
      completed: 0,
      ideal: 8,
    });
    expect(first.burndown![14]).toEqual({
      date: new Date(at("2026-04-20").getTime() - 1),
      scope: 13,
      remaining: 8,
      completed: 5,
      ideal: 0,
    });
    expect(first.contributors).toEqual([
      {
        user: { id: testSession.user.id, name: "Test User", image: null },
        current: { issues: 2, points: 5 },
        previous: null,
      },
      {
        user: { id: otherId, name: `Name ${otherId}`, image: null },
        current: { issues: 1, points: 2 },
        previous: null,
      },
    ]);

    const second = await api.metrics.sprint({
      projectId: project.id,
      sprintNumber: "2026-2",
    });
    expect(second.previousSprint).toEqual({
      sprintNumber: "2026-1",
      available: true,
    });
    expect(second.rolledIn).toContainEqual({
      issue: { id: b.id, name: "B" },
      fromSprint: "2026-1",
      points: 8,
    });
    expect(
      second.contributors.map(({ user, current, previous }) => [
        user?.id,
        current,
        previous,
      ]),
    ).toEqual([
      [testSession.user.id, { issues: 1, points: 3 }, { issues: 2, points: 5 }],
      [otherId, { issues: 0, points: 0 }, { issues: 1, points: 2 }],
    ]);

    // Unassigned work that is new this sprint has no previous total.
    await api.story.create({
      projectId: project.id,
      name: "D",
      storyPoints: 1,
      column: "done",
      sprintNumber: "2026-3",
    });
    // The current sprint's burndown stops at now.
    const current = await api.metrics.sprint({
      projectId: project.id,
      sprintNumber: "2026-3",
    });
    expect(current.sprint.isCurrent).toBe(true);
    expect(current.burndown).toHaveLength(7);
    expect(current.contributors).toEqual([
      {
        user: null,
        current: { issues: 1, points: 1 },
        previous: { issues: 0, points: 0 },
      },
      expect.objectContaining({
        current: { issues: 0, points: 0 },
        previous: { issues: 1, points: 3 },
      }),
    ]);
  });

  it("credits unassigned completed work to no one", async () => {
    clock("2026-04-06T00:00:00");
    const project = await createProject();
    const story = await api.story.create({
      projectId: project.id,
      name: "Solo",
      storyPoints: 1,
      sprintNumber: "2026-1",
      column: "done",
    });
    expect(story.column).toBe("done");
    const result = await api.metrics.sprint({
      projectId: project.id,
      sprintNumber: "2026-1",
    });
    expect(result.contributors).toEqual([
      { user: null, current: { issues: 1, points: 1 }, previous: null },
    ]);
  });

  it("keeps past results after sprint assignments are cleared", async () => {
    const { project, c } = await seedTwoSprints();
    const range = {
      kind: "dates" as const,
      from: at("2026-04-06"),
      to: at("2026-04-20"),
    };
    const before = await api.metrics.overview({ projectId: project.id, range });

    // Turning sprints off clears every assignment; turning them back on keeps
    // the elapsed sprints.
    await api.project.update({
      projectId: project.id,
      settings: { sprintStartDate: null },
    });
    expect((await history(c.id)).at(-1)).toMatchObject({
      kind: "sprint_cleared",
      sprintNumber: null,
    });
    clock("2026-05-12T12:00:00");
    await api.project.update({
      projectId: project.id,
      settings: { sprintStartDate: at("2026-04-06") },
    });
    const after = await api.metrics.overview({ projectId: project.id, range });
    expect(after.sprints[0]).toEqual(before.sprints[0]);
  });

  it("records snapshots when a schedule change clears later sprints", async () => {
    clock("2026-01-06T00:00:00");
    const project = await api.project.create({
      name: "Weekly",
      settings: { sprintStartDate: at("2026-01-05"), sprintDuration: 1 },
    });
    const later = await api.story.create({
      projectId: project.id,
      name: "Later",
      sprintNumber: "2026-3",
    });
    // A year-long sprint from Jan 12 removes sprint 2026-3.
    await api.project.update({
      projectId: project.id,
      settings: { sprintStartDate: at("2026-01-12"), sprintDuration: 52 },
      applyTo: "next",
    });
    expect((await history(later.id)).at(-1)).toMatchObject({
      kind: "sprint_cleared",
      sprintNumber: null,
    });
  });

  it("records snapshots when a removed member is unassigned", async () => {
    const { project, c } = await seedTwoSprints();
    await api.member.remove({ projectId: project.id, userId: otherId });
    expect((await history(c.id)).at(-1)).toMatchObject({
      kind: "unassigned",
      assigneeIds: [testSession.user.id],
    });
    // The removed member's past credit stays.
    const result = await api.metrics.sprint({
      projectId: project.id,
      sprintNumber: "2026-1",
    });
    expect(result.contributors).toHaveLength(2);
  });

  it("reports sprints from before history tracking as unavailable", async () => {
    clock("2026-04-06T00:00:00");
    const project = await createProject();
    const story = await api.story.create({
      projectId: project.id,
      name: "Existing",
      storyPoints: 4,
      column: "in_progress",
      sprintNumber: "2026-1",
    });
    // Simulate a project that existed when tracking was added mid-sprint.
    await db
      .update(projects)
      .set({ historyStartedAt: at("2026-04-09") })
      .where(eq(projects.id, project.id));
    await db.delete(storyHistory).where(eq(storyHistory.storyId, story.id));
    await db.insert(storyHistory).values({
      storyId: story.id,
      projectId: project.id,
      kind: "baseline",
      recordedAt: at("2026-04-09"),
      column: "in_progress",
      sprintNumber: "2026-1",
      storyPoints: 4,
      assigneeIds: [],
    });
    clock("2026-04-21T12:00:00");
    await api.story.update({ id: story.id, column: "done" });

    const overview = await api.metrics.overview({
      projectId: project.id,
      range: { kind: "sprints", count: 2 },
    });
    expect(overview.historyStartedAt).toEqual(at("2026-04-09"));
    // Flow metrics start when tracking began.
    expect(overview.flow!.from).toEqual(at("2026-04-09"));
    expect(overview.sprints[0]).toMatchObject({
      sprintNumber: "2026-1",
      available: false,
      totals: null,
      rolledIn: null,
    });
    expect(overview.sprints[1]).toMatchObject({ available: true });
    expect(overview.velocity).toEqual({ sprintCount: 0, averagePoints: null });
    expect(overview.flow).toMatchObject({
      cycleUnavailable: 1,
      cycleTime: { count: 0, average: null, median: null, p85: null },
    });

    const unavailable = await api.metrics.sprint({
      projectId: project.id,
      sprintNumber: "2026-1",
    });
    expect(unavailable).toMatchObject({
      sprint: { available: false },
      totals: null,
      burndown: null,
      rolledIn: null,
      contributors: [],
    });
    const next = await api.metrics.sprint({
      projectId: project.id,
      sprintNumber: "2026-2",
    });
    expect(next.previousSprint).toEqual({
      sprintNumber: "2026-1",
      available: false,
    });
    expect(next.contributors).toEqual([
      { user: null, current: { issues: 1, points: 4 }, previous: null },
    ]);
  });

  it("reports flow as unavailable for a range before tracking began", async () => {
    clock("2026-04-20T00:00:00");
    const project = await createProject();
    await db
      .update(projects)
      .set({ historyStartedAt: at("2026-04-09") })
      .where(eq(projects.id, project.id));
    const overview = await api.metrics.overview({
      projectId: project.id,
      range: { kind: "dates", from: at("2026-04-01"), to: at("2026-04-09") },
    });
    expect(overview.flow).toBeNull();
  });

  it("uses date ranges when sprints are off", async () => {
    clock("2026-04-20T00:00:00");
    const project = await createProject(null);
    const overview = await api.metrics.overview({
      projectId: project.id,
      range: { kind: "sprints", count: 2 },
    });
    expect(overview).toMatchObject({
      sprintsEnabled: false,
      sprints: [],
      range: { from: at("2026-03-23"), to: at("2026-04-20") },
    });
    await expect(
      api.metrics.sprint({ projectId: project.id, sprintNumber: "2026-1" }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("rejects an empty date range", async () => {
    clock("2026-04-20T00:00:00");
    const project = await createProject();
    await expect(
      api.metrics.overview({
        projectId: project.id,
        range: { kind: "dates", from: at("2026-04-20"), to: at("2026-04-20") },
      }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });

  it("summarizes the age and status time of open issues", async () => {
    clock("2026-04-20T00:00:00");
    const project = await createProject();
    const rows = [
      {
        name: "Old",
        column: "todo",
        created: "2026-01-01",
        moved: "2026-03-01",
      },
      {
        name: "Fresh",
        column: "in_progress",
        created: "2026-04-18",
        moved: "2026-04-19",
      },
      {
        name: "Idle",
        column: "backlog",
        created: "2026-02-01",
        moved: "2026-02-01",
      },
      {
        name: "Finished",
        column: "done",
        created: "2026-02-01",
        moved: "2026-02-01",
      },
    ];
    for (const row of rows) {
      await db.insert(stories).values({
        projectId: project.id,
        creatorId: testSession.user.id,
        name: row.name,
        column: row.column,
        storyPoints: 2,
        createdAt: at(row.created),
        lastMovedAt: at(row.moved),
      });
    }
    await db.insert(stories).values({
      projectId: project.id,
      creatorId: testSession.user.id,
      name: "Closed",
      column: "todo",
      storyPoints: null,
      closedAt: at("2026-04-01"),
      closeReason: "not_planned",
    });
    const health = await api.metrics.issueHealth({ projectId: project.id });
    expect(health.staleAfterDays).toBe(14);
    expect(
      health.issues.map(({ name, ageDays, daysInStatus, stale }) => ({
        name,
        ageDays,
        daysInStatus,
        stale,
      })),
    ).toEqual([
      { name: "Old", ageDays: 109, daysInStatus: 50, stale: true },
      { name: "Idle", ageDays: 78, daysInStatus: 78, stale: false },
      { name: "Fresh", ageDays: 2, daysInStatus: 1, stale: false },
    ]);
    expect(health.ageBuckets.map((bucket) => bucket.issues)).toEqual([
      1, 0, 0, 0, 2,
    ]);
    expect(health.byStatus).toEqual([
      expect.objectContaining({ status: "backlog", issues: 1, stale: 0 }),
      expect.objectContaining({
        status: "todo",
        issues: 1,
        median: 50,
        stale: 1,
      }),
      expect.objectContaining({ status: "in_progress", issues: 1, points: 2 }),
    ]);
  });

  it("uses a two-week stale threshold without sprints", async () => {
    clock("2026-04-20T00:00:00");
    const project = await createProject(null);
    const [story] = await db
      .insert(stories)
      .values({
        projectId: project.id,
        creatorId: testSession.user.id,
        name: "Unpointed",
        storyPoints: null,
      })
      .returning();
    await api.story.update({
      id: story!.id,
      assigneeIds: [testSession.user.id],
    });
    const health = await api.metrics.issueHealth({ projectId: project.id });
    expect(health.staleAfterDays).toBe(14);
    expect(health.issues[0]).toMatchObject({
      points: 0,
      assignees: [{ id: testSession.user.id, name: "Test User", image: null }],
    });
  });

  it("allows admins and rejects members", async () => {
    clock("2026-04-20T00:00:00");
    const project = await createProject();
    await addUser(project.id, "admin-user", "admin");
    await addUser(project.id, otherId, "member");
    const range = { kind: "sprints" as const, count: 1 };
    await expect(
      callerFor("admin-user").metrics.overview({
        projectId: project.id,
        range,
      }),
    ).resolves.toMatchObject({ sprintsEnabled: true });
    const member = callerFor(otherId);
    for (const call of [
      () => member.metrics.overview({ projectId: project.id, range }),
      () =>
        member.metrics.sprint({
          projectId: project.id,
          sprintNumber: "2026-1",
        }),
      () => member.metrics.issueHealth({ projectId: project.id }),
    ]) {
      await expect(call()).rejects.toMatchObject({ code: "FORBIDDEN" });
    }
    await expect(
      callerFor("stranger").metrics.issueHealth({ projectId: project.id }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("deletes history with its project", async () => {
    const { project } = await seedTwoSprints();
    await api.project.delete({ projectId: project.id });
    expect(
      await db
        .select()
        .from(storyHistory)
        .where(eq(storyHistory.projectId, project.id)),
    ).toEqual([]);
  });
});
