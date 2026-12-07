"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import {
  ChevronDownIcon,
  CircleCheckIcon,
  CircleDotIcon,
  CircleSlashIcon,
  FlagIcon,
  RotateCcwIcon,
  UserPlusIcon,
} from "lucide-react";

import { AssigneePicker } from "@/app/_components/assignee-picker";
import { CommentThread } from "@/app/_components/comment-thread";
import { PageHeader } from "@/app/_components/page-header";
import { ROLLOVER_MESSAGE } from "@/app/_components/rollover-flag";
import { StatusLabel } from "@/app/_components/status-icon";
import { Typography } from "@/app/_components/typography";
import { useUpdateIssue } from "@/app/_components/use-update-issue";
import { UserAvatar } from "@/app/_components/user-avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ButtonGroup } from "@/components/ui/button-group";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Field, FieldError } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import { errorCode } from "@/lib/comments";
import { PROJECT_SELECTION_PATH, projectHref } from "@/lib/project-navigation";
import { ISSUE_STATUSES } from "@/lib/status";
import {
  formatSprintLabel,
  isPastSprint,
  isPastSprintNumber,
} from "@/lib/sprint";
import { api, type RouterOutputs } from "@/trpc/react";

type Issue = RouterOutputs["story"]["getById"];
type EditableFields = {
  name?: string;
  description?: string | null;
  storyPoints?: number | null;
};

const NO_SPRINT = "__none__";

const formatDate = (value: Date | null | undefined) =>
  value
    ? new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(value)
    : null;

/** Saves title, description and points straight from the page. */
function useSaveIssue(issue: Issue) {
  const utils = api.useUtils();
  const update = api.story.update.useMutation({
    onSettled: () =>
      Promise.all([
        utils.story.getById.invalidate({ id: issue.id }),
        utils.story.list.invalidate({ projectId: issue.projectId }),
      ]),
  });
  return {
    save: (fields: EditableFields) =>
      update.mutateAsync({ id: issue.id, ...fields }),
    pending: update.isPending,
  };
}

function saveErrorMessage(error: unknown) {
  const code = errorCode(error);
  if (code === "BAD_REQUEST" && error instanceof Error) return error.message;
  if (code === "FORBIDDEN") return "You no longer have access to this issue.";
  return "Could not save. Please try again.";
}

function IssueTitle({ issue }: { issue: Issue }) {
  const { save, pending } = useSaveIssue(issue);
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(issue.name);
  const [error, setError] = useState<string>();

  const commit = async () => {
    const name = value.trim();
    if (!name) {
      setError("Enter an issue title.");
      return;
    }
    if (name.length > 255) {
      setError("Issue titles must be 255 characters or fewer.");
      return;
    }
    if (name === issue.name) {
      setEditing(false);
      return;
    }
    try {
      await save({ name });
      setEditing(false);
    } catch (saveError) {
      setError(saveErrorMessage(saveError));
    }
  };

  if (!editing) {
    return (
      <h1
        className="hover:bg-muted/60 -mx-2 cursor-text rounded-md px-2 py-1 text-2xl font-semibold tracking-tight break-words"
        tabIndex={0}
        title="Click to edit the title"
        onClick={() => {
          setValue(issue.name);
          setEditing(true);
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            setValue(issue.name);
            setEditing(true);
          }
        }}
      >
        {issue.name}
      </h1>
    );
  }

  return (
    <Field data-invalid={error ? true : undefined}>
      <Input
        autoFocus
        aria-label="Issue title"
        value={value}
        maxLength={255}
        disabled={pending}
        aria-invalid={error ? true : undefined}
        className="h-auto py-1 text-2xl font-semibold tracking-tight md:text-2xl"
        onChange={(event) => {
          setValue(event.target.value);
          setError(undefined);
        }}
        onBlur={() => void commit()}
        onKeyDown={(event) => {
          if (event.key === "Enter") void commit();
          if (event.key === "Escape") {
            setError(undefined);
            setEditing(false);
          }
        }}
      />
      <FieldError>{error}</FieldError>
    </Field>
  );
}

