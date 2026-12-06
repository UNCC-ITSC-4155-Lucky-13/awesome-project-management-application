"use client";

import { useState } from "react";
import { ArrowLeftIcon, PencilIcon, Trash2Icon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";

import { CommentThread } from "@/app/_components/comment-thread";
import { IssueEditor } from "@/app/_components/issue-editor";
import { Typography } from "@/app/_components/typography";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { toast } from "@/components/ui/toast";
import { errorCode } from "@/lib/comments";
import { PROJECT_SELECTION_PATH, projectHref } from "@/lib/project-navigation";
import { formatSprintLabel } from "@/lib/sprint";
import { api } from "@/trpc/react";

const DEFAULT_STATUSES = ["backlog", "todo", "in_progress", "done"];

function formatStatus(column: string) {
  const label = column.replace(/[-_]+/g, " ").trim();
  return label.charAt(0).toUpperCase() + label.slice(1);
}

function formatTimestamp(value: Date | null | undefined) {
  return value
    ? new Intl.DateTimeFormat(undefined, {
        dateStyle: "medium",
        timeStyle: "short",
      }).format(value)
    : "Not available";
}

export function IssueDetail({
  projectId,
  issueId,
}: {
  projectId: string;
  issueId: string;
}) {
  const router = useRouter();
  const utils = api.useUtils();
  const [deleted, setDeleted] = useState(false);
  const issue = api.story.getById.useQuery(
    { id: issueId, projectId },
    // Stop fetching a deleted issue so the page never flashes "not found".
    { retry: false, enabled: !deleted },
  );
  const members = api.member.list.useQuery({ projectId }, { retry: false });
  const sprints = api.sprint.listSprints.useQuery(
    { projectId },
    { retry: false },
  );
  const deleteIssue = api.story.delete.useMutation();
  const [editing, setEditing] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deleteError, setDeleteError] = useState<string>();

  const code = errorCode(issue.error);
  const wrongProject = issue.data && issue.data.projectId !== projectId;
  const unavailable =
    Boolean(wrongProject) || code === "FORBIDDEN" || code === "NOT_FOUND";
  const canShowIssue = issue.data && !unavailable;

  function leaveDeletedIssue() {
    setDeleted(true);
    setConfirmingDelete(false);
    router.push(projectHref(projectId));
    void utils.story.getById.reset({ id: issueId, projectId });
    void utils.story.list.invalidate({ projectId });
  }

  async function confirmDelete() {
    if (deleteIssue.isPending) return;
    setDeleteError(undefined);
    try {
      await deleteIssue.mutateAsync({ id: issueId });
    } catch (error) {
      const errorCodeValue = errorCode(error);
      if (errorCodeValue === "NOT_FOUND") {
        toast.add({ type: "info", title: "This issue was already deleted" });
        leaveDeletedIssue();
        return;
      }
      setDeleteError(
        errorCodeValue === "FORBIDDEN"
          ? "You no longer have permission to delete this issue."
          : "Could not delete this issue. Please try again.",
      );
      return;
    }

    toast.add({ type: "success", title: "Issue deleted" });
    leaveDeletedIssue();
  }

  return (
    <div className="mx-auto max-w-3xl space-y-8">
      {code !== "FORBIDDEN" && (
        <Button
          variant="ghost"
          size="sm"
          nativeButton={false}
          render={<Link href={projectHref(projectId)} />}
        >
          <ArrowLeftIcon aria-hidden />
          Back to board
        </Button>
      )}

      {!issue.data && issue.isPending ? (
        <div className="space-y-3" role="status" aria-label="Loading issue">
          <Skeleton className="h-6 w-24" />
          <Skeleton className="h-9 w-2/3" />
          <Skeleton className="h-4 w-full" />
        </div>
      ) : !canShowIssue ? (
        <div role="alert" className="space-y-3">
          <Typography variant="h3" as="h1">
            {code === "FORBIDDEN"
              ? "You don't have access to this issue"
              : code === "NOT_FOUND" || wrongProject
                ? "Issue not found"
                : "We couldn't load this issue"}
          </Typography>
          <Typography variant="subtitle">
            {code === "FORBIDDEN"
              ? "You may no longer be a member of this project."
              : code === "NOT_FOUND" || wrongProject
                ? "It may have been deleted or moved."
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
      ) : (
        <>
          <article className="space-y-6">
            <header className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge variant="outline">
                    <span className="sr-only">Status: </span>
                    {formatStatus(issue.data.column)}
                  </Badge>
                  {issue.data.sprintNumber && (
                    <Badge variant="secondary">
                      {formatSprintLabel(issue.data.sprintNumber) ??
                        issue.data.sprintNumber}
                    </Badge>
                  )}
                  {issue.data.storyPoints !== null && (
                    <Badge variant="secondary">
                      {issue.data.storyPoints} pts
                    </Badge>
                  )}
                </div>
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setEditing(true)}
                  >
                    <PencilIcon aria-hidden />
                    Edit
                  </Button>
                  <Button
                    variant="destructive"
                    size="sm"
                    onClick={() => {
                      setDeleteError(undefined);
                      setConfirmingDelete(true);
                    }}
                  >
                    <Trash2Icon aria-hidden />
                    Delete
                  </Button>
                </div>
              </div>
              <Typography variant="h2" as="h1" className="break-words">
                {issue.data.name}
              </Typography>
              <Typography className="break-words whitespace-pre-wrap">
                {issue.data.description ?? "No description provided."}
              </Typography>
            </header>

            <dl className="grid gap-4 rounded-lg border p-4 sm:grid-cols-2">
              <div className="space-y-1">
                <dt className="text-muted-foreground text-sm">Created by</dt>
                <dd className="text-sm">{issue.data.creator.name}</dd>
              </div>
              <div className="space-y-1">
                <dt className="text-muted-foreground text-sm">Assignees</dt>
                <dd className="text-sm">
                  {issue.data.assignees.length
                    ? issue.data.assignees
                        .map(({ user }) => user.name)
                        .join(", ")
                    : "Unassigned"}
                </dd>
              </div>
              <div className="space-y-1">
                <dt className="text-muted-foreground text-sm">Created</dt>
                <dd className="text-sm">
                  {formatTimestamp(issue.data.createdAt)}
                </dd>
              </div>
              <div className="space-y-1">
                <dt className="text-muted-foreground text-sm">Last updated</dt>
                <dd className="text-sm">
                  {formatTimestamp(issue.data.updatedAt)}
                </dd>
              </div>
              <div className="space-y-1">
                <dt className="text-muted-foreground text-sm">Last moved</dt>
                <dd className="text-sm">
                  {formatTimestamp(issue.data.lastMovedAt)}
                </dd>
              </div>
            </dl>
          </article>

          <CommentThread projectId={projectId} storyId={issueId} />

          <Dialog
            open={editing}
            onOpenChange={(open) => {
              if (!open) setEditing(false);
            }}
          >
            {editing && (
              <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-2xl">
                <DialogHeader>
                  <DialogTitle>Edit issue</DialogTitle>
                  <DialogDescription>
                    Update the issue details and project assignments.
                  </DialogDescription>
                </DialogHeader>
                {members.isError || sprints.isError ? (
                  <div className="space-y-3" role="alert">
                    <Typography variant="caption">
                      Could not load the project members or sprint schedule.
                    </Typography>
                    <Button
                      variant="outline"
                      onClick={() => {
                        void members.refetch();
                        void sprints.refetch();
                      }}
                    >
                      Try again
                    </Button>
                  </div>
                ) : members.isPending || sprints.isPending ? (
                  <div role="status" aria-label="Loading issue form options">
                    <Spinner className="mx-auto" />
                  </div>
                ) : (
                  <IssueEditor
                    key={issue.data.id}
                    projectId={projectId}
                    issueId={issue.data.id}
                    initialValues={{
                      name: issue.data.name,
                      description: issue.data.description,
                      column: issue.data.column,
                      storyPoints: issue.data.storyPoints,
                      sprintNumber: issue.data.sprintNumber,
                      assigneeIds: issue.data.assignees.map(
                        (assignee) => assignee.userId,
                      ),
                    }}
                    statusOptions={DEFAULT_STATUSES}
                    members={members.data ?? []}
                    sprints={sprints.data ?? []}
                    onSaved={() => setEditing(false)}
                    onCancel={() => setEditing(false)}
                  />
                )}
              </DialogContent>
            )}
          </Dialog>

          <Dialog
            open={confirmingDelete}
            onOpenChange={(open) => {
              if (!open && !deleteIssue.isPending) setConfirmingDelete(false);
            }}
          >
            <DialogContent showCloseButton={false}>
              <DialogHeader>
                <DialogTitle>Delete this issue?</DialogTitle>
                <DialogDescription>
                  “{issue.data.name}” and its comments will be permanently
                  deleted. This cannot be undone.
                </DialogDescription>
              </DialogHeader>
              {deleteError && (
                <p role="alert" className="text-destructive text-sm">
                  {deleteError}
                </p>
              )}
              <DialogFooter>
                <Button
                  variant="outline"
                  disabled={deleteIssue.isPending}
                  onClick={() => setConfirmingDelete(false)}
                >
                  Cancel
                </Button>
                <Button
                  variant="destructive"
                  disabled={deleteIssue.isPending}
                  onClick={() => void confirmDelete()}
                >
                  {deleteIssue.isPending && (
                    <Spinner aria-hidden role="presentation" />
                  )}
                  {deleteIssue.isPending ? "Deleting…" : "Delete issue"}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </>
      )}
    </div>
  );
}
