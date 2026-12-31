CREATE TYPE "public"."category_color" AS ENUM('blue', 'teal', 'yellow', 'pink', 'green', 'violet', 'red', 'gray');--> statement-breakpoint
CREATE TYPE "public"."category_kind" AS ENUM('income', 'expense');--> statement-breakpoint
-- A value that is added to a type cannot be used in the same transaction, so the type is made anew, see 0026.
DROP TRIGGER "entity_whole" ON "entity";--> statement-breakpoint
ALTER TABLE "entity" DROP CONSTRAINT "entity_private";--> statement-breakpoint
ALTER TABLE "entity" ALTER COLUMN "type" SET DATA TYPE text;--> statement-breakpoint
ALTER TABLE "automation" ALTER COLUMN "record_type" SET DATA TYPE text;--> statement-breakpoint
ALTER TABLE "template" ALTER COLUMN "record_types" SET DATA TYPE text[];--> statement-breakpoint
DROP TYPE "public"."entity_type";--> statement-breakpoint
CREATE TYPE "public"."entity_type" AS ENUM('company', 'contact', 'opportunity', 'opportunity_contact', 'goal', 'project', 'task', 'document', 'meeting', 'attendee', 'transcript', 'idea', 'feedback', 'automation', 'run', 'reference', 'proposal', 'income', 'expense', 'invoice', 'line_item', 'category', 'design_system', 'template', 'asset', 'settings', 'conversation', 'participant', 'message', 'file', 'comment', 'view', 'notification');--> statement-breakpoint
ALTER TABLE "entity" ALTER COLUMN "type" SET DATA TYPE "public"."entity_type" USING "type"::"public"."entity_type";--> statement-breakpoint
ALTER TABLE "entity" ADD CONSTRAINT "entity_private" CHECK (case
        when "entity"."type"::text in ('conversation', 'participant', 'message', 'notification', 'view')
          then "entity"."audience" is not null
        when "entity"."type"::text in ('file', 'comment') then true
        else "entity"."audience" is null end);--> statement-breakpoint
ALTER TABLE "automation" ALTER COLUMN "record_type" SET DATA TYPE "public"."entity_type" USING "record_type"::"public"."entity_type";--> statement-breakpoint
ALTER TABLE "template" ALTER COLUMN "record_types" SET DATA TYPE "public"."entity_type"[] USING "record_types"::"public"."entity_type"[];--> statement-breakpoint
CREATE TABLE "category" (
	"id" uuid PRIMARY KEY NOT NULL,
	"title" text NOT NULL,
	"kind" "category_kind" NOT NULL,
	"color" "category_color" NOT NULL,
	"is_passed_on" boolean NOT NULL,
	"position" text COLLATE "C" NOT NULL,
	CONSTRAINT "category_named" CHECK (btrim("category"."title") <> '' and char_length("category"."title") <= 500),
	CONSTRAINT "category_placed" CHECK ("category"."position" ~ '^[A-Za-z][0-9A-Za-z]+$' and char_length("category"."position") <= 1000)
);
--> statement-breakpoint
ALTER TABLE "expense" ADD COLUMN "category_id" uuid;--> statement-breakpoint
ALTER TABLE "income" ADD COLUMN "category_id" uuid;--> statement-breakpoint
ALTER TABLE "invoice" ADD COLUMN "category_id" uuid;--> statement-breakpoint
ALTER TABLE "opportunity" ADD COLUMN "category_id" uuid;--> statement-breakpoint
ALTER TABLE "proposal" ADD COLUMN "category_id" uuid;--> statement-breakpoint
ALTER TABLE "category" ADD CONSTRAINT "category_id_entity_id_fk" FOREIGN KEY ("id") REFERENCES "public"."entity"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "expense" ADD CONSTRAINT "expense_category_id_category_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."category"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "income" ADD CONSTRAINT "income_category_id_category_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."category"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoice" ADD CONSTRAINT "invoice_category_id_category_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."category"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "opportunity" ADD CONSTRAINT "opportunity_category_id_category_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."category"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "proposal" ADD CONSTRAINT "proposal_category_id_category_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."category"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "expense_category" ON "expense" USING btree ("category_id");--> statement-breakpoint
CREATE INDEX "income_category" ON "income" USING btree ("category_id");--> statement-breakpoint
CREATE INDEX "invoice_category" ON "invoice" USING btree ("category_id");--> statement-breakpoint
CREATE INDEX "opportunity_category" ON "opportunity" USING btree ("category_id");--> statement-breakpoint
CREATE INDEX "proposal_category" ON "proposal" USING btree ("category_id");--> statement-breakpoint
-- What was fixed until now is where every workspace starts, see `defaultCategories` in the contracts. A new workspace
-- has nobody yet, and gets them together with its settings.
CREATE TEMPORARY TABLE "starting" ("id" uuid, "title" text, "kind" "category_kind", "color" "category_color", "is_passed_on" boolean, "position" text, "former" text) ON COMMIT DROP;--> statement-breakpoint
INSERT INTO "starting" VALUES
  ('00000000-0000-4000-8000-000000000101', 'Services', 'income', 'blue', false, 'a0', 'services'),
  ('00000000-0000-4000-8000-000000000102', 'Products', 'income', 'violet', false, 'a1', 'products'),
  ('00000000-0000-4000-8000-000000000103', 'Funding', 'income', 'teal', false, 'a2', 'funding'),
  ('00000000-0000-4000-8000-000000000104', 'Other', 'income', 'gray', false, 'a3', 'other'),
  ('00000000-0000-4000-8000-000000000105', 'VAT', 'income', 'gray', true, 'a4', 'vat'),
  ('00000000-0000-4000-8000-000000000201', 'Personnel', 'expense', 'blue', false, 'a0', 'personnel'),
  ('00000000-0000-4000-8000-000000000202', 'Contractors', 'expense', 'teal', false, 'a1', 'contractors'),
  ('00000000-0000-4000-8000-000000000203', 'Rent', 'expense', 'yellow', false, 'a2', 'rent'),
  ('00000000-0000-4000-8000-000000000204', 'Software', 'expense', 'violet', false, 'a3', 'software'),
  ('00000000-0000-4000-8000-000000000205', 'Equipment', 'expense', 'pink', false, 'a4', 'equipment'),
  ('00000000-0000-4000-8000-000000000206', 'Marketing', 'expense', 'red', false, 'a5', 'marketing'),
  ('00000000-0000-4000-8000-000000000207', 'Travel', 'expense', 'green', false, 'a6', 'travel'),
  ('00000000-0000-4000-8000-000000000208', 'Insurance', 'expense', 'gray', false, 'a7', 'insurance'),
  ('00000000-0000-4000-8000-000000000209', 'Taxes', 'expense', 'gray', false, 'a8', 'taxes'),
  ('00000000-0000-4000-8000-000000000210', 'Other', 'expense', 'gray', false, 'a9', 'other'),
  ('00000000-0000-4000-8000-000000000211', 'VAT', 'expense', 'gray', true, 'aA', 'vat');--> statement-breakpoint
