import { afterEach, describe, expect, it, vi } from "vitest";

import { formatLocalDate, parseLocalDate } from "./local-date";
import {
  initialValues,
  toCreateInput,
  validateDetails,
  validateSprints,
} from "./project-form";
import { sprintSetupSchema } from "./project-schemas";
import {
  projectFormValues,
  projectUpdateInput,
} from "@/app/project/[projectId]/settings/project/_components/settings-form-state";
import type { RouterOutputs } from "@/trpc/react";

const project: RouterOutputs["project"]["getById"] = {
  id: "00000000-0000-4000-8000-000000000001",
  name: "Apollo",
  description: "Project description",
  sprintStartDate: null,
  sprintDuration: 2,
  createdAt: new Date("2026-01-01T00:00:00Z"),
  updatedAt: null,
  role: "owner",
  currentSprint: null,
};

afterEach(() => vi.unstubAllEnvs());

describe("project form dates", () => {
  it.each([
    ["America/New_York", "2026-03-08", "2026-03-08T05:00:00.000Z"],
    ["America/New_York", "2026-03-09", "2026-03-09T04:00:00.000Z"],
    ["America/New_York", "2026-11-01", "2026-11-01T04:00:00.000Z"],
    ["America/New_York", "2026-11-02", "2026-11-02T05:00:00.000Z"],
    ["Asia/Kathmandu", "2026-03-09", "2026-03-08T18:15:00.000Z"],
    ["Europe/Berlin", "2026-03-30", "2026-03-29T22:00:00.000Z"],
  ])("uses local midnight in %s on %s", (zone, date, instant) => {
    vi.stubEnv("TZ", zone);
    const values = {
      ...initialValues,
      name: "Apollo",
      sprintsEnabled: true,
      sprintStartDate: date,
    };
    expect(parseLocalDate(date).toISOString()).toBe(instant);
    expect(formatLocalDate(new Date(instant))).toBe(date);
    expect(toCreateInput(values).settings?.sprintStartDate?.toISOString()).toBe(
      instant,
    );
    expect(
      projectUpdateInput(
        project,
        values,
        "current",
      ).settings.sprintStartDate?.toISOString(),
    ).toBe(instant);
    expect(
      projectFormValues({ ...project, sprintStartDate: new Date(instant) })
        .sprintStartDate,
    ).toBe(date);
  });

  it.each([
    "2026-02-29",
    "2026-02-30",
    "2026-04-31",
    "2026-13-01",
    "not-a-date",
  ])("rejects invalid calendar date %s", (date) => {
    expect(
      sprintSetupSchema.safeParse({
        enabled: true,
        startDate: date,
        durationWeeks: 2,
      }).success,
    ).toBe(false);
  });

  it("accepts leap day in a leap year", () => {
    expect(
      validateSprints({
        ...initialValues,
        sprintsEnabled: true,
        sprintStartDate: "2028-02-29",
      }),
    ).toEqual({});
  });
});

describe("project form submissions", () => {
  it("shares required-field and duration validation", () => {
    expect(validateDetails(initialValues)).toHaveProperty("name");
    expect(validateSprints(initialValues)).toEqual({});
    expect(
      validateSprints({ ...initialValues, sprintsEnabled: true }),
    ).toHaveProperty("sprintStartDate");
    expect(
      validateSprints({
        ...initialValues,
        sprintsEnabled: true,
        sprintStartDate: "2026-11-02",
        sprintDurationWeeks: "1.5",
      }),
    ).toHaveProperty("sprintDurationWeeks");
  });

  it("trims details and clears a description with null", () => {
    const values = {
      ...projectFormValues(project),
      name: "  Apollo  ",
      description: "   ",
    };
    expect(projectUpdateInput(project, values, "current").settings).toEqual({
      name: "Apollo",
      description: null,
    });
    expect(toCreateInput(values)).toMatchObject({
      name: "Apollo",
      description: undefined,
      settings: { sprintStartDate: null },
    });
  });

  it("keeps the exact saved instant for a details-only save", () => {
    vi.stubEnv("TZ", "America/New_York");
    const enabled = {
      ...project,
      sprintStartDate: new Date("2026-11-02T00:00:00Z"),
    };
    const values = projectFormValues(enabled);
    expect(values.sprintStartDate).toBe("2026-11-01");
    expect(
      projectUpdateInput(enabled, { ...values, name: "New name" }, "next"),
    ).toEqual({
      projectId: project.id,
      settings: { name: "New name", description: project.description },
      applyTo: undefined,
    });
  });

  it("updates duration without shifting the saved start date", () => {
    const enabled = {
      ...project,
      sprintStartDate: new Date("2026-11-02T05:00:00Z"),
    };
    expect(
      projectUpdateInput(
        enabled,
        { ...projectFormValues(enabled), sprintDurationWeeks: "3" },
        "next",
      ),
    ).toMatchObject({ settings: { sprintDuration: 3 }, applyTo: "next" });
    expect(
      projectUpdateInput(
        enabled,
        { ...projectFormValues(enabled), sprintDurationWeeks: "3" },
        "next",
      ).settings,
    ).not.toHaveProperty("sprintStartDate");
  });

  it("disables sprints by sending null without stale duration fields", () => {
    const enabled = {
      ...project,
      sprintStartDate: new Date("2026-11-02T05:00:00Z"),
    };
    expect(
      projectUpdateInput(
        enabled,
        {
          ...projectFormValues(enabled),
          sprintsEnabled: false,
          sprintDurationWeeks: "",
        },
        "current",
      ).settings,
    ).toEqual({
      name: project.name,
      description: project.description,
      sprintStartDate: null,
    });
  });
});
