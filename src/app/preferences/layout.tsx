import { and, eq } from "drizzle-orm";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";

import { AppShell } from "@/app/_components/app-shell";
import {
  LAST_PROJECT_COOKIE,
  PROJECT_SELECTION_PATH,
} from "@/lib/project-navigation";
import { getSession } from "@/server/better-auth/server";
import { db } from "@/server/db";
import { projectMembers } from "@/server/db/schema";

/**
 * Preferences belong to the user, not a project, but keep the sidebar of the
 * project they came from so the page doesn't feel detached.
 */
export default async function PreferencesLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getSession();
  if (!session) {
    redirect("/login?callbackUrl=%2Fpreferences");
  }
  // Ignore a tampered cookie rather than send a bad uuid to the database.
  const lastProjectId = z
    .string()
    .uuid()
    .safeParse((await cookies()).get(LAST_PROJECT_COOKIE)?.value).data;
  const lastMembership = lastProjectId
    ? await db.query.projectMembers.findFirst({
        where: and(
          eq(projectMembers.userId, session.user.id),
          eq(projectMembers.projectId, lastProjectId),
        ),
      })
    : undefined;
  const membership =
    lastMembership ??
    (await db.query.projectMembers.findFirst({
      where: eq(projectMembers.userId, session.user.id),
    }));
  if (!membership) {
    redirect(PROJECT_SELECTION_PATH);
  }
  return <AppShell projectId={membership.projectId}>{children}</AppShell>;
}
