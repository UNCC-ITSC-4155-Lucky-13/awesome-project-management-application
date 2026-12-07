-- Done now means closed. Close open issues that are already in Done, as
-- completed when they were last moved, and move closed issues into Done.
-- Metrics already count Done as completed unless it was closed as not planned,
-- so story history needs no new snapshots.
UPDATE "story"
SET "closedAt" = "lastMovedAt", "closeReason" = 'completed'
WHERE "column" = 'done' AND "closedAt" IS NULL;
--> statement-breakpoint
UPDATE "story"
SET "column" = 'done'
WHERE "closedAt" IS NOT NULL AND "column" <> 'done';
