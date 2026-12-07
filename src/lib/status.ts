/**
 * Issue statuses. The database stores only the key in `story.column`; every
 * screen reads labels from here so they stay the same everywhere.
 */
export const ISSUE_STATUSES = [
  { key: "backlog", label: "Backlog" },
  { key: "todo", label: "Todo" },
  { key: "in_progress", label: "In Progress" },
  { key: "done", label: "Done" },
] as const;

export type IssueStatus = (typeof ISSUE_STATUSES)[number]["key"];

export const ISSUE_STATUS_KEYS: string[] = ISSUE_STATUSES.map(
  (status) => status.key,
);

/** The label for a status key. Unknown keys are title-cased. */
export function statusLabel(key: string) {
  const known = ISSUE_STATUSES.find((status) => status.key === key);
  if (known) return known.label;
  const label = key.replace(/[-_]+/g, " ").trim();
  return label.charAt(0).toUpperCase() + label.slice(1);
}
