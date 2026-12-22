CREATE TYPE "public"."company_kind" AS ENUM('lead', 'customer', 'partner', 'supplier', 'other');--> statement-breakpoint
CREATE TYPE "public"."notification_reason" AS ENUM('mentioned', 'assigned', 'commented');--> statement-breakpoint
CREATE TYPE "public"."opportunity_stage" AS ENUM('lead', 'qualified', 'proposal', 'negotiation', 'won', 'lost');--> statement-breakpoint
CREATE TYPE "public"."payment_direction" AS ENUM('in', 'out');--> statement-breakpoint
CREATE TYPE "public"."payment_rhythm" AS ENUM('once', 'monthly', 'quarterly', 'yearly');--> statement-breakpoint
CREATE TYPE "public"."project_status" AS ENUM('planned', 'active', 'paused', 'done');--> statement-breakpoint
CREATE TYPE "public"."proposal_status" AS ENUM('draft', 'sent', 'accepted', 'declined');--> statement-breakpoint
ALTER TYPE "public"."entity_type" ADD VALUE 'company' BEFORE 'project';--> statement-breakpoint
ALTER TYPE "public"."entity_type" ADD VALUE 'contact' BEFORE 'project';--> statement-breakpoint
ALTER TYPE "public"."entity_type" ADD VALUE 'opportunity' BEFORE 'project';--> statement-breakpoint
ALTER TYPE "public"."entity_type" ADD VALUE 'meeting' BEFORE 'file';--> statement-breakpoint
ALTER TYPE "public"."entity_type" ADD VALUE 'attendee' BEFORE 'file';--> statement-breakpoint
ALTER TYPE "public"."entity_type" ADD VALUE 'proposal' BEFORE 'file';--> statement-breakpoint
ALTER TYPE "public"."entity_type" ADD VALUE 'line_item' BEFORE 'file';--> statement-breakpoint
ALTER TYPE "public"."entity_type" ADD VALUE 'payment' BEFORE 'file';--> statement-breakpoint
ALTER TYPE "public"."entity_type" ADD VALUE 'balance' BEFORE 'file';--> statement-breakpoint
ALTER TYPE "public"."entity_type" ADD VALUE 'notification';--> statement-breakpoint
ALTER TYPE "public"."reading_state" ADD VALUE 'deleting';--> statement-breakpoint
CREATE TABLE "attendee" (
	"id" uuid PRIMARY KEY NOT NULL,
	"meeting_id" uuid NOT NULL,
	"actor_id" uuid,
	"contact_id" uuid,
	CONSTRAINT "attendee_is_somebody" CHECK (num_nonnulls("attendee"."actor_id", "attendee"."contact_id") = 1)
);
--> statement-breakpoint
CREATE TABLE "balance" (
	"id" uuid PRIMARY KEY NOT NULL,
	"on" date NOT NULL,
	"amount" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "company" (
	"id" uuid PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"kind" "company_kind" NOT NULL,
	"website" text NOT NULL,
	"email" text NOT NULL,
	"phone" text NOT NULL,
	"address" text NOT NULL,
	"vat_id" text NOT NULL,
	"notes" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "contact" (
	"id" uuid PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"company_id" uuid,
	"role" text NOT NULL,
	"email" text NOT NULL,
	"phone" text NOT NULL,
	"notes" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "erased" (
	"id" uuid PRIMARY KEY NOT NULL,
	"seq" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "line_item" (
	"id" uuid PRIMARY KEY NOT NULL,
	"proposal_id" uuid NOT NULL,
	"title" text NOT NULL,
	"description" text NOT NULL,
	"position" double precision NOT NULL,
	"quantity" double precision NOT NULL,
	"unit" text NOT NULL,
	"unit_price" bigint NOT NULL,
	"tax_rate" double precision NOT NULL
);
--> statement-breakpoint
CREATE TABLE "meeting" (
	"id" uuid PRIMARY KEY NOT NULL,
	"title" text NOT NULL,
	"starts_at" timestamp with time zone,
	"ends_at" timestamp with time zone,
	"location" text NOT NULL,
	"company_id" uuid,
	"project_id" uuid
);
--> statement-breakpoint
CREATE TABLE "notification" (
	"id" uuid PRIMARY KEY NOT NULL,
	"recipient_id" uuid NOT NULL,
	"reason" "notification_reason" NOT NULL,
	"about_id" uuid NOT NULL,
	"comment_id" uuid,
	"by_id" uuid NOT NULL,
	"done" boolean NOT NULL
);
--> statement-breakpoint
CREATE TABLE "opportunity" (
	"id" uuid PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"stage" "opportunity_stage" NOT NULL,
	"company_id" uuid,
	"contact_id" uuid,
	"owner_id" uuid,
	"amount" bigint,
	"probability" integer,
	"closes_on" date,
	"notes" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "payment" (
	"id" uuid PRIMARY KEY NOT NULL,
	"title" text NOT NULL,
	"direction" "payment_direction" NOT NULL,
	"amount" bigint NOT NULL,
	"due_on" date NOT NULL,
	"paid_on" date,
	"rhythm" "payment_rhythm" NOT NULL,
	"repeats_until" date,
	"probability" integer NOT NULL,
	"company_id" uuid,
	"project_id" uuid,
	"proposal_id" uuid,
	"notes" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "proposal" (
	"id" uuid PRIMARY KEY NOT NULL,
	"title" text NOT NULL,
	"status" "proposal_status" NOT NULL,
	"opportunity_id" uuid,
	"company_id" uuid,
	"contact_id" uuid,
	"project_id" uuid,
	"sent_on" date,
	"valid_until" date
);
--> statement-breakpoint
ALTER TABLE "agent_request" DROP CONSTRAINT "agent_request_comment_id_entity_id_fk";
--> statement-breakpoint
ALTER TABLE "body_author" DROP CONSTRAINT "body_author_entity_id_entity_id_fk";
--> statement-breakpoint
ALTER TABLE "body_update" DROP CONSTRAINT "body_update_entity_id_entity_id_fk";
--> statement-breakpoint
ALTER TABLE "comment" DROP CONSTRAINT "comment_id_entity_id_fk";
--> statement-breakpoint
ALTER TABLE "document" DROP CONSTRAINT "document_id_entity_id_fk";
--> statement-breakpoint
ALTER TABLE "entity_version" DROP CONSTRAINT "entity_version_entity_id_entity_id_fk";
--> statement-breakpoint
ALTER TABLE "file" DROP CONSTRAINT "file_id_entity_id_fk";
--> statement-breakpoint
ALTER TABLE "file" DROP CONSTRAINT "file_target_id_entity_id_fk";
--> statement-breakpoint
ALTER TABLE "passage" DROP CONSTRAINT "passage_entity_id_entity_id_fk";
--> statement-breakpoint
ALTER TABLE "project" DROP CONSTRAINT "project_id_entity_id_fk";
--> statement-breakpoint
ALTER TABLE "search_state" DROP CONSTRAINT "search_state_entity_id_entity_id_fk";
--> statement-breakpoint
ALTER TABLE "task" DROP CONSTRAINT "task_id_entity_id_fk";
--> statement-breakpoint
ALTER TABLE "task" DROP CONSTRAINT "task_project_id_project_id_fk";
--> statement-breakpoint
ALTER TABLE "comment" ADD COLUMN "block_id" text;--> statement-breakpoint
ALTER TABLE "comment" ADD COLUMN "quote" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "document" ADD COLUMN "project_id" uuid;--> statement-breakpoint
ALTER TABLE "entity" ADD COLUMN "deleted_with" uuid;--> statement-breakpoint
ALTER TABLE "project" ADD COLUMN "status" "project_status" DEFAULT 'active' NOT NULL;--> statement-breakpoint
ALTER TABLE "project" ADD COLUMN "company_id" uuid;--> statement-breakpoint
ALTER TABLE "project" ADD COLUMN "owner_id" uuid;--> statement-breakpoint
ALTER TABLE "project" ADD COLUMN "starts_on" date;--> statement-breakpoint
ALTER TABLE "project" ADD COLUMN "due_on" date;--> statement-breakpoint
ALTER TABLE "task" ADD COLUMN "about_id" uuid;--> statement-breakpoint
ALTER TABLE "attendee" ADD CONSTRAINT "attendee_id_entity_id_fk" FOREIGN KEY ("id") REFERENCES "public"."entity"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attendee" ADD CONSTRAINT "attendee_meeting_id_meeting_id_fk" FOREIGN KEY ("meeting_id") REFERENCES "public"."meeting"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attendee" ADD CONSTRAINT "attendee_actor_id_actor_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."actor"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attendee" ADD CONSTRAINT "attendee_contact_id_contact_id_fk" FOREIGN KEY ("contact_id") REFERENCES "public"."contact"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "balance" ADD CONSTRAINT "balance_id_entity_id_fk" FOREIGN KEY ("id") REFERENCES "public"."entity"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "company" ADD CONSTRAINT "company_id_entity_id_fk" FOREIGN KEY ("id") REFERENCES "public"."entity"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contact" ADD CONSTRAINT "contact_id_entity_id_fk" FOREIGN KEY ("id") REFERENCES "public"."entity"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contact" ADD CONSTRAINT "contact_company_id_company_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."company"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "line_item" ADD CONSTRAINT "line_item_id_entity_id_fk" FOREIGN KEY ("id") REFERENCES "public"."entity"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "line_item" ADD CONSTRAINT "line_item_proposal_id_proposal_id_fk" FOREIGN KEY ("proposal_id") REFERENCES "public"."proposal"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meeting" ADD CONSTRAINT "meeting_id_entity_id_fk" FOREIGN KEY ("id") REFERENCES "public"."entity"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meeting" ADD CONSTRAINT "meeting_company_id_company_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."company"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meeting" ADD CONSTRAINT "meeting_project_id_project_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."project"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notification" ADD CONSTRAINT "notification_id_entity_id_fk" FOREIGN KEY ("id") REFERENCES "public"."entity"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notification" ADD CONSTRAINT "notification_recipient_id_actor_id_fk" FOREIGN KEY ("recipient_id") REFERENCES "public"."actor"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notification" ADD CONSTRAINT "notification_about_id_entity_id_fk" FOREIGN KEY ("about_id") REFERENCES "public"."entity"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notification" ADD CONSTRAINT "notification_comment_id_comment_id_fk" FOREIGN KEY ("comment_id") REFERENCES "public"."comment"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notification" ADD CONSTRAINT "notification_by_id_actor_id_fk" FOREIGN KEY ("by_id") REFERENCES "public"."actor"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "opportunity" ADD CONSTRAINT "opportunity_id_entity_id_fk" FOREIGN KEY ("id") REFERENCES "public"."entity"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "opportunity" ADD CONSTRAINT "opportunity_company_id_company_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."company"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "opportunity" ADD CONSTRAINT "opportunity_contact_id_contact_id_fk" FOREIGN KEY ("contact_id") REFERENCES "public"."contact"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "opportunity" ADD CONSTRAINT "opportunity_owner_id_actor_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."actor"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment" ADD CONSTRAINT "payment_id_entity_id_fk" FOREIGN KEY ("id") REFERENCES "public"."entity"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment" ADD CONSTRAINT "payment_company_id_company_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."company"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment" ADD CONSTRAINT "payment_project_id_project_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."project"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment" ADD CONSTRAINT "payment_proposal_id_proposal_id_fk" FOREIGN KEY ("proposal_id") REFERENCES "public"."proposal"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "proposal" ADD CONSTRAINT "proposal_id_entity_id_fk" FOREIGN KEY ("id") REFERENCES "public"."entity"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "proposal" ADD CONSTRAINT "proposal_opportunity_id_opportunity_id_fk" FOREIGN KEY ("opportunity_id") REFERENCES "public"."opportunity"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "proposal" ADD CONSTRAINT "proposal_company_id_company_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."company"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "proposal" ADD CONSTRAINT "proposal_contact_id_contact_id_fk" FOREIGN KEY ("contact_id") REFERENCES "public"."contact"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "proposal" ADD CONSTRAINT "proposal_project_id_project_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."project"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "attendee_meeting" ON "attendee" USING btree ("meeting_id");--> statement-breakpoint
CREATE INDEX "attendee_contact" ON "attendee" USING btree ("contact_id");--> statement-breakpoint
CREATE INDEX "contact_company" ON "contact" USING btree ("company_id");--> statement-breakpoint
CREATE INDEX "erased_seq" ON "erased" USING btree ("seq");--> statement-breakpoint
CREATE INDEX "line_item_proposal" ON "line_item" USING btree ("proposal_id");--> statement-breakpoint
CREATE INDEX "meeting_company" ON "meeting" USING btree ("company_id");--> statement-breakpoint
CREATE INDEX "meeting_project" ON "meeting" USING btree ("project_id");--> statement-breakpoint
CREATE INDEX "notification_recipient" ON "notification" USING btree ("recipient_id");--> statement-breakpoint
CREATE INDEX "notification_about" ON "notification" USING btree ("about_id");--> statement-breakpoint
CREATE INDEX "notification_comment" ON "notification" USING btree ("comment_id");--> statement-breakpoint
CREATE INDEX "opportunity_company" ON "opportunity" USING btree ("company_id");--> statement-breakpoint
CREATE INDEX "opportunity_contact" ON "opportunity" USING btree ("contact_id");--> statement-breakpoint
CREATE INDEX "payment_company" ON "payment" USING btree ("company_id");--> statement-breakpoint
CREATE INDEX "payment_project" ON "payment" USING btree ("project_id");--> statement-breakpoint
CREATE INDEX "payment_proposal" ON "payment" USING btree ("proposal_id");--> statement-breakpoint
CREATE INDEX "proposal_opportunity" ON "proposal" USING btree ("opportunity_id");--> statement-breakpoint
CREATE INDEX "proposal_company" ON "proposal" USING btree ("company_id");--> statement-breakpoint
CREATE INDEX "proposal_contact" ON "proposal" USING btree ("contact_id");--> statement-breakpoint
CREATE INDEX "proposal_project" ON "proposal" USING btree ("project_id");--> statement-breakpoint
ALTER TABLE "agent_request" ADD CONSTRAINT "agent_request_comment_id_entity_id_fk" FOREIGN KEY ("comment_id") REFERENCES "public"."entity"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "body_author" ADD CONSTRAINT "body_author_entity_id_entity_id_fk" FOREIGN KEY ("entity_id") REFERENCES "public"."entity"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "body_update" ADD CONSTRAINT "body_update_entity_id_entity_id_fk" FOREIGN KEY ("entity_id") REFERENCES "public"."entity"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "comment" ADD CONSTRAINT "comment_id_entity_id_fk" FOREIGN KEY ("id") REFERENCES "public"."entity"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "document" ADD CONSTRAINT "document_project_id_project_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."project"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "document" ADD CONSTRAINT "document_id_entity_id_fk" FOREIGN KEY ("id") REFERENCES "public"."entity"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "entity" ADD CONSTRAINT "entity_deleted_with_entity_id_fk" FOREIGN KEY ("deleted_with") REFERENCES "public"."entity"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "entity_version" ADD CONSTRAINT "entity_version_entity_id_entity_id_fk" FOREIGN KEY ("entity_id") REFERENCES "public"."entity"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "file" ADD CONSTRAINT "file_id_entity_id_fk" FOREIGN KEY ("id") REFERENCES "public"."entity"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "file" ADD CONSTRAINT "file_target_id_entity_id_fk" FOREIGN KEY ("target_id") REFERENCES "public"."entity"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "passage" ADD CONSTRAINT "passage_entity_id_entity_id_fk" FOREIGN KEY ("entity_id") REFERENCES "public"."entity"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project" ADD CONSTRAINT "project_company_id_company_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."company"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project" ADD CONSTRAINT "project_owner_id_actor_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."actor"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project" ADD CONSTRAINT "project_id_entity_id_fk" FOREIGN KEY ("id") REFERENCES "public"."entity"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "search_state" ADD CONSTRAINT "search_state_entity_id_entity_id_fk" FOREIGN KEY ("entity_id") REFERENCES "public"."entity"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "task" ADD CONSTRAINT "task_about_id_entity_id_fk" FOREIGN KEY ("about_id") REFERENCES "public"."entity"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "task" ADD CONSTRAINT "task_id_entity_id_fk" FOREIGN KEY ("id") REFERENCES "public"."entity"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "task" ADD CONSTRAINT "task_project_id_project_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."project"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "document_project" ON "document" USING btree ("project_id");--> statement-breakpoint
CREATE INDEX "entity_deleted" ON "entity" USING btree ("deleted_at") WHERE "entity"."deleted_at" is not null;--> statement-breakpoint
CREATE INDEX "entity_deleted_with" ON "entity" USING btree ("deleted_with");--> statement-breakpoint
CREATE INDEX "file_target" ON "file" USING btree ("target_id");--> statement-breakpoint
CREATE INDEX "project_company" ON "project" USING btree ("company_id");--> statement-breakpoint
CREATE INDEX "task_project" ON "task" USING btree ("project_id");--> statement-breakpoint
CREATE INDEX "task_about" ON "task" USING btree ("about_id");--> statement-breakpoint
-- What was deleted before there was a trash gets the full time in it.
UPDATE "entity" SET "deleted_at" = now() WHERE "deleted_at" IS NOT NULL;
--> statement-breakpoint
-- Comments now follow what they are about.
UPDATE "entity" AS "part" SET "deleted_at" = "whole"."deleted_at", "deleted_with" = "whole"."id"
  FROM "comment" JOIN "entity" AS "whole" ON "whole"."id" = "comment"."target_id"
  WHERE "part"."id" = "comment"."id" AND "part"."deleted_at" IS NULL AND "whole"."deleted_at" IS NOT NULL;
