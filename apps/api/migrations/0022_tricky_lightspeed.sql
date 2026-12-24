ALTER TABLE "feedback" ADD COLUMN "also_at" integer[] DEFAULT '{}' NOT NULL;--> statement-breakpoint
ALTER TABLE "reference" ADD COLUMN "at" integer;--> statement-breakpoint
ALTER TABLE "feedback" ADD CONSTRAINT "feedback_also_at" CHECK (0 <= all ("feedback"."also_at") and 1000000 >= all ("feedback"."also_at") and cardinality("feedback"."also_at") <= 100);--> statement-breakpoint
ALTER TABLE "reference" ADD CONSTRAINT "reference_at" CHECK ("reference"."at" between 0 and 1000000);