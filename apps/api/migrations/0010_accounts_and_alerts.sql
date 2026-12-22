CREATE TYPE "public"."confirmation_purpose" AS ENUM('reset_password', 'change_password', 'change_email');--> statement-breakpoint
CREATE TYPE "public"."meeting_status" AS ENUM('created', 'prepared', 'debriefed');--> statement-breakpoint
CREATE TYPE "public"."push_kind" AS ENUM('web');--> statement-breakpoint
CREATE TABLE "account" (
	"actor_id" uuid PRIMARY KEY NOT NULL,
	"email" text NOT NULL,
	"password_hash" text NOT NULL,
	"email_alerts" boolean DEFAULT true NOT NULL,
	CONSTRAINT "account_email_unique" UNIQUE("email"),
	CONSTRAINT "account_email" CHECK ("account"."email" ~ '^[^[:space:]@]+@[^[:space:]@]+$' and "account"."email" = lower("account"."email") and char_length("account"."email") <= 254)
);
--> statement-breakpoint
CREATE TABLE "alert" (
	"notification_id" uuid PRIMARY KEY NOT NULL,
	"reason" "notification_reason" NOT NULL,
	"by_id" uuid NOT NULL,
	"comment_id" uuid,
	"push_at" timestamp with time zone,
	"attempts" integer DEFAULT 0 NOT NULL,
	"reached" uuid[] DEFAULT '{}'::uuid[] NOT NULL,
	"email_at" timestamp with time zone,
	CONSTRAINT "alert_attempts" CHECK ("alert"."attempts" >= 0)
);
--> statement-breakpoint
CREATE TABLE "confirmation" (
	"token_hash" text PRIMARY KEY NOT NULL,
	"actor_id" uuid NOT NULL,
	"purpose" "confirmation_purpose" NOT NULL,
	"email" text,
	"password_hash" text,
	"session_id" uuid,
	"expires_at" timestamp with time zone NOT NULL,
	CONSTRAINT "confirmation_newest" UNIQUE("actor_id","purpose"),
	CONSTRAINT "confirmation_whole" CHECK (("confirmation"."purpose" = 'change_email') = ("confirmation"."email" is not null)
        and ("confirmation"."purpose" = 'change_password') = ("confirmation"."password_hash" is not null))
);
--> statement-breakpoint
CREATE TABLE "invitation" (
	"id" uuid PRIMARY KEY NOT NULL,
	"email" text NOT NULL,
	"name" text NOT NULL,
	"actor_id" uuid,
	"invited_by" uuid,
	"token_hash" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	CONSTRAINT "invitation_email_unique" UNIQUE("email"),
	CONSTRAINT "invitation_actor_id_unique" UNIQUE("actor_id"),
	CONSTRAINT "invitation_token_hash_unique" UNIQUE("token_hash"),
	CONSTRAINT "invitation_email" CHECK ("invitation"."email" ~ '^[^[:space:]@]+@[^[:space:]@]+$' and "invitation"."email" = lower("invitation"."email") and char_length("invitation"."email") <= 254),
	CONSTRAINT "invitation_named" CHECK (btrim("invitation"."name") <> '')
);
--> statement-breakpoint
CREATE TABLE "push_device" (
	"id" uuid PRIMARY KEY NOT NULL,
	"session_id" uuid NOT NULL,
	"kind" "push_kind" NOT NULL,
	"address" text NOT NULL,
	"keys" jsonb,
	CONSTRAINT "push_device_session_id_unique" UNIQUE("session_id"),
	CONSTRAINT "push_device_address_unique" UNIQUE("address")
);
--> statement-breakpoint
CREATE TABLE "push_identity" (
	"public_key" text NOT NULL,
	"private_key" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "session" (
	"id" uuid PRIMARY KEY NOT NULL,
	"actor_id" uuid NOT NULL,
	"token_hash" text NOT NULL,
	"user_agent" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_used_at" timestamp with time zone DEFAULT now() NOT NULL,
	"signed_out_at" timestamp with time zone,
	"revoked_at" timestamp with time zone,
	CONSTRAINT "session_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
ALTER TABLE "agent_request" RENAME COLUMN "comment_id" TO "entity_id";--> statement-breakpoint
ALTER TABLE "agent_request" DROP CONSTRAINT "agent_request_comment_id_entity_id_fk";
--> statement-breakpoint
ALTER TABLE "actor" ALTER COLUMN "token_hash" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "agent_request" ADD COLUMN "requested_by" uuid;--> statement-breakpoint
ALTER TABLE "meeting" ADD COLUMN "status" "meeting_status" DEFAULT 'created' NOT NULL;--> statement-breakpoint
ALTER TABLE "account" ADD CONSTRAINT "account_actor_id_actor_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."actor"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "alert" ADD CONSTRAINT "alert_notification_id_entity_id_fk" FOREIGN KEY ("notification_id") REFERENCES "public"."entity"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "alert" ADD CONSTRAINT "alert_by_id_actor_id_fk" FOREIGN KEY ("by_id") REFERENCES "public"."actor"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "alert" ADD CONSTRAINT "alert_comment_id_entity_id_fk" FOREIGN KEY ("comment_id") REFERENCES "public"."entity"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "confirmation" ADD CONSTRAINT "confirmation_actor_id_account_actor_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."account"("actor_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "confirmation" ADD CONSTRAINT "confirmation_session_id_session_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."session"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invitation" ADD CONSTRAINT "invitation_actor_id_actor_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."actor"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invitation" ADD CONSTRAINT "invitation_invited_by_actor_id_fk" FOREIGN KEY ("invited_by") REFERENCES "public"."actor"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "push_device" ADD CONSTRAINT "push_device_session_id_session_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."session"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session" ADD CONSTRAINT "session_actor_id_actor_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."actor"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "alert_push" ON "alert" USING btree ("push_at");--> statement-breakpoint
CREATE INDEX "alert_email" ON "alert" USING btree ("email_at");--> statement-breakpoint
CREATE UNIQUE INDEX "push_identity_single" ON "push_identity" USING btree ((true));--> statement-breakpoint
CREATE INDEX "session_actor" ON "session" USING btree ("actor_id");--> statement-breakpoint
ALTER TABLE "agent_request" ADD CONSTRAINT "agent_request_entity_id_entity_id_fk" FOREIGN KEY ("entity_id") REFERENCES "public"."entity"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_request" ADD CONSTRAINT "agent_request_requested_by_actor_id_fk" FOREIGN KEY ("requested_by") REFERENCES "public"."actor"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
-- People used to sign in with an access token. Those that are in use become sessions, so that nobody is
-- signed out by the update, until they get an email address and a password.
INSERT INTO "session" ("id", "actor_id", "token_hash", "user_agent", "revoked_at")
  SELECT gen_random_uuid(), "id", "token_hash", 'Access token', "disabled_at" FROM "actor" WHERE "kind" = 'human';--> statement-breakpoint
UPDATE "actor" SET "token_hash" = NULL WHERE "kind" = 'human';--> statement-breakpoint
ALTER TABLE "actor" ADD CONSTRAINT "actor_token" CHECK (("actor"."kind" = 'agent') = ("actor"."token_hash" is not null));