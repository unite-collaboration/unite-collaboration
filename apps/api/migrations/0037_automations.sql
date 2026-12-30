CREATE TYPE "public"."automation_occasion" AS ENUM('click', 'on_create', 'on_status', 'schedule', 'before_meeting', 'after_meeting');--> statement-breakpoint
ALTER TYPE "public"."entity_type" ADD VALUE 'automation' BEFORE 'reference';--> statement-breakpoint
ALTER TYPE "public"."entity_type" ADD VALUE 'run' BEFORE 'reference';--> statement-breakpoint
ALTER TYPE "public"."notification_reason" ADD VALUE 'failed';--> statement-breakpoint
CREATE TABLE "automation" (
	"id" uuid PRIMARY KEY NOT NULL,
	"title" text NOT NULL,
	"occasion" "automation_occasion" NOT NULL,
	"record_type" "entity_type",
	"reaches" text,
	"starts_itself" boolean NOT NULL,
	"after_claude" boolean NOT NULL,
	"asks_first" boolean NOT NULL,
	"weekdays" integer[] NOT NULL,
	"month_day" integer,
	"time" text NOT NULL,
	"meeting_type" "meeting_type",
	CONSTRAINT "automation_named" CHECK (btrim("automation"."title") <> '' and char_length("automation"."title") <= 500),
	CONSTRAINT "automation_weekdays" CHECK (1 <= all ("automation"."weekdays") and 7 >= all ("automation"."weekdays") and cardinality("automation"."weekdays") <= 7),
	CONSTRAINT "automation_fits" CHECK (char_length("automation"."reaches") <= 50),
	CONSTRAINT "automation_month_day" CHECK ("automation"."month_day" between 1 and 31),
	CONSTRAINT "automation_time" CHECK ("automation"."time" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$')
);
--> statement-breakpoint
CREATE TABLE "automation_cue" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"automation_id" uuid NOT NULL,
	"about_id" uuid NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL,
	"causes" uuid[] DEFAULT '{}'::uuid[] NOT NULL,
	CONSTRAINT "automation_cue_once" UNIQUE("automation_id","about_id")
);
--> statement-breakpoint
CREATE TABLE "automation_start" (
	"id" uuid PRIMARY KEY NOT NULL,
	"owner_id" uuid NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL,
	"causes" uuid[] DEFAULT '{}'::uuid[] NOT NULL
);
--> statement-breakpoint
CREATE TABLE "automation_state" (
	"automation_id" uuid PRIMARY KEY NOT NULL,
	"active_since" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "run" (
	"id" uuid PRIMARY KEY NOT NULL,
	"automation_id" uuid NOT NULL,
	"about_id" uuid,
	"by_itself" boolean NOT NULL
);
--> statement-breakpoint
ALTER TABLE "agent_request" ADD COLUMN "answer" text;--> statement-breakpoint
ALTER TABLE "agent_request" ADD COLUMN "task_id" uuid;--> statement-breakpoint
ALTER TABLE "agent_request" ADD COLUMN "needs_you" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "automation" ADD CONSTRAINT "automation_id_entity_id_fk" FOREIGN KEY ("id") REFERENCES "public"."entity"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "automation_start" ADD CONSTRAINT "automation_start_owner_id_actor_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."actor"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "automation_state" ADD CONSTRAINT "automation_state_automation_id_entity_id_fk" FOREIGN KEY ("automation_id") REFERENCES "public"."entity"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "run" ADD CONSTRAINT "run_id_entity_id_fk" FOREIGN KEY ("id") REFERENCES "public"."entity"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "run" ADD CONSTRAINT "run_automation_id_automation_id_fk" FOREIGN KEY ("automation_id") REFERENCES "public"."automation"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "run" ADD CONSTRAINT "run_about_id_entity_id_fk" FOREIGN KEY ("about_id") REFERENCES "public"."entity"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_request" ADD CONSTRAINT "agent_request_task_id_task_id_fk" FOREIGN KEY ("task_id") REFERENCES "public"."task"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "agent_request_task" ON "agent_request" USING btree ("task_id");--> statement-breakpoint
ALTER TABLE "automation_cue" ADD CONSTRAINT "automation_cue_automation_id_automation_id_fk" FOREIGN KEY ("automation_id") REFERENCES "public"."automation"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "automation_cue" ADD CONSTRAINT "automation_cue_about_id_entity_id_fk" FOREIGN KEY ("about_id") REFERENCES "public"."entity"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "automation_cue_about" ON "automation_cue" USING btree ("about_id");--> statement-breakpoint
CREATE INDEX "automation_start_owner" ON "automation_start" USING btree ("owner_id","at");--> statement-breakpoint
CREATE INDEX "run_automation" ON "run" USING btree ("automation_id");--> statement-breakpoint
CREATE INDEX "run_about" ON "run" USING btree ("about_id");--> statement-breakpoint
-- Every row belongs to an entity of its own type, and links only go to the types they may, see 0004.
CREATE TRIGGER "automation_types" BEFORE INSERT OR UPDATE OF "id" ON "automation"
  FOR EACH ROW EXECUTE FUNCTION "check_types"('id', 'automation');--> statement-breakpoint
CREATE TRIGGER "run_types" BEFORE INSERT OR UPDATE OF "id", "about_id" ON "run"
  FOR EACH ROW EXECUTE FUNCTION "check_types"('id', 'run', 'about_id', 'company,contact,opportunity,project,task,document,meeting,proposal,income,expense,invoice,goal,idea,feedback,file');--> statement-breakpoint
CREATE TRIGGER "automation_state_types" BEFORE INSERT OR UPDATE OF "automation_id" ON "automation_state"
  FOR EACH ROW EXECUTE FUNCTION "check_types"('automation_id', 'automation');--> statement-breakpoint
-- An entity and the row with its fields only exist together, see 0007.
CREATE CONSTRAINT TRIGGER "automation_whole" AFTER DELETE ON "automation"
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION "check_whole"();--> statement-breakpoint
CREATE CONSTRAINT TRIGGER "run_whole" AFTER DELETE ON "run"
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION "check_whole"();--> statement-breakpoint
-- What can point to an automation.
DROP TRIGGER "task_types" ON "task";--> statement-breakpoint
CREATE TRIGGER "task_types" BEFORE INSERT OR UPDATE OF "id", "about_id" ON "task"
  FOR EACH ROW EXECUTE FUNCTION "check_types"('id', 'task', 'about_id', 'company,contact,opportunity,proposal,meeting,document,income,expense,invoice,goal,idea,feedback,automation');--> statement-breakpoint
DROP TRIGGER "document_types" ON "document";--> statement-breakpoint
CREATE TRIGGER "document_types" BEFORE INSERT OR UPDATE OF "id", "about_id" ON "document"
  FOR EACH ROW EXECUTE FUNCTION "check_types"('id', 'document', 'about_id', 'company,contact,opportunity,project,task,meeting,proposal,income,expense,invoice,goal,idea,feedback,automation');--> statement-breakpoint
DROP TRIGGER "file_types" ON "file";--> statement-breakpoint
CREATE TRIGGER "file_types" BEFORE INSERT OR UPDATE OF "id", "target_id" ON "file"
  FOR EACH ROW EXECUTE FUNCTION "check_types"('id', 'file', 'target_id', 'company,contact,opportunity,project,task,document,meeting,proposal,income,expense,invoice,goal,idea,feedback,automation,message');--> statement-breakpoint
DROP TRIGGER "comment_types" ON "comment";--> statement-breakpoint
CREATE TRIGGER "comment_types" BEFORE INSERT OR UPDATE OF "id", "target_id" ON "comment"
  FOR EACH ROW EXECUTE FUNCTION "check_types"('id', 'comment', 'target_id', 'company,contact,opportunity,project,task,document,meeting,proposal,income,expense,invoice,goal,idea,feedback,automation,file');--> statement-breakpoint
DROP TRIGGER "notification_types" ON "notification";--> statement-breakpoint
CREATE TRIGGER "notification_types" BEFORE INSERT OR UPDATE OF "id", "about_id", "comment_id" ON "notification"
  FOR EACH ROW EXECUTE FUNCTION "check_types"('id', 'notification', 'about_id', 'company,contact,opportunity,project,task,document,meeting,proposal,income,expense,invoice,goal,idea,feedback,automation,file,conversation', 'comment_id', 'comment,message');--> statement-breakpoint
DROP TRIGGER "reference_types" ON "reference";--> statement-breakpoint
CREATE TRIGGER "reference_types" BEFORE INSERT OR UPDATE OF "id", "from_id", "to_id" ON "reference"
  FOR EACH ROW EXECUTE FUNCTION "check_types"('id', 'reference', 'from_id', 'company,contact,opportunity,project,task,document,meeting,proposal,income,expense,invoice,goal,idea,feedback,automation', 'to_id', 'company,contact,opportunity,project,task,document,meeting,proposal,income,expense,invoice,goal,idea,feedback,automation');--> statement-breakpoint
DROP TRIGGER "body_update_types" ON "body_update";--> statement-breakpoint
CREATE TRIGGER "body_update_types" BEFORE INSERT OR UPDATE OF "entity_id" ON "body_update"
  FOR EACH ROW EXECUTE FUNCTION "check_types"('entity_id', 'document,meeting,proposal,company,contact,opportunity,project,task,income,expense,goal,idea,feedback,automation,transcript');--> statement-breakpoint
DROP TRIGGER "body_author_types" ON "body_author";--> statement-breakpoint
CREATE TRIGGER "body_author_types" BEFORE INSERT OR UPDATE OF "entity_id" ON "body_author"
  FOR EACH ROW EXECUTE FUNCTION "check_types"('entity_id', 'document,meeting,proposal,company,contact,opportunity,project,task,income,expense,goal,idea,feedback,automation,transcript');
