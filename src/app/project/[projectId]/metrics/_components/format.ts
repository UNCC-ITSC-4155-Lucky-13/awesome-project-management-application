import type { ChartConfig } from "@/components/ui/chart";
import { formatSprintLabel, getSprintCalendarDate } from "@/lib/sprint";
import type { RouterOutputs } from "@/trpc/react";

export type Overview = RouterOutputs["metrics"]["overview"];
export type SprintMetrics = RouterOutputs["metrics"]["sprint"];
export type IssueHealth = RouterOutputs["metrics"]["issueHealth"];

/**
 * Two series colors validated for color-vision deficiency and contrast in both
 * themes. Green is the measured result; blue is what it is compared against.
 */
export const SERIES = {
  result: { light: "#007a55", dark: "#009966" },
  comparison: { light: "#2a78d6", dark: "#3987e5" },
} satisfies Record<string, NonNullable<ChartConfig[string]["theme"]>>;

/** A muted, dashed reference line color that reads in both themes. */
export const REFERENCE = "var(--muted-foreground)";

/** "Sprint 4" for chart axes. */
export const shortSprint = (sprintNumber: string) =>
  formatSprintLabel(sprintNumber)?.replace(/, \d{4}$/, "") ?? sprintNumber;

export const longSprint = (sprintNumber: string) =>
  formatSprintLabel(sprintNumber) ?? sprintNumber;

const dayFormat = new Intl.DateTimeFormat(undefined, {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});

/** A sprint boundary or other day as "Apr 6". */
export const formatDay = (date: Date) =>
  dayFormat.format(getSprintCalendarDate(date));

const dateTimeFormat = new Intl.DateTimeFormat(undefined, {
  month: "short",
  day: "numeric",
  year: "numeric",
});

export const formatDate = (date: Date) => dateTimeFormat.format(date);

export const formatDays = (days: number) =>
  `${days} ${days === 1 ? "day" : "days"}`;

export const formatPoints = (points: number) =>
  `${points} ${points === 1 ? "pt" : "pts"}`;

export const formatPercent = (ratio: number) => `${Math.round(ratio * 100)}%`;

export const issueHref = (projectId: string, issueId: string) =>
  `/project/${encodeURIComponent(projectId)}/issues/${issueId}`;
