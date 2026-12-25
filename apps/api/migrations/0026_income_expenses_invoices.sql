CREATE TYPE "public"."expense_category" AS ENUM('personnel', 'contractors', 'rent', 'software', 'equipment', 'marketing', 'travel', 'insurance', 'taxes', 'vat', 'other');--> statement-breakpoint
CREATE TYPE "public"."income_category" AS ENUM('services', 'products', 'funding', 'vat', 'other');--> statement-breakpoint
CREATE TYPE "public"."invoice_kind" AS ENUM('invoice', 'advance', 'cancellation');--> statement-breakpoint
CREATE TYPE "public"."invoice_language" AS ENUM('de', 'en');--> statement-breakpoint
CREATE TYPE "public"."invoice_status" AS ENUM('draft', 'issued', 'paid', 'cancelled');--> statement-breakpoint
CREATE TYPE "public"."tax_case" AS ENUM('standard', 'reverse_charge', 'intra_community', 'export', 'outside', 'small_business');--> statement-breakpoint
CREATE TABLE "expense" (
	"id" uuid PRIMARY KEY NOT NULL,
	"title" text NOT NULL,
	"amount" bigint NOT NULL,
	"tax" bigint NOT NULL,
	"due_on" date NOT NULL,
	"paid_on" date,
	"rhythm" "payment_rhythm",
	"ends_on" date,
	"settled_until" date,
	"recurring_on" date,
	"probability" integer NOT NULL,
	"company_id" uuid,
	"contact_id" uuid,
	"project_id" uuid,
	"category" "expense_category",
	"recurring_id" uuid,
	"billed_on" date,
	"reference" text NOT NULL,
	CONSTRAINT "expense_named" CHECK (btrim("expense"."title") <> '' and char_length("expense"."title") <= 500),
	CONSTRAINT "expense_days" CHECK ("expense"."due_on" between '1000-01-01' and '9999-12-31' and "expense"."paid_on" between '1000-01-01' and '9999-12-31' and "expense"."ends_on" between '1000-01-01' and '9999-12-31' and "expense"."settled_until" between '1000-01-01' and '9999-12-31' and "expense"."recurring_on" between '1000-01-01' and '9999-12-31'),
	CONSTRAINT "expense_amount" CHECK ("expense"."amount" between 0 and 1e13),
	CONSTRAINT "expense_tax" CHECK ("expense"."tax" between 0 and 1e13),
	CONSTRAINT "expense_percent" CHECK ("expense"."probability" between 0 and 100),
	CONSTRAINT "expense_date" CHECK ("expense"."recurring_id" is null or "expense"."recurring_on" is not null),
	CONSTRAINT "expense_rhythm" CHECK (case when "expense"."rhythm" is null then "expense"."ends_on" is null and "expense"."settled_until" is null
      else "expense"."paid_on" is null end),
	CONSTRAINT "expense_fits" CHECK (char_length("expense"."reference") <= 500),
	CONSTRAINT "expense_billed" CHECK ("expense"."billed_on" between '1000-01-01' and '9999-12-31')
);--> statement-breakpoint
CREATE TABLE "income" (
	"id" uuid PRIMARY KEY NOT NULL,
	"title" text NOT NULL,
	"amount" bigint NOT NULL,
	"tax" bigint NOT NULL,
	"due_on" date NOT NULL,
	"paid_on" date,
	"rhythm" "payment_rhythm",
	"ends_on" date,
	"settled_until" date,
	"recurring_on" date,
	"probability" integer NOT NULL,
	"company_id" uuid,
	"contact_id" uuid,
	"project_id" uuid,
	"category" "income_category",
	"recurring_id" uuid,
	"proposal_id" uuid,
	CONSTRAINT "income_named" CHECK (btrim("income"."title") <> '' and char_length("income"."title") <= 500),
	CONSTRAINT "income_days" CHECK ("income"."due_on" between '1000-01-01' and '9999-12-31' and "income"."paid_on" between '1000-01-01' and '9999-12-31' and "income"."ends_on" between '1000-01-01' and '9999-12-31' and "income"."settled_until" between '1000-01-01' and '9999-12-31' and "income"."recurring_on" between '1000-01-01' and '9999-12-31'),
	CONSTRAINT "income_amount" CHECK ("income"."amount" between 0 and 1e13),
	CONSTRAINT "income_tax" CHECK ("income"."tax" between 0 and 1e13),
	CONSTRAINT "income_percent" CHECK ("income"."probability" between 0 and 100),
	CONSTRAINT "income_date" CHECK ("income"."recurring_id" is null or "income"."recurring_on" is not null),
	CONSTRAINT "income_rhythm" CHECK (case when "income"."rhythm" is null then "income"."ends_on" is null and "income"."settled_until" is null
      else "income"."paid_on" is null end)
);--> statement-breakpoint
CREATE TABLE "invoice" (
	"id" uuid PRIMARY KEY NOT NULL,
	"title" text NOT NULL,
	"number" text,
	"status" "invoice_status" NOT NULL,
	"kind" "invoice_kind" NOT NULL,
	"company_id" uuid,
	"contact_id" uuid,
	"project_id" uuid,
	"proposal_id" uuid,
	"income_id" uuid,
	"income_on" date,
	"final_id" uuid,
	"cancels_id" uuid,
	"served_from" date,
	"served_until" date,
	"tax_case" "tax_case" NOT NULL,
	"discount" double precision NOT NULL,
	"payment_days" integer NOT NULL,
	"reference" text NOT NULL,
	"language" "invoice_language" NOT NULL,
	"text" text NOT NULL,
	"issued_on" date,
	"due_on" date,
	"sent_on" date,
	"payments" jsonb NOT NULL,
	"issued" jsonb,
	CONSTRAINT "invoice_number_unique" UNIQUE("number"),
	CONSTRAINT "invoice_named" CHECK (btrim("invoice"."title") <> '' and char_length("invoice"."title") <= 500),
	CONSTRAINT "invoice_fits" CHECK (char_length("invoice"."number") <= 500 and char_length("invoice"."reference") <= 500 and char_length("invoice"."text") <= 5000),
	CONSTRAINT "invoice_days" CHECK ("invoice"."income_on" between '1000-01-01' and '9999-12-31' and "invoice"."served_from" between '1000-01-01' and '9999-12-31' and "invoice"."served_until" between '1000-01-01' and '9999-12-31' and "invoice"."issued_on" between '1000-01-01' and '9999-12-31' and "invoice"."due_on" between '1000-01-01' and '9999-12-31' and "invoice"."sent_on" between '1000-01-01' and '9999-12-31'),
	CONSTRAINT "invoice_percent" CHECK ("invoice"."discount" between 0 and 100),
	CONSTRAINT "invoice_payment_days" CHECK ("invoice"."payment_days" between 0 and 365),
	CONSTRAINT "invoice_issued" CHECK (("invoice"."status" <> 'draft') = (num_nonnulls("invoice"."number", "invoice"."issued_on", "invoice"."due_on", "invoice"."issued") = 4)
        and ("invoice"."status" <> 'draft' or num_nonnulls("invoice"."number", "invoice"."issued_on", "invoice"."due_on", "invoice"."issued") = 0))
);--> statement-breakpoint
-- What comes in and what goes out are two kinds of records now, each once or again and again. All of them keep their
-- ids, and with them their texts, comments and files. What was in the bank is not entered any more, so it goes.
DROP TRIGGER "entity_whole" ON "entity";--> statement-breakpoint
ALTER TABLE "entity" DROP CONSTRAINT "entity_private";--> statement-breakpoint
ALTER TABLE "entity" ALTER COLUMN "type" SET DATA TYPE text;--> statement-breakpoint
UPDATE "entity" SET "type" = CASE "direction" WHEN 'in' THEN 'income' ELSE 'expense' END
  FROM "recurring_payment" WHERE "recurring_payment"."id" = "entity"."id";--> statement-breakpoint
