/**
 * Seeds two Acme projects for the Lucky 13 team: one that has worked in
 * sprints for about a year and a kanban board with about six months of work.
 * Issues, comments and dates are random on every run and spread around today,
 * so there is finished, current and upcoming work, and the admin metrics look
 * like a real team's.
 *
 * Run with `pnpm db:seed`. It first shows the database's migration status and
 * asks whether to reset it and run migrations. Without a reset, each run
 * replaces only the two seeded projects, so the rest of the database stays as
 * it is. Team users are reused when they already exist.
 */
import { spawnSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { createInterface } from "node:readline/promises";

import { faker } from "@faker-js/faker";
import { startOfDay } from "date-fns";
import { millisecondsInDay, millisecondsInWeek } from "date-fns/constants";
import { and, eq, inArray } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";

import * as schema from "@/server/db/schema";
import {
  account,
  comments,
  projectMembers,
  projects,
  sprintScheduleChanges,
  stories,
  storyAssignees,
  storyHistory,
  storyRollovers,
  user,
  views,
} from "@/server/db/schema";
import {
  DEFAULT_BOARD_VIEW,
  ensureDefaultViews,
  ensurePersonalDefaultViews,
} from "@/server/lib/default-views";
import {
  calculateSprints,
  scheduleHorizon,
  type ScheduleChange,
} from "@/server/lib/sprints";
import {
  simulateKanbanProject,
  simulateSprintProject,
  type ProjectContext,
  type SeedIssue,
} from "./simulate";
import { TEAM, type TeamLogin } from "./team";
import { eatsTitles, marketingTitles } from "./titles";

const SPRINT_PROJECT_ID = "5eed0000-0000-4000-8000-000000000001";
const KANBAN_PROJECT_ID = "5eed0000-0000-4000-8000-000000000002";
const SPRINT_WEEKS = 2;
/** Finished sprints before the current one: about a year. */
const PAST_SPRINTS = 25;

if (process.env.NODE_ENV === "production") {
  console.error("Refusing to seed when NODE_ENV is production.");
  process.exit(1);
}
const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  console.error("DATABASE_URL is not set.");
  process.exit(1);
}

const connection = postgres(databaseUrl, { max: 1, onnotice: () => null });
const db = drizzle(connection, { schema });
type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

/** Applied and total migrations, and how much a reset would delete. */
async function describeDatabase() {
  const journal = JSON.parse(
    await readFile("drizzle/meta/_journal.json", "utf8"),
  ) as { entries: unknown[] };
  const [tables] = await connection<
    { migrations: boolean; projects: boolean; users: boolean }[]
  >`
    select
      to_regclass('drizzle.__drizzle_migrations') is not null as migrations,
      to_regclass('public.project') is not null as projects,
      to_regclass('public."user"') is not null as users
  `;
  const count = async (table: string, exists: boolean) =>
    exists
      ? (
          await connection.unsafe<{ count: number }[]>(
            `select count(*)::int as count from ${table}`,
          )
        )[0]!.count
      : 0;
  return {
    applied: await count("drizzle.__drizzle_migrations", tables!.migrations),
    total: journal.entries.length,
    projects: await count("project", tables!.projects),
    users: await count('"user"', tables!.users),
  };
}

/** Asks a yes or no question. Anything but yes, or no terminal, means no. */
async function confirm(question: string) {
  if (!process.stdin.isTTY) {
    console.log(`${question}N (not interactive)`);
    return false;
  }
  const readline = createInterface({
    input: process.stdin,
    output: process.stdout,
  });
  const answer = await readline.question(question);
  readline.close();
  return /^y(es)?$/i.test(answer.trim());
}

function runScript(script: string) {
  const result = spawnSync("pnpm", [script], {
    stdio: "inherit",
    env: process.env,
    shell: process.platform === "win32",
  });
  // The script has already printed why it failed.
  if (result.status !== 0) process.exit(result.status ?? 1);
}

/**
 * Shows the migration status and offers a reset. Returns false when the schema
 * is behind and the user chose not to reset, since seeding would then fail.
 */
