import {
  CircleCheckIcon,
  CircleDashedIcon,
  CircleDotIcon,
  CircleIcon,
} from "lucide-react";

import { statusLabel } from "@/lib/status";
import { cn } from "@/lib/utils";

const STATUS_ICONS = {
  backlog: { icon: CircleDashedIcon, className: "text-muted-foreground" },
  todo: { icon: CircleIcon, className: "text-foreground/70" },
  in_progress: { icon: CircleDotIcon, className: "text-amber-500" },
  done: { icon: CircleCheckIcon, className: "text-emerald-500" },
} as const;

/** The icon for an issue status, colored by how far along it is. */
export function StatusIcon({
  status,
  className,
}: {
  status: string;
  className?: string;
}) {
  const { icon: Icon, className: color } =
    STATUS_ICONS[status as keyof typeof STATUS_ICONS] ?? STATUS_ICONS.todo;
  return (
    <Icon aria-hidden className={cn("size-4 shrink-0", color, className)} />
  );
}

/** Status icon followed by its label. */
export function StatusLabel({
  status,
  className,
}: {
  status: string;
  className?: string;
}) {
  return (
    <span className={cn("inline-flex items-center gap-1.5", className)}>
      <StatusIcon status={status} />
      {statusLabel(status)}
    </span>
  );
}