DELETE FROM "starting" WHERE NOT EXISTS (SELECT FROM "actor");--> statement-breakpoint
INSERT INTO "entity" ("id", "type", "version", "seq", "created_by", "created_at", "updated_by", "updated_at")
  SELECT "starting"."id", 'category', 1, nextval('feed'), "maker"."id", now(), "maker"."id", now()
  FROM "starting", (SELECT coalesce((SELECT "created_by" FROM "entity" WHERE "type" = 'settings'), (SELECT "id" FROM "actor" ORDER BY "created_at" LIMIT 1)) AS "id") "maker";--> statement-breakpoint
INSERT INTO "category" ("id", "title", "kind", "color", "is_passed_on", "position")
  SELECT "id", "title", "kind", "color", "is_passed_on", "position" FROM "starting";--> statement-breakpoint
INSERT INTO "entity_version" ("entity_id", "version", "operation", "changes", "started_at", "ended_at", "data")
  SELECT "id", 1, 'create', jsonb_build_array(jsonb_build_object('actorId', "entity"."created_by", 'fields', '["title", "kind", "color", "isPassedOn", "position"]'::jsonb)), now(), now(),
    jsonb_build_object('title', "title", 'kind', "kind", 'color', "color", 'isPassedOn', "is_passed_on", 'position', "position")
  FROM "starting" JOIN "entity" USING ("id");--> statement-breakpoint
UPDATE "income" SET "category_id" = "starting"."id" FROM "starting" WHERE "kind" = 'income' AND "former" = "category"::text;--> statement-breakpoint
UPDATE "expense" SET "category_id" = "starting"."id" FROM "starting" WHERE "kind" = 'expense' AND "former" = "category"::text;--> statement-breakpoint
-- An invoice stands for what was planned, so it is of the same category.
UPDATE "invoice" SET "category_id" = "income"."category_id" FROM "income" WHERE "income"."id" = "invoice"."income_id";--> statement-breakpoint
-- Saved views that show only one of them.
UPDATE "view" SET "link" = replace("link", 'only=' || "former", 'only=' || "starting"."id") FROM "starting"
  WHERE "link" ~ ('^/' || CASE "kind" WHEN 'income' THEN 'income' ELSE 'expenses' END || '\?(.*&)?only=' || "former" || '(&|$)');--> statement-breakpoint
CREATE CONSTRAINT TRIGGER "entity_whole" AFTER INSERT OR UPDATE OF "type" ON "entity"
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION "check_whole"();--> statement-breakpoint
CREATE CONSTRAINT TRIGGER "category_whole" AFTER DELETE ON "category"
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION "check_whole"();--> statement-breakpoint
CREATE TRIGGER "category_types" BEFORE INSERT OR UPDATE OF "id" ON "category"
  FOR EACH ROW EXECUTE FUNCTION "check_types"('id', 'category');--> statement-breakpoint
ALTER TABLE "expense" DROP COLUMN "category";--> statement-breakpoint
ALTER TABLE "income" DROP COLUMN "category";--> statement-breakpoint
DROP TYPE "public"."expense_category";--> statement-breakpoint
DROP TYPE "public"."income_category";