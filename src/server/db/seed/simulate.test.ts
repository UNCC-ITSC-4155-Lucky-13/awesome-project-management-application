import { faker } from "@faker-js/faker";
import { millisecondsInDay, millisecondsInWeek } from "date-fns/constants";
import { describe, expect, it } from "vitest";

import { calculateSprints, getCurrentSprint } from "@/server/lib/sprints";
import {
  simulateKanbanProject,
  simulateSprintProject,
  type SeedIssue,
} from "./simulate";
import { eatsTitles, marketingTitles, titleSource } from "./titles";

const now = new Date("2026-12-06T15:00:00Z");
const members = ["a", "b", "c", "d", "e"];
const context = () => ({
  members,
  nextTitle: titleSource([], () => faker.lorem.words(4)),
  now,
});
const seeds = Array.from({ length: 25 }, (_, index) => index + 1);

function sprintSetup() {
  const startDate = new Date(
    now.getTime() - 5 * millisecondsInDay - 25 * 2 * millisecondsInWeek,
  );
  const schedule = [
    { startDate, durationWeeks: 2, previousSprintStartDate: null },
  ];
  const horizon = new Date(now.getTime() + 8 * millisecondsInWeek);
  const sprints = calculateSprints(schedule, horizon, now);
  const createdAt = new Date(startDate.getTime() - 4 * millisecondsInDay);
  return { sprints, createdAt };
}

/** Open, unfinished work that hasn't moved for more than two weeks. */
const staleCount = (issues: SeedIssue[]) =>
  issues.filter(
    (issue) =>
      !issue.closedAt &&
      issue.state.column !== "backlog" &&
      issue.state.column !== "done" &&
      now.getTime() - issue.lastMovedAt.getTime() > 14 * millisecondsInDay,
  ).length;

function expectConsistentTimeline(issue: SeedIssue) {
  expect(issue.history[0]!.kind).toBe("created");
  for (const [index, snapshot] of issue.history.entries()) {
    expect(snapshot.recordedAt.getTime()).toBeLessThanOrEqual(now.getTime());
    if (index > 0)
      expect(snapshot.recordedAt.getTime()).toBeGreaterThan(
        issue.history[index - 1]!.recordedAt.getTime(),
      );
  }
  // Done means closed, like in the app.
  for (const snapshot of issue.history)
    expect(snapshot.column === "done").toBe(snapshot.closeReason !== null);
  const closes = issue.history.filter((snapshot) => snapshot.closeReason);
  expect(closes.length).toBeLessThanOrEqual(1);
  if (closes.length) expect(issue.history.at(-1)!.kind).toBe("closed");
  for (const comment of issue.comments) {
    expect(comment.createdAt.getTime()).toBeGreaterThanOrEqual(
      issue.createdAt.getTime(),
    );
    expect(comment.createdAt.getTime()).toBeLessThanOrEqual(now.getTime());
  }
}

describe("simulateSprintProject", () => {
  it.each(seeds)("builds consistent sprint history (seed %i)", (seed) => {
    faker.seed(seed);
    const { sprints, createdAt } = sprintSetup();
    const issues = simulateSprintProject(context(), sprints, createdAt);
    const current = getCurrentSprint(sprints, now)!;
    const ended = new Set(
      sprints
        .filter((sprint) => sprint.endDate <= now)
        .map((sprint) => sprint.sprintNumber),
    );

    for (const issue of issues) {
      expectConsistentTimeline(issue);
      // The app would roll these over on the next request.
      if (issue.state.column !== "done" && !issue.closedAt)
        expect(ended.has(issue.state.sprintNumber ?? "")).toBe(false);
      for (const rollover of issue.rollovers) {
        const from = sprints.findIndex(
          (sprint) => sprint.sprintNumber === rollover.fromSprint,
        );
        expect(sprints[from + 1]!.sprintNumber).toBe(rollover.toSprint);
        expect(rollover.rolledAt >= sprints[from]!.endDate).toBe(true);
      }
    }

    const states = issues.map((issue) => issue.state);
    expect(states.some((state) => ended.has(state.sprintNumber ?? ""))).toBe(
      true,
    );
    expect(
      states.some((state) => state.sprintNumber === current.sprintNumber),
    ).toBe(true);
    expect(
      states.some((state) =>
        sprints.some(
          (sprint) =>
            sprint.startDate > now &&
            sprint.sprintNumber === state.sprintNumber,
        ),
      ),
    ).toBe(true);
    expect(states.some((state) => state.sprintNumber === null)).toBe(true);
    expect(staleCount(issues)).toBeGreaterThanOrEqual(2);
  });
});

describe("simulateSprintProject calibration", () => {
  it.each(seeds)("looks like a settled scrum team (seed %i)", (seed) => {
    faker.seed(seed);
    const { sprints, createdAt } = sprintSetup();
    const issues = simulateSprintProject(context(), sprints, createdAt);
    // Skip the first sprints while the team is still forming.
    const settled = sprints
      .filter((sprint) => sprint.endDate <= now)
      .slice(4)
      .map((sprint) => {
        const atEnd = issues
          .map((issue) =>
            [...issue.history]
              .reverse()
              .find((snapshot) => snapshot.recordedAt < sprint.endDate),
          )
          .filter(
            (snapshot) =>
              snapshot?.sprintNumber === sprint.sprintNumber &&
              snapshot.closeReason !== "not_planned",
          );
        const points = (done: boolean) =>
          atEnd
            .filter((snapshot) => (snapshot!.column === "done") === done)
            .reduce((total, snapshot) => total + snapshot!.storyPoints, 0);
        return { completed: points(true), remaining: points(false) };
      });
    const completed = settled.reduce((total, s) => total + s.completed, 0);
    const remaining = settled.reduce((total, s) => total + s.remaining, 0);
    expect(completed / settled.length).toBeGreaterThan(25);
    expect(completed / settled.length).toBeLessThan(50);
    expect(completed / (completed + remaining)).toBeGreaterThan(0.65);
  });
});

describe("simulateKanbanProject", () => {
  it.each(seeds)("never uses sprints (seed %i)", (seed) => {
    faker.seed(seed);
    const createdAt = new Date(now.getTime() - 185 * millisecondsInDay);
    const issues = simulateKanbanProject(context(), createdAt);
    for (const issue of issues) {
      expectConsistentTimeline(issue);
      expect(
        issue.history.every((snapshot) => snapshot.sprintNumber === null),
      ).toBe(true);
      expect(issue.rollovers).toEqual([]);
    }
    const columns = new Set(issues.map((issue) => issue.state.column));
    expect(staleCount(issues)).toBeGreaterThanOrEqual(2);
    expect(columns).toEqual(
      new Set(["backlog", "todo", "in_progress", "done"]),
    );
  });
});

describe("titles", () => {
  it.each(seeds)("stay unique without numbering (seed %i)", (seed) => {
    faker.seed(seed);
    for (const [source, count] of [
      [eatsTitles(), 480],
      [marketingTitles(), 220],
    ] as const) {
      const titles = Array.from({ length: count }, source);
      expect(new Set(titles).size).toBe(count);
      expect(titles.filter((title) => / \(\d+\)$/.test(title))).toEqual([]);
    }
  });
});
