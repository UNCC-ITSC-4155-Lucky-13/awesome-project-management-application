import { formatLocalDate, parseLocalDate } from "@/lib/local-date";
import type { ProjectFormValues } from "@/lib/project-form";
import type { RouterInputs, RouterOutputs } from "@/trpc/react";

type Project = RouterOutputs["project"]["getById"];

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