UPDATE "entity" SET "type" = CASE "direction" WHEN 'in' THEN 'income' ELSE 'expense' END
  FROM "payment" WHERE "payment"."id" = "entity"."id";--> statement-breakpoint
INSERT INTO "income" ("id", "title", "category", "amount", "tax", "due_on", "rhythm", "ends_on", "settled_until", "probability", "company_id", "contact_id", "project_id", "proposal_id")
  SELECT "id", "title", CASE WHEN "category" IS NULL THEN NULL WHEN "category" = 'funding' THEN 'funding' ELSE 'other' END::"income_category", "amount", 0, "starts_on", "rhythm", "ends_on", "settled_until", "probability", "company_id", "contact_id", "project_id", "proposal_id"
  FROM "recurring_payment" WHERE "direction" = 'in';--> statement-breakpoint
-- A single date can only stand for one of the same kind.
INSERT INTO "income" ("id", "title", "category", "amount", "tax", "due_on", "paid_on", "recurring_id", "recurring_on", "probability", "company_id", "contact_id", "project_id", "proposal_id")
  SELECT "id", "title", CASE WHEN "category" IS NULL THEN NULL WHEN "category" = 'funding' THEN 'funding' ELSE 'other' END::"income_category", "amount", 0, "due_on", "paid_on", "same"."found", CASE WHEN "same"."found" IS NOT NULL THEN "recurring_on" END, "probability", "company_id", "contact_id", "project_id", "proposal_id"
  FROM "payment" LEFT JOIN (SELECT "id" AS "found" FROM "recurring_payment" WHERE "direction" = 'in') "same" ON "same"."found" = "recurring_id"
  WHERE "direction" = 'in';--> statement-breakpoint
