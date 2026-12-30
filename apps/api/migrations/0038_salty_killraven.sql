ALTER TYPE "public"."request_state" ADD VALUE 'cancelled';--> statement-breakpoint
ALTER TABLE "automation" DROP COLUMN "after_claude";--> statement-breakpoint
ALTER TABLE "automation" DROP COLUMN "asks_first";--> statement-breakpoint
ALTER TABLE "meeting" DROP COLUMN "ends_at";