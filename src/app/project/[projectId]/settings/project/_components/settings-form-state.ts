import { formatLocalDate, parseLocalDate } from "@/lib/local-date";
import { projectDetailsSchema, sprintSetupSchema } from "@/lib/project-schemas";
import type { RouterInputs, RouterOutputs } from "@/trpc/react";

type Project = RouterOutputs["project"]["getById"];

export type SettingsValues = {
  name: string;
  description: string;
  sprintsEnabled: boolean;
  sprintStartDate: string; // YYYY-MM-DD from <input type="date">
  sprintDurationWeeks: string;
};

export type SettingsErrors = Partial<Record<keyof SettingsValues, string>>;

export function toSettingsValues(project: Project): SettingsValues {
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

// Uses the same schemas as onboarding and the project router.
export function validateSettings(values: SettingsValues): SettingsErrors {
  const errors: SettingsErrors = {};
  const details = projectDetailsSchema.safeParse(values);
  if (!details.success) errors.name = details.error.issues[0]?.message;
  const sprints = sprintSetupSchema.safeParse(
    values.sprintsEnabled
      ? {
          enabled: true,
          startDate: values.sprintStartDate,
          durationWeeks: Number(values.sprintDurationWeeks),
        }
      : { enabled: false },
  );
  for (const issue of sprints.success ? [] : sprints.error.issues) {
    const field =
      issue.path[0] === "durationWeeks"
        ? "sprintDurationWeeks"
        : "sprintStartDate";
    errors[field] ??= issue.message;
  }
  return errors;
}

export function toUpdateInput(
  project: Project,
  values: SettingsValues,
): RouterInputs["project"]["update"] {
  const settings: RouterInputs["project"]["update"]["settings"] = {
    name: values.name.trim(),
    description: values.description.trim() || null,
  };
  const saved = toSettingsValues(project);
  // Only send the start date when it changed, so a details-only save
  // keeps the exact stored instant.
  if (
    values.sprintsEnabled !== saved.sprintsEnabled ||
    values.sprintStartDate !== saved.sprintStartDate
  ) {
    settings.sprintStartDate = values.sprintsEnabled
      ? parseLocalDate(values.sprintStartDate)
      : null;
  }
  if (
    values.sprintsEnabled &&
    Number(values.sprintDurationWeeks) !== project.sprintDuration
  )
    settings.sprintDuration = Number(values.sprintDurationWeeks);
  return { projectId: project.id, settings };
}
