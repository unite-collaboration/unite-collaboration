ALTER TYPE "public"."entity_type" ADD VALUE 'reference' BEFORE 'proposal';--> statement-breakpoint
CREATE TABLE "reference" (
	"id" uuid PRIMARY KEY NOT NULL,
	"from_id" uuid NOT NULL,
	"to_id" uuid NOT NULL,
	CONSTRAINT "reference_to_another" CHECK ("reference"."from_id" <> "reference"."to_id")
);
--> statement-breakpoint
ALTER TABLE "reference" ADD CONSTRAINT "reference_id_entity_id_fk" FOREIGN KEY ("id") REFERENCES "public"."entity"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reference" ADD CONSTRAINT "reference_from_id_entity_id_fk" FOREIGN KEY ("from_id") REFERENCES "public"."entity"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reference" ADD CONSTRAINT "reference_to_id_entity_id_fk" FOREIGN KEY ("to_id") REFERENCES "public"."entity"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "reference_from" ON "reference" USING btree ("from_id");--> statement-breakpoint
CREATE INDEX "reference_to" ON "reference" USING btree ("to_id");--> statement-breakpoint
CREATE TRIGGER "reference_types" BEFORE INSERT OR UPDATE OF "id", "from_id", "to_id" ON "reference"
  FOR EACH ROW EXECUTE FUNCTION "check_types"('id', 'reference', 'from_id', 'company,contact,opportunity,project,task,document,meeting,proposal,recurring_payment,payment', 'to_id', 'company,contact,opportunity,project,task,document,meeting,proposal,recurring_payment,payment');--> statement-breakpoint
CREATE CONSTRAINT TRIGGER "reference_whole" AFTER DELETE ON "reference"
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION "check_whole"();
