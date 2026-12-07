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
import { AvatarStack } from "@/app/_components/user-avatar";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { ISSUE_STATUS_KEYS, statusLabel } from "@/lib/status";
import { formatSprintLabel, isPastSprintNumber } from "@/lib/sprint";
import { api, type RouterOutputs } from "@/trpc/react";
import type { ViewConfiguration, ViewIssueField } from "@/server/db/schema";

type Story = RouterOutputs["story"]["list"][number];
type Member = RouterOutputs["member"]["list"][number];
type Sprint = RouterOutputs["sprint"]["listSprints"][number];
type CreateContext = { column?: string; sprintNumber?: string };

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

const assigneeKey = (story: Story) =>
  story.assignees.length === 0
    ? NO_ASSIGNEE
    : story.assignees
        .map((assignee) => assignee.userId)
        .sort()
        .join(",");

function dimensionKey(story: Story, field: ViewIssueField) {
  if (field === "assignee") return assigneeKey(story);
  if (field === "sprint") return story.sprintNumber ?? NO_SPRINT;
  return story.column;
}

/** What dropping an issue into a group of this field changes. */
function changesForGroup(field: ViewIssueField, key: string): IssueChanges {
  if (field === "assignee") {
    return { assigneeIds: key === NO_ASSIGNEE ? [] : key.split(",") };
  }
  if (field === "sprint") {
    return { sprintNumber: key === NO_SPRINT ? null : key };
  }
  return { column: key };
}

/** Column or row headings for every group the stories fall into. */
function groupsFor(stories: Story[], field: ViewIssueField) {
  const groups = new Map<
    string,
    { key: string; label: string; icon?: React.ReactNode }
  >();
  for (const story of stories) {
    const key = dimensionKey(story, field);
    if (groups.has(key)) continue;
    if (field === "assignee") {
      const users = [...story.assignees]
        .sort((a, b) => a.userId.localeCompare(b.userId))
        .map((assignee) => assignee.user);
      groups.set(key, {
        key,
        label: users.length
          ? users.map((user) => user.name).join(", ")
          : "No assignee",
        icon: users.length ? <AvatarStack users={users} /> : undefined,
      });
    } else if (field === "sprint") {
      groups.set(key, {
        key,
        label:
          key === NO_SPRINT ? "No sprint" : (formatSprintLabel(key) ?? key),
      });
    } else {
      groups.set(key, {
        key,
        label: statusLabel(key),
        icon: <StatusIcon status={key} />,
      });
    }
  }
  const last = (key: string) => key === NO_ASSIGNEE || key === NO_SPRINT;
  return [...groups.values()].sort((a, b) =>
    last(a.key) !== last(b.key)
      ? Number(last(a.key)) - Number(last(b.key))
      : a.key.localeCompare(b.key, undefined, { numeric: true }),
  );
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
  }, [projectId, filters, configuration.sort]);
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
        : groupsFor(stories, grouping),
    [configuredColumns, grouping, stories],
  );
  const rows = useMemo(
    () => (rowSplit ? groupsFor(stories, rowSplit) : undefined),
    [rowSplit, stories],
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
        dimensionKey(story, grouping) === columnKey &&
        (rowKey === undefined ||
          (rowSplit != null && dimensionKey(story, rowSplit) === rowKey)),
    );

  const dropIssue = (issueId: string, columnKey: string, rowKey?: string) => {
    const story = stories.find((item) => item.id === issueId);
    if (!story) return;
    updateIssue(story, {
      ...changesForGroup(grouping, columnKey),
      ...(rowSplit && rowKey !== undefined
        ? changesForGroup(rowSplit, rowKey)
        : {}),
    });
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
