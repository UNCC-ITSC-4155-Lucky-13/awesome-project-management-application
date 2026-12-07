"use client";

import { CalendarRangeIcon } from "lucide-react";
import { useState } from "react";
import type { DateRange } from "react-day-picker";

import { SelectField } from "@/app/_components/select-field";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";

import { formatDate } from "./format";

export type MetricsRange =
  { kind: "sprints"; count: number } | { kind: "dates"; from: Date; to: Date };

const PRESETS = [3, 6, 12];

const nextDay = (date: Date) =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1);

/**
 * Picks the most recent sprints or a custom range of days. Without sprints,
 * each preset covers the same number of sprint-length periods.
 */
export function RangePicker({
  value,
  onChange,
  sprintsEnabled,
  sprintWeeks,
}: {
  value: MetricsRange;
  onChange: (range: MetricsRange) => void;
  sprintsEnabled: boolean;
  sprintWeeks: number;
}) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<DateRange | undefined>();
  const options = [
    ...PRESETS.map((count) => ({
      value: String(count),
      label: sprintsEnabled
        ? `Last ${count} sprints`
        : `Last ${count * sprintWeeks} weeks`,
    })),
    { value: "dates", label: "Custom dates" },
  ];

  // The first click selects a one-day range, so wait for Apply.
  const apply = () => {
    if (!draft?.from) return;
    // The end day is included, so the range ends at the next midnight.
    onChange({
      kind: "dates",
      from: draft.from,
      to: nextDay(draft.to ?? draft.from),
    });
    setOpen(false);
  };

  return (
    <div className="flex flex-wrap items-end gap-2">
      <SelectField
        id="metrics-range"
        label="Range"
        value={value.kind === "dates" ? "dates" : String(value.count)}
        options={options}
        onChange={(next) => {
          if (next === "dates") {
            setDraft(undefined);
            setOpen(true);
          } else {
            onChange({ kind: "sprints", count: Number(next) });
          }
        }}
        className="w-44"
      />
      {(value.kind === "dates" || open) && (
        <Popover
          open={open}
          onOpenChange={(next) => {
            if (next) setDraft(undefined);
            setOpen(next);
          }}
        >
          <PopoverTrigger render={<Button variant="outline" />}>
            <CalendarRangeIcon aria-hidden />
            {value.kind === "dates"
              ? `${formatDate(value.from)} – ${formatDate(new Date(value.to.getTime() - 1))}`
              : "Choose dates"}
          </PopoverTrigger>
          <PopoverContent align="end" className="w-auto p-0">
            <Calendar
              mode="range"
              numberOfMonths={2}
              selected={
                draft ??
                (value.kind === "dates"
                  ? { from: value.from, to: new Date(value.to.getTime() - 1) }
                  : undefined)
              }
              defaultMonth={
                value.kind === "dates"
                  ? value.from
                  : new Date(
                      new Date().getFullYear(),
                      new Date().getMonth() - 1,
                    )
              }
              disabled={{ after: new Date() }}
              onSelect={setDraft}
            />
            <div className="flex justify-end gap-2 border-t p-3">
              <Button variant="ghost" size="sm" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button size="sm" disabled={!draft?.from} onClick={apply}>
                Apply
              </Button>
            </div>
          </PopoverContent>
        </Popover>
      )}
    </div>
  );
}
