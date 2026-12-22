-- Built anew instead of extended: Postgres does not let a value be used in the transaction that adds it.
ALTER TABLE "entity" ALTER COLUMN "type" SET DATA TYPE text;--> statement-breakpoint
DROP TYPE "public"."entity_type";--> statement-breakpoint
CREATE TYPE "public"."entity_type" AS ENUM('company', 'contact', 'opportunity', 'project', 'task', 'document', 'meeting', 'attendee', 'proposal', 'line_item', 'recurring_payment', 'payment', 'balance', 'settings', 'conversation', 'participant', 'message', 'file', 'comment', 'notification');--> statement-breakpoint
ALTER TABLE "entity" ALTER COLUMN "type" SET DATA TYPE "public"."entity_type" USING "type"::"public"."entity_type";--> statement-breakpoint
ALTER TABLE "payment" ALTER COLUMN "rhythm" SET DATA TYPE text;--> statement-breakpoint
DROP TYPE "public"."payment_rhythm";--> statement-breakpoint
CREATE TYPE "public"."payment_rhythm" AS ENUM('monthly', 'quarterly', 'yearly');--> statement-breakpoint
CREATE TABLE "conversation" (
	"id" uuid PRIMARY KEY NOT NULL,
	"name" text NOT NULL
);--> statement-breakpoint
CREATE TABLE "message" (
	"id" uuid PRIMARY KEY NOT NULL,
	"conversation_id" uuid NOT NULL,
	"body" text NOT NULL,
	"mentions" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"reply_to_id" uuid
);--> statement-breakpoint
CREATE TABLE "participant" (
	"id" uuid PRIMARY KEY NOT NULL,
	"conversation_id" uuid NOT NULL,
	"actor_id" uuid NOT NULL,
	"read_at" timestamp with time zone
);--> statement-breakpoint
CREATE TABLE "recurring_payment" (
	"id" uuid PRIMARY KEY NOT NULL,
	"title" text NOT NULL,
	"direction" "payment_direction" NOT NULL,
	"amount" bigint NOT NULL,
	"rhythm" "payment_rhythm" NOT NULL,
	"starts_on" date NOT NULL,
	"ends_on" date,
	"settled_until" date,
	"probability" integer NOT NULL,
	"company_id" uuid,
	"project_id" uuid,
	"proposal_id" uuid,
	"notes" text NOT NULL,
	CONSTRAINT "recurring_payment_percent" CHECK ("recurring_payment"."probability" between 0 and 100),
	CONSTRAINT "recurring_payment_positive" CHECK ("recurring_payment"."amount" >= 0)
);--> statement-breakpoint
CREATE TABLE "settings" (
	"id" uuid PRIMARY KEY NOT NULL,
	"currency" text NOT NULL,
	"tax_rate" double precision NOT NULL,
	"next_proposal_number" integer NOT NULL,
	CONSTRAINT "settings_single" CHECK ("settings"."id" = '00000000-0000-4000-8000-000000000001'),
	CONSTRAINT "settings_percent" CHECK ("settings"."tax_rate" between 0 and 100)
);--> statement-breakpoint
CREATE TABLE "withdrawn" (
	"conversation_id" uuid NOT NULL,
	"actor_id" uuid NOT NULL,
	"seq" bigint NOT NULL,
	CONSTRAINT "withdrawn_conversation_id_actor_id_pk" PRIMARY KEY("conversation_id","actor_id")
);--> statement-breakpoint
ALTER TABLE "notification" DROP CONSTRAINT "notification_comment_id_comment_id_fk";--> statement-breakpoint
ALTER TABLE "comment" ADD COLUMN "parent_id" uuid;--> statement-breakpoint
ALTER TABLE "comment" ADD COLUMN "mentions" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "comment" ADD COLUMN "resolved_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "document" ADD COLUMN "company_id" uuid;--> statement-breakpoint
ALTER TABLE "entity" ADD COLUMN "audience" uuid;--> statement-breakpoint
ALTER TABLE "meeting" ADD COLUMN "opportunity_id" uuid;--> statement-breakpoint
ALTER TABLE "payment" ADD COLUMN "recurring_id" uuid;--> statement-breakpoint
ALTER TABLE "payment" ADD COLUMN "recurring_on" date;--> statement-breakpoint
ALTER TABLE "proposal" ADD COLUMN "number" integer;--> statement-breakpoint
ALTER TABLE "proposal" ADD COLUMN "discount" double precision DEFAULT 0 NOT NULL;--> statement-breakpoint
-- The keys that `order.ts` in the contracts makes for a list: a0 to az, b00 to bzz, and so on.
CREATE FUNCTION "position_key"(n bigint) RETURNS text LANGUAGE plpgsql IMMUTABLE AS $$
DECLARE
  digits text := '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
  size int := 1;
  result text := '';
