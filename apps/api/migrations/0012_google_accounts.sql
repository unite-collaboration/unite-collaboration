ALTER TABLE "confirmation" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "invitation" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "passkey" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
DROP TABLE "confirmation" CASCADE;--> statement-breakpoint
DROP TABLE "invitation" CASCADE;--> statement-breakpoint
DROP TABLE "passkey" CASCADE;--> statement-breakpoint
ALTER TABLE "account" ADD COLUMN "google_id" text;--> statement-breakpoint
ALTER TABLE "account" ADD COLUMN "refresh_token" text;--> statement-breakpoint
ALTER TABLE "account" ADD COLUMN "permissions" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "account" DROP COLUMN "password_hash";--> statement-breakpoint
-- A new password had signed these out. Without the column, they would be signed in again.
DELETE FROM "session" WHERE "signed_out_at" IS NOT NULL;--> statement-breakpoint
ALTER TABLE "session" DROP COLUMN "signed_out_at";--> statement-breakpoint
ALTER TABLE "account" ADD CONSTRAINT "account_google_id_unique" UNIQUE("google_id");--> statement-breakpoint
ALTER TABLE "account" ADD CONSTRAINT "account_refreshed" CHECK ("account"."refresh_token" is null or "account"."google_id" is not null);--> statement-breakpoint
DROP TYPE "public"."confirmation_purpose";