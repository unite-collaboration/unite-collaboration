ALTER TABLE "opportunity" ADD COLUMN "closed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "project" ADD COLUMN "closed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "proposal" ADD COLUMN "closed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "task" ADD COLUMN "closed_at" timestamp with time zone;--> statement-breakpoint
-- When it was closed: since then, every entry of the history says so.
UPDATE "opportunity" SET "closed_at" = coalesce(
    (SELECT min("ended_at") FROM "entity_version" WHERE "entity_id" = "opportunity"."id" AND "version" > (
      SELECT coalesce(max("version"), 0) FROM "entity_version"
      WHERE "entity_id" = "opportunity"."id" AND coalesce("data"->>'stage', '') NOT IN ('won', 'lost'))),
    (SELECT "updated_at" FROM "entity" WHERE "entity"."id" = "opportunity"."id"))
  WHERE "stage" IN ('won', 'lost');--> statement-breakpoint
UPDATE "project" SET "closed_at" = coalesce(
    (SELECT min("ended_at") FROM "entity_version" WHERE "entity_id" = "project"."id" AND "version" > (
      SELECT coalesce(max("version"), 0) FROM "entity_version"
      WHERE "entity_id" = "project"."id" AND coalesce("data"->>'status', '') NOT IN ('done'))),
    (SELECT "updated_at" FROM "entity" WHERE "entity"."id" = "project"."id"))
  WHERE "status" IN ('done');--> statement-breakpoint
UPDATE "proposal" SET "closed_at" = coalesce(
    (SELECT min("ended_at") FROM "entity_version" WHERE "entity_id" = "proposal"."id" AND "version" > (
      SELECT coalesce(max("version"), 0) FROM "entity_version"
      WHERE "entity_id" = "proposal"."id" AND coalesce("data"->>'status', '') NOT IN ('accepted', 'declined'))),
    (SELECT "updated_at" FROM "entity" WHERE "entity"."id" = "proposal"."id"))
  WHERE "status" IN ('accepted', 'declined');--> statement-breakpoint
UPDATE "task" SET "closed_at" = coalesce(
    (SELECT min("ended_at") FROM "entity_version" WHERE "entity_id" = "task"."id" AND "version" > (
      SELECT coalesce(max("version"), 0) FROM "entity_version"
      WHERE "entity_id" = "task"."id" AND coalesce("data"->>'status', '') NOT IN ('done'))),
    (SELECT "updated_at" FROM "entity" WHERE "entity"."id" = "task"."id"))
  WHERE "status" IN ('done');--> statement-breakpoint
ALTER TABLE "entity" ADD CONSTRAINT "entity_trash" CHECK ("entity"."deleted_with" is null or "entity"."deleted_at" is not null);--> statement-breakpoint
ALTER TABLE "line_item" ADD CONSTRAINT "line_item_percent" CHECK ("line_item"."tax_rate" between 0 and 100);--> statement-breakpoint
ALTER TABLE "opportunity" ADD CONSTRAINT "opportunity_closed" CHECK (("opportunity"."stage" in ('won', 'lost')) = ("opportunity"."closed_at" is not null));--> statement-breakpoint
ALTER TABLE "opportunity" ADD CONSTRAINT "opportunity_percent" CHECK ("opportunity"."probability" between 0 and 100);--> statement-breakpoint
ALTER TABLE "payment" ADD CONSTRAINT "payment_percent" CHECK ("payment"."probability" between 0 and 100);--> statement-breakpoint
ALTER TABLE "payment" ADD CONSTRAINT "payment_positive" CHECK ("payment"."amount" >= 0);--> statement-breakpoint
ALTER TABLE "project" ADD CONSTRAINT "project_closed" CHECK (("project"."status" in ('done')) = ("project"."closed_at" is not null));--> statement-breakpoint
ALTER TABLE "proposal" ADD CONSTRAINT "proposal_closed" CHECK (("proposal"."status" in ('accepted', 'declined')) = ("proposal"."closed_at" is not null));--> statement-breakpoint
ALTER TABLE "task" ADD CONSTRAINT "task_closed" CHECK (("task"."status" in ('done')) = ("task"."closed_at" is not null));--> statement-breakpoint
-- Every row belongs to an entity of its own type, and links that can go to several types only go to
-- those. Foreign keys cannot say that. The arguments are pairs of a column and the types it may have.
CREATE FUNCTION "check_types"() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  target uuid;
  found text;
