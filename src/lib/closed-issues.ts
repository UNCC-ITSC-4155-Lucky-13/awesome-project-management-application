import type { ViewClosedScope, ViewConfiguration } from "@/server/db/schema";

/** How long a closed issue stays in a view that shows only recent ones. */
export const RECENTLY_CLOSED_DAYS = 14;

/**
 * Whether a view shows every closed issue. Views about sprints show them all,
 * so a sprint keeps its finished work. Other views show only recent ones, so
 * the Done column doesn't keep growing.
 */
export function closedScopeFor(
  configuration: ViewConfiguration,
): ViewClosedScope {
  const { filters, grouping } = configuration;
  if (filters?.closed) return filters.closed;
  const column = grouping?.column ?? configuration.groupBy;
  // Read the same way as the view renderer reads its rows.
  const row =
    grouping?.row !== undefined
      ? grouping.row
      : configuration.rowSplit !== undefined
        ? configuration.rowSplit
        : configuration.rowGroup;
  const aboutSprints =
    column === "sprint" ||
    row === "sprint" ||
    filters?.sprintScope === "current" ||
    filters?.sprintScope === "upcoming" ||
    Boolean(!filters?.sprintScope && filters?.sprintNumber);
  return aboutSprints ? "all" : "recent";
}