INSERT INTO "expense" ("id", "title", "category", "amount", "tax", "due_on", "rhythm", "ends_on", "settled_until", "probability", "company_id", "contact_id", "project_id", "reference")
  SELECT "id", "title", CASE WHEN "category" = 'funding' THEN 'other' ELSE "category"::text END::"expense_category", "amount", 0, "starts_on", "rhythm", "ends_on", "settled_until", "probability", "company_id", "contact_id", "project_id", ''
  FROM "recurring_payment" WHERE "direction" = 'out';--> statement-breakpoint
-- A single date can only stand for one of the same kind.
INSERT INTO "expense" ("id", "title", "category", "amount", "tax", "due_on", "paid_on", "recurring_id", "recurring_on", "probability", "company_id", "contact_id", "project_id", "reference")
  SELECT "id", "title", CASE WHEN "category" = 'funding' THEN 'other' ELSE "category"::text END::"expense_category", "amount", 0, "due_on", "paid_on", "same"."found", CASE WHEN "same"."found" IS NOT NULL THEN "recurring_on" END, "probability", "company_id", "contact_id", "project_id", ''
  FROM "payment" LEFT JOIN (SELECT "id" AS "found" FROM "recurring_payment" WHERE "direction" = 'out') "same" ON "same"."found" = "recurring_id"
  WHERE "direction" = 'out';--> statement-breakpoint
DROP TABLE "balance";--> statement-breakpoint
DROP TABLE "payment";--> statement-breakpoint
DROP TABLE "recurring_payment";--> statement-breakpoint
INSERT INTO "erased" ("id", "seq") SELECT "id", nextval('feed') FROM "entity" WHERE "type" = 'balance';--> statement-breakpoint
DELETE FROM "entity" WHERE "type" = 'balance';--> statement-breakpoint
DROP TYPE "public"."payment_category";--> statement-breakpoint
DROP TYPE "public"."payment_direction";--> statement-breakpoint
DROP TYPE "public"."entity_type";--> statement-breakpoint
CREATE TYPE "public"."entity_type" AS ENUM('company', 'contact', 'opportunity', 'opportunity_contact', 'goal', 'project', 'task', 'document', 'meeting', 'attendee', 'transcript', 'idea', 'feedback', 'reference', 'proposal', 'income', 'expense', 'invoice', 'line_item', 'settings', 'conversation', 'participant', 'message', 'file', 'comment', 'notification');--> statement-breakpoint
ALTER TABLE "entity" ALTER COLUMN "type" SET DATA TYPE "public"."entity_type" USING "type"::"public"."entity_type";--> statement-breakpoint
ALTER TABLE "entity" ADD CONSTRAINT "entity_private" CHECK (case
        when "entity"."type" in ('conversation', 'participant', 'message', 'notification')
          then "entity"."audience" is not null
        when "entity"."type" in ('file', 'comment') then true
        else "entity"."audience" is null end);--> statement-breakpoint
