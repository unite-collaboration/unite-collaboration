-- The name is needed for a table.
ALTER INDEX "opportunity_contact" RENAME TO "opportunity_by_contact";--> statement-breakpoint
CREATE TYPE "public"."contact_role" AS ENUM('champion', 'decider', 'blocker', 'user');--> statement-breakpoint
CREATE TYPE "public"."decision_status" AS ENUM('open', 'decided', 'superseded');--> statement-breakpoint
CREATE TYPE "public"."goal_status" AS ENUM('draft', 'active', 'reached', 'dropped');--> statement-breakpoint
CREATE TYPE "public"."idea_status" AS ENUM('open', 'accepted', 'dropped');--> statement-breakpoint
CREATE TYPE "public"."meeting_type" AS ENUM('daily', 'retro', 'internal', 'external');--> statement-breakpoint
CREATE TYPE "public"."project_area" AS ENUM('product', 'sales', 'communication', 'organisation');--> statement-breakpoint
CREATE TYPE "public"."reference_kind" AS ENUM('related', 'source', 'mentioned');--> statement-breakpoint
ALTER TYPE "public"."entity_type" ADD VALUE 'opportunity_contact' BEFORE 'project';--> statement-breakpoint
ALTER TYPE "public"."entity_type" ADD VALUE 'goal' BEFORE 'project';--> statement-breakpoint
ALTER TYPE "public"."entity_type" ADD VALUE 'transcript' BEFORE 'reference';--> statement-breakpoint
ALTER TYPE "public"."entity_type" ADD VALUE 'idea' BEFORE 'reference';--> statement-breakpoint
ALTER TYPE "public"."entity_type" ADD VALUE 'feedback' BEFORE 'reference';--> statement-breakpoint
ALTER TYPE "public"."entity_type" ADD VALUE 'decision' BEFORE 'reference';--> statement-breakpoint
CREATE TABLE "decision" (
	"id" uuid PRIMARY KEY NOT NULL,
	"statement" text NOT NULL,
	"status" "decision_status" NOT NULL,
	"decided_on" date,
	"meeting_id" uuid,
	"superseded_by_id" uuid,
	CONSTRAINT "decision_stated" CHECK (btrim("decision"."statement") <> '' and char_length("decision"."statement") <= 1000),
	CONSTRAINT "decision_days" CHECK ("decision"."decided_on" between '1000-01-01' and '9999-12-31'),
	CONSTRAINT "decision_decided" CHECK (("decision"."status" = 'open') = ("decision"."decided_on" is null))
);
--> statement-breakpoint
CREATE TABLE "feedback" (
	"id" uuid PRIMARY KEY NOT NULL,
	"statement" text NOT NULL,
	"company_id" uuid,
	"contact_id" uuid,
	"meeting_id" uuid,
	"at" integer,
	"source" text NOT NULL,
	"said_on" date,
	"important" boolean NOT NULL,
	CONSTRAINT "feedback_stated" CHECK (btrim("feedback"."statement") <> '' and char_length("feedback"."statement") <= 1000),
	CONSTRAINT "feedback_fits" CHECK (char_length("feedback"."source") <= 500),
	CONSTRAINT "feedback_days" CHECK ("feedback"."said_on" between '1000-01-01' and '9999-12-31'),
	CONSTRAINT "feedback_at" CHECK ("feedback"."at" between 0 and 1000000)
);
--> statement-breakpoint
CREATE TABLE "goal" (
	"id" uuid PRIMARY KEY NOT NULL,
	"title" text NOT NULL,
	"status" "goal_status" NOT NULL,
	"measured_by" text NOT NULL,
	"target_on" date,
	"review_on" date,
	"owner_id" uuid,
	CONSTRAINT "goal_named" CHECK (btrim("goal"."title") <> '' and char_length("goal"."title") <= 500),
	CONSTRAINT "goal_fits" CHECK (char_length("goal"."measured_by") <= 500),
	CONSTRAINT "goal_days" CHECK ("goal"."target_on" between '1000-01-01' and '9999-12-31' and "goal"."review_on" between '1000-01-01' and '9999-12-31')
);
--> statement-breakpoint
CREATE TABLE "idea" (
	"id" uuid PRIMARY KEY NOT NULL,
	"title" text NOT NULL,
	"status" "idea_status" NOT NULL,
	"need" text NOT NULL,
	"product" text NOT NULL,
	"goal_id" uuid,
	CONSTRAINT "idea_named" CHECK (btrim("idea"."title") <> '' and char_length("idea"."title") <= 500),
	CONSTRAINT "idea_fits" CHECK (char_length("idea"."need") <= 2000 and char_length("idea"."product") <= 500)
);
--> statement-breakpoint
CREATE TABLE "opportunity_contact" (
	"id" uuid PRIMARY KEY NOT NULL,
	"opportunity_id" uuid NOT NULL,
	"contact_id" uuid NOT NULL,
	"role" "contact_role",
	"note" text NOT NULL,
	CONSTRAINT "opportunity_contact_fits" CHECK (char_length("opportunity_contact"."note") <= 500)
);
--> statement-breakpoint
CREATE TABLE "transcript" (
	"id" uuid PRIMARY KEY NOT NULL,
	"meeting_id" uuid NOT NULL
);
--> statement-breakpoint
ALTER TABLE "company" DROP CONSTRAINT "company_fits";--> statement-breakpoint
ALTER TABLE "company" ADD COLUMN "industry" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "company" ADD COLUMN "region" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "document" ADD COLUMN "icon" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "document" ADD COLUMN "about_id" uuid;--> statement-breakpoint
ALTER TABLE "entity" ADD COLUMN "external_id" text;--> statement-breakpoint
ALTER TABLE "entity" ADD COLUMN "source_url" text;--> statement-breakpoint
ALTER TABLE "entity" ADD COLUMN "import_id" text;--> statement-breakpoint
ALTER TABLE "meeting" ADD COLUMN "type" "meeting_type";--> statement-breakpoint
ALTER TABLE "meeting" ADD COLUMN "on" date;--> statement-breakpoint
ALTER TABLE "opportunity" ADD COLUMN "summary" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "opportunity" ADD COLUMN "trigger" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "opportunity" ADD COLUMN "lost_reason" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "project" ADD COLUMN "area" "project_area";--> statement-breakpoint
ALTER TABLE "project" ADD COLUMN "goal_id" uuid;--> statement-breakpoint
ALTER TABLE "project" ADD COLUMN "opportunity_id" uuid;--> statement-breakpoint
ALTER TABLE "project" ADD COLUMN "icon" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "reference" ADD COLUMN "kind" "reference_kind" DEFAULT 'related' NOT NULL;--> statement-breakpoint
ALTER TABLE "task" ADD COLUMN "waiting_for" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "decision" ADD CONSTRAINT "decision_id_entity_id_fk" FOREIGN KEY ("id") REFERENCES "public"."entity"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "decision" ADD CONSTRAINT "decision_meeting_id_meeting_id_fk" FOREIGN KEY ("meeting_id") REFERENCES "public"."meeting"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "decision" ADD CONSTRAINT "decision_superseded_by_id_decision_id_fk" FOREIGN KEY ("superseded_by_id") REFERENCES "public"."decision"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "feedback" ADD CONSTRAINT "feedback_id_entity_id_fk" FOREIGN KEY ("id") REFERENCES "public"."entity"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "feedback" ADD CONSTRAINT "feedback_company_id_company_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."company"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "feedback" ADD CONSTRAINT "feedback_contact_id_contact_id_fk" FOREIGN KEY ("contact_id") REFERENCES "public"."contact"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "feedback" ADD CONSTRAINT "feedback_meeting_id_meeting_id_fk" FOREIGN KEY ("meeting_id") REFERENCES "public"."meeting"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "goal" ADD CONSTRAINT "goal_id_entity_id_fk" FOREIGN KEY ("id") REFERENCES "public"."entity"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "goal" ADD CONSTRAINT "goal_owner_id_actor_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."actor"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "idea" ADD CONSTRAINT "idea_id_entity_id_fk" FOREIGN KEY ("id") REFERENCES "public"."entity"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "idea" ADD CONSTRAINT "idea_goal_id_goal_id_fk" FOREIGN KEY ("goal_id") REFERENCES "public"."goal"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "opportunity_contact" ADD CONSTRAINT "opportunity_contact_id_entity_id_fk" FOREIGN KEY ("id") REFERENCES "public"."entity"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "opportunity_contact" ADD CONSTRAINT "opportunity_contact_opportunity_id_opportunity_id_fk" FOREIGN KEY ("opportunity_id") REFERENCES "public"."opportunity"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "opportunity_contact" ADD CONSTRAINT "opportunity_contact_contact_id_contact_id_fk" FOREIGN KEY ("contact_id") REFERENCES "public"."contact"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transcript" ADD CONSTRAINT "transcript_id_entity_id_fk" FOREIGN KEY ("id") REFERENCES "public"."entity"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transcript" ADD CONSTRAINT "transcript_meeting_id_meeting_id_fk" FOREIGN KEY ("meeting_id") REFERENCES "public"."meeting"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "decision_meeting" ON "decision" USING btree ("meeting_id");--> statement-breakpoint
CREATE INDEX "decision_superseded" ON "decision" USING btree ("superseded_by_id");--> statement-breakpoint
CREATE INDEX "feedback_company" ON "feedback" USING btree ("company_id");--> statement-breakpoint
CREATE INDEX "feedback_contact" ON "feedback" USING btree ("contact_id");--> statement-breakpoint
CREATE INDEX "feedback_meeting" ON "feedback" USING btree ("meeting_id");--> statement-breakpoint
CREATE INDEX "idea_goal" ON "idea" USING btree ("goal_id");--> statement-breakpoint
CREATE INDEX "opportunity_contact_opportunity" ON "opportunity_contact" USING btree ("opportunity_id");--> statement-breakpoint
CREATE INDEX "opportunity_contact_contact" ON "opportunity_contact" USING btree ("contact_id");--> statement-breakpoint
CREATE INDEX "transcript_meeting" ON "transcript" USING btree ("meeting_id");--> statement-breakpoint
ALTER TABLE "document" ADD CONSTRAINT "document_about_id_entity_id_fk" FOREIGN KEY ("about_id") REFERENCES "public"."entity"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project" ADD CONSTRAINT "project_goal_id_goal_id_fk" FOREIGN KEY ("goal_id") REFERENCES "public"."goal"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project" ADD CONSTRAINT "project_opportunity_id_opportunity_id_fk" FOREIGN KEY ("opportunity_id") REFERENCES "public"."opportunity"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "document_about" ON "document" USING btree ("about_id");--> statement-breakpoint
CREATE INDEX "entity_import" ON "entity" USING btree ("import_id") WHERE "entity"."import_id" is not null;--> statement-breakpoint
CREATE INDEX "project_goal" ON "project" USING btree ("goal_id");--> statement-breakpoint
CREATE INDEX "project_opportunity" ON "project" USING btree ("opportunity_id");--> statement-breakpoint
ALTER TABLE "entity" ADD CONSTRAINT "entity_external_id_unique" UNIQUE("external_id");--> statement-breakpoint
ALTER TABLE "company" ADD CONSTRAINT "company_fits" CHECK (char_length("company"."website") <= 500 and char_length("company"."email") <= 500 and char_length("company"."phone") <= 500 and char_length("company"."address") <= 500 and char_length("company"."vat_id") <= 500 and char_length("company"."industry") <= 500 and char_length("company"."region") <= 500);--> statement-breakpoint
ALTER TABLE "document" ADD CONSTRAINT "document_fits" CHECK (char_length("document"."icon") <= 32);--> statement-breakpoint
ALTER TABLE "meeting" ADD CONSTRAINT "meeting_days" CHECK ("meeting"."on" between '1000-01-01' and '9999-12-31');--> statement-breakpoint
ALTER TABLE "meeting" ADD CONSTRAINT "meeting_when" CHECK ("meeting"."on" is null or "meeting"."starts_at" is null);--> statement-breakpoint
ALTER TABLE "opportunity" ADD CONSTRAINT "opportunity_fits" CHECK (char_length("opportunity"."summary") <= 5000 and char_length("opportunity"."trigger") <= 500 and char_length("opportunity"."lost_reason") <= 500);--> statement-breakpoint
ALTER TABLE "project" ADD CONSTRAINT "project_fits" CHECK (char_length("project"."icon") <= 32);--> statement-breakpoint
ALTER TABLE "task" ADD CONSTRAINT "task_fits" CHECK (char_length("task"."waiting_for") <= 500);--> statement-breakpoint
-- Which types the links of each new type may go to, and of those that can go to the new ones, see 0004.
CREATE TRIGGER "opportunity_contact_types" BEFORE INSERT OR UPDATE OF "id" ON "opportunity_contact"
  FOR EACH ROW EXECUTE FUNCTION "check_types"('id', 'opportunity_contact');--> statement-breakpoint
