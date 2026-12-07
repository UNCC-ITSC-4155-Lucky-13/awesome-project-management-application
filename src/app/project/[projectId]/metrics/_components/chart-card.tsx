"use client";

import { ChartColumnIcon, TableIcon } from "lucide-react";
import { useState, type ReactNode } from "react";

import { Typography } from "@/app/_components/typography";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

/**
 * A metric card whose chart can be swapped for a table of the same values, so
 * every number can be read without the chart.
 */
export function ChartCard({
  title,
  description,
  action,
  table,
  children,
  className,
}: {
  title: string;
  description?: ReactNode;
  /** Controls shown beside the title. */
  action?: ReactNode;
  /** The chart's values as a table. Omit when there is nothing to show. */
  table?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  const [showTable, setShowTable] = useState(false);
  return (
    <Card className={className}>
      <CardHeader>
        <CardTitle>
          <h2>{title}</h2>
        </CardTitle>
        {description && <CardDescription>{description}</CardDescription>}
        <CardAction className="flex items-center gap-2">
          {action}
          {table && (
            <Button
              variant="ghost"
              size="sm"
              aria-pressed={showTable}
              onClick={() => setShowTable((value) => !value)}
            >
              {showTable ? (
                <ChartColumnIcon aria-hidden />
              ) : (
                <TableIcon aria-hidden />
              )}
              {showTable ? "Chart" : "Table"}
            </Button>
          )}
        </CardAction>
      </CardHeader>
      <CardContent className="space-y-4">
        {showTable && table ? table : children}
      </CardContent>
    </Card>
  );
}

/** Placeholder while a chart's data loads. */
export function ChartSkeleton({ className = "h-64" }: { className?: string }) {
  return <Skeleton className={`w-full rounded-lg ${className}`} />;
}

/**
 * Explains why a chart is empty. `unavailable` means history is missing, which
 * is different from a real zero.
 */
export function ChartMessage({
  kind,
  children,
}: {
  kind: "empty" | "unavailable" | "error";
  children: ReactNode;
}) {
  return (
    <div
      role={kind === "error" ? "alert" : "status"}
      className="flex min-h-40 flex-col items-center justify-center gap-1 rounded-lg border border-dashed p-6 text-center"
    >
      <Typography variant="h5" as="p">
        {kind === "unavailable"
          ? "History unavailable"
          : kind === "error"
            ? "Could not load this metric"
            : "Nothing to show yet"}
      </Typography>
      <Typography variant="caption">{children}</Typography>
    </div>
  );
}
