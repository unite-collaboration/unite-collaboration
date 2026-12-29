CREATE TABLE "shared_voice" (
	"id" uuid PRIMARY KEY NOT NULL,
	"actor_id" uuid,
	"contact_id" uuid,
	"print" text NOT NULL,
	"named_by_id" uuid NOT NULL,
	"named_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "shared_voice_owner" CHECK (num_nonnulls("shared_voice"."actor_id", "shared_voice"."contact_id") = 1)
);
--> statement-breakpoint
CREATE TABLE "voice_refusal" (
	"id" uuid PRIMARY KEY NOT NULL,
	"actor_id" uuid,
	"contact_id" uuid,
	"entered_by_id" uuid NOT NULL,
	"entered_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "voice_refusal_actor_id_unique" UNIQUE("actor_id"),
	CONSTRAINT "voice_refusal_contact_id_unique" UNIQUE("contact_id"),
	CONSTRAINT "voice_refusal_owner" CHECK (num_nonnulls("voice_refusal"."actor_id", "voice_refusal"."contact_id") = 1)
);
--> statement-breakpoint
ALTER TABLE "shared_voice" ADD CONSTRAINT "shared_voice_actor_id_actor_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."actor"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shared_voice" ADD CONSTRAINT "shared_voice_contact_id_contact_id_fk" FOREIGN KEY ("contact_id") REFERENCES "public"."contact"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shared_voice" ADD CONSTRAINT "shared_voice_named_by_id_actor_id_fk" FOREIGN KEY ("named_by_id") REFERENCES "public"."actor"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "voice_refusal" ADD CONSTRAINT "voice_refusal_actor_id_actor_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."actor"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "voice_refusal" ADD CONSTRAINT "voice_refusal_contact_id_contact_id_fk" FOREIGN KEY ("contact_id") REFERENCES "public"."contact"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "voice_refusal" ADD CONSTRAINT "voice_refusal_entered_by_id_actor_id_fk" FOREIGN KEY ("entered_by_id") REFERENCES "public"."actor"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "shared_voice_contact" ON "shared_voice" USING btree ("contact_id");