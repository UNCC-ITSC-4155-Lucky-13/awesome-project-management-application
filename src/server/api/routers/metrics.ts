import { desc, eq } from "drizzle-orm";
import { z } from "zod";

import { projectMiddleware } from "@/server/api/project-middleware";
import { createTRPCRouter, protectedProcedure } from "@/server/api/trpc";
import { stories, storyRollovers } from "@/server/db/schema";

export const metricsRouter = createTRPCRouter({
  /** Every time an issue rolled over into a later sprint, newest first. */
  rollovers: protectedProcedure
    .input(z.object({ projectId: z.string().uuid() }))
    .use(projectMiddleware)
    .query(({ ctx, input }) =>
      ctx.db
        .select({
          id: storyRollovers.id,
          storyId: storyRollovers.storyId,
          storyName: stories.name,
          column: stories.column,
          closedAt: stories.closedAt,
          fromSprint: storyRollovers.fromSprint,
          toSprint: storyRollovers.toSprint,
          rolledAt: storyRollovers.rolledAt,
        })
        .from(storyRollovers)
        .innerJoin(stories, eq(stories.id, storyRollovers.storyId))
        .where(eq(storyRollovers.projectId, input.projectId))
        .orderBy(desc(storyRollovers.rolledAt)),
    ),
});
