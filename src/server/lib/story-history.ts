import { asc, inArray } from "drizzle-orm";

import { stories, storyAssignees, storyHistory } from "@/server/db/schema";
import type { Transaction } from "./project-sprints";

type StoryHistoryKind = (typeof storyHistory.$inferInsert)["kind"];

/**
 * Saves each issue's current metric fields as a new history snapshot. Call it
 * in the same transaction as the change so history and issues never disagree.
 */
export async function recordStoryHistory(
  tx: Transaction,
  storyIds: string[],
  kind: StoryHistoryKind,
  actorId: string | null,
  recordedAt = new Date(),
) {
  if (storyIds.length === 0) return;
  const rows = await tx
    .select({
      id: stories.id,
      projectId: stories.projectId,
      column: stories.column,
      sprintNumber: stories.sprintNumber,
      storyPoints: stories.storyPoints,
      closeReason: stories.closeReason,
    })
    .from(stories)
    .where(inArray(stories.id, storyIds));
  const assignees = await tx
    .select()
    .from(storyAssignees)
    .where(inArray(storyAssignees.storyId, storyIds))
    .orderBy(asc(storyAssignees.userId));
  await tx.insert(storyHistory).values(
    rows.map((story) => ({
      storyId: story.id,
      projectId: story.projectId,
      kind,
      actorId,
      recordedAt,
      column: story.column,
      sprintNumber: story.sprintNumber,
      storyPoints: story.storyPoints,
      closeReason: story.closeReason,
      assigneeIds: assignees
        .filter((assignee) => assignee.storyId === story.id)
        .map((assignee) => assignee.userId),
    })),
  );
}
