-- Only possible if the clock of the server was set back.
UPDATE "entity" SET "updated_at" = "created_at" WHERE "updated_at" < "created_at";--> statement-breakpoint
SET CONSTRAINTS ALL IMMEDIATE;--> statement-breakpoint
ALTER TABLE "entity" ADD CONSTRAINT "entity_dated" CHECK ("entity"."updated_at" >= "entity"."created_at");