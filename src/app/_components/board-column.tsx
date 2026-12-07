"use client";

import { type ReactNode } from "react";

import { IssueDropZone } from "@/app/_components/issue-drop-zone";
import { cn } from "@/lib/utils";

/** Width of every issue column, so cards are the same size on every screen. */
export const BOARD_COLUMN_WIDTH = "w-72";

/**
 * A fixed-width column of issue cards that accepts dropped issues. Used by
 * board views, each sprint's status columns, and the sprint backlog.
 */
export function BoardColumn({
  title,
  icon,
  count,
  onDropIssue,
  children,
  footer,
  className,
}: {
  title: ReactNode;
  icon?: ReactNode;
  count?: number;
  onDropIssue?: (issueId: string) => void;
  children?: ReactNode;
  /** Rendered under the cards, such as an "Add issue" control. */
  footer?: ReactNode;
  className?: string;
}) {
  const body = (
    <div className="flex min-h-16 flex-1 flex-col gap-2">{children}</div>
  );
  return (
    <section
      aria-label={typeof title === "string" ? title : undefined}
      className={cn(
        BOARD_COLUMN_WIDTH,
        "bg-muted/40 flex shrink-0 flex-col rounded-xl",
        className,
      )}
    >
      <header className="flex h-10 items-center gap-2 px-3 text-sm font-medium">
        {icon}
        <h3 className="truncate">{title}</h3>
        {count !== undefined && (
          <span className="text-muted-foreground tabular-nums">{count}</span>
        )}
      </header>
      {onDropIssue ? (
        <IssueDropZone
          onDropIssue={onDropIssue}
          className="flex flex-1 flex-col gap-2 rounded-b-xl px-2 pb-2"
        >
          {body}
          {footer}
        </IssueDropZone>
      ) : (
        <div className="flex flex-1 flex-col gap-2 px-2 pb-2">
          {body}
          {footer}
        </div>
      )}
    </section>
  );
}
