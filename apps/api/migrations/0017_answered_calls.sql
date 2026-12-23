ALTER TABLE "agent_connection" ADD COLUMN "answered_at" timestamp with time zone;--> statement-breakpoint
-- Scheduled tasks come through the connector of claude.ai. If that was there after the last call, the call has worked.
UPDATE "agent_connection" SET "answered_at" = "last_called_at" WHERE "problem" IS NULL AND EXISTS (
	SELECT FROM "agent_grant" WHERE "agent_grant"."agent_id" = "agent_connection"."agent_id"
		AND "agent_grant"."client_id" = 'https://claude.ai/oauth/mcp-oauth-client-metadata'
		AND "agent_grant"."last_used_at" >= "agent_connection"."last_called_at"
);