function IssueDescription({ issue }: { issue: Issue }) {
  const { save, pending } = useSaveIssue(issue);
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(issue.description ?? "");
  const [error, setError] = useState<string>();

  const commit = async () => {
    const description = value.trim() || null;
    if (description === (issue.description ?? null)) {
      setEditing(false);
      return;
    }
    try {
      await save({ description });
      setEditing(false);
    } catch (saveError) {
      setError(saveErrorMessage(saveError));
    }
  };

  if (!editing) {
    return (
      <div
        role="button"
        tabIndex={0}
        aria-label="Edit description"
        className="hover:bg-muted/60 -mx-2 min-h-12 cursor-text rounded-md px-2 py-1.5"
        onClick={() => {
          setValue(issue.description ?? "");
          setEditing(true);
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            setValue(issue.description ?? "");
            setEditing(true);
          }
        }}
      >
        {issue.description ? (
          <p className="text-sm leading-6 break-words whitespace-pre-wrap">
            {issue.description}
          </p>
        ) : (
          <p className="text-muted-foreground text-sm">Add a description…</p>
        )}
      </div>
    );
  }

  return (
    <Field data-invalid={error ? true : undefined}>
      <Textarea
        autoFocus
        aria-label="Description"
        value={value}
        disabled={pending}
        className="min-h-32 resize-y"
        onChange={(event) => {
          setValue(event.target.value);
          setError(undefined);
        }}
        onKeyDown={(event) => {
          if (event.key === "Escape") setEditing(false);
          if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
            void commit();
          }
        }}
      />
      <FieldError>{error}</FieldError>
      <div className="flex justify-end gap-2">
        <Button variant="ghost" size="sm" onClick={() => setEditing(false)}>
          Cancel
        </Button>
        <Button size="sm" disabled={pending} onClick={() => void commit()}>
          Save
        </Button>
      </div>
    </Field>
  );
}

function StoryPoints({ issue }: { issue: Issue }) {
  const { save, pending } = useSaveIssue(issue);
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState("");
  const [error, setError] = useState<string>();

  const startEditing = () => {
    setValue(issue.storyPoints?.toString() ?? "");
    setError(undefined);
    setEditing(true);
  };

  const commit = async () => {
    const trimmed = value.trim();
    const points = trimmed === "" ? null : Number(trimmed);
    if (points !== null && !Number.isInteger(points)) {
      setError("Use a whole number.");
      return;
    }
    if (points !== null && points < 0) {
      setError("Story points can't be negative.");
      return;
    }
    if (points === issue.storyPoints) {
      setEditing(false);
      return;
    }
    try {
      await save({ storyPoints: points });
      setEditing(false);
    } catch (saveError) {
      setError(saveErrorMessage(saveError));
    }
  };

  if (!editing) {
    return (
      <button
        id="issue-points"
        type="button"
        className="hover:bg-muted/60 focus-visible:ring-ring -mx-1 w-[calc(100%+0.5rem)] cursor-text rounded-md px-1 py-1 text-left text-sm tabular-nums outline-none focus-visible:ring-2"
        onClick={startEditing}
      >
        {issue.storyPoints === null ? (
          <span className="text-muted-foreground">None</span>
        ) : (
          `${issue.storyPoints} ${issue.storyPoints === 1 ? "point" : "points"}`
        )}
      </button>
    );
  }

  return (
    <Field data-invalid={error ? true : undefined} className="gap-1">
      <Input
        id="issue-points"
        autoFocus
        type="number"
        min={0}
        step={1}
        inputMode="numeric"
        placeholder="None"
        value={value}
        disabled={pending}
        aria-invalid={error ? true : undefined}
        className="h-8"
        onChange={(event) => {
          setValue(event.target.value);
          setError(undefined);
        }}
        onBlur={() => void commit()}
        onKeyDown={(event) => {
          if (event.key === "Enter") void commit();
          if (event.key === "Escape") {
            setError(undefined);
            setEditing(false);
          }
        }}
      />
      <FieldError>{error}</FieldError>
    </Field>
  );
}

