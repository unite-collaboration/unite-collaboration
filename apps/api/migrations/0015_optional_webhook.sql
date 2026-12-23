ALTER TABLE "agent_connection" ALTER COLUMN "webhook_url" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "agent_connection" ALTER COLUMN "webhook_token" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "agent_connection" ADD CONSTRAINT "agent_connection_webhook" CHECK (("agent_connection"."webhook_url" is null) = ("agent_connection"."webhook_token" is null));