CREATE TYPE "public"."asset_status" AS ENUM('draft', 'final');--> statement-breakpoint
CREATE TYPE "public"."release_kind" AS ENUM('design_system', 'template');--> statement-breakpoint
ALTER TYPE "public"."entity_type" ADD VALUE 'design_system' BEFORE 'settings';--> statement-breakpoint
ALTER TYPE "public"."entity_type" ADD VALUE 'template' BEFORE 'settings';--> statement-breakpoint
ALTER TYPE "public"."entity_type" ADD VALUE 'asset' BEFORE 'settings';--> statement-breakpoint
CREATE TABLE "asset" (
	"id" uuid PRIMARY KEY NOT NULL,
	"title" text NOT NULL,
	"status" "asset_status" NOT NULL,
	"final_on" date,
	"template_id" uuid,
	"about_id" uuid,
	"config" jsonb NOT NULL,
	"template_release" text NOT NULL,
	"design_release" text NOT NULL,
	CONSTRAINT "asset_named" CHECK (btrim("asset"."title") <> '' and char_length("asset"."title") <= 500),
	CONSTRAINT "asset_days" CHECK ("asset"."final_on" between '1000-01-01' and '9999-12-31'),
	CONSTRAINT "asset_final" CHECK (("asset"."status" = 'final') = ("asset"."final_on" is not null)),
	CONSTRAINT "asset_config" CHECK (jsonb_typeof("asset"."config") = 'object')
);
--> statement-breakpoint
CREATE TABLE "asset_pdf" (
	"asset_id" uuid PRIMARY KEY NOT NULL,
	"fingerprint" text NOT NULL,
	"content" "bytea" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "design_system" (
	"id" uuid PRIMARY KEY NOT NULL,
	"title" text NOT NULL,
	"description" text NOT NULL,
	"release" text NOT NULL,
	CONSTRAINT "design_system_named" CHECK (btrim("design_system"."title") <> '' and char_length("design_system"."title") <= 500),
	CONSTRAINT "design_system_fits" CHECK (char_length("design_system"."description") <= 2000)
);
--> statement-breakpoint
CREATE TABLE "release" (
	"hash" text PRIMARY KEY NOT NULL,
	"kind" "release_kind" NOT NULL,
	"design_hash" text,
	"source" "bytea" NOT NULL,
	"compiled" "bytea" NOT NULL,
	"manifest" json NOT NULL,
	"preview" "bytea" NOT NULL,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "release_hash" CHECK ("release"."hash" ~ '^[0-9a-f]{64}$'),
	CONSTRAINT "release_design" CHECK (("release"."kind" = 'template') = ("release"."design_hash" is not null))
);
--> statement-breakpoint
CREATE TABLE "template" (
	"id" uuid PRIMARY KEY NOT NULL,
	"title" text NOT NULL,
	"description" text NOT NULL,
	"design_system_id" uuid,
	"release" text NOT NULL,
	"record_types" "entity_type"[] NOT NULL,
	"prints" text,
	CONSTRAINT "template_named" CHECK (btrim("template"."title") <> '' and char_length("template"."title") <= 500),
	CONSTRAINT "template_fits" CHECK (char_length("template"."description") <= 2000),
	CONSTRAINT "template_prints" CHECK ("template"."prints" in ('invoice', 'proposal'))
);
--> statement-breakpoint
ALTER TABLE "invoice_pdf" ALTER COLUMN "content" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "invoice" ADD COLUMN "layout_id" uuid;--> statement-breakpoint
ALTER TABLE "invoice_pdf" ADD COLUMN "look" jsonb;--> statement-breakpoint
ALTER TABLE "proposal" ADD COLUMN "layout_id" uuid;--> statement-breakpoint
ALTER TABLE "settings" ADD COLUMN "logo_id" uuid;--> statement-breakpoint
ALTER TABLE "settings" ADD COLUMN "color" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "settings" ADD COLUMN "invoice_template_id" uuid;--> statement-breakpoint
ALTER TABLE "settings" ADD COLUMN "proposal_template_id" uuid;--> statement-breakpoint
ALTER TABLE "asset" ADD CONSTRAINT "asset_id_entity_id_fk" FOREIGN KEY ("id") REFERENCES "public"."entity"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "asset" ADD CONSTRAINT "asset_template_id_template_id_fk" FOREIGN KEY ("template_id") REFERENCES "public"."template"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "asset" ADD CONSTRAINT "asset_about_id_entity_id_fk" FOREIGN KEY ("about_id") REFERENCES "public"."entity"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "asset" ADD CONSTRAINT "asset_template_release_release_hash_fk" FOREIGN KEY ("template_release") REFERENCES "public"."release"("hash") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "asset" ADD CONSTRAINT "asset_design_release_release_hash_fk" FOREIGN KEY ("design_release") REFERENCES "public"."release"("hash") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "asset_pdf" ADD CONSTRAINT "asset_pdf_asset_id_asset_id_fk" FOREIGN KEY ("asset_id") REFERENCES "public"."asset"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "design_system" ADD CONSTRAINT "design_system_id_entity_id_fk" FOREIGN KEY ("id") REFERENCES "public"."entity"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "design_system" ADD CONSTRAINT "design_system_release_release_hash_fk" FOREIGN KEY ("release") REFERENCES "public"."release"("hash") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "release" ADD CONSTRAINT "release_design_hash_release_hash_fk" FOREIGN KEY ("design_hash") REFERENCES "public"."release"("hash") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "release" ADD CONSTRAINT "release_created_by_actor_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."actor"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "template" ADD CONSTRAINT "template_id_entity_id_fk" FOREIGN KEY ("id") REFERENCES "public"."entity"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "template" ADD CONSTRAINT "template_design_system_id_design_system_id_fk" FOREIGN KEY ("design_system_id") REFERENCES "public"."design_system"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "template" ADD CONSTRAINT "template_release_release_hash_fk" FOREIGN KEY ("release") REFERENCES "public"."release"("hash") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "asset_template" ON "asset" USING btree ("template_id");--> statement-breakpoint
CREATE INDEX "asset_about" ON "asset" USING btree ("about_id");--> statement-breakpoint
CREATE INDEX "template_design" ON "template" USING btree ("design_system_id");--> statement-breakpoint
ALTER TABLE "invoice" ADD CONSTRAINT "invoice_layout_id_asset_id_fk" FOREIGN KEY ("layout_id") REFERENCES "public"."asset"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "proposal" ADD CONSTRAINT "proposal_layout_id_asset_id_fk" FOREIGN KEY ("layout_id") REFERENCES "public"."asset"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "settings" ADD CONSTRAINT "settings_logo_id_file_id_fk" FOREIGN KEY ("logo_id") REFERENCES "public"."file"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "settings" ADD CONSTRAINT "settings_invoice_template_id_template_id_fk" FOREIGN KEY ("invoice_template_id") REFERENCES "public"."template"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "settings" ADD CONSTRAINT "settings_proposal_template_id_template_id_fk" FOREIGN KEY ("proposal_template_id") REFERENCES "public"."template"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "invoice_layout" ON "invoice" USING btree ("layout_id");--> statement-breakpoint
CREATE INDEX "proposal_layout" ON "proposal" USING btree ("layout_id");--> statement-breakpoint
ALTER TABLE "settings" ADD CONSTRAINT "settings_color" CHECK ("settings"."color" ~ '^(#[0-9a-f]{6})?$');--> statement-breakpoint
-- Every row belongs to an entity of its own type, and links only go to the types they may, see 0004.
CREATE TRIGGER "design_system_types" BEFORE INSERT OR UPDATE OF "id" ON "design_system"
  FOR EACH ROW EXECUTE FUNCTION "check_types"('id', 'design_system');--> statement-breakpoint
CREATE TRIGGER "template_types" BEFORE INSERT OR UPDATE OF "id" ON "template"
  FOR EACH ROW EXECUTE FUNCTION "check_types"('id', 'template');--> statement-breakpoint
CREATE TRIGGER "asset_types" BEFORE INSERT OR UPDATE OF "id", "about_id" ON "asset"
  FOR EACH ROW EXECUTE FUNCTION "check_types"('id', 'asset', 'about_id', 'company,contact,opportunity,project,task,document,meeting,proposal,invoice,income,expense,goal,idea,feedback');--> statement-breakpoint
-- An entity and the row with its fields only exist together, see 0007.
CREATE CONSTRAINT TRIGGER "design_system_whole" AFTER DELETE ON "design_system"
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION "check_whole"();--> statement-breakpoint
CREATE CONSTRAINT TRIGGER "template_whole" AFTER DELETE ON "template"
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION "check_whole"();--> statement-breakpoint
CREATE CONSTRAINT TRIGGER "asset_whole" AFTER DELETE ON "asset"
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION "check_whole"();--> statement-breakpoint
-- What can point to an asset.
DROP TRIGGER "task_types" ON "task";--> statement-breakpoint
CREATE TRIGGER "task_types" BEFORE INSERT OR UPDATE OF "id", "about_id" ON "task"
  FOR EACH ROW EXECUTE FUNCTION "check_types"('id', 'task', 'about_id', 'company,contact,opportunity,proposal,meeting,document,income,expense,invoice,goal,idea,feedback,automation,asset');--> statement-breakpoint
DROP TRIGGER "document_types" ON "document";--> statement-breakpoint
CREATE TRIGGER "document_types" BEFORE INSERT OR UPDATE OF "id", "about_id" ON "document"
  FOR EACH ROW EXECUTE FUNCTION "check_types"('id', 'document', 'about_id', 'company,contact,opportunity,project,task,meeting,proposal,income,expense,invoice,goal,idea,feedback,automation,asset');--> statement-breakpoint
DROP TRIGGER "file_types" ON "file";--> statement-breakpoint
CREATE TRIGGER "file_types" BEFORE INSERT OR UPDATE OF "id", "target_id" ON "file"
  FOR EACH ROW EXECUTE FUNCTION "check_types"('id', 'file', 'target_id', 'company,contact,opportunity,project,task,document,meeting,proposal,income,expense,invoice,goal,idea,feedback,automation,asset,message');--> statement-breakpoint
DROP TRIGGER "comment_types" ON "comment";--> statement-breakpoint
CREATE TRIGGER "comment_types" BEFORE INSERT OR UPDATE OF "id", "target_id" ON "comment"
  FOR EACH ROW EXECUTE FUNCTION "check_types"('id', 'comment', 'target_id', 'company,contact,opportunity,project,task,document,meeting,proposal,income,expense,invoice,goal,idea,feedback,automation,asset,file');--> statement-breakpoint
DROP TRIGGER "notification_types" ON "notification";--> statement-breakpoint
CREATE TRIGGER "notification_types" BEFORE INSERT OR UPDATE OF "id", "about_id", "comment_id" ON "notification"
  FOR EACH ROW EXECUTE FUNCTION "check_types"('id', 'notification', 'about_id', 'company,contact,opportunity,project,task,document,meeting,proposal,income,expense,invoice,goal,idea,feedback,automation,asset,file,conversation', 'comment_id', 'comment,message');--> statement-breakpoint
DROP TRIGGER "reference_types" ON "reference";--> statement-breakpoint
CREATE TRIGGER "reference_types" BEFORE INSERT OR UPDATE OF "id", "from_id", "to_id" ON "reference"
  FOR EACH ROW EXECUTE FUNCTION "check_types"('id', 'reference', 'from_id', 'company,contact,opportunity,project,task,document,meeting,proposal,income,expense,invoice,goal,idea,feedback,automation,asset', 'to_id', 'company,contact,opportunity,project,task,document,meeting,proposal,income,expense,invoice,goal,idea,feedback,automation,asset');--> statement-breakpoint
DROP TRIGGER "run_types" ON "run";--> statement-breakpoint
CREATE TRIGGER "run_types" BEFORE INSERT OR UPDATE OF "id", "about_id" ON "run"
  FOR EACH ROW EXECUTE FUNCTION "check_types"('id', 'run', 'about_id', 'company,contact,opportunity,project,task,document,meeting,proposal,income,expense,invoice,goal,idea,feedback,asset,file');
