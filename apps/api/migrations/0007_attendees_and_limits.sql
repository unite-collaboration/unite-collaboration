ALTER TABLE "attendee" DROP CONSTRAINT "attendee_is_somebody";--> statement-breakpoint
ALTER TABLE "payment" DROP CONSTRAINT "payment_positive";--> statement-breakpoint
ALTER TABLE "recurring_payment" DROP CONSTRAINT "recurring_payment_positive";--> statement-breakpoint
ALTER TABLE "attendee" ADD COLUMN "name" text;--> statement-breakpoint
CREATE UNIQUE INDEX "feed_state_single" ON "feed_state" USING btree ((true));--> statement-breakpoint
ALTER TABLE "message" ADD CONSTRAINT "message_place" UNIQUE("id","conversation_id");--> statement-breakpoint
ALTER TABLE "actor" ADD CONSTRAINT "actor_named" CHECK (btrim("actor"."name") <> '');--> statement-breakpoint
ALTER TABLE "actor" ADD CONSTRAINT "actor_owned" CHECK ("actor"."owner_id" is null or ("actor"."kind" = 'agent' and "actor"."owner_id" <> "actor"."id"));--> statement-breakpoint
ALTER TABLE "agent_request" ADD CONSTRAINT "agent_request_attempts" CHECK ("agent_request"."attempts" >= 0);--> statement-breakpoint
ALTER TABLE "attendee" ADD CONSTRAINT "attendee_named" CHECK (btrim("attendee"."name") <> '' and char_length("attendee"."name") <= 500);--> statement-breakpoint
ALTER TABLE "attendee" ADD CONSTRAINT "attendee_is_somebody" CHECK (num_nonnulls("attendee"."actor_id", "attendee"."contact_id", "attendee"."name") = 1);--> statement-breakpoint
ALTER TABLE "balance" ADD CONSTRAINT "balance_days" CHECK ("balance"."on" between '1000-01-01' and '9999-12-31');--> statement-breakpoint
ALTER TABLE "balance" ADD CONSTRAINT "balance_amount" CHECK ("balance"."amount" between -1e13 and 1e13);--> statement-breakpoint
ALTER TABLE "blob" ADD CONSTRAINT "blob_content" CHECK ("blob"."hash" ~ '^[0-9a-f]{64}$' and "blob"."size" >= 0);--> statement-breakpoint
ALTER TABLE "blob" ADD CONSTRAINT "blob_attempts" CHECK ("blob"."attempts" >= 0);--> statement-breakpoint
ALTER TABLE "comment" ADD CONSTRAINT "comment_said" CHECK (btrim("comment"."body") <> '');--> statement-breakpoint
ALTER TABLE "comment" ADD CONSTRAINT "comment_fits" CHECK (char_length("comment"."body") <= 100000 and char_length("comment"."block_id") <= 100 and char_length("comment"."quote") <= 500);--> statement-breakpoint
ALTER TABLE "comment" ADD CONSTRAINT "comment_list" CHECK (jsonb_typeof("comment"."mentions") = 'array');--> statement-breakpoint
ALTER TABLE "company" ADD CONSTRAINT "company_named" CHECK (btrim("company"."name") <> '' and char_length("company"."name") <= 500);--> statement-breakpoint
ALTER TABLE "company" ADD CONSTRAINT "company_fits" CHECK (char_length("company"."website") <= 500 and char_length("company"."email") <= 500 and char_length("company"."phone") <= 500 and char_length("company"."address") <= 500 and char_length("company"."vat_id") <= 500 and char_length("company"."notes") <= 100000);--> statement-breakpoint
ALTER TABLE "contact" ADD CONSTRAINT "contact_named" CHECK (btrim("contact"."name") <> '' and char_length("contact"."name") <= 500);--> statement-breakpoint
ALTER TABLE "contact" ADD CONSTRAINT "contact_fits" CHECK (char_length("contact"."role") <= 500 and char_length("contact"."email") <= 500 and char_length("contact"."phone") <= 500 and char_length("contact"."notes") <= 100000);--> statement-breakpoint
ALTER TABLE "conversation" ADD CONSTRAINT "conversation_fits" CHECK (char_length("conversation"."name") <= 500);--> statement-breakpoint
ALTER TABLE "document" ADD CONSTRAINT "document_named" CHECK (btrim("document"."title") <> '' and char_length("document"."title") <= 500);--> statement-breakpoint
ALTER TABLE "entity" ADD CONSTRAINT "entity_versioned" CHECK ("entity"."version" > 0);--> statement-breakpoint
ALTER TABLE "entity" ADD CONSTRAINT "entity_not_with_itself" CHECK ("entity"."deleted_with" <> "entity"."id");--> statement-breakpoint
ALTER TABLE "entity_version" ADD CONSTRAINT "entity_version_positive" CHECK ("entity_version"."version" > 0);--> statement-breakpoint
ALTER TABLE "entity_version" ADD CONSTRAINT "entity_version_shape" CHECK (jsonb_typeof("entity_version"."changes") = 'array' and jsonb_typeof("entity_version"."data") = 'object');--> statement-breakpoint
ALTER TABLE "file" ADD CONSTRAINT "file_named" CHECK (btrim("file"."name") <> '' and char_length("file"."name") <= 500);--> statement-breakpoint
ALTER TABLE "file" ADD CONSTRAINT "file_fits" CHECK (char_length("file"."description") <= 100000 and char_length("file"."mime_type") <= 200);--> statement-breakpoint
ALTER TABLE "file" ADD CONSTRAINT "file_content" CHECK ("file"."hash" ~ '^[0-9a-f]{64}$' and "file"."size" between 0 and 209715200);--> statement-breakpoint
ALTER TABLE "line_item" ADD CONSTRAINT "line_item_named" CHECK (btrim("line_item"."title") <> '' and char_length("line_item"."title") <= 500);--> statement-breakpoint
ALTER TABLE "line_item" ADD CONSTRAINT "line_item_fits" CHECK (char_length("line_item"."description") <= 100000 and char_length("line_item"."unit") <= 500);--> statement-breakpoint
ALTER TABLE "line_item" ADD CONSTRAINT "line_item_placed" CHECK ("line_item"."position" ~ '^[A-Za-z][0-9A-Za-z]+$' and char_length("line_item"."position") <= 1000);--> statement-breakpoint
ALTER TABLE "line_item" ADD CONSTRAINT "line_item_amount" CHECK ("line_item"."unit_price" between -1e13 and 1e13);--> statement-breakpoint
ALTER TABLE "line_item" ADD CONSTRAINT "line_item_quantity" CHECK ("line_item"."quantity" between -1e9 and 1e9);--> statement-breakpoint
ALTER TABLE "meeting" ADD CONSTRAINT "meeting_named" CHECK (btrim("meeting"."title") <> '' and char_length("meeting"."title") <= 500);--> statement-breakpoint
ALTER TABLE "meeting" ADD CONSTRAINT "meeting_fits" CHECK (char_length("meeting"."location") <= 500);--> statement-breakpoint
ALTER TABLE "message" ADD CONSTRAINT "message_fits" CHECK (char_length("message"."body") <= 100000);--> statement-breakpoint
ALTER TABLE "message" ADD CONSTRAINT "message_list" CHECK (jsonb_typeof("message"."mentions") = 'array');--> statement-breakpoint
ALTER TABLE "opportunity" ADD CONSTRAINT "opportunity_named" CHECK (btrim("opportunity"."name") <> '' and char_length("opportunity"."name") <= 500);--> statement-breakpoint
ALTER TABLE "opportunity" ADD CONSTRAINT "opportunity_fits" CHECK (char_length("opportunity"."notes") <= 100000);--> statement-breakpoint
ALTER TABLE "opportunity" ADD CONSTRAINT "opportunity_days" CHECK ("opportunity"."closes_on" between '1000-01-01' and '9999-12-31');--> statement-breakpoint
ALTER TABLE "opportunity" ADD CONSTRAINT "opportunity_amount" CHECK ("opportunity"."amount" between -1e13 and 1e13);--> statement-breakpoint
ALTER TABLE "payment" ADD CONSTRAINT "payment_named" CHECK (btrim("payment"."title") <> '' and char_length("payment"."title") <= 500);--> statement-breakpoint
ALTER TABLE "payment" ADD CONSTRAINT "payment_fits" CHECK (char_length("payment"."notes") <= 100000);--> statement-breakpoint
ALTER TABLE "payment" ADD CONSTRAINT "payment_days" CHECK ("payment"."due_on" between '1000-01-01' and '9999-12-31' and "payment"."paid_on" between '1000-01-01' and '9999-12-31' and "payment"."recurring_on" between '1000-01-01' and '9999-12-31');--> statement-breakpoint
ALTER TABLE "payment" ADD CONSTRAINT "payment_amount" CHECK ("payment"."amount" between 0 and 1e13);--> statement-breakpoint
ALTER TABLE "project" ADD CONSTRAINT "project_named" CHECK (btrim("project"."name") <> '' and char_length("project"."name") <= 500);--> statement-breakpoint
ALTER TABLE "project" ADD CONSTRAINT "project_fits" CHECK (char_length("project"."notes") <= 100000);--> statement-breakpoint
ALTER TABLE "project" ADD CONSTRAINT "project_days" CHECK ("project"."starts_on" between '1000-01-01' and '9999-12-31' and "project"."due_on" between '1000-01-01' and '9999-12-31');--> statement-breakpoint
ALTER TABLE "proposal" ADD CONSTRAINT "proposal_named" CHECK (btrim("proposal"."title") <> '' and char_length("proposal"."title") <= 500);--> statement-breakpoint
ALTER TABLE "proposal" ADD CONSTRAINT "proposal_days" CHECK ("proposal"."sent_on" between '1000-01-01' and '9999-12-31' and "proposal"."valid_until" between '1000-01-01' and '9999-12-31');--> statement-breakpoint
ALTER TABLE "proposal" ADD CONSTRAINT "proposal_number_positive" CHECK ("proposal"."number" > 0);--> statement-breakpoint
ALTER TABLE "recurring_payment" ADD CONSTRAINT "recurring_payment_named" CHECK (btrim("recurring_payment"."title") <> '' and char_length("recurring_payment"."title") <= 500);--> statement-breakpoint
ALTER TABLE "recurring_payment" ADD CONSTRAINT "recurring_payment_fits" CHECK (char_length("recurring_payment"."notes") <= 100000);--> statement-breakpoint
ALTER TABLE "recurring_payment" ADD CONSTRAINT "recurring_payment_days" CHECK ("recurring_payment"."starts_on" between '1000-01-01' and '9999-12-31' and "recurring_payment"."ends_on" between '1000-01-01' and '9999-12-31' and "recurring_payment"."settled_until" between '1000-01-01' and '9999-12-31');--> statement-breakpoint
ALTER TABLE "recurring_payment" ADD CONSTRAINT "recurring_payment_amount" CHECK ("recurring_payment"."amount" between 0 and 1e13);--> statement-breakpoint
ALTER TABLE "settings" ADD CONSTRAINT "settings_currency" CHECK ("settings"."currency" ~ '^[A-Z]{3}$');--> statement-breakpoint
ALTER TABLE "settings" ADD CONSTRAINT "settings_number" CHECK ("settings"."next_proposal_number" > 0);--> statement-breakpoint
ALTER TABLE "task" ADD CONSTRAINT "task_named" CHECK (btrim("task"."title") <> '' and char_length("task"."title") <= 500);--> statement-breakpoint
ALTER TABLE "task" ADD CONSTRAINT "task_fits" CHECK (char_length("task"."notes") <= 100000);--> statement-breakpoint
ALTER TABLE "task" ADD CONSTRAINT "task_days" CHECK ("task"."due_on" between '1000-01-01' and '9999-12-31');--> statement-breakpoint
ALTER TABLE "task" ADD CONSTRAINT "task_placed" CHECK ("task"."position" ~ '^[A-Za-z][0-9A-Za-z]+$' and char_length("task"."position") <= 1000);--> statement-breakpoint
-- An answer stays in the conversation of its message. Only the link is emptied, which Drizzle cannot say.
ALTER TABLE "message" ADD CONSTRAINT "message_thread" FOREIGN KEY ("reply_to_id", "conversation_id")
  REFERENCES "message"("id", "conversation_id") ON DELETE SET NULL ("reply_to_id");--> statement-breakpoint
