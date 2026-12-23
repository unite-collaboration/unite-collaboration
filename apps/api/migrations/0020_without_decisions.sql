UPDATE "opportunity_contact" SET "roles" = ARRAY["role"] WHERE "role" IS NOT NULL;--> statement-breakpoint
-- What was decided is in the result of its meeting. Whatever is there already becomes a document that belongs
-- to the meeting, so that its text, its comments and what points to it stay.
DROP TRIGGER "entity_whole" ON "entity";--> statement-breakpoint
ALTER TABLE "entity" DROP CONSTRAINT "entity_private";--> statement-breakpoint
ALTER TABLE "entity" ALTER COLUMN "type" SET DATA TYPE text;--> statement-breakpoint
UPDATE "entity" SET "type" = 'document' WHERE "type" = 'decision';--> statement-breakpoint
INSERT INTO "document" ("id", "title", "position", "icon", "about_id")
  SELECT "id", left("statement", 500), 'a0', '', "meeting_id" FROM "decision";--> statement-breakpoint
DROP TABLE "decision" CASCADE;--> statement-breakpoint
DROP TYPE "public"."entity_type";--> statement-breakpoint
CREATE TYPE "public"."entity_type" AS ENUM('company', 'contact', 'opportunity', 'opportunity_contact', 'goal', 'project', 'task', 'document', 'meeting', 'attendee', 'transcript', 'idea', 'feedback', 'reference', 'proposal', 'line_item', 'recurring_payment', 'payment', 'balance', 'settings', 'conversation', 'participant', 'message', 'file', 'comment', 'notification');--> statement-breakpoint
ALTER TABLE "entity" ALTER COLUMN "type" SET DATA TYPE "public"."entity_type" USING "type"::"public"."entity_type";--> statement-breakpoint
ALTER TABLE "opportunity_contact" DROP COLUMN "role";--> statement-breakpoint
DROP TYPE "public"."decision_status";--> statement-breakpoint
ALTER TABLE "entity" ADD CONSTRAINT "entity_private" CHECK (case
        when "entity"."type" in ('conversation', 'participant', 'message', 'notification')
          then "entity"."audience" is not null
        when "entity"."type" in ('file', 'comment') then true
        else "entity"."audience" is null end);--> statement-breakpoint
CREATE CONSTRAINT TRIGGER "entity_whole" AFTER INSERT OR UPDATE OF "type" ON "entity"
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION "check_whole"();--> statement-breakpoint
-- Nothing can point to a decision any more, see 0004.
DROP TRIGGER "task_types" ON "task";--> statement-breakpoint
CREATE TRIGGER "task_types" BEFORE INSERT OR UPDATE OF "id", "about_id" ON "task"
  FOR EACH ROW EXECUTE FUNCTION "check_types"('id', 'task', 'about_id', 'company,contact,opportunity,proposal,meeting,document,recurring_payment,payment,goal,idea,feedback');--> statement-breakpoint
DROP TRIGGER "document_types" ON "document";--> statement-breakpoint
CREATE TRIGGER "document_types" BEFORE INSERT OR UPDATE OF "id", "about_id" ON "document"
  FOR EACH ROW EXECUTE FUNCTION "check_types"('id', 'document', 'about_id', 'company,contact,opportunity,project,task,meeting,proposal,recurring_payment,payment,goal,idea,feedback');--> statement-breakpoint
DROP TRIGGER "file_types" ON "file";--> statement-breakpoint
CREATE TRIGGER "file_types" BEFORE INSERT OR UPDATE OF "id", "target_id" ON "file"
  FOR EACH ROW EXECUTE FUNCTION "check_types"('id', 'file', 'target_id', 'company,contact,opportunity,project,task,document,meeting,proposal,recurring_payment,payment,goal,idea,feedback,message');--> statement-breakpoint
DROP TRIGGER "comment_types" ON "comment";--> statement-breakpoint
CREATE TRIGGER "comment_types" BEFORE INSERT OR UPDATE OF "id", "target_id" ON "comment"
  FOR EACH ROW EXECUTE FUNCTION "check_types"('id', 'comment', 'target_id', 'company,contact,opportunity,project,task,document,meeting,proposal,recurring_payment,payment,goal,idea,feedback,file');--> statement-breakpoint
DROP TRIGGER "notification_types" ON "notification";--> statement-breakpoint
CREATE TRIGGER "notification_types" BEFORE INSERT OR UPDATE OF "id", "about_id", "comment_id" ON "notification"
  FOR EACH ROW EXECUTE FUNCTION "check_types"('id', 'notification', 'about_id', 'company,contact,opportunity,project,task,document,meeting,proposal,recurring_payment,payment,goal,idea,feedback,file,conversation', 'comment_id', 'comment,message');--> statement-breakpoint
DROP TRIGGER "reference_types" ON "reference";--> statement-breakpoint
CREATE TRIGGER "reference_types" BEFORE INSERT OR UPDATE OF "id", "from_id", "to_id" ON "reference"
  FOR EACH ROW EXECUTE FUNCTION "check_types"('id', 'reference', 'from_id', 'company,contact,opportunity,project,task,document,meeting,proposal,recurring_payment,payment,goal,idea,feedback', 'to_id', 'company,contact,opportunity,project,task,document,meeting,proposal,recurring_payment,payment,goal,idea,feedback');--> statement-breakpoint
DROP TRIGGER "body_update_types" ON "body_update";--> statement-breakpoint
CREATE TRIGGER "body_update_types" BEFORE INSERT OR UPDATE OF "entity_id" ON "body_update"
  FOR EACH ROW EXECUTE FUNCTION "check_types"('entity_id', 'document,meeting,proposal,company,contact,opportunity,project,task,recurring_payment,payment,goal,idea,feedback,transcript');--> statement-breakpoint
DROP TRIGGER "body_author_types" ON "body_author";--> statement-breakpoint
CREATE TRIGGER "body_author_types" BEFORE INSERT OR UPDATE OF "entity_id" ON "body_author"
  FOR EACH ROW EXECUTE FUNCTION "check_types"('entity_id', 'document,meeting,proposal,company,contact,opportunity,project,task,recurring_payment,payment,goal,idea,feedback,transcript');