function Property({
  label,
  htmlFor,
  children,
}: {
  label: string;
  htmlFor?: string;
  children: ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <label
        htmlFor={htmlFor}
        className="text-muted-foreground block text-xs font-medium"
      >
        {label}
      </label>
      {children}
    </div>
  );
}

function IssueState({ issue }: { issue: Issue }) {
  if (!issue.closedAt) {
    return (
      <Badge className="gap-1 bg-emerald-600 text-white">
        <CircleDotIcon aria-hidden />
        Open
      </Badge>
    );
  }
  return issue.closeReason === "not_planned" ? (
    <Badge variant="secondary" className="gap-1">
      <CircleSlashIcon aria-hidden />
      Closed as not planned
    </Badge>
  ) : (
    <Badge className="gap-1 bg-violet-600 text-white">
      <CircleCheckIcon aria-hidden />
      Closed as completed
    </Badge>
  );
}

function CloseControls({ issue }: { issue: Issue }) {
  const utils = api.useUtils();
  const refresh = () =>
    Promise.all([
      utils.story.getById.invalidate({ id: issue.id }),
      utils.story.list.invalidate({ projectId: issue.projectId }),
    ]);
  const onError = (error: { message: string }) =>
    toast.add({
      type: "error",
      title: "Could not update issue",
      description: error.message,
    });
  const close = api.story.close.useMutation({
    onSuccess: (_data, { reason }) =>
      toast.add({
        type: "success",
        title:
          reason === "not_planned"
            ? "Issue closed as not planned"
            : "Issue closed as completed",
      }),
    onError,
    onSettled: refresh,
  });
  const reopen = api.story.reopen.useMutation({
    onSuccess: () => toast.add({ type: "success", title: "Issue reopened" }),
    onError,
    onSettled: refresh,
  });
  const pending = close.isPending || reopen.isPending;

  if (issue.closedAt) {
    return (
      <Button
        variant="outline"
        className="w-full"
        disabled={pending}
        onClick={() => reopen.mutate({ id: issue.id })}
      >
        <RotateCcwIcon aria-hidden />
        Reopen issue
      </Button>
    );
  }

  return (
    <ButtonGroup className="w-full">
      <Button
        variant="outline"
        className="flex-1"
        disabled={pending}
        onClick={() => close.mutate({ id: issue.id, reason: "completed" })}
      >
        <CircleCheckIcon aria-hidden className="text-violet-500" />
        Close issue
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              variant="outline"
              size="icon"
              disabled={pending}
              aria-label="More ways to close"
            />
          }
        >
          <ChevronDownIcon />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          <DropdownMenuItem
            onClick={() => close.mutate({ id: issue.id, reason: "completed" })}
          >
            <CircleCheckIcon className="text-violet-500" />
            <span>
              Close as completed
              <span className="text-muted-foreground block text-xs">
                Done, closed, fixed, resolved
              </span>
            </span>
          </DropdownMenuItem>
          <DropdownMenuItem
            onClick={() =>
              close.mutate({ id: issue.id, reason: "not_planned" })
            }
          >
            <CircleSlashIcon />
            <span>
              Close as not planned
              <span className="text-muted-foreground block text-xs">
                Won&apos;t fix, can&apos;t repro, duplicate, stale
              </span>
            </span>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </ButtonGroup>
  );
}

