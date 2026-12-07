import { TRPCError } from "@trpc/server";
import { millisecondsInDay, millisecondsInWeek } from "date-fns/constants";
import { and, asc, eq, inArray, isNull, ne } from "drizzle-orm";
import { z } from "zod";

import { projectMiddleware } from "@/server/api/project-middleware";
import { createTRPCRouter, protectedProcedure } from "@/server/api/trpc";
import {
  stories,
  storyHistory,
  storyRollovers,
  user,
} from "@/server/db/schema";
import {
  bucketByDays,
  buildTimelines,
  burndown,
  completedByAssignee,
  completions,
  distribution,
  rolledInto,
  summarizeSprint,
} from "@/server/lib/metrics";
import type { prepareProject, Transaction } from "@/server/lib/project-sprints";
import type { Sprint } from "@/server/lib/sprints";
import { ISSUE_STATUS_KEYS } from "@/lib/status";

type ProjectState = Awaited<ReturnType<typeof prepareProject>>;

/** Metrics are for project admins and owners. */
function requireManager(role: string) {
  if (role !== "owner" && role !== "admin") {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Only project admins and owners can view metrics.",
    });
  }
}

const rangeInput = z
  .discriminatedUnion("kind", [
    /** The most recent started sprints, including the current one. */
    z.object({
      kind: z.literal("sprints"),
      count: z.number().int().min(1).max(26),
    }),
    z.object({ kind: z.literal("dates"), from: z.date(), to: z.date() }),
  ])
  .refine((range) => range.kind === "sprints" || range.from < range.to, {
    message: "The range must end after it starts",
  });

/** Sprint data is available once tracking had started by the sprint's start. */
const isAvailable = (state: ProjectState, sprint: Sprint) =>
  !state.project.historyStartedAt ||
  sprint.startDate >= state.project.historyStartedAt;

const startedSprints = (state: ProjectState) =>
  state.project.sprintStartDate
    ? state.sprints.filter((sprint) => sprint.startDate <= state.now)
    : [];

function resolveRange(state: ProjectState, range: z.infer<typeof rangeInput>) {
  if (range.kind === "dates") return { from: range.from, to: range.to };
  const recent = startedSprints(state).slice(-range.count);
  const from =
    recent[0]?.startDate ??
    new Date(
      state.now.getTime() -
        range.count * state.project.sprintDuration * millisecondsInWeek,
    );
  return { from, to: state.now };
}

async function loadHistory(tx: Transaction, state: ProjectState) {
  const snapshots = await tx
    .select()
    .from(storyHistory)
    .where(eq(storyHistory.projectId, state.project.id))
    .orderBy(asc(storyHistory.recordedAt), asc(storyHistory.id));
  return buildTimelines(snapshots, state.sprints);
}

async function loadIssues(tx: Transaction, projectId: string) {
  const rows = await tx
    .select({
      id: stories.id,
      name: stories.name,
      createdAt: stories.createdAt,
    })
    .from(stories)
    .where(eq(stories.projectId, projectId));
  return new Map(rows.map((row) => [row.id, row]));
}

async function loadRollovers(tx: Transaction, projectId: string) {
  return tx
    .select()
    .from(storyRollovers)
    .where(eq(storyRollovers.projectId, projectId))
    .orderBy(asc(storyRollovers.rolledAt));
}

const projectInput = z.object({ projectId: z.string().uuid() });

