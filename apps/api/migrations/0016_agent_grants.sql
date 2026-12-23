CREATE TYPE "public"."agent_token_kind" AS ENUM('access', 'refresh');--> statement-breakpoint
CREATE TABLE "agent_code" (
	"hash" text PRIMARY KEY NOT NULL,
	"owner_id" uuid NOT NULL,
	"client_id" text NOT NULL,
	"client_name" text NOT NULL,
	"redirect_uri" text NOT NULL,
	"challenge" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "agent_grant" (
	"id" uuid PRIMARY KEY NOT NULL,
	"agent_id" uuid NOT NULL,
	"client_id" text NOT NULL,
	"client_name" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_used_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "agent_token" (
	"hash" text PRIMARY KEY NOT NULL,
	"grant_id" uuid NOT NULL,
	"kind" "agent_token_kind" NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"used_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "actor" DROP CONSTRAINT "actor_token";--> statement-breakpoint
ALTER TABLE "agent_code" ADD CONSTRAINT "agent_code_owner_id_actor_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."actor"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_grant" ADD CONSTRAINT "agent_grant_agent_id_actor_id_fk" FOREIGN KEY ("agent_id") REFERENCES "public"."actor"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_token" ADD CONSTRAINT "agent_token_grant_id_agent_grant_id_fk" FOREIGN KEY ("grant_id") REFERENCES "public"."agent_grant"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "agent_grant_agent" ON "agent_grant" USING btree ("agent_id");--> statement-breakpoint
CREATE INDEX "agent_token_grant" ON "agent_token" USING btree ("grant_id");--> statement-breakpoint
ALTER TABLE "actor" ADD CONSTRAINT "actor_token" CHECK ("actor"."kind" = 'agent' or "actor"."token_hash" is null);