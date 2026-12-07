import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";

import { PROJECT_SELECTION_PATH, projectHref } from "@/lib/project-navigation";
import { getSession } from "@/server/better-auth/server";
import { db } from "@/server/db";
import { projectMembers } from "@/server/db/schema";

/** Preferences live inside a project's layout so the sidebar stays put. */
export default async function PreferencesPage() {
  const session = await getSession();
  if (!session) {
    redirect("/login?callbackUrl=%2Fpreferences");
  }
  const membership = await db.query.projectMembers.findFirst({
    where: eq(projectMembers.userId, session.user.id),
  });
  redirect(
    membership
      ? `${projectHref(membership.projectId)}/preferences`
      : PROJECT_SELECTION_PATH,
  );
}
