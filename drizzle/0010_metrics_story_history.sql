CREATE TYPE "public"."story_history_kind" AS ENUM('baseline', 'created', 'updated', 'closed', 'reopened', 'rolled_over', 'sprint_cleared', 'unassigned');--> statement-breakpoint
CREATE TABLE "story_history" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "story_history_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"storyId" uuid NOT NULL,
	"projectId" uuid NOT NULL,
	"kind" "story_history_kind" NOT NULL,
	"actorId" text,
	"recordedAt" timestamp with time zone NOT NULL,
	"column" varchar(50) NOT NULL,
	"sprintNumber" varchar(8),
	"storyPoints" integer,
	"assigneeIds" text[] NOT NULL,
	"closeReason" "issue_close_reason"
);
--> statement-breakpoint
ALTER TABLE "project" ADD COLUMN "historyStartedAt" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "story_history" ADD CONSTRAINT "story_history_storyId_story_id_fk" FOREIGN KEY ("storyId") REFERENCES "public"."story"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "story_history" ADD CONSTRAINT "story_history_projectId_project_id_fk" FOREIGN KEY ("projectId") REFERENCES "public"."project"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "story_history" ADD CONSTRAINT "story_history_actorId_user_id_fk" FOREIGN KEY ("actorId") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "story_history_project_idx" ON "story_history" USING btree ("projectId","recordedAt");--> statement-breakpoint
CREATE INDEX "story_history_story_idx" ON "story_history" USING btree ("storyId");--> statement-breakpoint
-- Existing projects only have history from now on; earlier sprints show as unavailable.
UPDATE "project" SET "historyStartedAt" = now();--> statement-breakpoint
-- Record every existing issue's current state as the starting point for its history.
INSERT INTO "story_history" ("storyId", "projectId", "kind", "recordedAt", "column", "sprintNumber", "storyPoints", "assigneeIds", "closeReason")
SELECT
	s."id",
	s."projectId",
	'baseline',
	now(),
	s."column",
	s."sprintNumber",
	s."storyPoints",
	COALESCE(
		(SELECT array_agg(a."userId" ORDER BY a."userId") FROM "story_assignees" a WHERE a."storyId" = s."id"),
		'{}'
	),
	s."closeReason"
FROM "story" s;
