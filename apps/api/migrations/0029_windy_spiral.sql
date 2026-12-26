CREATE TYPE "public"."task_rhythm" AS ENUM('every_day', 'weekly', 'biweekly', 'monthly', 'quarterly', 'yearly');--> statement-breakpoint
ALTER TABLE "task" DROP CONSTRAINT "task_inside";--> statement-breakpoint
ALTER TABLE "task" ADD COLUMN "rhythm" "task_rhythm";--> statement-breakpoint
ALTER TABLE "task" ADD COLUMN "previous_id" uuid;--> statement-breakpoint
ALTER TABLE "task" ADD CONSTRAINT "task_previous_id_task_id_fk" FOREIGN KEY ("previous_id") REFERENCES "public"."task"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "task_previous" ON "task" USING btree ("previous_id");--> statement-breakpoint
ALTER TABLE "task" ADD CONSTRAINT "task_inside" CHECK ("task"."parent_id" is null or ("task"."project_id" is null and "task"."rhythm" is null and "task"."parent_id" <> "task"."id"));