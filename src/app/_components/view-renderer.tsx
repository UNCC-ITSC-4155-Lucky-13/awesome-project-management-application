"use client";

import { useMemo, useState } from "react";
import { PlusIcon } from "lucide-react";

import { BoardLayout } from "@/app/_components/board-layout";
import { IssueCard } from "@/app/_components/issue-card";
import { IssueEditor } from "@/app/_components/issue-editor";
import { PageActions } from "@/app/_components/page-header";
import { QuickAddIssue } from "@/app/_components/quick-add-issue";
import { StatusIcon } from "@/app/_components/status-icon";
import { Typography } from "@/app/_components/typography";
import {
  useUpdateIssue,
  type IssueChanges,
} from "@/app/_components/use-update-issue";
import { UserAvatar } from "@/app/_components/user-avatar";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { closedScopeFor } from "@/lib/closed-issues";
import { ISSUE_STATUS_KEYS, statusLabel } from "@/lib/status";
import { formatSprintLabel, isPastSprintNumber } from "@/lib/sprint";
import { api, type RouterOutputs } from "@/trpc/react";
import type { ViewConfiguration, ViewIssueField } from "@/server/db/schema";

type Story = RouterOutputs["story"]["list"][number];
type Member = RouterOutputs["member"]["list"][number];
type Sprint = RouterOutputs["sprint"]["listSprints"][number];
type CreateContext = {
  column?: string;
  sprintNumber?: string;
  assigneeIds?: string[];
};

