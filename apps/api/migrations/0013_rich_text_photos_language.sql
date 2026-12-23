CREATE TYPE "public"."language" AS ENUM('en', 'de');--> statement-breakpoint
CREATE TABLE "actor_photo" (
	"actor_id" uuid NOT NULL,
	"is_own" boolean NOT NULL,
	"image" "bytea" NOT NULL,
	"version" text NOT NULL,
	CONSTRAINT "actor_photo_actor_id_is_own_pk" PRIMARY KEY("actor_id","is_own")
);
--> statement-breakpoint
CREATE TABLE "former_note" (
	"entity_id" uuid PRIMARY KEY NOT NULL,
	"text" text NOT NULL
);
--> statement-breakpoint
ALTER TABLE "company" DROP CONSTRAINT "company_fits";--> statement-breakpoint
ALTER TABLE "contact" DROP CONSTRAINT "contact_fits";--> statement-breakpoint
ALTER TABLE "opportunity" DROP CONSTRAINT "opportunity_fits";--> statement-breakpoint
ALTER TABLE "payment" DROP CONSTRAINT "payment_fits";--> statement-breakpoint
ALTER TABLE "project" DROP CONSTRAINT "project_fits";--> statement-breakpoint
ALTER TABLE "recurring_payment" DROP CONSTRAINT "recurring_payment_fits";--> statement-breakpoint
ALTER TABLE "task" DROP CONSTRAINT "task_fits";--> statement-breakpoint
ALTER TABLE "account" ADD COLUMN "language" "language" DEFAULT 'en' NOT NULL;--> statement-breakpoint
ALTER TABLE "actor_photo" ADD CONSTRAINT "actor_photo_actor_id_actor_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."actor"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "former_note" ADD CONSTRAINT "former_note_entity_id_entity_id_fk" FOREIGN KEY ("entity_id") REFERENCES "public"."entity"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
-- Notes become a text like that of a document. SQL cannot write one, so the server does it when it starts.
INSERT INTO "former_note" ("entity_id", "text")
  SELECT "id", "notes" FROM "company" WHERE btrim("notes") <> ''
  UNION ALL SELECT "id", "notes" FROM "contact" WHERE btrim("notes") <> ''
  UNION ALL SELECT "id", "notes" FROM "opportunity" WHERE btrim("notes") <> ''
  UNION ALL SELECT "id", "notes" FROM "payment" WHERE btrim("notes") <> ''
  UNION ALL SELECT "id", "notes" FROM "project" WHERE btrim("notes") <> ''
  UNION ALL SELECT "id", "notes" FROM "recurring_payment" WHERE btrim("notes") <> ''
  UNION ALL SELECT "id", "notes" FROM "task" WHERE btrim("notes") <> '';--> statement-breakpoint
-- The keys above are checked right away, because the tables are altered next.
SET CONSTRAINTS ALL IMMEDIATE;--> statement-breakpoint
ALTER TABLE "company" DROP COLUMN "notes";--> statement-breakpoint
ALTER TABLE "contact" DROP COLUMN "notes";--> statement-breakpoint
ALTER TABLE "opportunity" DROP COLUMN "notes";--> statement-breakpoint
ALTER TABLE "payment" DROP COLUMN "notes";--> statement-breakpoint
ALTER TABLE "project" DROP COLUMN "notes";--> statement-breakpoint
ALTER TABLE "recurring_payment" DROP COLUMN "notes";--> statement-breakpoint
ALTER TABLE "task" DROP COLUMN "notes";--> statement-breakpoint
ALTER TABLE "company" ADD CONSTRAINT "company_fits" CHECK (char_length("company"."website") <= 500 and char_length("company"."email") <= 500 and char_length("company"."phone") <= 500 and char_length("company"."address") <= 500 and char_length("company"."vat_id") <= 500);--> statement-breakpoint
ALTER TABLE "contact" ADD CONSTRAINT "contact_fits" CHECK (char_length("contact"."role") <= 500 and char_length("contact"."email") <= 500 and char_length("contact"."phone") <= 500);--> statement-breakpoint
DROP TRIGGER "body_update_types" ON "body_update";--> statement-breakpoint
DROP TRIGGER "body_author_types" ON "body_author";--> statement-breakpoint
CREATE TRIGGER "body_update_types" BEFORE INSERT OR UPDATE OF "entity_id" ON "body_update"
  FOR EACH ROW EXECUTE FUNCTION "check_types"('entity_id', 'document,meeting,proposal,company,contact,opportunity,project,task,recurring_payment,payment');--> statement-breakpoint
CREATE TRIGGER "body_author_types" BEFORE INSERT OR UPDATE OF "entity_id" ON "body_author"
  FOR EACH ROW EXECUTE FUNCTION "check_types"('entity_id', 'document,meeting,proposal,company,contact,opportunity,project,task,recurring_payment,payment');
