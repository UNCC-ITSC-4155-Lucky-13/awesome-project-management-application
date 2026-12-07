import { TRPCError } from "@trpc/server";
import {
  and,
  asc,
  desc,
  eq,
  gte,
  inArray,
  isNotNull,
  isNull,
  notInArray,
  or,
  sql,
} from "drizzle-orm";
import { millisecondsInDay } from "date-fns/constants";
import { z } from "zod";

import { createTRPCRouter, protectedProcedure } from "@/server/api/trpc";
import { projectMiddleware } from "@/server/api/project-middleware";
import {
  rejectPastSprint,
  rolloverAssignment,
  validateSprint,
} from "@/server/lib/project-sprints";
import { recordStoryHistory } from "@/server/lib/story-history";
import {
  calculateSprints,
  scheduleHorizon,
  withSprint,
} from "@/server/lib/sprints";
import { RECENTLY_CLOSED_DAYS } from "@/lib/closed-issues";
import { ISSUE_STATUS_KEYS } from "@/lib/status";
import {
  comments,
  projectMembers,
  stories,
  storyAssignees,
  storyRollovers,
} from "@/server/db/schema";
import type { db } from "@/server/db";

type Database = typeof db;
type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];

function validateColumn(column: string | undefined, currentColumn?: string) {
  if (
    column !== undefined &&
    column !== currentColumn &&
    !ISSUE_STATUS_KEYS.includes(column)
  ) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "Status is not available in this project",
    });
  }
}

async function validateAssignees(
  database: Transaction,
  projectId: string,
  assigneeIds: string[] | undefined,
) {
  if (!assigneeIds?.length) return;
  if (new Set(assigneeIds).size !== assigneeIds.length) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "Assignees must not be duplicated",
    });
  }

  const members = await database.query.projectMembers.findMany({
    where: and(
      eq(projectMembers.projectId, projectId),
      inArray(projectMembers.userId, assigneeIds),
    ),
    columns: { userId: true },
  });

  if (members.length !== new Set(assigneeIds).size) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "All assignees must be members of this project",
    });
  }
}

