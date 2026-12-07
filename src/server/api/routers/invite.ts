import { and, eq, gt } from "drizzle-orm";
import { TRPCError } from "@trpc/server";
import { z } from "zod";

import { createTRPCRouter, protectedProcedure } from "@/server/api/trpc";
import { ensurePersonalDefaultViews } from "@/server/lib/default-views";
import type { db } from "@/server/db";
import type { Session } from "@/server/better-auth/config";
import {
  account,
  projectInvites,
  projectMembers,
  projects,
  user,
} from "@/server/db/schema";

const INVITE_DURATION_MS = 7 * 24 * 60 * 60 * 1000;
type Database = typeof db;

const requireProjectMember = async (
  db: Database,
  projectId: string,
  userId: string,
) => {
  const membership = await db.query.projectMembers.findFirst({
    where: and(
      eq(projectMembers.projectId, projectId),
      eq(projectMembers.userId, userId),
    ),
  });

  if (!membership) {
    throw new TRPCError({ code: "FORBIDDEN" });
  }
};

const getGithubUsername = async (
  db: Database,
  sessionUser: Session["user"],
) => {
  const githubAccount = await db.query.account.findFirst({
    where: and(
      eq(account.userId, sessionUser.id),
      eq(account.providerId, "github"),
    ),
  });

  if (!githubAccount?.accessToken) {
    throw new TRPCError({
      code: "PRECONDITION_FAILED",
      message: "A linked GitHub account is required for invitations.",
    });
  }

  const response = await fetch("https://api.github.com/user", {
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${githubAccount.accessToken}`,
    },
  });

  if (!response.ok) {
    throw new TRPCError({
      code: "UNAUTHORIZED",
      message: "Unable to retrieve the GitHub username.",
    });
  }

  const githubUser: unknown = await response.json();

  if (
    typeof githubUser !== "object" ||
    githubUser === null ||
    !("login" in githubUser) ||
    typeof githubUser.login !== "string"
  ) {
    throw new TRPCError({
      code: "INTERNAL_SERVER_ERROR",
      message: "GitHub returned an invalid user profile.",
    });
  }

  return githubUser.login.toLowerCase();
};

export const inviteRouter = createTRPCRouter({
  send: protectedProcedure
    .input(
      z.object({
        projectId: z.string().uuid(),
        githubUsername: z.string().trim().toLowerCase().min(1).max(255),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      await requireProjectMember(ctx.db, input.projectId, ctx.session.user.id);

      const expiresAt = new Date(Date.now() + INVITE_DURATION_MS);
      const [invite] = await ctx.db
        .insert(projectInvites)
        .values({
          githubUsername: input.githubUsername,
          projectId: input.projectId,
          createdBy: ctx.session.user.id,
          expiresAt,
        })
        .onConflictDoUpdate({
          target: [projectInvites.githubUsername, projectInvites.projectId],
          set: {
            createdBy: ctx.session.user.id,
            createdAt: new Date(),
            expiresAt,
          },
        })
        .returning();

      return invite!;
    }),

  listSelf: protectedProcedure.query(async ({ ctx }) => {
    // Invitations go to GitHub usernames, so an account without GitHub simply
    // has none.
    const hasGithub = await ctx.db.query.account.findFirst({
      where: and(
        eq(account.userId, ctx.session.user.id),
        eq(account.providerId, "github"),
      ),
    });
    if (!hasGithub?.accessToken) return [];
    const githubUsername = await getGithubUsername(ctx.db, ctx.session.user);
    const now = new Date();

    return ctx.db
      .select({
        projectId: projectInvites.projectId,
        projectName: projects.name,
        expiresAt: projectInvites.expiresAt,
        createdAt: projectInvites.createdAt,
        createdBy: projectInvites.createdBy,
      })
      .from(projectInvites)
      .innerJoin(projects, eq(projectInvites.projectId, projects.id))
      .innerJoin(user, eq(projectInvites.createdBy, user.id))
      .where(
        and(
          eq(projectInvites.githubUsername, githubUsername),
          gt(projectInvites.expiresAt, now),
        ),
      );
  }),

  listProject: protectedProcedure
    .input(z.object({ projectId: z.string().uuid() }))
    .query(async ({ ctx, input }) => {
      await requireProjectMember(ctx.db, input.projectId, ctx.session.user.id);

      return ctx.db
        .select({
          githubUsername: projectInvites.githubUsername,
          projectId: projectInvites.projectId,
          expiresAt: projectInvites.expiresAt,
          createdAt: projectInvites.createdAt,
          createdBy: projectInvites.createdBy,
        })
        .from(projectInvites)
        .where(
          and(
            eq(projectInvites.projectId, input.projectId),
            gt(projectInvites.expiresAt, new Date()),
          ),
        );
    }),

  respond: protectedProcedure
    .input(
      z.object({
        projectId: z.string().uuid(),
        action: z.enum(["accept", "deny"]),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const githubUsername = await getGithubUsername(ctx.db, ctx.session.user);
      const [invite] = await ctx.db
        .select()
        .from(projectInvites)
        .where(
          and(
            eq(projectInvites.projectId, input.projectId),
            eq(projectInvites.githubUsername, githubUsername),
            gt(projectInvites.expiresAt, new Date()),
          ),
        )
        .limit(1);

      if (!invite) {
        throw new TRPCError({ code: "NOT_FOUND" });
      }

      await ctx.db.transaction(async (tx) => {
        if (input.action === "accept") {
          await tx
            .insert(projectMembers)
            .values({
              projectId: input.projectId,
              userId: ctx.session.user.id,
              role: "member",
            })
            .onConflictDoNothing();
          await ensurePersonalDefaultViews(
            tx,
            input.projectId,
            ctx.session.user.id,
          );
        }
        await tx.delete(projectInvites).where(eq(projectInvites.id, invite.id));
      });

      return { success: true };
    }),
});
