import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  comments,
  projectMembers,
  projects,
  stories,
  user,
} from "@/server/db/schema";
import {
  createTestCaller,
  db,
  testSession,
} from "../../../../tests/helpers/trpc";

const setupProject = async () => {
  const project = await createTestCaller().project.create({
    name: "Test Project",
    settings: { sprintStartDate: new Date("2026-01-05T00:00:00Z") },
  });
  return project;
};

describe("storyRouter", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-01-01T00:00:00Z"));
  });
  afterEach(() => vi.useRealTimers());
  describe("create", () => {
    it("rejects unauthenticated callers", async () => {
      await expect(
        createTestCaller(null).story.create({
          projectId: "00000000-0000-0000-0000-000000000000",
          name: "Test",
        }),
      ).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    });

    it("rejects non-members with FORBIDDEN", async () => {
      const [otherProject] = await db
        .insert(projects)
        .values({ name: "Other" })
        .returning();

      await expect(
        createTestCaller().story.create({
          projectId: otherProject!.id,
          name: "Test",
        }),
      ).rejects.toMatchObject({ code: "FORBIDDEN" });
    });

    it("creates a story with valid data and assignees", async () => {
      const project = await setupProject();
      const assigneeId = "test-user-2";
      await db.insert(user).values({
        id: assigneeId,
        name: "User 2",
        email: "user2@example.com",
        emailVerified: true,
      });
      await db.insert(projectMembers).values({
        projectId: project.id,
        userId: assigneeId,
        role: "member",
      });

      const story = await createTestCaller().story.create({
        projectId: project.id,
        name: "Test Story",
        sprintNumber: "2026-1",
        assigneeIds: [assigneeId],
      });

      expect(story.name).toBe("Test Story");
      expect(story.sprintNumber).toBe("2026-1");

      const assigneeRecord = await db.query.storyAssignees.findFirst({
        where: (sa, { eq }) => eq(sa.storyId, story.id),
      });
      expect(assigneeRecord?.userId).toBe(assigneeId);
    });

    it("rejects invalid sprint numbers", async () => {
      const project = await setupProject();
      await expect(
        createTestCaller().story.create({
          projectId: project.id,
          name: "Bad Sprint",
          sprintNumber: "2026_1",
        }),
      ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    });

    it("rejects statuses that are not supported", async () => {
      const project = await setupProject();

      await expect(
        createTestCaller().story.create({
          projectId: project.id,
          name: "Invalid status",
          column: "blocked",
        }),
      ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    });

    it("rejects assignees who are not project members", async () => {
      const project = await setupProject();

      await expect(
        createTestCaller().story.create({
          projectId: project.id,
          name: "Invalid assignee",
          assigneeIds: ["not-a-project-member"],
        }),
      ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    });

    it("rejects duplicate assignee IDs", async () => {
      const project = await setupProject();

      await expect(
        createTestCaller().story.create({
          projectId: project.id,
          name: "Duplicate assignee",
          assigneeIds: ["test-user", "test-user"],
        }),
      ).rejects.toMatchObject({
        code: "BAD_REQUEST",
        message: "Assignees must not be duplicated",
      });
    });

    it("rejects negative story points", async () => {
      const project = await setupProject();

      await expect(
        createTestCaller().story.create({
          projectId: project.id,
          name: "Negative",
          storyPoints: -3,
        }),
      ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    });

    it("rejects issues created in a sprint that has ended", async () => {
      const project = await setupProject();
      // Sprint 2026-1 runs Jan 5-19, so it has ended by Feb 1.
      vi.setSystemTime(new Date("2026-02-01T00:00:00Z"));

      await expect(
        createTestCaller().story.create({
          projectId: project.id,
          name: "Too late",
          sprintNumber: "2026-1",
        }),
      ).rejects.toMatchObject({
        code: "BAD_REQUEST",
        message: "You can't move issues to a past sprint.",
      });
      expect(await db.query.stories.findMany()).toHaveLength(0);
    });
  });

  describe("update", () => {
    it("rejects unauthenticated callers", async () => {
      await expect(
        createTestCaller(null).story.update({
          id: "00000000-0000-0000-0000-000000000000",
        }),
      ).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    });

    it("throws NOT_FOUND when the story does not exist", async () => {
      await expect(
        createTestCaller().story.update({
          id: "00000000-0000-0000-0000-000000000000",
          name: "Does not exist",
        }),
      ).rejects.toMatchObject({ code: "NOT_FOUND" });
    });

    it("throws FORBIDDEN when the user is not a member", async () => {
      const [otherProject] = await db
        .insert(projects)
        .values({ name: "Other" })
        .returning();
      const [story] = await db
        .insert(stories)
        .values({
          projectId: otherProject!.id,
          creatorId: testSession.user.id,
          name: "Existing",
        })
        .returning();

      await expect(
        createTestCaller().story.update({
          id: story!.id,
          name: "New name",
        }),
      ).rejects.toMatchObject({ code: "FORBIDDEN" });
    });

    it("rejects an empty update", async () => {
      const project = await setupProject();
      const story = await createTestCaller().story.create({
        projectId: project.id,
        name: "Empty Update",
      });

      await expect(
        createTestCaller().story.update({
          id: story.id,
        }),
      ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    });

    it("updates lastMovedAt when the column changes", async () => {
      const project = await setupProject();
      const story = await createTestCaller().story.create({
        projectId: project.id,
        name: "Move Me",
        column: "backlog",
      });

      const oldDate = story.lastMovedAt;

      vi.setSystemTime(new Date(oldDate.getTime() + 10));

      const updated = await createTestCaller().story.update({
        id: story.id,
        column: "todo",
      });

      expect(updated.column).toBe("todo");
      expect(updated.lastMovedAt.getTime()).toBeGreaterThan(oldDate.getTime());
    });

    it("does not update lastMovedAt when the column is unchanged", async () => {
      const project = await setupProject();
      const story = await createTestCaller().story.create({
        projectId: project.id,
        name: "Stays",
        column: "backlog",
      });

      const oldDate = story.lastMovedAt;

      const updated = await createTestCaller().story.update({
        id: story.id,
        name: "Renamed",
      });

      expect(updated.name).toBe("Renamed");
      expect(updated.lastMovedAt.getTime()).toBe(oldDate.getTime());
    });

    it("replaces assignees when assigneeIds is provided", async () => {
      const project = await setupProject();
      await db.insert(user).values([
        {
          id: "user-a",
          name: "A",
          email: "a@example.com",
          emailVerified: true,
        },
        {
          id: "user-b",
          name: "B",
          email: "b@example.com",
          emailVerified: true,
        },
      ]);
      await db.insert(projectMembers).values([
        { projectId: project.id, userId: "user-a", role: "member" },
        { projectId: project.id, userId: "user-b", role: "member" },
      ]);

      const story = await createTestCaller().story.create({
        projectId: project.id,
        name: "Reassign",
        assigneeIds: ["user-a"],
      });

      await createTestCaller().story.update({
        id: story.id,
        assigneeIds: ["user-b"],
      });

      const assignees = await db.query.storyAssignees.findMany({
        where: (sa, { eq }) => eq(sa.storyId, story.id),
      });

      expect(assignees).toHaveLength(1);
      expect(assignees[0]?.userId).toBe("user-b");
    });

    it("clears assignees when assigneeIds is an empty array", async () => {
      const project = await setupProject();
      await db.insert(user).values({
        id: "user-c",
        name: "C",
        email: "c@example.com",
        emailVerified: true,
      });
      await db.insert(projectMembers).values({
        projectId: project.id,
        userId: "user-c",
        role: "member",
      });

      const story = await createTestCaller().story.create({
        projectId: project.id,
        name: "Clear assignees",
        assigneeIds: ["user-c"],
      });

      await createTestCaller().story.update({
        id: story.id,
        assigneeIds: [],
      });

      const assignees = await db.query.storyAssignees.findMany({
        where: (sa, { eq }) => eq(sa.storyId, story.id),
      });

      expect(assignees).toHaveLength(0);
    });

    it("rejects invalid sprint numbers", async () => {
      const project = await setupProject();
      const story = await createTestCaller().story.create({
        projectId: project.id,
        name: "Test",
      });

      await expect(
        createTestCaller().story.update({
          id: story.id,
          sprintNumber: "2026_1",
        }),
      ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    });

    it("rejects negative story points", async () => {
      const project = await setupProject();
      const story = await createTestCaller().story.create({
        projectId: project.id,
        name: "Test",
      });

      await expect(
        createTestCaller().story.update({ id: story.id, storyPoints: -3 }),
      ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    });

    describe("past sprints", () => {
      const seedDoneStory = async (projectId: string) => {
        const [story] = await db
          .insert(stories)
          .values({
            projectId,
            creatorId: "test-user",
            name: "Shipped",
            column: "done",
            sprintNumber: "2026-1",
          })
          .returning();
        return story!;
      };

      it("rejects moving an issue into a sprint that has ended", async () => {
        const project = await setupProject();
        const story = await createTestCaller().story.create({
          projectId: project.id,
          name: "Test",
        });
        vi.setSystemTime(new Date("2026-02-01T00:00:00Z"));

        await expect(
          createTestCaller().story.update({
            id: story.id,
            sprintNumber: "2026-1",
          }),
        ).rejects.toMatchObject({
          code: "BAD_REQUEST",
          message: "You can't move issues to a past sprint.",
        });
        expect(
          await db.query.stories.findFirst({
            where: (table, { eq }) => eq(table.id, story.id),
          }),
        ).toMatchObject({ sprintNumber: null });
      });

      it("still saves an issue that stays in its ended sprint", async () => {
        const project = await setupProject();
        const story = await seedDoneStory(project.id);
        vi.setSystemTime(new Date("2026-02-01T00:00:00Z"));

        await expect(
          createTestCaller().story.update({
            id: story.id,
            name: "Renamed",
            sprintNumber: "2026-1",
          }),
        ).resolves.toMatchObject({ name: "Renamed", sprintNumber: "2026-1" });
      });

      it("lets an issue leave its ended sprint", async () => {
        const project = await setupProject();
        const story = await seedDoneStory(project.id);
        vi.setSystemTime(new Date("2026-02-01T00:00:00Z"));

        await expect(
          createTestCaller().story.update({ id: story.id, sprintNumber: null }),
        ).resolves.toMatchObject({ sprintNumber: null });
        await expect(
          createTestCaller().story.update({
            id: story.id,
            sprintNumber: "2026-2",
          }),
        ).resolves.toMatchObject({ sprintNumber: "2026-2" });
      });
    });
  });

  describe("close and reopen", () => {
    it("rejects unauthenticated callers", async () => {
      await expect(
        createTestCaller(null).story.close({
          id: "00000000-0000-0000-0000-000000000000",
          reason: "completed",
        }),
      ).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    });

    it("throws NOT_FOUND when the story does not exist", async () => {
      await expect(
        createTestCaller().story.close({
          id: "00000000-0000-0000-0000-000000000000",
          reason: "completed",
        }),
      ).rejects.toMatchObject({ code: "NOT_FOUND" });
    });

    it("throws FORBIDDEN for non-members", async () => {
      const [otherProject] = await db
        .insert(projects)
        .values({ name: "Other" })
        .returning();
      const [story] = await db
        .insert(stories)
        .values({
          projectId: otherProject!.id,
          creatorId: testSession.user.id,
          name: "Existing",
        })
        .returning();

      await expect(
        createTestCaller().story.close({ id: story!.id, reason: "completed" }),
      ).rejects.toMatchObject({ code: "FORBIDDEN" });
    });

    it("closes an issue into Done and reopens it into Todo", async () => {
      const project = await setupProject();
      const story = await createTestCaller().story.create({
        projectId: project.id,
        name: "Won't do",
        column: "todo",
      });
      vi.setSystemTime(new Date("2026-01-02T00:00:00Z"));

      const closed = await createTestCaller().story.close({
        id: story.id,
        reason: "not_planned",
      });
      expect(closed).toMatchObject({
        column: "done",
        closeReason: "not_planned",
        closedAt: new Date("2026-01-02T00:00:00Z"),
        lastMovedAt: new Date("2026-01-02T00:00:00Z"),
      });

      vi.setSystemTime(new Date("2026-01-03T00:00:00Z"));
      const reopened = await createTestCaller().story.reopen({ id: story.id });
      expect(reopened).toMatchObject({
        column: "todo",
        closedAt: null,
        closeReason: null,
        lastMovedAt: new Date("2026-01-03T00:00:00Z"),
      });
    });

    it("changes the reason of a Done issue without moving it", async () => {
      const project = await setupProject();
      const story = await createTestCaller().story.create({
        projectId: project.id,
        name: "Shipped",
        column: "done",
      });
      expect(story).toMatchObject({ closeReason: "completed" });
      expect(story.closedAt).toBeInstanceOf(Date);

      vi.setSystemTime(new Date("2026-01-02T00:00:00Z"));
      const closed = await createTestCaller().story.close({
        id: story.id,
        reason: "not_planned",
      });
      expect(closed).toMatchObject({
        column: "done",
        closeReason: "not_planned",
        lastMovedAt: story.lastMovedAt,
      });
    });

    it("closes and reopens when the status moves into or out of Done", async () => {
      const project = await setupProject();
      const story = await createTestCaller().story.create({
        projectId: project.id,
        name: "Work",
        column: "in_progress",
      });

      const done = await createTestCaller().story.update({
        id: story.id,
        column: "done",
      });
      expect(done).toMatchObject({ closeReason: "completed" });
      expect(done.closedAt).toBeInstanceOf(Date);

      // Editing a Done issue keeps it closed.
      await expect(
        createTestCaller().story.update({ id: story.id, storyPoints: 3 }),
      ).resolves.toMatchObject({ closeReason: "completed" });

      await expect(
        createTestCaller().story.update({ id: story.id, column: "todo" }),
      ).resolves.toMatchObject({ closedAt: null, closeReason: null });
    });

    it("moves an issue reopened in an ended sprint to the current one", async () => {
      const project = await setupProject();
      const story = await createTestCaller().story.create({
        projectId: project.id,
        name: "Shipped too early",
        column: "done",
        sprintNumber: "2026-1",
      });
      vi.setSystemTime(new Date("2026-01-20T00:00:00Z"));

      await expect(
        createTestCaller().story.reopen({ id: story.id }),
      ).resolves.toMatchObject({ column: "todo", sprintNumber: "2026-2" });
      await expect(
        createTestCaller().story.getById({ id: story.id }),
      ).resolves.toMatchObject({
        rollovers: [{ fromSprint: "2026-1", toSprint: "2026-2" }],
      });
    });

    it("keeps a reopened issue in a sprint that has not ended", async () => {
      const project = await setupProject();
      const story = await createTestCaller().story.create({
        projectId: project.id,
        name: "Not quite done",
        column: "done",
        sprintNumber: "2026-1",
      });

      await expect(
        createTestCaller().story.reopen({ id: story.id }),
      ).resolves.toMatchObject({ column: "todo", sprintNumber: "2026-1" });
      await expect(
        createTestCaller().story.getById({ id: story.id }),
      ).resolves.toMatchObject({ rollovers: [] });
    });
  });

  describe("list closed issues", () => {
    it("lists recently closed issues unless asked for all of them", async () => {
      const project = await setupProject();
      const open = await createTestCaller().story.create({
        projectId: project.id,
        name: "Open",
      });
      const old = await createTestCaller().story.create({
        projectId: project.id,
        name: "Closed long ago",
        column: "done",
      });
      vi.setSystemTime(new Date("2026-01-20T00:00:00Z"));
      const recent = await createTestCaller().story.create({
        projectId: project.id,
        name: "Closed recently",
        column: "done",
      });

      const ids = async (closed?: "recent" | "all") =>
        (await createTestCaller().story.list({ projectId: project.id, closed }))
          .map((story) => story.id)
          .sort();
      await expect(ids()).resolves.toEqual([open.id, recent.id].sort());
      await expect(ids("recent")).resolves.toEqual([open.id, recent.id].sort());
      await expect(ids("all")).resolves.toEqual(
        [open.id, old.id, recent.id].sort(),
      );
    });
  });

  describe("list", () => {
    it("rejects unauthenticated callers", async () => {
      await expect(
        createTestCaller(null).story.list({
          projectId: "00000000-0000-0000-0000-000000000000",
        }),
      ).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    });

    it("throws FORBIDDEN for non-members", async () => {
      const [otherProject] = await db
        .insert(projects)
        .values({ name: "Other" })
        .returning();

      await expect(
        createTestCaller().story.list({ projectId: otherProject!.id }),
      ).rejects.toMatchObject({ code: "FORBIDDEN" });
    });

    it("returns all stories for a project", async () => {
      const project = await setupProject();
      await createTestCaller().story.create({
        projectId: project.id,
        name: "Story 1",
      });
      await createTestCaller().story.create({
        projectId: project.id,
        name: "Story 2",
      });

      const list = await createTestCaller().story.list({
        projectId: project.id,
      });

      expect(list).toHaveLength(2);
    });

    it("filters by sprintNumber", async () => {
      const project = await setupProject();
      await createTestCaller().story.create({
        projectId: project.id,
        name: "Sprint A",
        sprintNumber: "2026-1",
      });
      await createTestCaller().story.create({
        projectId: project.id,
        name: "Sprint B",
        sprintNumber: "2026-2",
      });

      const list = await createTestCaller().story.list({
        projectId: project.id,
        sprintNumber: "2026-1",
      });

      expect(list).toHaveLength(1);
      expect(list[0]?.name).toBe("Sprint A");
    });

    it("filters by column", async () => {
      const project = await setupProject();
      await createTestCaller().story.create({
        projectId: project.id,
        name: "In Backlog",
        column: "backlog",
      });
      await createTestCaller().story.create({
        projectId: project.id,
        name: "Done",
        column: "done",
      });

      const backlog = await createTestCaller().story.list({
        projectId: project.id,
        column: "backlog",
      });

      expect(backlog).toHaveLength(1);
      expect(backlog[0]?.name).toBe("In Backlog");
    });

    it("filters by assigneeId", async () => {
      const project = await setupProject();
      await db.insert(user).values({
        id: "user-filter",
        name: "Filter",
        email: "filter@example.com",
        emailVerified: true,
      });
      await db.insert(projectMembers).values({
        projectId: project.id,
        userId: "user-filter",
        role: "member",
      });

      await createTestCaller().story.create({
        projectId: project.id,
        name: "Assigned",
        assigneeIds: ["user-filter"],
      });
      await createTestCaller().story.create({
        projectId: project.id,
        name: "Unassigned",
      });

      const list = await createTestCaller().story.list({
        projectId: project.id,
        assigneeId: "user-filter",
      });

      expect(list).toHaveLength(1);
      expect(list[0]?.name).toBe("Assigned");
    });

    it("filters for unassigned stories when assigneeId is null", async () => {
      const project = await setupProject();
      await db.insert(user).values({
        id: "user-unassigned-filter-25",
        name: "Assigned User",
        email: "assigned-filter-25@example.com",
        emailVerified: true,
      });
      await db.insert(projectMembers).values({
        projectId: project.id,
        userId: "user-unassigned-filter-25",
        role: "member",
      });

      await createTestCaller().story.create({
        projectId: project.id,
        name: "Assigned",
        assigneeIds: ["user-unassigned-filter-25"],
      });
      await createTestCaller().story.create({
        projectId: project.id,
        name: "Unassigned",
      });

      const list = await createTestCaller().story.list({
        projectId: project.id,
        assigneeId: null,
      });

      expect(list.map((story) => story.name)).toEqual(["Unassigned"]);
    });

    it("includes assignee display details for issue cards", async () => {
      const project = await setupProject();
      await db.insert(user).values({
        id: "user-card",
        name: "Card Person",
        email: "card@example.com",
        emailVerified: true,
        image: "https://example.com/avatar.png",
      });
      await db.insert(projectMembers).values({
        projectId: project.id,
        userId: "user-card",
        role: "member",
      });

      await createTestCaller().story.create({
        projectId: project.id,
        name: "Card story",
        assigneeIds: ["user-card"],
      });

      const [listed] = await createTestCaller().story.list({
        projectId: project.id,
      });

      expect(listed?.assignees).toEqual([
        {
          storyId: listed?.id,
          userId: "user-card",
          user: {
            id: "user-card",
            name: "Card Person",
            image: "https://example.com/avatar.png",
          },
        },
      ]);
    });

    it("counts comments per story", async () => {
      const project = await setupProject();
      const caller = createTestCaller();
      const discussed = await caller.story.create({
        projectId: project.id,
        name: "Discussed",
      });
      await caller.story.create({ projectId: project.id, name: "Quiet" });
      await db.insert(comments).values([
        {
          storyId: discussed.id,
          createdBy: testSession.user.id,
          content: "a",
        },
        {
          storyId: discussed.id,
          createdBy: testSession.user.id,
          content: "b",
        },
      ]);

      const listed = await caller.story.list({ projectId: project.id });

      expect(
        Object.fromEntries(listed.map((s) => [s.name, s.commentCount])),
      ).toEqual({ Discussed: 2, Quiet: 0 });
    });

    it("sorts by storyPoints", async () => {
      const project = await setupProject();
      await createTestCaller().story.create({
        projectId: project.id,
        name: "Low",
        storyPoints: 1,
      });
      await createTestCaller().story.create({
        projectId: project.id,
        name: "High",
        storyPoints: 10,
      });

      const list = await createTestCaller().story.list({
        projectId: project.id,
        sort: "storyPoints",
      });

      expect(list[0]?.name).toBe("High");
      expect(list[1]?.name).toBe("Low");
    });

    it("supports ascending sort direction", async () => {
      const project = await setupProject();
      await createTestCaller().story.create({
        projectId: project.id,
        name: "Low",
        storyPoints: 1,
      });
      await createTestCaller().story.create({
        projectId: project.id,
        name: "High",
        storyPoints: 10,
      });

      const list = await createTestCaller().story.list({
        projectId: project.id,
        sort: "storyPoints",
        sortDirection: "asc",
      });

      expect(list.map((story) => story.name)).toEqual(["Low", "High"]);
    });

    it("sorts by lastMovedAt instead of creation order", async () => {
      const project = await setupProject();
      await db.insert(stories).values([
        {
          projectId: project.id,
          creatorId: testSession.user.id,
          name: "Moved recently",
          createdAt: new Date("2026-01-01"),
          lastMovedAt: new Date("2026-02-01"),
        },
        {
          projectId: project.id,
          creatorId: testSession.user.id,
          name: "Created recently",
          createdAt: new Date("2026-02-01"),
          lastMovedAt: new Date("2026-01-01"),
        },
      ]);

      const list = await createTestCaller().story.list({
        projectId: project.id,
        sort: "lastMovedAt",
      });

      expect(list.map((story) => story.name)).toEqual([
        "Moved recently",
        "Created recently",
      ]);
    });
  });

  describe("getById", () => {
    it("rejects unauthenticated callers", async () => {
      await expect(
        createTestCaller(null).story.getById({
          id: "00000000-0000-0000-0000-000000000000",
        }),
      ).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    });

    it("throws NOT_FOUND if the story doesn't exist", async () => {
      await expect(
        createTestCaller().story.getById({
          id: "00000000-0000-0000-0000-000000000000",
        }),
      ).rejects.toMatchObject({ code: "NOT_FOUND" });
    });

    it("returns the story with assignees", async () => {
      const project = await setupProject();
      const story = await createTestCaller().story.create({
        projectId: project.id,
        name: "Get Me",
      });

      const fetched = await createTestCaller().story.getById({ id: story.id });
      expect(fetched.name).toBe("Get Me");
      expect(fetched.assignees).toBeDefined();
      expect(fetched.creator).toMatchObject({
        id: testSession.user.id,
        name: testSession.user.name,
      });
      expect(fetched.creator).not.toHaveProperty("email");
    });

    it("does not return a story when the route project does not match", async () => {
      const project = await setupProject();
      const otherProject = await createTestCaller().project.create({
        name: "Other project",
      });
      const story = await createTestCaller().story.create({
        projectId: project.id,
        name: "Private to its project",
      });

      await expect(
        createTestCaller().story.getById({
          id: story.id,
          projectId: otherProject.id,
        }),
      ).rejects.toMatchObject({ code: "NOT_FOUND" });
    });

    it("hides stories requested under a different project route", async () => {
      const project = await setupProject();
      const story = await createTestCaller().story.create({
        projectId: project.id,
        name: "Scoped Issue",
      });

      await expect(
        createTestCaller().story.getById({
          id: story.id,
          projectId: "00000000-0000-0000-0000-000000000000",
        }),
      ).rejects.toMatchObject({ code: "NOT_FOUND" });
    });
  });
});
