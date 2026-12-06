"use client";

import { useCallback, useMemo, useState } from "react";
import { PlusIcon } from "lucide-react";

import { api } from "@/trpc/react";
import { Spinner } from "@/components/ui/spinner";
import { Typography } from "@/app/_components/typography";
import { BoardLayout } from "@/app/_components/board-layout";
import { IssueCard } from "@/app/_components/issue-card";
import { IssueDropZone } from "@/app/_components/issue-drop-zone";
import { IssueEditor } from "@/app/_components/issue-editor";
import {
  useUpdateIssue,
  type IssueChanges,
} from "@/app/_components/use-update-issue";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { isPastSprintNumber } from "@/lib/sprint";
import type { RouterOutputs } from "@/trpc/react";
import type { ViewConfiguration, ViewIssueField } from "@/server/db/schema";

const DEFAULT_COLUMNS = ["backlog", "todo", "in_progress", "done"];
const COLUMN_LABELS: Record<string, string> = {
  backlog: "Backlog",
  todo: "To Do",
  in_progress: "In Progress",
  done: "Done",
};

function columnLabel(key: string) {
  return COLUMN_LABELS[key] ?? key;
}

type Story = RouterOutputs["story"]["list"][number];
type Member = RouterOutputs["member"]["list"][number];
type Sprint = RouterOutputs["sprint"]["listSprints"][number];
type CreateContext = { column?: string; sprintNumber?: string };