export const metricsRouter = createTRPCRouter({
  /**
   * Sprint-by-sprint velocity, commitment, scope change and rollover, plus
   * cycle and lead times for work completed in the range.
   */
  overview: protectedProcedure
    .input(projectInput.extend({ range: rangeInput }))
    .use(projectMiddleware)
    .query(async ({ ctx, input }) => {
      requireManager(ctx.membership.role);
      const range = resolveRange(ctx, input.range);
      const timelines = await loadHistory(ctx.db, ctx);
      const issues = await loadIssues(ctx.db, ctx.project.id);
      const rollovers = await loadRollovers(ctx.db, ctx.project.id);
      const issueRef = (id: string) => ({ id, name: issues.get(id)!.name });

      const sprints = startedSprints(ctx)
        .filter(
          (sprint) =>
            sprint.startDate < range.to && sprint.endDate > range.from,
        )
        .map((sprint) => {
          const available = isAvailable(ctx, sprint);
          return {
            sprintNumber: sprint.sprintNumber,
            startDate: sprint.startDate,
            endDate: sprint.endDate,
            isCurrent: sprint.sprintNumber === ctx.currentSprint?.sprintNumber,
            available,
            totals: available
              ? summarizeSprint(timelines, sprint, ctx.now)
              : null,
            rolledIn: available
              ? rolledInto(timelines, rollovers, sprint.sprintNumber).map(
                  (rollover) => ({
                    issue: issueRef(rollover.storyId),
                    fromSprint: rollover.fromSprint,
                    points: rollover.points,
                  }),
                )
              : null,
          };
        });

      // Average velocity uses finished sprints only; the current one is partial.
      const finished = sprints.filter(
        (sprint) => !sprint.isCurrent && sprint.totals,
      );
      const velocity = {
        sprintCount: finished.length,
        averagePoints: finished.length
          ? Math.round(
              (finished.reduce(
                (sum, sprint) => sum + sprint.totals!.completed.points,
                0,
              ) /
                finished.length) *
                10,
            ) / 10
          : null,
      };

      // Completions before tracking began are unknown, so flow starts there.
      const flowFrom = new Date(
        Math.max(
          range.from.getTime(),
          ctx.project.historyStartedAt?.getTime() ?? 0,
        ),
      );
      const createdAt = new Map(
        [...issues.values()].map((issue) => [issue.id, issue.createdAt]),
      );
      const completed = completions(timelines, createdAt).filter(
        (completion) =>
          completion.completedAt >= flowFrom &&
          completion.completedAt <= range.to,
      );
      const measured = completed.filter(
        (completion) => completion.cycleStatus === "measured",
      );

      return {
        range,
        sprintsEnabled: ctx.project.sprintStartDate !== null,
        historyStartedAt: ctx.project.historyStartedAt,
        sprints,
        velocity,
        flow:
          flowFrom >= range.to
            ? null
            : {
                /** Later than the range start when tracking began inside it. */
                from: flowFrom,
                throughput: {
                  issues: completed.length,
                  points: completed.reduce((sum, item) => sum + item.points, 0),
                },
                cycleTime: distribution(
                  measured.map((item) => item.cycleDays!),
                ),
                leadTime: distribution(completed.map((item) => item.leadDays)),
                /** Completions whose cycle time could not be measured. */
                cycleUnavailable: completed.filter(
                  (item) => item.cycleStatus === "unavailable",
                ).length,
                cycleSkipped: completed.filter(
                  (item) => item.cycleStatus === "skipped",
                ).length,
                completions: completed.map((completion) => ({
                  ...completion,
                  issue: issueRef(completion.storyId),
                })),
              },
      };
    }),

  /** Burndown, rollover and per-person results for one sprint. */
  sprint: protectedProcedure
    .input(projectInput.extend({ sprintNumber: z.string() }))
    .use(projectMiddleware)
    .query(async ({ ctx, input }) => {
      requireManager(ctx.membership.role);
      const started = startedSprints(ctx);
      const index = started.findIndex(
        (sprint) => sprint.sprintNumber === input.sprintNumber,
      );
      if (index === -1) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "That sprint has not started or does not exist.",
        });
      }
      const sprint = started[index]!;
      const previous = started[index - 1] ?? null;
      const timelines = await loadHistory(ctx.db, ctx);
      const issues = await loadIssues(ctx.db, ctx.project.id);
      const rollovers = await loadRollovers(ctx.db, ctx.project.id);
      const available = isAvailable(ctx, sprint);
      const previousAvailable = previous !== null && isAvailable(ctx, previous);

      // An earlier sprint is only available when this one is too.
      const current = available
        ? completedByAssignee(timelines, sprint, ctx.now)
        : new Map<string | null, { issues: number; points: number }>();
      const before = previousAvailable
        ? completedByAssignee(timelines, previous, ctx.now)
        : null;
      const ids = [...new Set([...current.keys(), ...(before?.keys() ?? [])])];
      const userIds = ids.filter((id) => id !== null);
      const names = userIds.length
        ? await ctx.db
            .select({ id: user.id, name: user.name, image: user.image })
            .from(user)
            .where(inArray(user.id, userIds))
        : [];
      const none = { issues: 0, points: 0 };
      const contributors = ids
        .map((id) => ({
          user: names.find((row) => row.id === id) ?? null,
          current: current.get(id) ?? none,
          previous: before && (before.get(id) ?? none),
        }))
        .sort((a, b) => b.current.points - a.current.points);

      return {
        sprint: {
          sprintNumber: sprint.sprintNumber,
          startDate: sprint.startDate,
          endDate: sprint.endDate,
          isCurrent: sprint.sprintNumber === ctx.currentSprint?.sprintNumber,
          available,
        },
        previousSprint: previous && {
          sprintNumber: previous.sprintNumber,
          available: previousAvailable,
        },
        totals: available ? summarizeSprint(timelines, sprint, ctx.now) : null,
        burndown: available ? burndown(timelines, sprint, ctx.now) : null,
        rolledIn: available
          ? rolledInto(timelines, rollovers, sprint.sprintNumber).map(
              (rollover) => ({
                issue: {
                  id: rollover.storyId,
                  name: issues.get(rollover.storyId)!.name,
                },
                fromSprint: rollover.fromSprint,
                points: rollover.points,
              }),
            )
          : null,
        contributors,
      };
    }),

  /** Age and time in status for open, unfinished issues right now. */
  issueHealth: protectedProcedure
    .input(projectInput)
    .use(projectMiddleware)
    .query(async ({ ctx }) => {
      requireManager(ctx.membership.role);
      const open = await ctx.db.query.stories.findMany({
        where: and(
          eq(stories.projectId, ctx.project.id),
          isNull(stories.closedAt),
          ne(stories.column, "done"),
        ),
        columns: {
          id: true,
          name: true,
          column: true,
          sprintNumber: true,
          storyPoints: true,
          createdAt: true,
          lastMovedAt: true,
        },
        with: {
          assignees: {
            columns: {},
            with: { user: { columns: { id: true, name: true, image: true } } },
          },
        },
      });
      // Work idle for a full sprint (two weeks without sprints) is stale.
      const staleAfterDays = ctx.project.sprintStartDate
        ? ctx.project.sprintDuration * 7
        : 14;
      const days = (from: Date) =>
        Math.floor((ctx.now.getTime() - from.getTime()) / millisecondsInDay);
      const issues = open
        .map((issue) => {
          const daysInStatus = days(issue.lastMovedAt);
          return {
            id: issue.id,
            name: issue.name,
            status: issue.column,
            sprintNumber: issue.sprintNumber,
            points: issue.storyPoints ?? 0,
            assignees: issue.assignees.map((assignee) => assignee.user),
            ageDays: days(issue.createdAt),
            daysInStatus,
            stale: issue.column !== "backlog" && daysInStatus > staleAfterDays,
          };
        })
        .sort((a, b) => b.ageDays - a.ageDays);
      const statuses = ISSUE_STATUS_KEYS.filter((status) => status !== "done");
      return {
        staleAfterDays,
        issues,
        ageBuckets: bucketByDays(
          issues.map((issue) => ({
            days: issue.ageDays,
            points: issue.points,
          })),
        ),
        byStatus: statuses.map((status) => {
          const inStatus = issues.filter((issue) => issue.status === status);
          return {
            status,
            issues: inStatus.length,
            points: inStatus.reduce((sum, issue) => sum + issue.points, 0),
            ...distribution(inStatus.map((issue) => issue.daysInStatus)),
            stale: inStatus.filter((issue) => issue.stale).length,
          };
        }),
      };
    }),
});
