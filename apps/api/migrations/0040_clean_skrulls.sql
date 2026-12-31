CREATE TABLE "message_alert" (
	"participant_id" uuid PRIMARY KEY NOT NULL,
	"push_at" timestamp with time zone,
	"attempts" integer DEFAULT 0 NOT NULL,
	"reached" uuid[] DEFAULT '{}'::uuid[] NOT NULL,
	CONSTRAINT "message_alert_attempts" CHECK ("message_alert"."attempts" >= 0)
);
--> statement-breakpoint
ALTER TABLE "message_alert" ADD CONSTRAINT "message_alert_participant_id_entity_id_fk" FOREIGN KEY ("participant_id") REFERENCES "public"."entity"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "message_alert_push" ON "message_alert" USING btree ("push_at");