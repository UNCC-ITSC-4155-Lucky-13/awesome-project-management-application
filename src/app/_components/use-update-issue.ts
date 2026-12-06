"use client";

import { toast } from "@/components/ui/toast";
import { isPastSprintNumber } from "@/lib/sprint";
import { api, type RouterOutputs } from "@/trpc/react";

type Story = RouterOutputs["story"]["list"][number];
type Sprint = RouterOutputs["sprint"]["listSprints"][number];

export type UpdatableIssue = Pick<Story, "id" | "column" | "sprintNumber"> & {
  assignees: { userId: string }[];
};

/** Fields a board, planner or card can change without opening the editor. */
export type IssueChanges = {
  column?: string;
  sprintNumber?: string | null;
  assigneeIds?: string[];
};

const sameMembers = (a: string[], b: string[]) =>
  a.length === b.length && a.every((id) => b.includes(id));

/**
 * Shared issue mutation for drag and drop and quick edits. It sends only the
 * fields that change, blocks moves into ended sprints before calling the
 * server, refreshes issue and sprint queries, and toasts server errors.
 *
 * Pass the project's sprints (from `sprint.listSprints`) so drops onto an ended
 * sprint are caught locally.
 */
export function useUpdateIssue({
  projectId,
  sprints = [],
}: {
  projectId: string;
  sprints?: Sprint[];
}) {
  const utils = api.useUtils();
  const mutation = api.story.update.useMutation({
    onError: (error) => {
      toast.add({
        type: "error",
        title: "Could not update issue",
        description: error.message,
      });
    },
    onSettled: (_data, _error, { id }) =>
      Promise.all([
        utils.story.list.invalidate({ projectId }),
        utils.story.getById.invalidate({ id }),
        utils.sprint.listSprints.invalidate({ projectId }),
        utils.sprint.getCurrentSprint.invalidate({ projectId }),
      ]),
  });

  /** Returns false when nothing was sent (no change, or a blocked move). */
  const updateIssue = (issue: UpdatableIssue, changes: IssueChanges) => {
    const update: IssueChanges = {};
    if (changes.column !== undefined && changes.column !== issue.column) {
      update.column = changes.column;
    }
    if (
      changes.sprintNumber !== undefined &&
      changes.sprintNumber !== issue.sprintNumber
    ) {
      if (
        changes.sprintNumber &&
        isPastSprintNumber(changes.sprintNumber, sprints)
      ) {
        toast.add({
          type: "error",
          title: "Cannot move issue",
          description: "You can't move issues to a past sprint.",
        });
        return false;
      }
      update.sprintNumber = changes.sprintNumber;
    }
    if (
      changes.assigneeIds &&
      !sameMembers(
        changes.assigneeIds,
        issue.assignees.map((assignee) => assignee.userId),
      )
    ) {
      update.assigneeIds = changes.assigneeIds;
    }
    if (Object.keys(update).length === 0) return false;

    mutation.mutate({ id: issue.id, ...update });
    return true;
  };

  return {
    updateIssue,
    /** The issue whose update is in flight, for dimming its card. */
    pendingIssueId: mutation.isPending ? mutation.variables?.id : undefined,
  };
}
