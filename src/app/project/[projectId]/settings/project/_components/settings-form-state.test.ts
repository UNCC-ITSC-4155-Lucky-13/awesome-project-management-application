import { afterEach, describe, expect, it, vi } from "vitest";

import type { RouterOutputs } from "@/trpc/react";
import {
  toSettingsValues,
  toUpdateInput,
  validateSettings,
} from "./settings-form-state";

const project: RouterOutputs["project"]["getById"] = {
  id: "00000000-0000-4000-8000-000000000001",
  name: "Apollo",
  description: "Launch plan",
  sprintStartDate: new Date("2026-11-02T05:00:00Z"),
  sprintDuration: 2,
  historyStartedAt: null,
  createdAt: new Date("2026-01-01T00:00:00Z"),
  updatedAt: null,
  role: "owner",
  currentSprint: null,
};

afterEach(() => vi.unstubAllEnvs());

describe("project settings form", () => {
  it("shows and saves start dates in the browser's local calendar", () => {
    vi.stubEnv("TZ", "America/New_York");
    const values = toSettingsValues(project);
    expect(values.sprintStartDate).toBe("2026-11-02");
    const input = toUpdateInput(project, {
      ...values,
      sprintStartDate: "2026-11-09",
    });
    expect(input.settings.sprintStartDate?.toISOString()).toBe(
      "2026-11-09T05:00:00.000Z",
    );
  });

  it("only sends changed sprint settings", () => {
    const values = toSettingsValues(project);
    expect(toUpdateInput(project, { ...values, name: " New " })).toEqual({
      projectId: project.id,
      settings: { name: "New", description: "Launch plan" },
    });
    expect(
      toUpdateInput(project, { ...values, sprintsEnabled: false }).settings,
    ).toMatchObject({ sprintStartDate: null });
  });

  it("uses the shared project validation", () => {
    const values = toSettingsValues(project);
    expect(validateSettings(values)).toEqual({});
    expect(validateSettings({ ...values, name: " " })).toHaveProperty("name");
    expect(
      validateSettings({ ...values, sprintDurationWeeks: "1.5" }),
    ).toHaveProperty("sprintDurationWeeks");
    expect(
      validateSettings({ ...values, sprintStartDate: "2026-02-30" }),
    ).toHaveProperty("sprintStartDate");
  });
});
