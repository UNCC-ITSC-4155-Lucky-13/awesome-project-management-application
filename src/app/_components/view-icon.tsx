import {
  ArchiveIcon,
  BookmarkIcon,
  BugIcon,
  CalendarDaysIcon,
  ChartColumnIcon,
  CircleCheckIcon,
  ClockIcon,
  Columns3Icon,
  EyeIcon,
  FlagIcon,
  FlameIcon,
  FolderIcon,
  HeartIcon,
  InboxIcon,
  KanbanIcon,
  LayersIcon,
  LayoutDashboardIcon,
  LightbulbIcon,
  ListChecksIcon,
  ListIcon,
  RocketIcon,
  SparklesIcon,
  StarIcon,
  TableIcon,
  TagIcon,
  TargetIcon,
  UserCheckIcon,
  UserIcon,
  UsersIcon,
  ZapIcon,
  type LucideIcon,
} from "lucide-react";

import { type ViewIconKey } from "@/lib/view-icons";

export const VIEW_ICON_COMPONENTS: Record<ViewIconKey, LucideIcon> = {
  "layout-dashboard": LayoutDashboardIcon,
  kanban: KanbanIcon,
  "columns-3": Columns3Icon,
  list: ListIcon,
  "list-checks": ListChecksIcon,
  table: TableIcon,
  "calendar-days": CalendarDaysIcon,
  clock: ClockIcon,
  user: UserIcon,
  users: UsersIcon,
  "user-check": UserCheckIcon,
  inbox: InboxIcon,
  star: StarIcon,
  flag: FlagIcon,
  bookmark: BookmarkIcon,
  tag: TagIcon,
  target: TargetIcon,
  rocket: RocketIcon,
  zap: ZapIcon,
  flame: FlameIcon,
  bug: BugIcon,
  sparkles: SparklesIcon,
  lightbulb: LightbulbIcon,
  layers: LayersIcon,
  folder: FolderIcon,
  archive: ArchiveIcon,
  "chart-column": ChartColumnIcon,
  "circle-check": CircleCheckIcon,
  eye: EyeIcon,
  heart: HeartIcon,
};

const LEGACY_ICONS: Record<string, LucideIcon> = {
  board: LayoutDashboardIcon,
  person: UserIcon,
  calendar: CalendarDaysIcon,
  "bar-chart": ChartColumnIcon,
  "bar-chart-3": ChartColumnIcon,
  columns: Columns3Icon,
  grid: LayoutDashboardIcon,
  "check-square": ListChecksIcon,
  settings: LayoutDashboardIcon,
  LayoutDashboard: LayoutDashboardIcon,
  LayoutDashboardIcon,
  Users: UsersIcon,
  UsersIcon,
  CalendarDays: CalendarDaysIcon,
  CalendarDaysIcon,
  BarChart3: ChartColumnIcon,
  BarChart3Icon: ChartColumnIcon,
};

export function ViewIcon({
  icon,
  className,
}: {
  icon: string;
  className?: string;
}) {
  const Icon =
    VIEW_ICON_COMPONENTS[icon as ViewIconKey] ??
    LEGACY_ICONS[icon] ??
    LayoutDashboardIcon;
  return <Icon className={className} aria-hidden="true" />;
}
