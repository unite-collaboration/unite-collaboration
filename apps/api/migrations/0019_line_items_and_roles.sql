ALTER TABLE "line_item" ADD COLUMN "max_quantity" double precision;--> statement-breakpoint
ALTER TABLE "line_item" ADD COLUMN "rhythm" "payment_rhythm";--> statement-breakpoint
ALTER TABLE "opportunity_contact" ADD COLUMN "roles" "contact_role"[] DEFAULT '{}' NOT NULL;--> statement-breakpoint
ALTER TABLE "line_item" ADD CONSTRAINT "line_item_max_quantity" CHECK ("line_item"."max_quantity" between 0 and 1e9);