ALTER TABLE "contact" DROP CONSTRAINT "contact_fits";--> statement-breakpoint
ALTER TABLE "settings" DROP CONSTRAINT "settings_number";--> statement-breakpoint
ALTER TABLE "line_item" ALTER COLUMN "proposal_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "company" ADD COLUMN "country" text DEFAULT 'AT' NOT NULL;--> statement-breakpoint
ALTER TABLE "contact" ADD COLUMN "address" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "contact" ADD COLUMN "country" text DEFAULT 'AT' NOT NULL;--> statement-breakpoint
ALTER TABLE "contact" ADD COLUMN "vat_id" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "line_item" ADD COLUMN "invoice_id" uuid;--> statement-breakpoint
ALTER TABLE "settings" ADD COLUMN "company_name" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "settings" ADD COLUMN "company_address" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "settings" ADD COLUMN "company_country" text DEFAULT 'AT' NOT NULL;--> statement-breakpoint
ALTER TABLE "settings" ADD COLUMN "vat_id" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "settings" ADD COLUMN "tax_number" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "settings" ADD COLUMN "register_number" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "settings" ADD COLUMN "register_court" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "settings" ADD COLUMN "iban" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "settings" ADD COLUMN "bic" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "settings" ADD COLUMN "invoice_email" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "settings" ADD COLUMN "phone" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "settings" ADD COLUMN "website" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "settings" ADD COLUMN "small_business" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "settings" ADD COLUMN "payment_days" integer DEFAULT 14 NOT NULL;--> statement-breakpoint
ALTER TABLE "settings" ADD COLUMN "invoice_prefix" text DEFAULT '{year}-' NOT NULL;--> statement-breakpoint
ALTER TABLE "settings" ADD COLUMN "next_invoice_number" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "settings" ADD COLUMN "invoice_footer" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "expense" ADD CONSTRAINT "expense_id_entity_id_fk" FOREIGN KEY ("id") REFERENCES "public"."entity"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "expense" ADD CONSTRAINT "expense_company_id_company_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."company"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "expense" ADD CONSTRAINT "expense_contact_id_contact_id_fk" FOREIGN KEY ("contact_id") REFERENCES "public"."contact"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "expense" ADD CONSTRAINT "expense_project_id_project_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."project"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "expense" ADD CONSTRAINT "expense_recurring_id_expense_id_fk" FOREIGN KEY ("recurring_id") REFERENCES "public"."expense"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "income" ADD CONSTRAINT "income_id_entity_id_fk" FOREIGN KEY ("id") REFERENCES "public"."entity"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "income" ADD CONSTRAINT "income_company_id_company_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."company"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "income" ADD CONSTRAINT "income_contact_id_contact_id_fk" FOREIGN KEY ("contact_id") REFERENCES "public"."contact"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "income" ADD CONSTRAINT "income_project_id_project_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."project"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "income" ADD CONSTRAINT "income_recurring_id_income_id_fk" FOREIGN KEY ("recurring_id") REFERENCES "public"."income"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "income" ADD CONSTRAINT "income_proposal_id_proposal_id_fk" FOREIGN KEY ("proposal_id") REFERENCES "public"."proposal"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoice" ADD CONSTRAINT "invoice_id_entity_id_fk" FOREIGN KEY ("id") REFERENCES "public"."entity"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoice" ADD CONSTRAINT "invoice_company_id_company_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."company"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoice" ADD CONSTRAINT "invoice_contact_id_contact_id_fk" FOREIGN KEY ("contact_id") REFERENCES "public"."contact"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoice" ADD CONSTRAINT "invoice_project_id_project_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."project"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoice" ADD CONSTRAINT "invoice_proposal_id_proposal_id_fk" FOREIGN KEY ("proposal_id") REFERENCES "public"."proposal"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoice" ADD CONSTRAINT "invoice_income_id_income_id_fk" FOREIGN KEY ("income_id") REFERENCES "public"."income"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoice" ADD CONSTRAINT "invoice_final_id_invoice_id_fk" FOREIGN KEY ("final_id") REFERENCES "public"."invoice"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoice" ADD CONSTRAINT "invoice_cancels_id_invoice_id_fk" FOREIGN KEY ("cancels_id") REFERENCES "public"."invoice"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "expense_recurring" ON "expense" USING btree ("recurring_id","recurring_on");--> statement-breakpoint
CREATE INDEX "expense_company" ON "expense" USING btree ("company_id");--> statement-breakpoint
CREATE INDEX "expense_contact" ON "expense" USING btree ("contact_id");--> statement-breakpoint
CREATE INDEX "expense_project" ON "expense" USING btree ("project_id");--> statement-breakpoint
CREATE INDEX "income_recurring" ON "income" USING btree ("recurring_id","recurring_on");--> statement-breakpoint
CREATE INDEX "income_company" ON "income" USING btree ("company_id");--> statement-breakpoint
CREATE INDEX "income_contact" ON "income" USING btree ("contact_id");--> statement-breakpoint
CREATE INDEX "income_project" ON "income" USING btree ("project_id");--> statement-breakpoint
CREATE INDEX "income_proposal" ON "income" USING btree ("proposal_id");--> statement-breakpoint
CREATE INDEX "invoice_company" ON "invoice" USING btree ("company_id");--> statement-breakpoint
CREATE INDEX "invoice_contact" ON "invoice" USING btree ("contact_id");--> statement-breakpoint
CREATE INDEX "invoice_project" ON "invoice" USING btree ("project_id");--> statement-breakpoint
CREATE INDEX "invoice_proposal" ON "invoice" USING btree ("proposal_id");--> statement-breakpoint
CREATE INDEX "invoice_income" ON "invoice" USING btree ("income_id");--> statement-breakpoint
CREATE INDEX "invoice_final" ON "invoice" USING btree ("final_id");--> statement-breakpoint
CREATE INDEX "invoice_cancels" ON "invoice" USING btree ("cancels_id");--> statement-breakpoint
ALTER TABLE "line_item" ADD CONSTRAINT "line_item_invoice_id_invoice_id_fk" FOREIGN KEY ("invoice_id") REFERENCES "public"."invoice"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "line_item_invoice" ON "line_item" USING btree ("invoice_id");--> statement-breakpoint
ALTER TABLE "company" ADD CONSTRAINT "company_country" CHECK ("company"."country" ~ '^[A-Z]{2}$');--> statement-breakpoint
ALTER TABLE "contact" ADD CONSTRAINT "contact_country" CHECK ("contact"."country" ~ '^[A-Z]{2}$');--> statement-breakpoint
ALTER TABLE "contact" ADD CONSTRAINT "contact_fits" CHECK (char_length("contact"."role") <= 500 and char_length("contact"."email") <= 500 and char_length("contact"."phone") <= 500 and char_length("contact"."address") <= 500 and char_length("contact"."vat_id") <= 500);--> statement-breakpoint
ALTER TABLE "line_item" ADD CONSTRAINT "line_item_of_one" CHECK (num_nonnulls("line_item"."proposal_id", "line_item"."invoice_id") = 1);--> statement-breakpoint
ALTER TABLE "settings" ADD CONSTRAINT "settings_country" CHECK ("settings"."company_country" ~ '^[A-Z]{2}$');--> statement-breakpoint
ALTER TABLE "settings" ADD CONSTRAINT "settings_payment_days" CHECK ("settings"."payment_days" between 0 and 365);--> statement-breakpoint
ALTER TABLE "settings" ADD CONSTRAINT "settings_fits" CHECK (char_length("settings"."company_name") <= 500 and char_length("settings"."company_address") <= 500 and char_length("settings"."vat_id") <= 500 and char_length("settings"."tax_number") <= 500 and char_length("settings"."register_number") <= 500 and char_length("settings"."register_court") <= 500 and char_length("settings"."iban") <= 500 and char_length("settings"."bic") <= 500 and char_length("settings"."invoice_email") <= 500 and char_length("settings"."phone") <= 500 and char_length("settings"."website") <= 500 and char_length("settings"."invoice_prefix") <= 50 and char_length("settings"."invoice_footer") <= 1000);--> statement-breakpoint
ALTER TABLE "settings" ADD CONSTRAINT "settings_number" CHECK ("settings"."next_proposal_number" > 0 and "settings"."next_invoice_number" > 0);--> statement-breakpoint
CREATE CONSTRAINT TRIGGER "entity_whole" AFTER INSERT OR UPDATE OF "type" ON "entity"
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION "check_whole"();--> statement-breakpoint
CREATE CONSTRAINT TRIGGER "income_whole" AFTER DELETE ON "income"
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION "check_whole"();--> statement-breakpoint
CREATE TRIGGER "income_types" BEFORE INSERT OR UPDATE OF "id" ON "income"
  FOR EACH ROW EXECUTE FUNCTION "check_types"('id', 'income');--> statement-breakpoint