CREATE TRIGGER "goal_types" BEFORE INSERT OR UPDATE OF "id" ON "goal"
  FOR EACH ROW EXECUTE FUNCTION "check_types"('id', 'goal');--> statement-breakpoint
CREATE TRIGGER "transcript_types" BEFORE INSERT OR UPDATE OF "id" ON "transcript"
  FOR EACH ROW EXECUTE FUNCTION "check_types"('id', 'transcript');--> statement-breakpoint
CREATE TRIGGER "idea_types" BEFORE INSERT OR UPDATE OF "id" ON "idea"
  FOR EACH ROW EXECUTE FUNCTION "check_types"('id', 'idea');--> statement-breakpoint
CREATE TRIGGER "feedback_types" BEFORE INSERT OR UPDATE OF "id" ON "feedback"
  FOR EACH ROW EXECUTE FUNCTION "check_types"('id', 'feedback');--> statement-breakpoint
CREATE TRIGGER "decision_types" BEFORE INSERT OR UPDATE OF "id" ON "decision"
  FOR EACH ROW EXECUTE FUNCTION "check_types"('id', 'decision');--> statement-breakpoint
DROP TRIGGER "task_types" ON "task";--> statement-breakpoint
CREATE TRIGGER "task_types" BEFORE INSERT OR UPDATE OF "id", "about_id" ON "task"
  FOR EACH ROW EXECUTE FUNCTION "check_types"('id', 'task', 'about_id', 'company,contact,opportunity,proposal,meeting,document,recurring_payment,payment,goal,idea,feedback,decision');--> statement-breakpoint
