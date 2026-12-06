const SPRINT_TAG = /^(\d{4})-(\d+)$/;

/**
 * Turns a stored sprint tag such as `2026-4` into a readable label
 * (`Sprint 4, 2026`). Returns null for a tag in any other format so callers
 * never show the raw value.
 */
export const formatSprintLabel = (sprintNumber: string) => {
  const match = SPRINT_TAG.exec(sprintNumber);
  if (!match) return null;
  const [, year, number] = match;
  return `Sprint ${Number(number)}, ${year}`;
};

type SprintDates = { sprintNumber: string; endDate: Date };

/** Sprint end dates are exclusive: a sprint has ended once that instant passes. */
export const isPastSprint = (sprint: { endDate: Date }, now = new Date()) =>
  sprint.endDate <= now;

/**
 * Whether a stored sprint tag belongs to a sprint that has ended. `sprints` is
 * the window returned by `sprint.listSprints`; a tag older than its first
 * sprint has ended too.
 */
export function isPastSprintNumber(
  sprintNumber: string,
  sprints: SprintDates[],
  now = new Date(),
) {
  const sprint = sprints.find((item) => item.sprintNumber === sprintNumber);
  if (sprint) return isPastSprint(sprint, now);
  const first = sprints[0];
  return (
    first !== undefined &&
    sprintNumber.localeCompare(first.sprintNumber, undefined, {
      numeric: true,
    }) < 0
  );
}

const MILLISECONDS_IN_DAY = 86_400_000;

/**
 * The calendar day a sprint boundary falls on, as UTC midnight. Older projects
 * store sprint starts at UTC midnight and newer ones at the creator's local
 * midnight, and weekly cadences can drift an hour across daylight saving time,
 * so round to the nearest day instead of trusting the time of day. Format the
 * result with `timeZone: "UTC"`.
 */
export const getSprintCalendarDate = (boundary: Date) =>
  new Date(
    Math.round(boundary.getTime() / MILLISECONDS_IN_DAY) * MILLISECONDS_IN_DAY,
  );

/** The last calendar day of a sprint, given its exclusive end boundary. */
export const getInclusiveSprintEndDate = (exclusiveEndDate: Date) =>
  new Date(
    getSprintCalendarDate(exclusiveEndDate).getTime() - MILLISECONDS_IN_DAY,
  );
