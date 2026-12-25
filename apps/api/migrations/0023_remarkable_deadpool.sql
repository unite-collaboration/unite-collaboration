ALTER TABLE "task" ADD COLUMN "parent_id" uuid;--> statement-breakpoint
ALTER TABLE "task" ADD CONSTRAINT "task_parent_id_task_id_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."task"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "task_parent" ON "task" USING btree ("parent_id");--> statement-breakpoint
ALTER TABLE "task" ADD CONSTRAINT "task_inside" CHECK ("task"."parent_id" is null or ("task"."project_id" is null and "task"."parent_id" <> "task"."id"));