function CreateIssueDialog({
  projectId,
  context,
  statusOptions,
  members,
  sprints,
  onClose,
}: {
  projectId: string;
  context: CreateContext | null;
  statusOptions: string[];
  members: Member[];
  sprints: Sprint[];
  onClose: () => void;
}) {
  return (
    <Dialog
      open={context !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      {context && (
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Create issue</DialogTitle>
            <DialogDescription>Add an issue to this project.</DialogDescription>
          </DialogHeader>
          <IssueEditor
            key={`${context.column ?? ""}:${context.sprintNumber ?? ""}`}
            projectId={projectId}
            initialValues={{
              column: context.column ?? "backlog",
              sprintNumber: context.sprintNumber,
            }}
            statusOptions={statusOptions}
            members={members}
            sprints={sprints}
            onSaved={onClose}
            onCancel={onClose}
          />
        </DialogContent>
      )}
    </Dialog>
  );
}

function assigneeKey(story: Story) {
  if (story.assignees.length === 0) return "__none__";
  return story.assignees
    .map((assignee) => assignee.userId)
    .sort()
    .join(",");
}

function assigneeLabel(story: Story) {
  if (story.assignees.length === 0) return "No assignee";
  return [...story.assignees]
    .sort((a, b) => a.userId.localeCompare(b.userId))
    .map((assignee) => assignee.user?.name ?? assignee.userId)
    .join(", ");
}

function dimensionKey(story: Story, field: ViewIssueField) {
  if (field === "assignee") return assigneeKey(story);
  if (field === "sprint") return story.sprintNumber ?? "__unscheduled__";
  return story.column;
}

/** What dropping an issue into a group of this field changes. */
function changesForGroup(field: ViewIssueField, key: string): IssueChanges {
  if (field === "assignee") {
    return { assigneeIds: key === "__none__" ? [] : key.split(",") };
  }
  if (field === "sprint") {
    return { sprintNumber: key === "__unscheduled__" ? null : key };
  }
  return { column: key };
}

function dimensionLabel(story: Story, field: ViewIssueField, key: string) {
  if (field === "assignee") return assigneeLabel(story);
  if (field === "sprint") {
    return key === "__unscheduled__" ? "No sprint" : key;
  }
  return columnLabel(key);
}

export function ViewRenderer({
  projectId,
  configuration,
}: {
  projectId: string;
  configuration: ViewConfiguration;
}) {
  const [createContext, setCreateContext] = useState<CreateContext | null>(
    null,
  );
  const {
    data: stories,
    isLoading,
    error,
  } = api.story.list.useQuery(
    useMemo(() => {
      const params: Parameters<typeof api.story.list.useQuery>[0] = {
        projectId,
      };
      const filters = configuration.filters;
      if (filters?.sprintNumber) params.sprintNumber = filters.sprintNumber;
      if (filters?.assigneeId !== undefined) {
        params.assigneeId = filters.assigneeId;
      }
      const column =
        filters?.column !== undefined ? filters.column : filters?.status;
      if (column) params.column = column;

      const sort = configuration.sort;
      if (typeof sort === "string") {
        params.sort = sort;
      } else if (sort) {
        params.sort = sort.field;
        params.sortDirection = sort.direction;
      }
      return params;
    }, [projectId, configuration]),
  );
  const {
    data: members = [],
    error: membersError,
    isLoading: membersLoading,
  } = api.member.list.useQuery({ projectId });
  const {
    data: sprints = [],
    isLoading: sprintsLoading,
    error: sprintsError,
  } = api.sprint.listSprints.useQuery({ projectId });
  const { updateIssue, pendingIssueId } = useUpdateIssue({
    projectId,
    sprints,
  });

  const storyList = useMemo(() => stories ?? [], [stories]);
  const grouping =
    configuration.grouping?.column ?? configuration.groupBy ?? "status";
  const rowSplit =
    configuration.grouping?.row !== undefined
      ? configuration.grouping.row
      : configuration.rowSplit !== undefined
        ? configuration.rowSplit
        : (configuration.rowGroup ?? null);
  const configuredColumns =
    configuration.columns && configuration.columns.length > 0
      ? configuration.columns
      : DEFAULT_COLUMNS;

  const columnDefinitions = useMemo(() => {
    if (grouping === "status") {
      return configuredColumns.map((key) => ({
        key,
        label: columnLabel(key),
      }));
    }

    const labels = new Map<string, string>();
    for (const story of storyList) {
      const key = dimensionKey(story, grouping);
      if (!labels.has(key)) {
        labels.set(key, dimensionLabel(story, grouping, key));
      }
    }
    const entries = [...labels.entries()].sort(([a], [b]) => {
      if (a === "__none__" || a === "__unscheduled__") return 1;
      if (b === "__none__" || b === "__unscheduled__") return -1;
      return a.localeCompare(b, undefined, { numeric: true });
    });
    return entries.map(([key, label]) => ({ key, label }));
  }, [configuredColumns, grouping, storyList]);

  const rows = useMemo(() => {
    if (!rowSplit) return undefined;
    const labels = new Map<string, string>();
    for (const story of storyList) {
      const key = dimensionKey(story, rowSplit);
      if (!labels.has(key)) {
        labels.set(key, dimensionLabel(story, rowSplit, key));
      }
    }
    return [...labels.entries()]
      .sort(([a], [b]) => {
        if (a === "__none__" || a === "__unscheduled__") return 1;
        if (b === "__none__" || b === "__unscheduled__") return -1;
        return a.localeCompare(b, undefined, { numeric: true });
      })
      .map(([key, label]) => ({ key, label }));
  }, [rowSplit, storyList]);

  const statusOptions =
    grouping === "status" ? configuredColumns : DEFAULT_COLUMNS;

  const filteredStatus =
    configuration.filters?.column ?? configuration.filters?.status;
  const filteredSprint = configuration.filters?.sprintNumber;
  // New issues never start in a sprint that has ended.
  const prefillSprint = (sprint: string | null | undefined) =>
    sprint &&
    sprint !== "__unscheduled__" &&
    !isPastSprintNumber(sprint, sprints)
      ? { sprintNumber: sprint }
      : {};
  // Without a status filter, start in the first column the view shows so the
  // new issue stays visible.
  const defaultStatus =
    filteredStatus ??
    (grouping === "status" ? configuredColumns[0] : undefined);
  const createDefaultContext: CreateContext = {
    ...(defaultStatus ? { column: defaultStatus } : {}),
    ...prefillSprint(filteredSprint),
  };
  const openCreate = () => setCreateContext(createDefaultContext);
  const openCreateForCell = (columnKey?: string, rowKey?: string) => {
    const column =
      grouping === "status"
        ? columnKey
        : rowSplit === "status"
          ? rowKey
          : defaultStatus;
    const sprint =
      grouping === "sprint"
        ? columnKey
        : rowSplit === "sprint"
          ? rowKey
          : filteredSprint;

    setCreateContext({
      ...(column ? { column } : {}),
      ...prefillSprint(sprint),
    });
  };
  const dropIssue = (
    issueId: string,
    columnKey: string,
    rowKey: string | undefined,
  ) => {
    const story = storyList.find((item) => item.id === issueId);
    if (!story) return;
    updateIssue(story, {
      ...changesForGroup(grouping, columnKey),
      ...(rowSplit && rowKey !== undefined
        ? changesForGroup(rowSplit, rowKey)
        : {}),
    });
  };

  const renderCell = useCallback(
    (columnKey: string, rowKey: string | undefined) => {
      const cell = storyList.filter((story) => {
        if (dimensionKey(story, grouping) !== columnKey) return false;
        if (rowKey === undefined) return true;
        return (
          rowSplit !== null &&
          rowSplit !== undefined &&
          dimensionKey(story, rowSplit) === rowKey
        );
      });

      if (cell.length === 0) {
        return (
          <div className="text-muted-foreground border-muted-foreground/20 rounded border border-dashed p-2 text-center text-xs">
            Empty
          </div>
        );
      }

      return cell.map((story) => (
        <IssueCard
          key={story.id}
          issue={story}
          members={members}
          draggable
          pending={pendingIssueId === story.id}
        />
      ));
    },
    [grouping, members, pendingIssueId, rowSplit, storyList],
  );

  if (isLoading || membersLoading || sprintsLoading) {
    return <Spinner className="mx-auto my-8" />;
  }

  if (error || membersError || sprintsError) {
    const message =
      error?.message ?? membersError?.message ?? sprintsError?.message;
    return (
      <div
        className="border-destructive/50 bg-destructive/10 text-destructive rounded-md border p-4"
        role="alert"
      >
        <Typography variant="h4">Could not load this view</Typography>
        <p className="mt-1 text-sm">{message}</p>
      </div>
    );
  }

  if (storyList.length === 0) {
    return (
      <>
        <div className="text-muted-foreground flex flex-col items-center justify-center gap-3 py-16 text-center">
          <Typography variant="h3">No issues</Typography>
          <p className="text-sm">
            No issues match this view&apos;s configuration.
          </p>
          <Button onClick={openCreate}>
            <PlusIcon aria-hidden />
            Create issue
          </Button>
        </div>
        <CreateIssueDialog
          projectId={projectId}
          context={createContext}
          statusOptions={statusOptions}
          members={members}
          sprints={sprints}
          onClose={() => setCreateContext(null)}
        />
      </>
    );
  }

  return (
    <>
      <div className="mb-3 flex justify-end">
        <Button size="sm" onClick={openCreate}>
          <PlusIcon aria-hidden />
          Create issue
        </Button>
      </div>
      <BoardLayout
        columns={columnDefinitions}
        rows={rows}
        renderCell={(columnKey, rowKey) => {
          const cell = renderCell(columnKey, rowKey);
          return (
            <IssueDropZone
              className="flex min-h-24 flex-1 flex-col gap-2"
              onDropIssue={(issueId) => dropIssue(issueId, columnKey, rowKey)}
            >
              {cell}
              <Button
                variant="ghost"
                size="sm"
                className="self-start"
                onClick={() => openCreateForCell(columnKey, rowKey)}
              >
                <PlusIcon aria-hidden />
                Add issue
              </Button>
            </IssueDropZone>
          );
        }}
        className="min-h-0"
      />
      <CreateIssueDialog
        projectId={projectId}
        context={createContext}
        statusOptions={statusOptions}
        members={members}
        sprints={sprints}
        onClose={() => setCreateContext(null)}
      />
    </>
  );
}
