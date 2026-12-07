"use client";

import { useEffect, useState } from "react";
import { ListFilterIcon } from "lucide-react";

import {
  AssigneeSelect,
  type PickerMember,
} from "@/app/_components/assignee-picker";
import { SelectField } from "@/app/_components/select-field";
import { StatusIcon } from "@/app/_components/status-icon";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ISSUE_STATUSES, statusLabel } from "@/lib/status";
import { type RouterOutputs } from "@/trpc/react";

type Story = RouterOutputs["story"]["list"][number];

const UNASSIGNED = "__none__";

const SORTS = {
  newest: "Newest first",
  oldest: "Oldest first",
  moved: "Recently moved",
  most_points: "Most points",
  fewest_points: "Fewest points",
} as const;
type Sort = keyof typeof SORTS;

export type BacklogFilter = {
  statuses: string[];
  /** Member ids, plus UNASSIGNED for issues with nobody on them. */
  assignees: string[];
  sort: Sort;
};

const DEFAULT_FILTER: BacklogFilter = {
  statuses: ["backlog", "todo", "in_progress"],
  assignees: [],
  sort: "newest",
};

const sameSet = (a: string[], b: string[]) =>
  a.length === b.length && a.every((item) => b.includes(item));

const isDefault = (filter: BacklogFilter) =>
  sameSet(filter.statuses, DEFAULT_FILTER.statuses) &&
  filter.assignees.length === 0 &&
  filter.sort === DEFAULT_FILTER.sort;

/** The filter for the "Issues without sprint" column, remembered per project. */
export function useBacklogFilter(projectId: string) {
  const key = `backlog-filter:${projectId}`;
  const [filter, setFilter] = useState<BacklogFilter>(DEFAULT_FILTER);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(key);
      if (saved) {
        setFilter({
          ...DEFAULT_FILTER,
          ...(JSON.parse(saved) as Partial<BacklogFilter>),
        });
      }
    } catch {
      // Storage can be unavailable; the default filter still works.
    }
  }, [key]);

  const update = (next: BacklogFilter) => {
    setFilter(next);
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch {
      // Not remembered this time.
    }
  };
  return [filter, update] as const;
}

const time = (date: Date | null) => (date ? date.getTime() : 0);

export function applyBacklogFilter(issues: Story[], filter: BacklogFilter) {
  const matching = issues.filter(
    (issue) =>
      filter.statuses.includes(issue.column) &&
      (filter.assignees.length === 0 ||
        (issue.assignees.length === 0
          ? filter.assignees.includes(UNASSIGNED)
          : issue.assignees.some((assignee) =>
              filter.assignees.includes(assignee.userId),
            ))),
  );
  const compare: Record<Sort, (a: Story, b: Story) => number> = {
    newest: (a, b) => time(b.createdAt) - time(a.createdAt),
    oldest: (a, b) => time(a.createdAt) - time(b.createdAt),
    moved: (a, b) => time(b.lastMovedAt) - time(a.lastMovedAt),
    most_points: (a, b) => (b.storyPoints ?? -1) - (a.storyPoints ?? -1),
    fewest_points: (a, b) =>
      (a.storyPoints ?? Infinity) - (b.storyPoints ?? Infinity),
  };
  return matching.sort(compare[filter.sort]);
}

const STATUS_ITEMS = ISSUE_STATUSES.map((status) => ({
  value: status.key,
  label: status.label,
}));

/** The filter button in the column header and its popover. */
export function BacklogFilterButton({
  filter,
  onChange,
  members,
}: {
  filter: BacklogFilter;
  onChange: (filter: BacklogFilter) => void;
  members: PickerMember[];
}) {
  const active = !isDefault(filter);
  return (
    <Popover>
      <PopoverTrigger
        render={
          <Button
            variant={active ? "secondary" : "ghost"}
            size="icon-sm"
            aria-label={active ? "Filter (on)" : "Filter"}
          />
        }
      >
        <ListFilterIcon />
      </PopoverTrigger>
      <PopoverContent align="end" className="w-72 gap-4">
        <Field>
          <FieldLabel htmlFor="backlog-filter-status">Status</FieldLabel>
          <Select
            multiple
            items={STATUS_ITEMS}
            value={filter.statuses}
            onValueChange={(statuses: string[]) =>
              onChange({ ...filter, statuses })
            }
          >
            <SelectTrigger id="backlog-filter-status" className="w-full">
              <SelectValue>
                {(value: string[]) =>
                  value.length === 0
                    ? "No statuses"
                    : value.length === ISSUE_STATUSES.length
                      ? "Any status"
                      : ISSUE_STATUSES.filter((status) =>
                          value.includes(status.key),
                        )
                          .map((status) => statusLabel(status.key))
                          .join(", ")
                }
              </SelectValue>
            </SelectTrigger>
            <SelectContent alignItemWithTrigger={false}>
              {ISSUE_STATUSES.map((status) => (
                <SelectItem key={status.key} value={status.key}>
                  <StatusIcon status={status.key} />
                  {status.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field>
          <FieldLabel htmlFor="backlog-filter-assignees">Assignees</FieldLabel>
          <AssigneeSelect
            id="backlog-filter-assignees"
            members={members}
            value={filter.assignees}
            onChange={(assignees) => onChange({ ...filter, assignees })}
            placeholder="Anyone"
            unassignedOption={UNASSIGNED}
          />
        </Field>
        <SelectField
          id="backlog-filter-sort"
          label="Sort"
          value={filter.sort}
          options={Object.entries(SORTS).map(([value, label]) => ({
            value,
            label,
          }))}
          onChange={(sort) => onChange({ ...filter, sort: sort as Sort })}
        />
        <Button
          variant="outline"
          size="sm"
          disabled={!active}
          onClick={() => onChange(DEFAULT_FILTER)}
        >
          Reset
        </Button>
      </PopoverContent>
    </Popover>
  );
}