async function prepareDatabase() {
  const { applied, total, projects, users } = await describeDatabase();
  const pending = total - applied;
  console.log(
    `Database: ${applied} of ${total} migrations applied` +
      (pending > 0 ? ` (${pending} pending)` : "") +
      `, ${projects} projects, ${users} users.`,
  );
  if (await confirm("Reset DB and run migrations? [y/N]: ")) {
    runScript("db:drop");
    runScript("db:migrate");
    // drizzle-kit leaves its spinner line without a trailing newline.
    console.log();
    return true;
  }
  if (pending > 0) {
    console.error(
      "The schema is behind. Run pnpm db:migrate first, or answer y to reset.",
    );
    return false;
  }
  return true;
}

const now = new Date();
const daysAgo = (count: number) =>
  new Date(now.getTime() - count * millisecondsInDay);

/** Finds each teammate by their GitHub account, creating any that are missing. */
async function upsertTeam(tx: Transaction) {
  const ids = new Map<TeamLogin, string>();
  for (const { login, githubId } of TEAM) {
    const linked = await tx.query.account.findFirst({
      where: and(
        eq(account.providerId, "github"),
        eq(account.accountId, String(githubId)),
      ),
    });
    if (linked) {
      ids.set(login, linked.userId);
      continue;
    }
    const id = faker.string.alphanumeric(32);
    const createdAt = faker.date.between({
      from: daysAgo(430),
      to: daysAgo(400),
    });
    await tx.insert(user).values({
      id,
      name: login,
      email: `${githubId}+${login.toLowerCase()}@users.noreply.github.com`,
      emailVerified: true,
      image: `https://avatars.githubusercontent.com/u/${githubId}?v=4`,
      createdAt,
      updatedAt: createdAt,
    });
    await tx.insert(account).values({
      id: faker.string.alphanumeric(32),
      accountId: String(githubId),
      providerId: "github",
      userId: id,
      createdAt,
      updatedAt: createdAt,
    });
    ids.set(login, id);
  }
  return ids;
}

type ProjectSeed = {
  id: string;
  name: string;
  createdAt: Date;
  /** Sprint schedule changes, oldest first. Empty disables sprints. */
  schedule: ScheduleChange[];
  /** Everyone else on the team joins as a member. */
  roles: Partial<Record<TeamLogin, "owner" | "admin">>;
  nextTitle: () => string;
  simulate: (context: ProjectContext) => SeedIssue[];
  extraViews?: Pick<
    typeof views.$inferInsert,
    "name" | "icon" | "configuration"
  >[];
};

