"use client";

import { useState } from "react";
import Link from "next/link";
import {
  CircleCheckIcon,
  CircleSlashIcon,
  GripVerticalIcon,
  MessageSquareIcon,
  UserPlusIcon,
} from "lucide-react";

import {
  AssigneePicker,
  type PickerMember,
} from "@/app/_components/assignee-picker";
import { setIssueDragData } from "@/app/_components/issue-drop-zone";
import { RolloverFlag } from "@/app/_components/rollover-flag";
import { StatusLabel } from "@/app/_components/status-icon";
import { AvatarStack } from "@/app/_components/user-avatar";
import { Badge } from "@/components/ui/badge";
import { formatSprintLabel } from "@/lib/sprint";
import { cn } from "@/lib/utils";
import { type RouterOutputs } from "@/trpc/react";

type StoryListItem = RouterOutputs["story"]["list"][number];

type IssueCardIssue = Pick<
  StoryListItem,
  | "id"
  | "projectId"
  | "name"
  | "description"
  | "column"
  | "storyPoints"
  | "sprintNumber"
  | "assignees"
  | "commentCount"
  | "rolloverCount"
  | "closeReason"
>;

type IssueCardProps = {
  issue: IssueCardIssue;
  /** Project members. When given, clicking the assignees opens a picker. */
  members?: PickerMember[];
  /** Shows the drag handle and lets the card be dropped on an IssueDropZone. */
  draggable?: boolean;
  /** Which group the card sits in, passed to the drop zone it lands on. */
  dragSource?: string;
  /** Dims the card while a move for it is saving. */
  pending?: boolean;
  /** Hide the status when the column already shows it. */
  showStatus?: boolean;
  showSprint?: boolean;
  className?: string;
};

/** How a Done issue was closed. */
function CloseReason({ reason }: { reason: IssueCardIssue["closeReason"] }) {
  if (reason === "not_planned") {
    return (
      <span className="flex items-center gap-1">
        <CircleSlashIcon aria-hidden className="size-3.5" />
        Not planned
      </span>
    );
  }
  if (reason === "completed") {
    return (
      <span className="flex items-center gap-1">
        <CircleCheckIcon aria-hidden className="size-3.5 text-violet-500" />
        Completed
      </span>
    );
  }
  return null;
}

/**
 * The issue card used on boards and the sprint planner. The card opens the
 * issue page; the assignees open a picker instead.
 */
export function IssueCard({
  issue,
  members,
  draggable = false,
  dragSource,
  pending = false,
  showStatus = true,
  showSprint = true,
  className,
}: IssueCardProps) {
  const [dragging, setDragging] = useState(false);
  const assignees = issue.assignees.map(({ user }) => user);
  const sprintLabel =
    showSprint && issue.sprintNumber
      ? formatSprintLabel(issue.sprintNumber)
      : null;
  const description = issue.description?.replace(/\s+/g, " ").trim();
  const commentLabel = `${issue.commentCount} ${
    issue.commentCount === 1 ? "comment" : "comments"
  }`;

  const assigneeSummary =
    assignees.length > 0 ? (
      <>
        <AvatarStack users={assignees} />
        <span className="sr-only">
          Assigned to {assignees.map((user) => user.name).join(", ")}
        </span>
      </>
    ) : (
      <span className="text-muted-foreground border-muted-foreground/40 flex size-6 items-center justify-center rounded-full border border-dashed">
        <UserPlusIcon aria-hidden className="size-3.5" />
        <span className="sr-only">Unassigned</span>
      </span>
    );

  return (
    <div
      data-slot="issue-card"
      draggable={draggable}
      aria-busy={pending || undefined}
      onDragStart={
        draggable
          ? (event) => {
              setIssueDragData(event.dataTransfer, issue.id, dragSource);
              // Dim after the browser captures the drag image.
              requestAnimationFrame(() => setDragging(true));
            }
          : undefined
      }
      onDragEnd={draggable ? () => setDragging(false) : undefined}
      className={cn(
        "group/card bg-card text-card-foreground hover:border-foreground/20 relative isolate w-full rounded-lg border p-3 shadow-xs transition-colors",
        draggable && "cursor-grab active:cursor-grabbing",
        (dragging || pending) && "opacity-50",
        className,
      )}
    >
      <Link
        href={`/project/${encodeURIComponent(issue.projectId)}/issues/${issue.id}`}
        aria-label={`Open issue: ${issue.name}`}
        draggable={false}
        className="focus-visible:outline-ring absolute inset-0 z-0 rounded-[inherit] focus-visible:outline-2"
      />
      {draggable && (
        <GripVerticalIcon
          aria-hidden
          className="text-muted-foreground pointer-events-none absolute top-1/2 left-0 z-10 size-3 -translate-y-1/2 opacity-0 transition-opacity group-hover/card:opacity-100"
        />
      )}
      <div className="pointer-events-none relative z-10 flex flex-col gap-1.5">
        {(showStatus || Boolean(sprintLabel) || issue.closeReason) && (
          <div className="text-muted-foreground flex min-h-5 items-center gap-2 text-xs">
            {showStatus && <StatusLabel status={issue.column} />}
            <CloseReason reason={issue.closeReason} />
            {sprintLabel && <span className="truncate">{sprintLabel}</span>}
          </div>
        )}
        <h3 className="line-clamp-2 text-sm font-medium break-words">
          {issue.name}
        </h3>
        {description && (
          <p className="text-muted-foreground line-clamp-2 text-xs leading-5 break-words">
            {description}
          </p>
        )}
        <div className="mt-1 flex min-h-6 items-center justify-between gap-2">
          {members ? (
            <AssigneePicker issue={issue} members={members}>
              {assigneeSummary}
            </AssigneePicker>
          ) : (
            <span className="flex">{assigneeSummary}</span>
          )}
          <div className="text-muted-foreground flex items-center gap-2 text-xs">
            <RolloverFlag count={issue.rolloverCount} />
            {issue.storyPoints !== null && (
              <Badge variant="secondary" className="tabular-nums">
                {issue.storyPoints} pts
              </Badge>
            )}
            <span className="flex items-center gap-1 tabular-nums">
              <MessageSquareIcon aria-hidden className="size-3.5" />
              <span aria-hidden>{issue.commentCount}</span>
              <span className="sr-only">{commentLabel}</span>
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