CREATE CONSTRAINT TRIGGER "expense_whole" AFTER DELETE ON "expense"
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION "check_whole"();--> statement-breakpoint
CREATE TRIGGER "expense_types" BEFORE INSERT OR UPDATE OF "id" ON "expense"
  FOR EACH ROW EXECUTE FUNCTION "check_types"('id', 'expense');--> statement-breakpoint
CREATE CONSTRAINT TRIGGER "invoice_whole" AFTER DELETE ON "invoice"
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION "check_whole"();--> statement-breakpoint
CREATE TRIGGER "invoice_types" BEFORE INSERT OR UPDATE OF "id" ON "invoice"
  FOR EACH ROW EXECUTE FUNCTION "check_types"('id', 'invoice');--> statement-breakpoint
-- What can point to them, see 0004. An invoice has no text of its own.
DROP TRIGGER "task_types" ON "task";--> statement-breakpoint
CREATE TRIGGER "task_types" BEFORE INSERT OR UPDATE OF "id", "about_id" ON "task"
  FOR EACH ROW EXECUTE FUNCTION "check_types"('id', 'task', 'about_id', 'company,contact,opportunity,proposal,meeting,document,income,expense,invoice,goal,idea,feedback');--> statement-breakpoint
DROP TRIGGER "document_types" ON "document";--> statement-breakpoint
CREATE TRIGGER "document_types" BEFORE INSERT OR UPDATE OF "id", "about_id" ON "document"
  FOR EACH ROW EXECUTE FUNCTION "check_types"('id', 'document', 'about_id', 'company,contact,opportunity,project,task,meeting,proposal,income,expense,invoice,goal,idea,feedback');--> statement-breakpoint