async function seedProject(
  tx: Transaction,
  team: Map<TeamLogin, string>,
  seed: ProjectSeed,
) {
  const projectId = seed.id;
  await tx.insert(projects).values({
    id: projectId,
    name: seed.name,
    description: faker.lorem.sentence(),
    sprintDuration: SPRINT_WEEKS,
    sprintStartDate: seed.schedule[0]?.startDate ?? null,
    createdAt: seed.createdAt,
    updatedAt: seed.createdAt,
  });
  if (seed.schedule.length)
    await tx
      .insert(sprintScheduleChanges)
      .values(seed.schedule.map((change) => ({ ...change, projectId })));
  const members = TEAM.map(({ login }) => ({
    projectId,
    userId: team.get(login)!,
    role: seed.roles[login] ?? ("member" as const),
  }));
  await tx.insert(projectMembers).values(members);
  await ensureDefaultViews(tx, projectId);
  for (const member of members)
    await ensurePersonalDefaultViews(tx, projectId, member.userId);
  if (seed.extraViews?.length)
    await tx
      .insert(views)
      .values(seed.extraViews.map((view) => ({ ...view, projectId })));

  const issues = seed.simulate({
    members: members.map((member) => member.userId),
    nextTitle: seed.nextTitle,
    now,
  });
  await tx.insert(stories).values(
    issues.map((issue) => ({
      id: issue.id,
      name: issue.name,
      description: issue.description,
      projectId,
      creatorId: issue.creatorId,
      column: issue.state.column,
      sprintNumber: issue.state.sprintNumber,
      storyPoints: issue.state.storyPoints,
      lastMovedAt: issue.lastMovedAt,
      createdAt: issue.createdAt,
      updatedAt: issue.state.recordedAt,
      closedAt: issue.closedAt,
      closeReason: issue.state.closeReason,
    })),
  );
  const assignees = issues.flatMap((issue) =>
    issue.state.assigneeIds.map((userId) => ({ storyId: issue.id, userId })),
  );
  if (assignees.length) await tx.insert(storyAssignees).values(assignees);
  const rollovers = issues.flatMap((issue) =>
    issue.rollovers.map((rollover) => ({
      ...rollover,
      storyId: issue.id,
      projectId,
    })),
  );
  if (rollovers.length) await tx.insert(storyRollovers).values(rollovers);
  const issueComments = issues.flatMap((issue) =>
    issue.comments.map((comment) => ({
      storyId: issue.id,
      createdBy: comment.authorId,
      content: comment.content,
      createdAt: comment.createdAt,
      editedAt: comment.editedAt,
    })),
  );
  if (issueComments.length) await tx.insert(comments).values(issueComments);
  const history = issues.flatMap((issue) =>
    issue.history.map((snapshot) => ({
      ...snapshot,
      storyId: issue.id,
      projectId,
    })),
  );
  // Batched to stay under Postgres' limit of 65,535 parameters per statement.
  for (let index = 0; index < history.length; index += 2000)
    await tx.insert(storyHistory).values(history.slice(index, index + 2000));

  return {
    project: seed.name,
    sprints: seed.schedule.length ? "yes" : "no",
    issues: issues.length,
    open: issues.filter((issue) => !issue.closedAt).length,
    comments: issueComments.length,
    rollovers: rollovers.length,
  };
}

// Put today a few days into the current sprint, after the finished ones.
const currentSprintStart = startOfDay(
  daysAgo(faker.number.int({ min: 3, max: 9 })),
);
const sprintStartDate = new Date(
  currentSprintStart.getTime() -
    PAST_SPRINTS * SPRINT_WEEKS * millisecondsInWeek,
);
const schedule: ScheduleChange[] = [
  {
    startDate: sprintStartDate,
    durationWeeks: SPRINT_WEEKS,
    previousSprintStartDate: null,
  },
];
const sprints = calculateSprints(schedule, scheduleHorizon(schedule, now), now);
const sprintProjectCreatedAt = new Date(
  sprintStartDate.getTime() -
    faker.number.int({ min: 3, max: 7 }) * millisecondsInDay,
);
const kanbanProjectCreatedAt = daysAgo(
  faker.number.int({ min: 180, max: 190 }),
);

try {
  if (!(await prepareDatabase())) process.exit(1);
  const summary = await db.transaction(async (tx) => {
    const team = await upsertTeam(tx);
    await tx
      .delete(projects)
      .where(inArray(projects.id, [SPRINT_PROJECT_ID, KANBAN_PROJECT_ID]));
    return [
      await seedProject(tx, team, {
        id: SPRINT_PROJECT_ID,
        name: "Acme Eats",
        createdAt: sprintProjectCreatedAt,
        schedule,
        roles: { dudebehinddude: "owner", cgriff92: "admin" },
        nextTitle: eatsTitles(),
        simulate: (context) =>
          simulateSprintProject(context, sprints, sprintProjectCreatedAt),
        extraViews: [
          {
            name: "Current sprint",
            icon: "target",
            configuration: {
              ...DEFAULT_BOARD_VIEW.configuration,
              filters: { sprintScope: "current" },
            },
          },
        ],
      }),
      await seedProject(tx, team, {
        id: KANBAN_PROJECT_ID,
        name: "Acme Marketing Site",
        createdAt: kanbanProjectCreatedAt,
        schedule: [],
        roles: { Tbercher: "owner", dudebehinddude: "admin" },
        nextTitle: marketingTitles(),
        simulate: (context) =>
          simulateKanbanProject(context, kanbanProjectCreatedAt),
      }),
    ];
  });
  console.table(summary);
} finally {
  await connection.end();
}
