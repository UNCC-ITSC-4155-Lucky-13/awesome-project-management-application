import { describe, expect, it } from "vitest";

import {
  formatSprintLabel,
  getInclusiveSprintEndDate,
  getSprintCalendarDate,
  isPastSprintNumber,
} from "./sprint";

describe("formatSprintLabel", () => {
  it("formats a sprint tag", () => {
    expect(formatSprintLabel("2026-4")).toBe("Sprint 4, 2026");
  });

  it("drops leading zeros from the sprint number", () => {
    expect(formatSprintLabel("2026-04")).toBe("Sprint 4, 2026");
  });

  it.each(["", "2026", "26-4", "2026-", "2026-4a", "Sprint 4"])(
    "returns null for %j",
    (value) => {
      expect(formatSprintLabel(value)).toBeNull();
    },
  );
});

describe("isPastSprintNumber", () => {
  const now = new Date("2026-03-01T00:00:00Z");
  const sprints = [
    { sprintNumber: "2026-8", endDate: new Date("2026-02-15T00:00:00Z") },
    { sprintNumber: "2026-9", endDate: new Date("2026-03-01T00:00:00Z") },
    { sprintNumber: "2026-10", endDate: new Date("2026-03-15T00:00:00Z") },
  ];

  it("treats a sprint as ended at its exclusive end date", () => {
    expect(isPastSprintNumber("2026-8", sprints, now)).toBe(true);
    expect(isPastSprintNumber("2026-9", sprints, now)).toBe(true);
    expect(isPastSprintNumber("2026-10", sprints, now)).toBe(false);
  });

  it("treats tags before the listed window as ended", () => {
    expect(isPastSprintNumber("2026-2", sprints, now)).toBe(true);
    expect(isPastSprintNumber("2025-20", sprints, now)).toBe(true);
  });

  it("treats unknown later tags and empty schedules as open", () => {
    expect(isPastSprintNumber("2026-12", sprints, now)).toBe(false);
    expect(isPastSprintNumber("2026-1", [], now)).toBe(false);
  });
});

describe("getSprintCalendarDate", () => {
  it.each([
    ["2026-11-30T00:00:00Z", "UTC midnight"],
    ["2026-11-30T05:00:00Z", "New York midnight (EST)"],
    ["2026-11-30T04:00:00Z", "New York midnight (EDT)"],
    ["2026-11-29T23:00:00Z", "EDT midnight after a fixed-length DST drift"],
    ["2026-11-29T15:00:00Z", "Tokyo midnight"],
  ])("maps %s (%s) to Nov 30", (boundary) => {
    expect(getSprintCalendarDate(new Date(boundary))).toEqual(
      new Date("2026-11-30T00:00:00Z"),
    );
  });
});

describe("getInclusiveSprintEndDate", () => {
  it.each([
    "2026-12-14T00:00:00Z",
    "2026-12-14T05:00:00Z",
    "2026-12-13T23:00:00Z",
  ])("returns the day before the exclusive end %s", (end) => {
    expect(getInclusiveSprintEndDate(new Date(end))).toEqual(
      new Date("2026-12-13T00:00:00Z"),
    );
  });
});