BEGIN
  FOR i IN 0 .. TG_NARGS / 2 - 1 LOOP
    target := (to_jsonb(NEW) ->> TG_ARGV[2 * i])::uuid;
    CONTINUE WHEN target IS NULL;
    SELECT "type" INTO found FROM "entity" WHERE "id" = target;
    IF found IS NOT NULL AND found <> ALL (string_to_array(TG_ARGV[2 * i + 1], ',')) THEN
      RAISE EXCEPTION '%.% cannot be a %', TG_TABLE_NAME, TG_ARGV[2 * i], found
        USING ERRCODE = 'check_violation';
    END IF;
  END LOOP;
  RETURN NEW;
END $$;--> statement-breakpoint
CREATE TRIGGER "company_types" BEFORE INSERT OR UPDATE OF "id" ON "company"
  FOR EACH ROW EXECUTE FUNCTION "check_types"('id', 'company');--> statement-breakpoint
CREATE TRIGGER "contact_types" BEFORE INSERT OR UPDATE OF "id" ON "contact"
  FOR EACH ROW EXECUTE FUNCTION "check_types"('id', 'contact');--> statement-breakpoint
CREATE TRIGGER "opportunity_types" BEFORE INSERT OR UPDATE OF "id" ON "opportunity"
  FOR EACH ROW EXECUTE FUNCTION "check_types"('id', 'opportunity');--> statement-breakpoint
CREATE TRIGGER "project_types" BEFORE INSERT OR UPDATE OF "id" ON "project"
  FOR EACH ROW EXECUTE FUNCTION "check_types"('id', 'project');--> statement-breakpoint
CREATE TRIGGER "task_types" BEFORE INSERT OR UPDATE OF "id", "about_id" ON "task"
  FOR EACH ROW EXECUTE FUNCTION "check_types"('id', 'task', 'about_id', 'company,contact,opportunity,proposal,meeting,document');--> statement-breakpoint
CREATE TRIGGER "document_types" BEFORE INSERT OR UPDATE OF "id" ON "document"
  FOR EACH ROW EXECUTE FUNCTION "check_types"('id', 'document');--> statement-breakpoint
CREATE TRIGGER "meeting_types" BEFORE INSERT OR UPDATE OF "id" ON "meeting"
  FOR EACH ROW EXECUTE FUNCTION "check_types"('id', 'meeting');--> statement-breakpoint
CREATE TRIGGER "attendee_types" BEFORE INSERT OR UPDATE OF "id" ON "attendee"
  FOR EACH ROW EXECUTE FUNCTION "check_types"('id', 'attendee');--> statement-breakpoint
CREATE TRIGGER "proposal_types" BEFORE INSERT OR UPDATE OF "id" ON "proposal"
  FOR EACH ROW EXECUTE FUNCTION "check_types"('id', 'proposal');--> statement-breakpoint
CREATE TRIGGER "line_item_types" BEFORE INSERT OR UPDATE OF "id" ON "line_item"
  FOR EACH ROW EXECUTE FUNCTION "check_types"('id', 'line_item');--> statement-breakpoint
CREATE TRIGGER "payment_types" BEFORE INSERT OR UPDATE OF "id" ON "payment"
  FOR EACH ROW EXECUTE FUNCTION "check_types"('id', 'payment');--> statement-breakpoint
CREATE TRIGGER "balance_types" BEFORE INSERT OR UPDATE OF "id" ON "balance"
  FOR EACH ROW EXECUTE FUNCTION "check_types"('id', 'balance');--> statement-breakpoint
CREATE TRIGGER "file_types" BEFORE INSERT OR UPDATE OF "id", "target_id" ON "file"
  FOR EACH ROW EXECUTE FUNCTION "check_types"('id', 'file', 'target_id', 'company,contact,opportunity,project,task,document,meeting,proposal,payment');--> statement-breakpoint
CREATE TRIGGER "comment_types" BEFORE INSERT OR UPDATE OF "id", "target_id" ON "comment"
  FOR EACH ROW EXECUTE FUNCTION "check_types"('id', 'comment', 'target_id', 'company,contact,opportunity,project,task,document,meeting,proposal,payment,file');--> statement-breakpoint
CREATE TRIGGER "notification_types" BEFORE INSERT OR UPDATE OF "id", "about_id" ON "notification"
  FOR EACH ROW EXECUTE FUNCTION "check_types"('id', 'notification', 'about_id', 'company,contact,opportunity,project,task,document,meeting,proposal,payment,file');