-- An entity and the row with its fields only exist together. Checked at the end of the transaction. A
-- later migration that creates entities has to `SET CONSTRAINTS ALL IMMEDIATE` before it alters tables.
CREATE FUNCTION "check_whole"() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  target uuid := CASE WHEN TG_OP = 'DELETE' THEN OLD."id" ELSE NEW."id" END;
  kind text;
  complete boolean;
BEGIN
  SELECT "type" INTO kind FROM "entity" WHERE "id" = target;
  IF kind IS NULL THEN RETURN NULL; END IF;
  EXECUTE format('SELECT EXISTS (SELECT FROM %I WHERE "id" = $1)', kind) INTO complete USING target;
  IF NOT complete THEN
    RAISE EXCEPTION 'The % % has no fields', kind, target USING ERRCODE = 'check_violation';
  END IF;
  RETURN NULL;
END $$;--> statement-breakpoint
CREATE CONSTRAINT TRIGGER "entity_whole" AFTER INSERT OR UPDATE OF "type" ON "entity"
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION "check_whole"();--> statement-breakpoint
DO $$
DECLARE kind text;
BEGIN
  FOREACH kind IN ARRAY enum_range(NULL::"entity_type")::text[] LOOP
    EXECUTE format('CREATE CONSTRAINT TRIGGER %I AFTER DELETE ON %I
      DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION "check_whole"()', kind || '_whole', kind);
  END LOOP;
END $$;--> statement-breakpoint
-- What belongs to an entity of a certain type, but is not an entity itself.
CREATE TRIGGER "withdrawn_types" BEFORE INSERT OR UPDATE OF "conversation_id" ON "withdrawn"
  FOR EACH ROW EXECUTE FUNCTION "check_types"('conversation_id', 'conversation');--> statement-breakpoint
CREATE TRIGGER "agent_request_types" BEFORE INSERT OR UPDATE OF "comment_id" ON "agent_request"
  FOR EACH ROW EXECUTE FUNCTION "check_types"('comment_id', 'comment');--> statement-breakpoint
CREATE TRIGGER "body_update_types" BEFORE INSERT OR UPDATE OF "entity_id" ON "body_update"
  FOR EACH ROW EXECUTE FUNCTION "check_types"('entity_id', 'document,meeting,proposal');--> statement-breakpoint
CREATE TRIGGER "body_author_types" BEFORE INSERT OR UPDATE OF "entity_id" ON "body_author"
  FOR EACH ROW EXECUTE FUNCTION "check_types"('entity_id', 'document,meeting,proposal');
