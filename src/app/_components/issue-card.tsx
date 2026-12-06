"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { GripVerticalIcon, MessageSquare } from "lucide-react";

import { setIssueDragData } from "@/app/_components/issue-drop-zone";
import { Typography } from "@/app/_components/typography";
import { useUpdateIssue } from "@/app/_components/use-update-issue";
import {
  Avatar,
  AvatarFallback,
  AvatarGroup,
  AvatarGroupCount,
  AvatarImage,
} from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import {
  Popover,
  PopoverContent,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover";
import { formatSprintLabel } from "@/lib/sprint";
import { type RouterOutputs } from "@/trpc/react";
import { cn } from "@/lib/utils";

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
>;

type IssueCardMember = {
  userId: string;
  name: string;
};

type IssueCardProps = {
  issue: IssueCardIssue;
  /**
   * Project members. When given, clicking the assignees opens a picker that
   * saves each toggle.
   */
  members?: IssueCardMember[];
  /** Shows the drag handle and lets the card be dropped on an IssueDropZone. */
  draggable?: boolean;
  /** Dims the card while a move for it is saving. */
  pending?: boolean;
  showStoryPoints?: boolean;
  showSprint?: boolean;
  className?: string;
};

const MAX_VISIBLE_ASSIGNEES = 3;

const COLUMN_LABELS: Record<
  string,
  {
    label: string;
    variant: "default" | "secondary" | "outline" | "destructive";
  }
> = {
  backlog: { label: "Backlog", variant: "secondary" },
  todo: { label: "To Do", variant: "outline" },
  in_progress: { label: "In Progress", variant: "default" },
  done: { label: "Done", variant: "default" },
};

const formatStatus = (column: string) => {
  const label = column.replace(/[-_]+/g, " ").trim();
  return label.charAt(0).toUpperCase() + label.slice(1);
};

const getInitials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join("") || "?";

function AssigneePicker({
  issue,
  members,
  children,
}: {
  issue: IssueCardIssue;
  members: IssueCardMember[];
  children: ReactNode;
}) {
  const { updateIssue, pendingIssueId } = useUpdateIssue({
    projectId: issue.projectId,
  });
  const selected = issue.assignees.map((assignee) => assignee.userId);

  return (
    <Popover>
      <PopoverTrigger
        render={
          <Button
            variant="ghost"
            size="sm"
            className="pointer-events-auto -ml-2.5"
          />
        }
      >
        {children}
        <span className="sr-only">. Change assignees</span>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-60">
        <PopoverHeader>
          <PopoverTitle>Assignees</PopoverTitle>
        </PopoverHeader>
        <FieldGroup className="gap-3">
          {members.map((member) => {
            const id = `assignee-${issue.id}-${member.userId}`;
            const checked = selected.includes(member.userId);
            return (
              <Field key={member.userId} orientation="horizontal">
                <Checkbox
                  id={id}
                  checked={checked}
                  disabled={pendingIssueId === issue.id}
                  onCheckedChange={() =>
                    updateIssue(issue, {
                      assigneeIds: checked
                        ? selected.filter((userId) => userId !== member.userId)
                        : [...selected, member.userId],
                    })
                  }
                />
                <FieldLabel htmlFor={id}>{member.name}</FieldLabel>
              </Field>
            );
          })}
        </FieldGroup>
      </PopoverContent>
    </Popover>
  );
}

/**
 * The issue card used on boards and the sprint planner. The card opens the
 * issue page; the assignee section opens an assignee picker instead.
 */
export function IssueCard({
  issue,
  members,
  draggable = false,
  pending = false,
  showStoryPoints = true,
  showSprint = true,
  className,
}: IssueCardProps) {
  const [dragging, setDragging] = useState(false);
  const assignees = issue.assignees.map(({ user }) => user);
  const visibleAssignees = assignees.slice(0, MAX_VISIBLE_ASSIGNEES);
  const hiddenAssigneeCount = assignees.length - visibleAssignees.length;
  const commentLabel = `${issue.commentCount} ${
    issue.commentCount === 1 ? "comment" : "comments"
  }`;
  const sprintLabel =
    showSprint && issue.sprintNumber
      ? formatSprintLabel(issue.sprintNumber)
      : null;
  const description = issue.description?.replace(/\s+/g, " ").trim();
  const columnInfo = COLUMN_LABELS[issue.column] ?? {
    label: formatStatus(issue.column),
    variant: "outline" as const,
  };

  const assigneeSummary =
    visibleAssignees.length > 0 ? (
      <AvatarGroup className="space-x-0 *:data-[slot=avatar]:ring-0">
        <span className="sr-only">
          Assigned to{" "}
          {assignees.map((user) => user.name || "Unknown user").join(", ")}
        </span>
        {visibleAssignees.map((user) => (
          <Avatar key={user.id} size="sm" aria-hidden>
            {user.image && <AvatarImage src={user.image} alt="" />}
            <AvatarFallback>{getInitials(user.name)}</AvatarFallback>
          </Avatar>
        ))}
        {hiddenAssigneeCount > 0 && (
          <AvatarGroupCount aria-hidden className="ring-0">
            +{hiddenAssigneeCount}
          </AvatarGroupCount>
        )}
      </AvatarGroup>
    ) : (
      <Typography variant="caption" as="span">
        Unassigned
      </Typography>
    );

  return (
    <Card
      size="sm"
      draggable={draggable}
      aria-busy={pending || undefined}
      onDragStart={
        draggable
          ? (event) => {
              setIssueDragData(event.dataTransfer, issue.id);
              // Dim after the browser captures the drag image.
              requestAnimationFrame(() => setDragging(true));
            }
          : undefined
      }
      onDragEnd={draggable ? () => setDragging(false) : undefined}
      className={cn(
        "hover:bg-muted/50 relative transition-colors",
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
      <CardContent className="pointer-events-none relative z-10 flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {draggable && (
            <GripVerticalIcon
              aria-hidden
              className="text-muted-foreground -ml-1 size-4 shrink-0"
            />
          )}
          <Badge variant={columnInfo.variant}>
            <span className="sr-only">Status: </span>
            {columnInfo.label}
          </Badge>
          {sprintLabel && <Badge variant="secondary">{sprintLabel}</Badge>}
        </div>
        <Typography variant="h6" as="h3" className="line-clamp-2 break-words">
          {issue.name}
        </Typography>
        {description && (
          <Typography variant="caption" className="line-clamp-2 break-words">
            {description}
          </Typography>
        )}
        <div className="flex min-h-7 items-center justify-between gap-2">
          {members ? (
            <AssigneePicker issue={issue} members={members}>
              {assigneeSummary}
            </AssigneePicker>
          ) : (
            assigneeSummary
          )}
          <div className="flex items-center gap-2">
            {showStoryPoints && issue.storyPoints !== null && (
              <Badge variant="secondary">{issue.storyPoints} pts</Badge>
            )}
            <Typography
              variant="caption"
              as="span"
              className="flex items-center gap-1"
            >
              <MessageSquare aria-hidden className="size-3.5" />
              <span aria-hidden>{issue.commentCount}</span>
              <span className="sr-only">{commentLabel}</span>
            </Typography>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