BEGIN
  WHILE n >= 62 ^ size LOOP
    n := n - (62 ^ size)::bigint;
    size := size + 1;
  END LOOP;
  FOR i IN 1 .. size LOOP
    result := substr(digits, (n % 62)::int + 1, 1) || result;
    n := n / 62;
  END LOOP;
  RETURN chr(96 + size) || result;
END $$;--> statement-breakpoint
ALTER TABLE "line_item" ADD COLUMN "place" bigint;--> statement-breakpoint
UPDATE "line_item" SET "place" = "sorted"."place" FROM (
    SELECT "id", row_number() OVER (PARTITION BY "proposal_id" ORDER BY "position", "id") - 1 AS "place"
    FROM "line_item") AS "sorted"
  WHERE "sorted"."id" = "line_item"."id";--> statement-breakpoint
ALTER TABLE "line_item" ALTER COLUMN "position" SET DATA TYPE text COLLATE "C" USING "position_key"("place");--> statement-breakpoint
ALTER TABLE "line_item" DROP COLUMN "place";--> statement-breakpoint
ALTER TABLE "task" ADD COLUMN "position" text COLLATE "C";--> statement-breakpoint
UPDATE "task" SET "position" = "position_key"("sorted"."place") FROM (
    SELECT "id", row_number() OVER (ORDER BY "due_on" NULLS LAST, "created_at", "id") - 1 AS "place"
    FROM "task" JOIN "entity" USING ("id")) AS "sorted"
  WHERE "sorted"."id" = "task"."id";--> statement-breakpoint
ALTER TABLE "task" ALTER COLUMN "position" SET NOT NULL;--> statement-breakpoint
DROP FUNCTION "position_key";--> statement-breakpoint
UPDATE "entity" SET "audience" = "recipient_id" FROM "notification" WHERE "notification"."id" = "entity"."id";--> statement-breakpoint
UPDATE "proposal" SET "number" = "sorted"."number" FROM (
    SELECT "id", row_number() OVER (ORDER BY "created_at", "id") AS "number"
    FROM "entity" WHERE "type" = 'proposal') AS "sorted"
  WHERE "sorted"."id" = "proposal"."id";--> statement-breakpoint
-- Payments that repeat are now of their own type. They keep their id, and so everything about them.
UPDATE "entity" SET "type" = 'recurring_payment' FROM "payment"
  WHERE "payment"."id" = "entity"."id" AND "payment"."rhythm" <> 'once';--> statement-breakpoint
INSERT INTO "recurring_payment" SELECT "id", "title", "direction", "amount", "rhythm"::"payment_rhythm",
    "due_on", "repeats_until", "paid_on", "probability", "company_id", "project_id", "proposal_id", "notes"
  FROM "payment" WHERE "rhythm" <> 'once';--> statement-breakpoint
DELETE FROM "payment" WHERE "rhythm" <> 'once';--> statement-breakpoint
UPDATE "entity_version" SET "data" = "data" - 'dueOn' - 'repeatsUntil' - 'paidOn' || jsonb_build_object(
    'startsOn', "data"->'dueOn', 'endsOn', "data"->'repeatsUntil', 'settledUntil', "data"->'paidOn')
  FROM "recurring_payment" WHERE "recurring_payment"."id" = "entity_id";--> statement-breakpoint
ALTER TABLE "payment" DROP COLUMN "rhythm";--> statement-breakpoint
ALTER TABLE "payment" DROP COLUMN "repeats_until";--> statement-breakpoint
-- A new workspace gets its settings with the first member.
INSERT INTO "entity" ("id", "type", "version", "seq", "created_by", "created_at", "updated_by", "updated_at")
  SELECT '00000000-0000-4000-8000-000000000001', 'settings', 1, nextval('feed'), "id", now(), "id", now()
  FROM "actor" ORDER BY "created_at", "id" LIMIT 1;--> statement-breakpoint
INSERT INTO "settings" SELECT "id", 'EUR', 20, (SELECT coalesce(max("number"), 0) + 1 FROM "proposal")
  FROM "entity" WHERE "type" = 'settings';--> statement-breakpoint