DROP TRIGGER "document_types" ON "document";--> statement-breakpoint
CREATE TRIGGER "document_types" BEFORE INSERT OR UPDATE OF "id", "about_id" ON "document"
  FOR EACH ROW EXECUTE FUNCTION "check_types"('id', 'document', 'about_id', 'company,contact,opportunity,project,task,meeting,proposal,recurring_payment,payment,goal,idea,feedback,decision');--> statement-breakpoint
DROP TRIGGER "file_types" ON "file";--> statement-breakpoint
CREATE TRIGGER "file_types" BEFORE INSERT OR UPDATE OF "id", "target_id" ON "file"
  FOR EACH ROW EXECUTE FUNCTION "check_types"('id', 'file', 'target_id', 'company,contact,opportunity,project,task,document,meeting,proposal,recurring_payment,payment,goal,idea,feedback,decision,message');--> statement-breakpoint
DROP TRIGGER "comment_types" ON "comment";--> statement-breakpoint
CREATE TRIGGER "comment_types" BEFORE INSERT OR UPDATE OF "id", "target_id" ON "comment"
  FOR EACH ROW EXECUTE FUNCTION "check_types"('id', 'comment', 'target_id', 'company,contact,opportunity,project,task,document,meeting,proposal,recurring_payment,payment,goal,idea,feedback,decision,file');--> statement-breakpoint
