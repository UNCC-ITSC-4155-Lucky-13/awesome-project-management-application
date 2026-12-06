/** Interpret a date input as midnight in the browser's local time zone. */
export function parseLocalDate(value: string): Date {
  return new Date(`${value}T00:00:00`);
}

/** Format a saved instant for an input using the local calendar date. */
export function formatLocalDate(value: Date): string {
  return [
    String(value.getFullYear()).padStart(4, "0"),
    String(value.getMonth() + 1).padStart(2, "0"),
    String(value.getDate()).padStart(2, "0"),
  ].join("-");
}
