CREATE TABLE "identity" (
	"provider" text NOT NULL,
	"subject" text NOT NULL,
	"actor_id" uuid NOT NULL,
	CONSTRAINT "identity_provider_subject_pk" PRIMARY KEY("provider","subject"),
	CONSTRAINT "identity_once" UNIQUE("actor_id","provider"),
	CONSTRAINT "identity_provider" CHECK ("identity"."provider" in ('google', 'microsoft', 'oidc'))
);
--> statement-breakpoint
ALTER TABLE "account" DROP CONSTRAINT "account_google_id_unique";--> statement-breakpoint
ALTER TABLE "identity" ADD CONSTRAINT "identity_actor_id_account_actor_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."account"("actor_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
INSERT INTO "identity" ("provider", "subject", "actor_id") SELECT 'google', "google_id", "actor_id" FROM "account" WHERE "google_id" IS NOT NULL;--> statement-breakpoint
ALTER TABLE "account" DROP COLUMN "google_id";