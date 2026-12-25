ALTER TABLE "goal" DROP CONSTRAINT "goal_fits";--> statement-breakpoint
ALTER TABLE "goal" ADD COLUMN "summary" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "goal" ADD CONSTRAINT "goal_fits" CHECK (char_length("goal"."measured_by") <= 500 and char_length("goal"."summary") <= 5000);