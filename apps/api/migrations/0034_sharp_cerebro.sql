ALTER TYPE "public"."proposal_status" ADD VALUE 'revised' BEFORE 'accepted';--> statement-breakpoint
CREATE TABLE "proposal_version" (
	"proposal_id" uuid NOT NULL,
	"sequence" integer NOT NULL,
	"content" jsonb NOT NULL,
	CONSTRAINT "proposal_version_proposal_id_sequence_pk" PRIMARY KEY("proposal_id","sequence")
);
--> statement-breakpoint
ALTER TABLE "proposal" ADD COLUMN "version" text DEFAULT '1.0' NOT NULL;--> statement-breakpoint
ALTER TABLE "proposal_version" ADD CONSTRAINT "proposal_version_proposal_id_proposal_id_fk" FOREIGN KEY ("proposal_id") REFERENCES "public"."proposal"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "proposal" ADD CONSTRAINT "proposal_fits" CHECK (char_length("proposal"."version") <= 20);