export const storyRouter = createTRPCRouter({
  create: protectedProcedure
    .input(
      z.object({
        projectId: z.string().uuid(),
        name: z.string().min(1),
        description: z.string().optional(),
        storyPoints: z.number().int().min(0).optional(),
        column: z.string().optional().default("backlog"),
        sprintNumber: z
          .string()
          .regex(/^\d{4}-\d+$/, "Sprint must be format YYYY-N")
          .optional()
          .nullable(),
        assigneeIds: z.array(z.string()).optional(),
      }),
    )
    .use(projectMiddleware)
    .mutation(async ({ ctx, input }) => {
      validateColumn(input.column);
      await validateAssignees(ctx.db, input.projectId, input.assigneeIds);
      const assignmentSprints = input.sprintNumber
        ? calculateSprints(
            ctx.changes,
            scheduleHorizon(
              ctx.changes,
              ctx.now,
              Number(input.sprintNumber.slice(0, 4)),
            ),
            ctx.now,
          )
        : ctx.sprints;
      validateSprint(input.sprintNumber, ctx.project, assignmentSprints);
      rejectPastSprint(input.sprintNumber, assignmentSprints, ctx.now);
      return await ctx.db.transaction(async (tx) => {
        const [newStory] = await tx
          .insert(stories)
          .values({
            projectId: input.projectId,
            creatorId: ctx.session.user.id,
            name: input.name,
            description: input.description,
            storyPoints: input.storyPoints,
            column: input.column,
            sprintNumber: input.sprintNumber,
            lastMovedAt: new Date(),
            // Done means closed.
            ...(input.column === "done"
              ? { closedAt: new Date(), closeReason: "completed" as const }
              : {}),
          })
          .returning();

        if (input.assigneeIds && input.assigneeIds.length > 0) {
          await tx.insert(storyAssignees).values(
            input.assigneeIds.map((userId) => ({
              storyId: newStory!.id,
              userId,
            })),
          );
        }
        await recordStoryHistory(
          tx,
          [newStory!.id],
          "created",
          ctx.session.user.id,
        );

        return withSprint(newStory!, assignmentSprints);
      });
    }),

  getById: protectedProcedure
    .input(
      z.object({
        id: z.string().uuid(),
        projectId: z.string().uuid().optional(),
      }),
    )
    .use(projectMiddleware)
    .query(async ({ ctx, input }) => {
      const story = await ctx.db.query.stories.findFirst({
        where: eq(stories.id, input.id),
        with: {
          creator: { columns: { id: true, name: true, image: true } },
          assignees: {
            with: {
              user: { columns: { id: true, name: true, image: true } },
            },
          },
          rollovers: {
            columns: { fromSprint: true, toSprint: true, rolledAt: true },
            orderBy: (rollover, { asc }) => [asc(rollover.rolledAt)],
          },
        },
      });

      if (!story) throw new TRPCError({ code: "NOT_FOUND" });
      const sprints = story.sprintNumber
        ? calculateSprints(
            ctx.changes,
            scheduleHorizon(
              ctx.changes,
              ctx.now,
              Number(story.sprintNumber.slice(0, 4)),
            ),
            ctx.now,
          )
        : ctx.sprints;
      return withSprint(story, sprints);
    }),

  update: protectedProcedure
    .input(
      z.object({
        id: z.string().uuid(),
        name: z.string().min(1).optional(),
        description: z.string().optional().nullable(),
        column: z.string().optional(),
        sprintNumber: z
          .string()
          .regex(/^\d{4}-\d+$/, "Sprint must be format YYYY-N")
          .optional()
          .nullable(),
        storyPoints: z.number().int().min(0).optional().nullable(),
        assigneeIds: z.array(z.string()).optional(),
      }),
    )
    .use(projectMiddleware)
    .mutation(async ({ ctx, input }) => {
      const { id, assigneeIds, ...updateData } = input;

      if (Object.keys(updateData).length === 0) {
        if (!assigneeIds) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "At least one field must be provided to update",
          });
        }
      }

      const story = await ctx.db.query.stories.findFirst({
        where: eq(stories.id, id),
      });

      if (!story) throw new TRPCError({ code: "NOT_FOUND" });
      validateColumn(input.column, story.column);
      await validateAssignees(ctx.db, story.projectId, assigneeIds);

      const sprintNumber =
        input.sprintNumber === undefined
          ? story.sprintNumber
          : input.sprintNumber;
      const assignmentSprints = sprintNumber
        ? calculateSprints(
            ctx.changes,
            scheduleHorizon(
              ctx.changes,
              ctx.now,
              Number(sprintNumber.slice(0, 4)),
            ),
            ctx.now,
          )
        : ctx.sprints;
      validateSprint(input.sprintNumber, ctx.project, assignmentSprints);
      // Saving an issue that already sits in an ended sprint stays allowed.
      if (sprintNumber !== story.sprintNumber) {
        rejectPastSprint(sprintNumber, assignmentSprints, ctx.now);
      }
      return await ctx.db.transaction(async (tx) => {
        const column = input.column ?? story.column;
        // Done issues stay where they were, like prepareProject leaves them.
        const nextSprint = rolloverAssignment(
          sprintNumber,
          column,
          assignmentSprints,
          ctx.currentSprint,
          ctx.now,
        );
        const finalUpdate: Partial<typeof stories.$inferInsert> = {
          ...updateData,
          sprintNumber: nextSprint,
        };
        // Done means closed, so moving into or out of Done closes or reopens.
        const closing = column === "done" && !story.closedAt;
        const reopening = column !== "done" && Boolean(story.closedAt);
        if (closing) {
          finalUpdate.closedAt = new Date();
          finalUpdate.closeReason = "completed";
        } else if (reopening) {
          finalUpdate.closedAt = null;
          finalUpdate.closeReason = null;
        }
        // Reopening work that sits in an ended sprint moves it forward.
        if (sprintNumber && nextSprint && nextSprint !== sprintNumber) {
          await tx.insert(storyRollovers).values({
            storyId: id,
            projectId: story.projectId,
            fromSprint: sprintNumber,
            toSprint: nextSprint,
          });
        }

        if (updateData.column && updateData.column !== story.column) {
          finalUpdate.lastMovedAt = new Date();
        }

        const [updatedStory] = await tx
          .update(stories)
          .set(finalUpdate)
          .where(eq(stories.id, id))
          .returning();

        if (assigneeIds) {
          await tx.delete(storyAssignees).where(eq(storyAssignees.storyId, id));
          if (assigneeIds.length > 0) {
            await tx
              .insert(storyAssignees)
              .values(assigneeIds.map((userId) => ({ storyId: id, userId })));
          }
        }
        if (
          assigneeIds ||
          updatedStory!.column !== story.column ||
          updatedStory!.sprintNumber !== story.sprintNumber ||
          updatedStory!.storyPoints !== story.storyPoints
        ) {
          await recordStoryHistory(
            tx,
            [id],
            closing ? "closed" : reopening ? "reopened" : "updated",
            ctx.session.user.id,
          );
        }

        return withSprint(updatedStory!, assignmentSprints);
      });
    }),

  /** Closes an issue, which moves it to Done. */
  close: protectedProcedure
    .input(
      z.object({
        id: z.string().uuid(),
        reason: z.enum(["completed", "not_planned"]),
      }),
    )
    .use(projectMiddleware)
    .mutation(async ({ ctx, input }) => {
      const story = await ctx.db.query.stories.findFirst({
        where: eq(stories.id, input.id),
      });
      // Someone may have deleted it while this request waited for the lock.
      if (!story) throw new TRPCError({ code: "NOT_FOUND" });
      const now = new Date();
      const [closed] = await ctx.db
        .update(stories)
        .set({
          column: "done",
          closedAt: now,
          closeReason: input.reason,
          ...(story.column === "done" ? {} : { lastMovedAt: now }),
        })
        .where(eq(stories.id, input.id))
        .returning();
      await recordStoryHistory(
        ctx.db,
        [input.id],
        "closed",
        ctx.session.user.id,
      );
      return closed!;
    }),

  /**
   * Reopens an issue, which moves it out of Done to Todo. An issue in a sprint
   * that has ended moves to the current sprint, like any unfinished work.
   */
  reopen: protectedProcedure
    .input(z.object({ id: z.string().uuid() }))
    .use(projectMiddleware)
    .mutation(async ({ ctx, input }) => {
      const story = await ctx.db.query.stories.findFirst({
        where: eq(stories.id, input.id),
      });
      // Someone may have deleted it while this request waited for the lock.
      if (!story) throw new TRPCError({ code: "NOT_FOUND" });
      const sprintNumber = rolloverAssignment(
        story.sprintNumber,
        "todo",
        ctx.sprints,
        ctx.currentSprint,
        ctx.now,
      );
      if (story.sprintNumber && sprintNumber !== story.sprintNumber) {
        await ctx.db.insert(storyRollovers).values({
          storyId: story.id,
          projectId: story.projectId,
          fromSprint: story.sprintNumber,
          toSprint: sprintNumber!,
        });
      }
      const [reopened] = await ctx.db
        .update(stories)
        .set({
          column: "todo",
          sprintNumber,
          closedAt: null,
          closeReason: null,
          lastMovedAt: new Date(),
        })
        .where(eq(stories.id, input.id))
        .returning();
      await recordStoryHistory(
        ctx.db,
        [input.id],
        "reopened",
        ctx.session.user.id,
      );
      return reopened!;
    }),

  list: protectedProcedure
    .input(
      z.object({
        projectId: z.string().uuid(),
        sprintNumber: z.string().optional(),
        /** current: this sprint; upcoming: this and later sprints; none: no sprint. */
        sprintScope: z.enum(["current", "upcoming", "none"]).optional(),
        /** A user ID, "me" for the caller, or null for unassigned issues. */
        assigneeId: z.string().nullable().optional(),
        column: z.string().optional(),
        /** Closed issues to include: all of them, or (the default) recent ones. */
        closed: z.enum(["recent", "all"]).optional(),
        sort: z.enum(["createdAt", "lastMovedAt", "storyPoints"]).optional(),
        sortDirection: z.enum(["asc", "desc"]).optional(),
      }),
    )
    .use(projectMiddleware)
    .query(async ({ ctx, input }) => {
      let whereClause = eq(stories.projectId, input.projectId);
      if (input.closed !== "all") {
        const since = new Date(
          ctx.now.getTime() - RECENTLY_CLOSED_DAYS * millisecondsInDay,
        );
        whereClause = and(
          whereClause,
          or(isNull(stories.closedAt), gte(stories.closedAt, since)),
        )!;
      }
      if (input.sprintScope === "none") {
        whereClause = and(whereClause, isNull(stories.sprintNumber))!;
      } else if (input.sprintScope === "current") {
        const current = ctx.currentSprint?.sprintNumber;
        if (!current) return [];
        whereClause = and(whereClause, eq(stories.sprintNumber, current))!;
      } else if (input.sprintScope === "upcoming") {
        // Leave out ended sprints rather than list future ones, since the
        // calculated schedule only reaches a few months ahead.
        const ended = ctx.sprints
          .filter((sprint) => sprint.endDate <= ctx.now)
          .map((sprint) => sprint.sprintNumber);
        whereClause = and(whereClause, isNotNull(stories.sprintNumber))!;
        if (ended.length > 0) {
          whereClause = and(
            whereClause,
            notInArray(stories.sprintNumber, ended),
          )!;
        }
      }

      if (input.sprintNumber) {
        whereClause = and(
          whereClause,
          eq(stories.sprintNumber, input.sprintNumber),
        )!;
      }
      if (input.column) {
        whereClause = and(whereClause, eq(stories.column, input.column))!;
      }

      // Add assignee filter using a subquery
      if (input.assigneeId === null) {
        const assignedStoryIds = ctx.db
          .select({ id: storyAssignees.storyId })
          .from(storyAssignees);

        whereClause = and(
          whereClause,
          notInArray(stories.id, assignedStoryIds),
        )!;
      } else if (input.assigneeId) {
        const assigneeId =
          input.assigneeId === "me" ? ctx.session.user.id : input.assigneeId;
        const assignedStoryIds = ctx.db
          .select({ id: storyAssignees.storyId })
          .from(storyAssignees)
          .where(eq(storyAssignees.userId, assigneeId));

        whereClause = and(whereClause, inArray(stories.id, assignedStoryIds))!;
      }

      // Determine sorting
      const direction = input.sortDirection === "asc" ? asc : desc;
      const orderBy =
        input.sort === "lastMovedAt"
          ? direction(stories.lastMovedAt)
          : input.sort === "storyPoints"
            ? direction(stories.storyPoints)
            : direction(stories.createdAt);

      const result = await ctx.db.query.stories.findMany({
        where: whereClause,
        // Include assignee display data and comment counts so list views
        // render cards in one query.
        with: {
          assignees: {
            with: { user: { columns: { id: true, name: true, image: true } } },
          },
        },
        extras: {
          // Relational queries rewrite every column in extras to the story
          // table's alias and skip mapWith, so name the comment column
          // explicitly and cast the bigint count in SQL.
          commentCount: sql<number>`(
            select count(*)::int from ${comments}
            where ${comments}.${sql.identifier(comments.storyId.name)} = ${stories.id}
          )`.as("comment_count"),
          rolloverCount: sql<number>`(
            select count(*)::int from ${storyRollovers}
            where ${storyRollovers}.${sql.identifier(storyRollovers.storyId.name)} = ${stories.id}
          )`.as("rollover_count"),
        },
        orderBy,
      });
      const year = Math.max(
        ctx.now.getUTCFullYear(),
        ...result.map((story) => Number(story.sprintNumber?.slice(0, 4) ?? 0)),
      );
      const sprints = calculateSprints(
        ctx.changes,
        scheduleHorizon(ctx.changes, ctx.now, year),
        ctx.now,
      );
      return result.map((story) => withSprint(story, sprints));
    }),
});
