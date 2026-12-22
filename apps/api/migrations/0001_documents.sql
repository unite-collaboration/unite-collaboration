ALTER TYPE "public"."entity_type" ADD VALUE 'document' BEFORE 'comment';--> statement-breakpoint
CREATE TABLE "body_author" (
	"entity_id" uuid NOT NULL,
	"client_id" bigint NOT NULL,
	"actor_id" uuid NOT NULL,
	"clock" integer NOT NULL,
	CONSTRAINT "body_author_entity_id_client_id_pk" PRIMARY KEY("entity_id","client_id")
);
--> statement-breakpoint
CREATE TABLE "body_update" (
	"seq" bigint PRIMARY KEY NOT NULL,
	"entity_id" uuid NOT NULL,
	"update" "bytea" NOT NULL
);
--> statement-breakpoint
CREATE TABLE "document" (
	"id" uuid PRIMARY KEY NOT NULL,
	"title" text NOT NULL
);
--> statement-breakpoint
ALTER TABLE "entity_version" DROP CONSTRAINT "entity_version_actor_id_actor_id_fk";
--> statement-breakpoint
ALTER TABLE "entity_version" ADD COLUMN "changes" jsonb;--> statement-breakpoint
ALTER TABLE "entity_version" ADD COLUMN "started_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "entity_version" ADD COLUMN "ended_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "entity_version" ADD COLUMN "body" "bytea";--> statement-breakpoint
ALTER TABLE "body_author" ADD CONSTRAINT "body_author_entity_id_entity_id_fk" FOREIGN KEY ("entity_id") REFERENCES "public"."entity"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "body_author" ADD CONSTRAINT "body_author_actor_id_actor_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."actor"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "body_update" ADD CONSTRAINT "body_update_entity_id_entity_id_fk" FOREIGN KEY ("entity_id") REFERENCES "public"."entity"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "document" ADD CONSTRAINT "document_id_entity_id_fk" FOREIGN KEY ("id") REFERENCES "public"."entity"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "body_update_entity" ON "body_update" USING btree ("entity_id");--> statement-breakpoint
-- Written by hand: carries the existing history over to the new columns.
UPDATE "entity_version" SET
	"changes" = jsonb_build_array(jsonb_build_object('actorId', "actor_id", 'fields', to_jsonb("changed"))),
	"started_at" = "at",
	"ended_at" = "at";--> statement-breakpoint
ALTER TABLE "entity_version" ALTER COLUMN "changes" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "entity_version" ALTER COLUMN "started_at" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "entity_version" ALTER COLUMN "ended_at" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "entity_version" DROP COLUMN "actor_id";--> statement-breakpoint
ALTER TABLE "entity_version" DROP COLUMN "at";--> statement-breakpoint
ALTER TABLE "entity_version" DROP COLUMN "changed";