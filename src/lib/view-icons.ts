/**
 * Icons a view can use, stored by their Lucide name. The picker shows
 * VIEW_ICONS; older saved values in LEGACY_VIEW_ICON_KEYS still render.
 */
export const VIEW_ICONS = [
  { key: "layout-dashboard", label: "Dashboard" },
  { key: "kanban", label: "Kanban" },
  { key: "columns-3", label: "Columns" },
  { key: "list", label: "List" },
  { key: "list-checks", label: "Checklist" },
  { key: "table", label: "Table" },
  { key: "calendar-days", label: "Calendar" },
  { key: "clock", label: "Clock" },
  { key: "user", label: "Person" },
  { key: "users", label: "People" },
  { key: "user-check", label: "Assigned to me" },
  { key: "inbox", label: "Inbox" },
  { key: "star", label: "Star" },
  { key: "flag", label: "Flag" },
  { key: "bookmark", label: "Bookmark" },
  { key: "tag", label: "Tag" },
  { key: "target", label: "Target" },
  { key: "rocket", label: "Rocket" },
  { key: "zap", label: "Lightning" },
  { key: "flame", label: "Flame" },
  { key: "bug", label: "Bug" },
  { key: "sparkles", label: "Sparkles" },
  { key: "lightbulb", label: "Idea" },
  { key: "layers", label: "Layers" },
  { key: "folder", label: "Folder" },
  { key: "archive", label: "Archive" },
  { key: "chart-column", label: "Chart" },
  { key: "circle-check", label: "Done" },
  { key: "eye", label: "Watching" },
  { key: "heart", label: "Heart" },
] as const;

export type ViewIconKey = (typeof VIEW_ICONS)[number]["key"];

/** Names saved before the picker existed. */
export const LEGACY_VIEW_ICON_KEYS = [
  "board",
  "person",
  "calendar",
  "bar-chart",
  "bar-chart-3",
  "columns",
  "grid",
  "check-square",
  "settings",
  "LayoutDashboard",
  "LayoutDashboardIcon",
  "Users",
  "UsersIcon",
  "CalendarDays",
  "CalendarDaysIcon",
  "BarChart3",
  "BarChart3Icon",
] as const;

type AcceptedViewIconKey = ViewIconKey | (typeof LEGACY_VIEW_ICON_KEYS)[number];

export const ACCEPTED_VIEW_ICON_KEYS = [
  ...VIEW_ICONS.map((icon) => icon.key),
  ...LEGACY_VIEW_ICON_KEYS,
] as unknown as [AcceptedViewIconKey, ...AcceptedViewIconKey[]];

export function isViewIconKey(value: string): value is ViewIconKey {
  return VIEW_ICONS.some((icon) => icon.key === value);
}
