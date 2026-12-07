CREATE TYPE "public"."issue_close_reason" AS ENUM('completed', 'not_planned');--> statement-breakpoint
CREATE TABLE "story_rollover" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"storyId" uuid NOT NULL,
	"projectId" uuid NOT NULL,
	"fromSprint" varchar(8) NOT NULL,
	"toSprint" varchar(8) NOT NULL,
	"rolledAt" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "story" ADD COLUMN "closedAt" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "story" ADD COLUMN "closeReason" "issue_close_reason";--> statement-breakpoint
ALTER TABLE "story_rollover" ADD CONSTRAINT "story_rollover_storyId_story_id_fk" FOREIGN KEY ("storyId") REFERENCES "public"."story"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "story_rollover" ADD CONSTRAINT "story_rollover_projectId_project_id_fk" FOREIGN KEY ("projectId") REFERENCES "public"."project"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "story_rollover_story_idx" ON "story_rollover" USING btree ("storyId");--> statement-breakpoint
CREATE INDEX "story_rollover_project_idx" ON "story_rollover" USING btree ("projectId");