INSERT INTO "entity_version" ("entity_id", "version", "operation", "changes", "started_at", "ended_at", "data")
  SELECT "entity"."id", 1, 'create', '[]', "created_at", "created_at", jsonb_build_object(
    'currency', "currency", 'taxRate', "tax_rate", 'nextProposalNumber', "next_proposal_number")
  FROM "settings" JOIN "entity" USING ("id");--> statement-breakpoint
ALTER TABLE "comment" ADD CONSTRAINT "comment_place" UNIQUE("id","target_id");--> statement-breakpoint
ALTER TABLE "conversation" ADD CONSTRAINT "conversation_id_entity_id_fk" FOREIGN KEY ("id") REFERENCES "public"."entity"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "message" ADD CONSTRAINT "message_id_entity_id_fk" FOREIGN KEY ("id") REFERENCES "public"."entity"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "message" ADD CONSTRAINT "message_conversation_id_conversation_id_fk" FOREIGN KEY ("conversation_id") REFERENCES "public"."conversation"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "message" ADD CONSTRAINT "message_reply_to_id_message_id_fk" FOREIGN KEY ("reply_to_id") REFERENCES "public"."message"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "participant" ADD CONSTRAINT "participant_id_entity_id_fk" FOREIGN KEY ("id") REFERENCES "public"."entity"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "participant" ADD CONSTRAINT "participant_conversation_id_conversation_id_fk" FOREIGN KEY ("conversation_id") REFERENCES "public"."conversation"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "participant" ADD CONSTRAINT "participant_actor_id_actor_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."actor"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recurring_payment" ADD CONSTRAINT "recurring_payment_id_entity_id_fk" FOREIGN KEY ("id") REFERENCES "public"."entity"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recurring_payment" ADD CONSTRAINT "recurring_payment_company_id_company_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."company"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recurring_payment" ADD CONSTRAINT "recurring_payment_project_id_project_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."project"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recurring_payment" ADD CONSTRAINT "recurring_payment_proposal_id_proposal_id_fk" FOREIGN KEY ("proposal_id") REFERENCES "public"."proposal"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "settings" ADD CONSTRAINT "settings_id_entity_id_fk" FOREIGN KEY ("id") REFERENCES "public"."entity"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "withdrawn" ADD CONSTRAINT "withdrawn_conversation_id_entity_id_fk" FOREIGN KEY ("conversation_id") REFERENCES "public"."entity"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "withdrawn" ADD CONSTRAINT "withdrawn_actor_id_actor_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."actor"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "message_conversation" ON "message" USING btree ("conversation_id");--> statement-breakpoint
CREATE INDEX "message_reply_to" ON "message" USING btree ("reply_to_id");--> statement-breakpoint
CREATE INDEX "participant_conversation" ON "participant" USING btree ("conversation_id");--> statement-breakpoint
CREATE INDEX "participant_actor" ON "participant" USING btree ("actor_id");--> statement-breakpoint
CREATE INDEX "recurring_payment_company" ON "recurring_payment" USING btree ("company_id");--> statement-breakpoint
CREATE INDEX "recurring_payment_project" ON "recurring_payment" USING btree ("project_id");--> statement-breakpoint
CREATE INDEX "recurring_payment_proposal" ON "recurring_payment" USING btree ("proposal_id");--> statement-breakpoint
CREATE INDEX "withdrawn_seq" ON "withdrawn" USING btree ("seq");--> statement-breakpoint
ALTER TABLE "comment" ADD CONSTRAINT "comment_thread" FOREIGN KEY ("parent_id","target_id") REFERENCES "public"."comment"("id","target_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "document" ADD CONSTRAINT "document_company_id_company_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."company"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meeting" ADD CONSTRAINT "meeting_opportunity_id_opportunity_id_fk" FOREIGN KEY ("opportunity_id") REFERENCES "public"."opportunity"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notification" ADD CONSTRAINT "notification_comment_id_entity_id_fk" FOREIGN KEY ("comment_id") REFERENCES "public"."entity"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment" ADD CONSTRAINT "payment_recurring_id_recurring_payment_id_fk" FOREIGN KEY ("recurring_id") REFERENCES "public"."recurring_payment"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "comment_parent" ON "comment" USING btree ("parent_id");--> statement-breakpoint
CREATE INDEX "document_company" ON "document" USING btree ("company_id");--> statement-breakpoint
CREATE INDEX "entity_audience" ON "entity" USING btree ("audience") WHERE "entity"."audience" is not null;--> statement-breakpoint
CREATE INDEX "meeting_opportunity" ON "meeting" USING btree ("opportunity_id");--> statement-breakpoint
CREATE INDEX "payment_recurring" ON "payment" USING btree ("recurring_id","recurring_on");--> statement-breakpoint
CREATE INDEX "task_position" ON "task" USING btree ("position");--> statement-breakpoint
ALTER TABLE "proposal" ADD CONSTRAINT "proposal_number_unique" UNIQUE("number");--> statement-breakpoint
ALTER TABLE "comment" ADD CONSTRAINT "comment_resolved" CHECK ("comment"."parent_id" is null or "comment"."resolved_at" is null);--> statement-breakpoint
ALTER TABLE "entity" ADD CONSTRAINT "entity_private" CHECK (case
        when "entity"."type" in ('conversation', 'participant', 'message', 'notification')
          then "entity"."audience" is not null
        when "entity"."type" in ('file', 'comment') then true
        else "entity"."audience" is null end);--> statement-breakpoint
ALTER TABLE "payment" ADD CONSTRAINT "payment_date" CHECK ("payment"."recurring_id" is null or "payment"."recurring_on" is not null);--> statement-breakpoint
ALTER TABLE "proposal" ADD CONSTRAINT "proposal_percent" CHECK ("proposal"."discount" between 0 and 100);--> statement-breakpoint
DROP TRIGGER "file_types" ON "file";--> statement-breakpoint
DROP TRIGGER "comment_types" ON "comment";--> statement-breakpoint
DROP TRIGGER "notification_types" ON "notification";--> statement-breakpoint
CREATE TRIGGER "recurring_payment_types" BEFORE INSERT OR UPDATE OF "id" ON "recurring_payment"
  FOR EACH ROW EXECUTE FUNCTION "check_types"('id', 'recurring_payment');--> statement-breakpoint
CREATE TRIGGER "settings_types" BEFORE INSERT OR UPDATE OF "id" ON "settings"
  FOR EACH ROW EXECUTE FUNCTION "check_types"('id', 'settings');--> statement-breakpoint
CREATE TRIGGER "conversation_types" BEFORE INSERT OR UPDATE OF "id" ON "conversation"
  FOR EACH ROW EXECUTE FUNCTION "check_types"('id', 'conversation');--> statement-breakpoint
CREATE TRIGGER "participant_types" BEFORE INSERT OR UPDATE OF "id" ON "participant"
  FOR EACH ROW EXECUTE FUNCTION "check_types"('id', 'participant');--> statement-breakpoint
CREATE TRIGGER "message_types" BEFORE INSERT OR UPDATE OF "id" ON "message"
  FOR EACH ROW EXECUTE FUNCTION "check_types"('id', 'message');--> statement-breakpoint
CREATE TRIGGER "file_types" BEFORE INSERT OR UPDATE OF "id", "target_id" ON "file"
  FOR EACH ROW EXECUTE FUNCTION "check_types"('id', 'file',
    'target_id', 'company,contact,opportunity,project,task,document,meeting,proposal,recurring_payment,payment,message');--> statement-breakpoint
CREATE TRIGGER "comment_types" BEFORE INSERT OR UPDATE OF "id", "target_id" ON "comment"
  FOR EACH ROW EXECUTE FUNCTION "check_types"('id', 'comment',
    'target_id', 'company,contact,opportunity,project,task,document,meeting,proposal,recurring_payment,payment,file');--> statement-breakpoint
CREATE TRIGGER "notification_types" BEFORE INSERT OR UPDATE OF "id", "about_id", "comment_id" ON "notification"
  FOR EACH ROW EXECUTE FUNCTION "check_types"('id', 'notification',
    'about_id', 'company,contact,opportunity,project,task,document,meeting,proposal,recurring_payment,payment,file,conversation',
    'comment_id', 'comment,message');--> statement-breakpoint
CREATE FUNCTION "check_thread"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT FROM "comment" WHERE "id" = NEW."parent_id" AND "parent_id" IS NOT NULL) THEN
    RAISE EXCEPTION 'An answer cannot be answered' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;--> statement-breakpoint
CREATE TRIGGER "comment_threads" BEFORE INSERT OR UPDATE OF "parent_id" ON "comment"
  FOR EACH ROW WHEN (NEW."parent_id" IS NOT NULL) EXECUTE FUNCTION "check_thread"();