function IssueSidebar({ issue }: { issue: Issue }) {
  const members = api.member.list.useQuery({ projectId: issue.projectId });
  const sprints = api.sprint.listSprints.useQuery({
    projectId: issue.projectId,
  });
  const sprintList = sprints.data ?? [];
  const { updateIssue, pendingIssueId } = useUpdateIssue({
    projectId: issue.projectId,
    sprints: sprintList,
  });
  const pending = pendingIssueId === issue.id;
  const assignees = issue.assignees.map(({ user }) => user);

  const statusItems = ISSUE_STATUSES.map((status) => ({
    value: status.key,
    label: <StatusLabel status={status.key} />,
  }));
  const openSprints = sprintList.filter((sprint) => !isPastSprint(sprint));
  const currentInList = openSprints.some(
    (sprint) => sprint.sprintNumber === issue.sprintNumber,
  );
  const sprintItems = [
    { value: NO_SPRINT, label: "No sprint" },
    ...(issue.sprintNumber && !currentInList
      ? [
          {
            value: issue.sprintNumber,
            label: `${formatSprintLabel(issue.sprintNumber) ?? issue.sprintNumber}${
              isPastSprintNumber(issue.sprintNumber, sprintList)
                ? " (ended)"
                : ""
            }`,
          },
        ]
      : []),
    ...openSprints.map((sprint) => ({
      value: sprint.sprintNumber,
      label: formatSprintLabel(sprint.sprintNumber) ?? sprint.sprintNumber,
    })),
  ];

  return (
    <aside className="space-y-5 lg:sticky lg:top-20 lg:self-start">
      <Property label="Status" htmlFor="issue-status">
        <Select
          items={statusItems}
          value={issue.column}
          disabled={pending}
          onValueChange={(value) => {
            if (value) updateIssue(issue, { column: value });
          }}
        >
          <SelectTrigger id="issue-status" size="sm" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent alignItemWithTrigger={false}>
            {statusItems.map((item) => (
              <SelectItem key={item.value} value={item.value}>
                {item.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Property>

      <Property label="Assignees">
        <AssigneePicker
          issue={issue}
          members={members.data ?? []}
          align="start"
          className="hover:bg-muted/60 -mx-1 w-[calc(100%+0.5rem)] justify-start gap-2 rounded-md px-1 py-1"
        >
          {assignees.length ? (
            <span className="flex min-w-0 flex-col gap-1.5">
              {assignees.map((user) => (
                <span key={user.id} className="flex items-center gap-2">
                  <UserAvatar user={user} />
                  <span className="truncate text-sm">{user.name}</span>
                </span>
              ))}
            </span>
          ) : (
            <span className="text-muted-foreground flex items-center gap-2 text-sm">
              <UserPlusIcon aria-hidden className="size-4" />
              Assign someone
            </span>
          )}
        </AssigneePicker>
      </Property>

      <Property label="Sprint" htmlFor="issue-sprint">
        <Select
          items={sprintItems}
          value={issue.sprintNumber ?? NO_SPRINT}
          disabled={pending || sprints.isPending}
          onValueChange={(value) => {
            if (value)
              updateIssue(issue, {
                sprintNumber: value === NO_SPRINT ? null : value,
              });
          }}
        >
          <SelectTrigger id="issue-sprint" size="sm" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent alignItemWithTrigger={false}>
            {sprintItems.map((item) => (
              <SelectItem key={item.value} value={item.value}>
                {item.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Property>

      <Property label="Story points" htmlFor="issue-points">
        <StoryPoints issue={issue} />
      </Property>

      <Separator />

      <CloseControls issue={issue} />

      <Separator />

      <dl className="text-muted-foreground space-y-1.5 text-xs">
        <div className="flex items-center gap-1.5">
          <UserAvatar user={issue.creator} className="size-4" />
          <dt className="sr-only">Created by</dt>
          <dd>
            Opened by{" "}
            <span className="text-foreground">{issue.creator.name}</span> on{" "}
            {formatDate(issue.createdAt)}
          </dd>
        </div>
        {issue.updatedAt && (
          <div>
            <dt className="inline">Updated </dt>
            <dd className="inline">{formatDate(issue.updatedAt)}</dd>
          </div>
        )}
        <div>
          <dt className="inline">Last moved </dt>
          <dd className="inline">{formatDate(issue.lastMovedAt)}</dd>
        </div>
        {issue.closedAt && (
          <div>
            <dt className="inline">Closed </dt>
            <dd className="inline">{formatDate(issue.closedAt)}</dd>
          </div>
        )}
      </dl>
    </aside>
  );
}

export function IssueDetail({
  projectId,
  issueId,
}: {
  projectId: string;
  issueId: string;
}) {
  const issue = api.story.getById.useQuery(
    { id: issueId, projectId },
    { retry: false },
  );
  const code = errorCode(issue.error);
  const unavailable = code === "FORBIDDEN" || code === "NOT_FOUND";
  const boardCrumb = [{ label: "Board", href: projectHref(projectId) }];

  if (!issue.data && issue.isPending) {
    return (
      <div className="mx-auto max-w-4xl space-y-3" aria-label="Loading issue">
        <PageHeader title="Issue" parents={boardCrumb} heading={false} />
        <Skeleton className="h-5 w-20" />
        <Skeleton className="h-8 w-2/3" />
        <Skeleton className="h-16 w-full" />
      </div>
    );
  }

  if (!issue.data) {
    return (
      <div role="alert" className="mx-auto max-w-4xl space-y-3 py-12">
        <PageHeader title="Issue not found" parents={boardCrumb} />
        <Typography variant="h2">
          {code === "FORBIDDEN"
            ? "You don't have access to this issue"
            : unavailable
              ? "Issue not found"
              : "We couldn't load this issue"}
        </Typography>
        <Typography variant="caption">
          {code === "FORBIDDEN"
            ? "You may no longer be a member of this project."
            : unavailable
              ? "It may have moved to another project."
              : "Check your connection and try again."}
        </Typography>
        {code === "FORBIDDEN" ? (
          <Button
            variant="outline"
            nativeButton={false}
            render={<Link href={PROJECT_SELECTION_PATH} />}
          >
            Back to your projects
          </Button>
        ) : !unavailable ? (
          <Button
            variant="outline"
            disabled={issue.isFetching}
            onClick={() => void issue.refetch()}
          >
            Try again
          </Button>
        ) : null}
      </div>
    );
  }

  const data = issue.data;
  const rollovers = data.rollovers;

  return (
    <div className="mx-auto grid max-w-4xl gap-8 lg:grid-cols-[minmax(0,1fr)_15rem]">
      <PageHeader title={data.name} parents={boardCrumb} heading={false} />
      <article className="min-w-0 space-y-6">
        <header className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <IssueState issue={data} />
            {rollovers.length > 0 && (
              <Badge
                variant="outline"
                className="gap-1 border-amber-500/40 text-amber-600 dark:text-amber-400"
              >
                <FlagIcon aria-hidden className="fill-current" />
                {ROLLOVER_MESSAGE}
              </Badge>
            )}
          </div>
          <IssueTitle key={data.name} issue={data} />
          <IssueDescription key={data.description ?? ""} issue={data} />
        </header>

        {rollovers.length > 0 && (
          <ol className="text-muted-foreground space-y-1 border-l-2 border-amber-500/40 pl-3 text-xs">
            {rollovers.map((rollover) => (
              <li
                key={`${rollover.fromSprint}-${rollover.rolledAt.toISOString()}`}
              >
                Rolled over from{" "}
                <span className="text-foreground">
                  {formatSprintLabel(rollover.fromSprint) ??
                    rollover.fromSprint}
                </span>{" "}
                to{" "}
                <span className="text-foreground">
                  {formatSprintLabel(rollover.toSprint) ?? rollover.toSprint}
                </span>{" "}
                on {formatDate(rollover.rolledAt)}
              </li>
            ))}
          </ol>
        )}

        <Separator />

        <CommentThread projectId={projectId} storyId={issueId} />
      </article>

      <IssueSidebar issue={data} />
    </div>
  );
}
