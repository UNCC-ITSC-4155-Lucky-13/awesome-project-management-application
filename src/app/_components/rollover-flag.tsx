"use client";

import { FlagIcon } from "lucide-react";

import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

export const ROLLOVER_MESSAGE =
  "This item was rolled over from a previous sprint";

/** Yellow flag for issues that rolled over from an earlier sprint. */
export function RolloverFlag({
  count,
  className,
}: {
  count: number;
  className?: string;
}) {
  if (count <= 0) return null;
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <span
            className={cn(
              "pointer-events-auto inline-flex items-center gap-1 rounded-md bg-amber-500/15 px-1.5 py-0.5 text-xs font-medium text-amber-600 dark:text-amber-400",
              className,
            )}
          />
        }
      >
        <FlagIcon aria-hidden className="size-3 fill-current" />
        {count > 1 && <span aria-hidden>{count}</span>}
        <span className="sr-only">
          {ROLLOVER_MESSAGE}
          {count > 1 ? ` (${count} times)` : ""}
        </span>
      </TooltipTrigger>
      <TooltipContent>
        {ROLLOVER_MESSAGE}
        {count > 1 ? ` (${count} times)` : ""}
      </TooltipContent>
    </Tooltip>
  );
}
