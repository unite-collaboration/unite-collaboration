-- Written by hand: what the search needs. Both ship with the Postgres image.
CREATE EXTENSION IF NOT EXISTS vector;--> statement-breakpoint
CREATE EXTENSION IF NOT EXISTS pg_trgm;--> statement-breakpoint
CREATE TYPE "public"."reading_state" AS ENUM('waiting', 'done', 'failed');--> statement-breakpoint
CREATE TYPE "public"."request_state" AS ENUM('waiting', 'called', 'working', 'done', 'failed');--> statement-breakpoint
ALTER TYPE "public"."entity_type" ADD VALUE 'file' BEFORE 'comment';--> statement-breakpoint
CREATE TABLE "agent_connection" (
	"agent_id" uuid PRIMARY KEY NOT NULL,
	"webhook_url" text NOT NULL,
	"webhook_token" text NOT NULL,
	"last_called_at" timestamp with time zone,
	"problem" text
);
--> statement-breakpoint
CREATE TABLE "agent_request" (
	"comment_id" uuid PRIMARY KEY NOT NULL,
	"agent_id" uuid NOT NULL,
	"state" "request_state" DEFAULT 'waiting' NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"due_at" timestamp with time zone DEFAULT now() NOT NULL,
	"problem" text,
	"session_url" text
);
--> statement-breakpoint
CREATE TABLE "blob" (
	"hash" text PRIMARY KEY NOT NULL,
	"size" bigint NOT NULL,
	"state" "reading_state" DEFAULT 'waiting' NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"text" text DEFAULT '' NOT NULL,
	"preview" boolean DEFAULT false NOT NULL,
	"uploaded_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "file" (
	"id" uuid PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"description" text NOT NULL,
	"target_id" uuid,
	"hash" text NOT NULL,
	"size" bigint NOT NULL,
	"mime_type" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "passage" (
	"entity_id" uuid NOT NULL,
	"part" integer NOT NULL,
	"title" text NOT NULL,
	"text" text NOT NULL,
	"words" "tsvector" GENERATED ALWAYS AS (setweight(to_tsvector('german', title), 'A') || setweight(to_tsvector('english', title), 'A')
          || to_tsvector('german', text) || to_tsvector('english', text)) STORED NOT NULL,
	"meaning" halfvec(512),
	"failed" boolean DEFAULT false NOT NULL,
	CONSTRAINT "passage_entity_id_part_pk" PRIMARY KEY("entity_id","part")
);
--> statement-breakpoint
CREATE TABLE "search_state" (
	"entity_id" uuid PRIMARY KEY NOT NULL,
	"seq" bigint NOT NULL
);
--> statement-breakpoint
ALTER TABLE "actor" ADD COLUMN "owner_id" uuid;--> statement-breakpoint
ALTER TABLE "agent_connection" ADD CONSTRAINT "agent_connection_agent_id_actor_id_fk" FOREIGN KEY ("agent_id") REFERENCES "public"."actor"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_request" ADD CONSTRAINT "agent_request_comment_id_entity_id_fk" FOREIGN KEY ("comment_id") REFERENCES "public"."entity"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_request" ADD CONSTRAINT "agent_request_agent_id_actor_id_fk" FOREIGN KEY ("agent_id") REFERENCES "public"."actor"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "file" ADD CONSTRAINT "file_id_entity_id_fk" FOREIGN KEY ("id") REFERENCES "public"."entity"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "file" ADD CONSTRAINT "file_target_id_entity_id_fk" FOREIGN KEY ("target_id") REFERENCES "public"."entity"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "passage" ADD CONSTRAINT "passage_entity_id_entity_id_fk" FOREIGN KEY ("entity_id") REFERENCES "public"."entity"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "search_state" ADD CONSTRAINT "search_state_entity_id_entity_id_fk" FOREIGN KEY ("entity_id") REFERENCES "public"."entity"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "agent_request_due" ON "agent_request" USING btree ("state","due_at");--> statement-breakpoint
CREATE INDEX "file_hash" ON "file" USING btree ("hash");--> statement-breakpoint
CREATE INDEX "passage_words" ON "passage" USING gin ("words");--> statement-breakpoint
CREATE INDEX "passage_title_letters" ON "passage" USING gin ("title" gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "passage_text_letters" ON "passage" USING gin ("text" gin_trgm_ops);--> statement-breakpoint
ALTER TABLE "actor" ADD CONSTRAINT "actor_owner_id_actor_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."actor"("id") ON DELETE no action ON UPDATE no action;