ALTER TABLE "settings" DROP CONSTRAINT "settings_color";--> statement-breakpoint
ALTER TABLE "settings" DROP CONSTRAINT "settings_logo_id_file_id_fk";
--> statement-breakpoint
ALTER TABLE "settings" DROP COLUMN "logo_id";--> statement-breakpoint
ALTER TABLE "settings" DROP COLUMN "color";