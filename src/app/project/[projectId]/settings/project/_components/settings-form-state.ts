import type { z } from "zod";

import { formatLocalDate, parseLocalDate } from "@/lib/local-date";
import { projectDetailsSchema, sprintSetupSchema } from "@/lib/project-schemas";
import type { RouterInputs, RouterOutputs } from "@/trpc/react";

type Project = RouterOutputs["project"]["getById"];

export type ProjectFormValues = {
  name: string;
  description: string;
  sprintsEnabled: boolean;
  sprintStartDate: string; // YYYY-MM-DD from <input type="date">
  sprintDurationWeeks: string; // Kept as text so the field can be edited freely.
};

export type FieldErrors = Partial<Record<keyof ProjectFormValues, string>>;

function collectErrors(
  error: z.ZodError,
  fieldFor: (path: PropertyKey | undefined) => keyof ProjectFormValues,
): FieldErrors {
  const errors: FieldErrors = {};
  for (const issue of error.issues) {
    errors[fieldFor(issue.path[0])] ??= issue.message;
  }
  return errors;
}

// Uses the same schemas as onboarding and the project router.
export function validateSettings(values: ProjectFormValues): FieldErrors {
  const details = projectDetailsSchema.safeParse({
    name: values.name,
    description: values.description,
  });
  const sprints = sprintSetupSchema.safeParse(
    values.sprintsEnabled
      ? {
          enabled: true,
          startDate: values.sprintStartDate,
          durationWeeks: Number(values.sprintDurationWeeks),
        }
      : { enabled: false },
  );
  return {
    ...(details.success
      ? {}
      : collectErrors(details.error, (path) =>
          path === "description" ? "description" : "name",
        )),
    ...(sprints.success
      ? {}
      : collectErrors(sprints.error, (path) =>
          path === "durationWeeks" ? "sprintDurationWeeks" : "sprintStartDate",
        )),
  };
}

export function projectFormValues(project: Project): ProjectFormValues {
  return {
    name: project.name,
    description: project.description ?? "",
    sprintsEnabled: project.sprintStartDate !== null,
    sprintStartDate: project.sprintStartDate
      ? formatLocalDate(project.sprintStartDate)
      : "",
    sprintDurationWeeks: String(project.sprintDuration),
  };
}

export function projectUpdateInput(
  project: Project,
  values: ProjectFormValues,
  applyTo: "current" | "next",
): RouterInputs["project"]["update"] {
  const settings: RouterInputs["project"]["update"]["settings"] = {
    name: values.name.trim(),
    description: values.description.trim() || null,
  };
  const saved = projectFormValues(project);
  // Preserve the exact stored instant when only details or duration change.
  if (
    values.sprintsEnabled !== saved.sprintsEnabled ||
    (values.sprintsEnabled && values.sprintStartDate !== saved.sprintStartDate)
  ) {
    settings.sprintStartDate = values.sprintsEnabled
      ? parseLocalDate(values.sprintStartDate)
      : null;
  }
  if (
    values.sprintsEnabled &&
    Number(values.sprintDurationWeeks) !== project.sprintDuration
  ) {
    settings.sprintDuration = Number(values.sprintDurationWeeks);
  }
  return {
    projectId: project.id,
    settings,
    applyTo:
      settings.sprintStartDate || settings.sprintDuration ? applyTo : undefined,
  };
}