DROP TRIGGER "file_types" ON "file";--> statement-breakpoint
CREATE TRIGGER "file_types" BEFORE INSERT OR UPDATE OF "id", "target_id" ON "file"
  FOR EACH ROW EXECUTE FUNCTION "check_types"('id', 'file', 'target_id', 'company,contact,opportunity,project,task,document,meeting,proposal,income,expense,invoice,goal,idea,feedback,message');--> statement-breakpoint
DROP TRIGGER "comment_types" ON "comment";--> statement-breakpoint
CREATE TRIGGER "comment_types" BEFORE INSERT OR UPDATE OF "id", "target_id" ON "comment"
  FOR EACH ROW EXECUTE FUNCTION "check_types"('id', 'comment', 'target_id', 'company,contact,opportunity,project,task,document,meeting,proposal,income,expense,invoice,goal,idea,feedback,file');--> statement-breakpoint
DROP TRIGGER "notification_types" ON "notification";--> statement-breakpoint
CREATE TRIGGER "notification_types" BEFORE INSERT OR UPDATE OF "id", "about_id", "comment_id" ON "notification"
  FOR EACH ROW EXECUTE FUNCTION "check_types"('id', 'notification', 'about_id', 'company,contact,opportunity,project,task,document,meeting,proposal,income,expense,invoice,goal,idea,feedback,file,conversation', 'comment_id', 'comment,message');--> statement-breakpoint
DROP TRIGGER "reference_types" ON "reference";--> statement-breakpoint
CREATE TRIGGER "reference_types" BEFORE INSERT OR UPDATE OF "id", "from_id", "to_id" ON "reference"
  FOR EACH ROW EXECUTE FUNCTION "check_types"('id', 'reference', 'from_id', 'company,contact,opportunity,project,task,document,meeting,proposal,income,expense,invoice,goal,idea,feedback', 'to_id', 'company,contact,opportunity,project,task,document,meeting,proposal,income,expense,invoice,goal,idea,feedback');--> statement-breakpoint
DROP TRIGGER "body_update_types" ON "body_update";--> statement-breakpoint
CREATE TRIGGER "body_update_types" BEFORE INSERT OR UPDATE OF "entity_id" ON "body_update"
  FOR EACH ROW EXECUTE FUNCTION "check_types"('entity_id', 'document,meeting,proposal,company,contact,opportunity,project,task,income,expense,goal,idea,feedback,transcript');--> statement-breakpoint
DROP TRIGGER "body_author_types" ON "body_author";--> statement-breakpoint
CREATE TRIGGER "body_author_types" BEFORE INSERT OR UPDATE OF "entity_id" ON "body_author"
  FOR EACH ROW EXECUTE FUNCTION "check_types"('entity_id', 'document,meeting,proposal,company,contact,opportunity,project,task,income,expense,goal,idea,feedback,transcript');