const NO_ASSIGNEE = "__none__";
const NO_SPRINT = "__unscheduled__";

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
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>New issue</DialogTitle>
            <DialogDescription className="sr-only">
              Add an issue to this project.
            </DialogDescription>
          </DialogHeader>
          <IssueEditor
            key={`${context.column ?? ""}:${context.sprintNumber ?? ""}`}
            projectId={projectId}
            initialValues={{
              column: context.column ?? "backlog",
              sprintNumber: context.sprintNumber,
              assigneeIds: context.assigneeIds,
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

/** Whether a story belongs in the group `key` of `field`. */
function inGroup(story: Story, field: ViewIssueField, key: string) {
  if (field === "assignee") {
    return key === NO_ASSIGNEE
      ? story.assignees.length === 0
      : story.assignees.some((assignee) => assignee.userId === key);
  }
  if (field === "sprint") return (story.sprintNumber ?? NO_SPRINT) === key;
  return story.column === key;
}

/**
 * What dropping an issue into group `to` changes. Moving between people swaps
 * the person it came from for the one it was dropped on.
 */
function changesForGroup(
  story: Story,
  field: ViewIssueField,
  to: string,
  from: string | undefined,
): IssueChanges {
  if (field === "assignee") {
    if (to === from) return {};
    // "No assignee" only holds unassigned issues, so dropping there clears
    // everyone rather than just the person it was dragged from.
    if (to === NO_ASSIGNEE) return { assigneeIds: [] };
    const kept = story.assignees
      .map((assignee) => assignee.userId)
      .filter((id) => id !== from && id !== to);
    return { assigneeIds: [...kept, to] };
  }
  if (field === "sprint") {
    return { sprintNumber: to === NO_SPRINT ? null : to };
  }
  return { column: to };
}

type Group = { key: string; label: string; icon?: React.ReactNode };

/** Column or row headings for a field. "By person" lists every member. */
function groupsFor(
  stories: Story[],
  field: ViewIssueField,
  members: Member[],
): Group[] {
  if (field === "assignee") {
    const people = [...members]
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((member) => ({
        key: member.userId,
        label: member.name,
        icon: <UserAvatar user={member} />,
      }));
    return [...people, { key: NO_ASSIGNEE, label: "No assignee" }];
  }
  if (field === "status") {
    const used = new Set(stories.map((story) => story.column));
    return [
      ...ISSUE_STATUS_KEYS,
      ...[...used].filter((key) => !ISSUE_STATUS_KEYS.includes(key)),
    ]
      .filter((key) => used.has(key))
      .map((key) => ({
        key,
        label: statusLabel(key),
        icon: <StatusIcon status={key} />,
      }));
  }
  const keys = [
    ...new Set(stories.map((story) => story.sprintNumber ?? NO_SPRINT)),
  ].sort((a, b) =>
    a === NO_SPRINT || b === NO_SPRINT
      ? Number(a === NO_SPRINT) - Number(b === NO_SPRINT)
      : a.localeCompare(b, undefined, { numeric: true }),
  );
  return keys.map((key) => ({
    key,
    label: key === NO_SPRINT ? "No sprint" : (formatSprintLabel(key) ?? key),
  }));
}

/** Identifies a board cell, for `IssueCard`'s `dragSource`. */
const cellId = (columnKey: string, rowKey?: string) =>
  JSON.stringify([columnKey, rowKey ?? null]);

function parseCellId(id: string | undefined) {
  if (!id) return undefined;
  try {
    const [column, row] = JSON.parse(id) as [string, string | null];
    return { column, row: row ?? undefined };
  } catch {
    return undefined;
  }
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
  const filters = configuration.filters;
  const listInput = useMemo(() => {
    const params: Parameters<typeof api.story.list.useQuery>[0] = {
      projectId,
      closed: closedScopeFor(configuration),
    };
    if (filters?.sprintScope) params.sprintScope = filters.sprintScope;
    else if (filters?.sprintNumber) params.sprintNumber = filters.sprintNumber;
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
  }, [projectId, filters, configuration]);
  const storiesQuery = api.story.list.useQuery(listInput);
  const membersQuery = api.member.list.useQuery({ projectId });
  const sprintsQuery = api.sprint.listSprints.useQuery({ projectId });
  const currentQuery = api.sprint.getCurrentSprint.useQuery({ projectId });
  const { data: me } = api.user.me.useQuery();
  const members = useMemo(() => membersQuery.data ?? [], [membersQuery.data]);
  const sprints = useMemo(() => sprintsQuery.data ?? [], [sprintsQuery.data]);
  const { updateIssue, pendingIssueId } = useUpdateIssue({
    projectId,
    sprints,
  });

  const stories = useMemo(() => storiesQuery.data ?? [], [storiesQuery.data]);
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
      : ISSUE_STATUS_KEYS;

  const columns = useMemo(
    () =>
      grouping === "status"
        ? configuredColumns.map((key) => ({
            key,
            label: statusLabel(key),
            icon: <StatusIcon status={key} />,
          }))
        : groupsFor(stories, grouping, members),
    [configuredColumns, grouping, stories, members],
  );
  const rows = useMemo(
    () => (rowSplit ? groupsFor(stories, rowSplit, members) : undefined),
    [rowSplit, stories, members],
  );

  const statusOptions =
    grouping === "status" ? configuredColumns : ISSUE_STATUS_KEYS;
  const filteredStatus = filters?.column ?? filters?.status ?? undefined;
  const currentSprint = currentQuery.data?.sprintNumber;
  const filteredSprint =
    filters?.sprintScope === "current" || filters?.sprintScope === "upcoming"
      ? currentSprint
      : filters?.sprintScope === "none"
        ? undefined
        : (filters?.sprintNumber ?? undefined);
  const filteredAssignee =
    filters?.assigneeId === "me" ? me?.id : (filters?.assigneeId ?? undefined);
  const defaultStatus =
    filteredStatus ??
    (grouping === "status" ? configuredColumns[0] : undefined);

  /** Where a new issue goes so it shows up in the cell it was added to. */
  const cellContext = (columnKey?: string, rowKey?: string) => {
    const pick = (field: ViewIssueField) =>
      grouping === field ? columnKey : rowSplit === field ? rowKey : undefined;
    const column = pick("status") ?? defaultStatus;
    const sprint = pick("sprint") ?? filteredSprint;
    const assignees = pick("assignee");
    return {
      column,
      sprintNumber:
        sprint && sprint !== NO_SPRINT && !isPastSprintNumber(sprint, sprints)
          ? sprint
          : undefined,
      blocked: Boolean(
        sprint && sprint !== NO_SPRINT && isPastSprintNumber(sprint, sprints),
      ),
      assigneeIds:
        assignees !== undefined
          ? assignees === NO_ASSIGNEE
            ? []
            : assignees.split(",")
          : filteredAssignee
            ? [filteredAssignee]
            : undefined,
    };
  };

  const cellStories = (columnKey: string, rowKey?: string) =>
    stories.filter(
      (story) =>
        inGroup(story, grouping, columnKey) &&
        (rowKey === undefined ||
          (rowSplit != null && inGroup(story, rowSplit, rowKey))),
    );

  const dropIssue = (
    issueId: string,
    columnKey: string,
    rowKey: string | undefined,
    source: string | undefined,
  ) => {
    const story = stories.find((item) => item.id === issueId);
    if (!story) return;
    const from = parseCellId(source);
    const changes = {
      ...changesForGroup(story, grouping, columnKey, from?.column),
      ...(rowSplit && rowKey !== undefined
        ? changesForGroup(story, rowSplit, rowKey, from?.row)
        : {}),
    };
    if (Object.keys(changes).length > 0) updateIssue(story, changes);
  };

  const newIssueButton = (
    <PageActions>
      <Button
        size="sm"
        onClick={() => {
          const context = cellContext();
          setCreateContext({
            ...(context.column ? { column: context.column } : {}),
            ...(context.sprintNumber
              ? { sprintNumber: context.sprintNumber }
              : {}),
            ...(context.assigneeIds
              ? { assigneeIds: context.assigneeIds }
              : {}),
          });
        }}
      >
        <PlusIcon aria-hidden />
        New issue
      </Button>
    </PageActions>
  );

  if (
    storiesQuery.isLoading ||
    membersQuery.isLoading ||
    sprintsQuery.isLoading
  ) {
    return (
      <div className="flex gap-3" aria-busy="true">
        {configuredColumns.map((key) => (
          <Skeleton key={key} className="h-64 w-72 shrink-0 rounded-xl" />
        ))}
      </div>
    );
  }

  const error = storiesQuery.error ?? membersQuery.error ?? sprintsQuery.error;
  if (error) {
    return (
      <div
        className="border-destructive/50 bg-destructive/10 text-destructive rounded-lg border p-4"
        role="alert"
      >
        <Typography variant="h4">Could not load this view</Typography>
        <p className="mt-1 text-sm">{error.message}</p>
      </div>
    );
  }

  return (
    <>
      {newIssueButton}
      <BoardLayout
        columns={columns}
        rows={rows}
        count={(columnKey, rowKey) => cellStories(columnKey, rowKey).length}
        renderCell={(columnKey, rowKey) =>
          cellStories(columnKey, rowKey).map((story) => (
            <IssueCard
              key={story.id}
              issue={story}
              members={members}
              draggable
              dragSource={cellId(columnKey, rowKey)}
              showStatus={grouping !== "status" && rowSplit !== "status"}
              showSprint={grouping !== "sprint" && rowSplit !== "sprint"}
              pending={pendingIssueId === story.id}
            />
          ))
        }
        renderFooter={(columnKey, rowKey) => {
          const context = cellContext(columnKey, rowKey);
          if (context.blocked) return null;
          return (
            <QuickAddIssue
              projectId={projectId}
              column={context.column}
              sprintNumber={context.sprintNumber ?? null}
              assigneeIds={context.assigneeIds}
            />
          );
        }}
        onDropIssue={dropIssue}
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
