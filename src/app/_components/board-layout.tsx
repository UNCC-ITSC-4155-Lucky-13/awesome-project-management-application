"use client";

import { type ReactNode } from "react";

import {
  BoardColumn,
  BOARD_COLUMN_WIDTH,
} from "@/app/_components/board-column";
import { IssueDropZone } from "@/app/_components/issue-drop-zone";
import { cn } from "@/lib/utils";

type Group = { key: string; label: ReactNode; icon?: ReactNode };

/**
 * Horizontally scrolling board of fixed-width columns. With `rows`, each row
 * becomes a swimlane with its title above its cells.
 */
export function BoardLayout({
  columns,
  rows,
  count,
  renderCell,
  renderFooter,
  onDropIssue,
  className,
}: {
  columns: Group[];
  rows?: Group[];
  count: (columnKey: string, rowKey?: string) => number;
  renderCell: (columnKey: string, rowKey?: string) => ReactNode;
  renderFooter?: (columnKey: string, rowKey?: string) => ReactNode;
  onDropIssue: (
    issueId: string,
    columnKey: string,
    rowKey: string | undefined,
    source: string | undefined,
  ) => void;
  className?: string;
}) {
  return (
    <div
      role="region"
      aria-label="Board"
      // Bleed to the page edges. The content carries the page padding so the
      // first and last columns keep a gap from the edges at either end.
      className={cn("-mx-4 overflow-x-auto pb-6 md:-mx-6", className)}
    >
      {!rows?.length ? (
        <div className="flex w-max items-start gap-3 px-4 md:px-6">
          {columns.map((column) => (
            <BoardColumn
              key={column.key}
              title={column.label}
              icon={column.icon}
              count={count(column.key)}
              onDropIssue={(issueId, source) =>
                onDropIssue(issueId, column.key, undefined, source)
              }
              footer={renderFooter?.(column.key)}
            >
              {renderCell(column.key)}
            </BoardColumn>
          ))}
        </div>
      ) : (
        <div className="flex w-max flex-col gap-4 px-4 md:px-6">
          <div className="bg-background sticky top-0 z-10 flex gap-3">
            {columns.map((column) => (
              <div
                key={column.key}
                className={cn(
                  BOARD_COLUMN_WIDTH,
                  "flex h-9 shrink-0 items-center gap-2 px-3 text-sm font-medium",
                )}
              >
                {column.icon}
                {column.label}
                <span className="text-muted-foreground tabular-nums">
                  {count(column.key)}
                </span>
              </div>
            ))}
          </div>
          {rows.map((row) => (
            <section key={row.key} className="flex flex-col gap-2">
              <h3 className="sticky left-4 flex w-fit items-center gap-2 px-1 text-sm font-medium md:left-6">
                {row.icon}
                {row.label}
                <span className="text-muted-foreground tabular-nums">
                  {columns.reduce(
                    (total, column) => total + count(column.key, row.key),
                    0,
                  )}
                </span>
              </h3>
              <div className="flex gap-3">
                {columns.map((column) => (
                  <IssueDropZone
                    key={column.key}
                    aria-label={`${typeof row.label === "string" ? row.label : ""} ${typeof column.label === "string" ? column.label : ""}`.trim()}
                    onDropIssue={(issueId, source) =>
                      onDropIssue(issueId, column.key, row.key, source)
                    }
                    className={cn(
                      BOARD_COLUMN_WIDTH,
                      "bg-muted/40 flex min-h-20 shrink-0 flex-col gap-2 rounded-xl p-2",
                    )}
                  >
                    {renderCell(column.key, row.key)}
                    {renderFooter?.(column.key, row.key)}
                  </IssueDropZone>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