DROP TRIGGER "notification_types" ON "notification";--> statement-breakpoint
CREATE TRIGGER "notification_types" BEFORE INSERT OR UPDATE OF "id", "about_id", "comment_id" ON "notification"
  FOR EACH ROW EXECUTE FUNCTION "check_types"('id', 'notification', 'about_id', 'company,contact,opportunity,project,task,document,meeting,proposal,recurring_payment,payment,goal,idea,feedback,decision,file,conversation', 'comment_id', 'comment,message');--> statement-breakpoint
DROP TRIGGER "reference_types" ON "reference";--> statement-breakpoint
CREATE TRIGGER "reference_types" BEFORE INSERT OR UPDATE OF "id", "from_id", "to_id" ON "reference"
  FOR EACH ROW EXECUTE FUNCTION "check_types"('id', 'reference', 'from_id', 'company,contact,opportunity,project,task,document,meeting,proposal,recurring_payment,payment,goal,idea,feedback,decision', 'to_id', 'company,contact,opportunity,project,task,document,meeting,proposal,recurring_payment,payment,goal,idea,feedback,decision');--> statement-breakpoint
-- An entity and the row with its fields only exist together, see 0007.
CREATE CONSTRAINT TRIGGER "opportunity_contact_whole" AFTER DELETE ON "opportunity_contact"
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION "check_whole"();--> statement-breakpoint
CREATE CONSTRAINT TRIGGER "goal_whole" AFTER DELETE ON "goal"
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION "check_whole"();--> statement-breakpoint
CREATE CONSTRAINT TRIGGER "transcript_whole" AFTER DELETE ON "transcript"
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION "check_whole"();--> statement-breakpoint
CREATE CONSTRAINT TRIGGER "idea_whole" AFTER DELETE ON "idea"
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION "check_whole"();--> statement-breakpoint
CREATE CONSTRAINT TRIGGER "feedback_whole" AFTER DELETE ON "feedback"
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION "check_whole"();--> statement-breakpoint
CREATE CONSTRAINT TRIGGER "decision_whole" AFTER DELETE ON "decision"
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION "check_whole"();--> statement-breakpoint
DROP TRIGGER "body_update_types" ON "body_update";--> statement-breakpoint
CREATE TRIGGER "body_update_types" BEFORE INSERT OR UPDATE OF "entity_id" ON "body_update"
  FOR EACH ROW EXECUTE FUNCTION "check_types"('entity_id', 'document,meeting,proposal,company,contact,opportunity,project,task,recurring_payment,payment,goal,idea,feedback,decision,transcript');--> statement-breakpoint
DROP TRIGGER "body_author_types" ON "body_author";--> statement-breakpoint
CREATE TRIGGER "body_author_types" BEFORE INSERT OR UPDATE OF "entity_id" ON "body_author"
  FOR EACH ROW EXECUTE FUNCTION "check_types"('entity_id', 'document,meeting,proposal,company,contact,opportunity,project,task,recurring_payment,payment,goal,idea,feedback,decision,transcript');
