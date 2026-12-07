import { describe, expect, it } from "vitest";

import {
  bucketByDays,
  buildTimelines,
  distribution,
  rolledInto,
  summarizeSprint,
  type Snapshot,
} from "./metrics";
import type { Sprint } from "./sprints";

const at = (value: string) => new Date(`${value}T00:00:00Z`);
const sprint: Sprint = {
  sprintNumber: "2026-1",
  startDate: at("2026-04-06"),
  endDate: at("2026-04-20"),
  daysRemaining: 0,
};
const snapshot = (overrides: Partial<Snapshot>): Snapshot => ({
  storyId: "a",
  kind: "updated",
  recordedAt: at("2026-04-07"),
  column: "todo",
  sprintNumber: "2026-1",
  storyPoints: 1,
  assigneeIds: [],
  closeReason: null,
  ...overrides,
});

describe("metrics helpers", () => {
  it("backdates a rollover to its sprint start only when the sprint is known", () => {
    const timelines = buildTimelines(
      [
        snapshot({ kind: "created", recordedAt: at("2026-03-30") }),
        snapshot({ kind: "rolled_over", recordedAt: at("2026-04-08") }),
        snapshot({
          storyId: "b",
          kind: "rolled_over",
          sprintNumber: "1999-1",
          recordedAt: at("2026-04-08"),
        }),
      ],
      [sprint],
    );
    expect(timelines.get("a")![1]!.effectiveAt).toEqual(sprint.startDate);
    expect(timelines.get("b")![0]!.effectiveAt).toEqual(at("2026-04-08"));
  });

  it("counts unpointed issues as zero points", () => {
    const timelines = buildTimelines(
      [snapshot({ storyPoints: null, recordedAt: at("2026-04-06") })],
      [sprint],
    );
    expect(summarizeSprint(timelines, sprint, at("2026-05-01"))).toMatchObject({
      committed: { issues: 1, points: 0 },
    });
  });

  it("counts every move into and out of a sprint", () => {
    const timelines = buildTimelines(
      [
        snapshot({ sprintNumber: null, recordedAt: at("2026-04-01") }),
        snapshot({ storyPoints: 5, recordedAt: at("2026-04-08") }),
        snapshot({ sprintNumber: null, recordedAt: at("2026-04-10") }),
        snapshot({ storyPoints: 2, recordedAt: at("2026-04-12") }),
      ],
      [sprint],
    );
    expect(summarizeSprint(timelines, sprint, at("2026-05-01"))).toMatchObject({
      committed: { issues: 0, points: 0 },
      added: { issues: 1, points: 7 },
      removed: { issues: 1, points: 5 },
    });
  });

  it("measures met commitment at committed points", () => {
    const timelines = buildTimelines(
      [
        snapshot({ storyPoints: 3, recordedAt: at("2026-04-06") }),
        // Re-estimated upward, then finished.
        snapshot({ storyPoints: 8, column: "done" }),
      ],
      [sprint],
    );
    expect(summarizeSprint(timelines, sprint, at("2026-05-01"))).toMatchObject({
      committed: { issues: 1, points: 3 },
      completed: { issues: 1, points: 8 },
      completedCommitted: { issues: 1, points: 3 },
      commitmentRate: 1,
    });
  });

  it("returns unknown points for a rollover with no recorded state", () => {
    const rollover = {
      storyId: "missing",
      fromSprint: "2025-9",
      toSprint: "2026-1",
      rolledAt: at("2026-04-06"),
    };
    expect(rolledInto(new Map(), [rollover], "2026-1")).toEqual([
      { storyId: "missing", fromSprint: "2025-9", points: null },
    ]);
  });

  it("summarizes empty and populated distributions", () => {
    expect(distribution([])).toEqual({
      count: 0,
      average: null,
      median: null,
      p85: null,
    });
    expect(distribution([5, 1, 3, 2, 4])).toEqual({
      count: 5,
      average: 3,
      median: 3,
      p85: 5,
    });
  });

  it("places each day count in one bucket", () => {
    expect(
      bucketByDays([
        { days: 0, points: 1 },
        { days: 7, points: 1 },
        { days: 8, points: 2 },
        { days: 61, points: 3 },
      ]).map(({ issues, points }) => [issues, points]),
    ).toEqual([
      [2, 2],
      [1, 2],
      [0, 0],
      [0, 0],
      [1, 3],
    ]);
  });
});
