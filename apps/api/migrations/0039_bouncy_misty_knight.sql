ALTER TABLE "account" DROP CONSTRAINT "account_refreshed";--> statement-breakpoint
ALTER TABLE "account" DROP COLUMN "refresh_token";--> statement-breakpoint
ALTER TABLE "account" DROP COLUMN "permissions";--> statement-breakpoint
ALTER TABLE "account" DROP COLUMN "shares_correspondence";