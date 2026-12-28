ALTER TABLE "account" ADD COLUMN "company" text;--> statement-breakpoint
ALTER TABLE "account" ADD COLUMN "is_former" boolean DEFAULT false NOT NULL;