ALTER TABLE "document" ADD COLUMN "contact_id" uuid;--> statement-breakpoint
ALTER TABLE "payment" ADD COLUMN "contact_id" uuid;--> statement-breakpoint
ALTER TABLE "project" ADD COLUMN "contact_id" uuid;--> statement-breakpoint
ALTER TABLE "recurring_payment" ADD COLUMN "contact_id" uuid;--> statement-breakpoint
ALTER TABLE "document" ADD CONSTRAINT "document_contact_id_contact_id_fk" FOREIGN KEY ("contact_id") REFERENCES "public"."contact"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment" ADD CONSTRAINT "payment_contact_id_contact_id_fk" FOREIGN KEY ("contact_id") REFERENCES "public"."contact"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project" ADD CONSTRAINT "project_contact_id_contact_id_fk" FOREIGN KEY ("contact_id") REFERENCES "public"."contact"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recurring_payment" ADD CONSTRAINT "recurring_payment_contact_id_contact_id_fk" FOREIGN KEY ("contact_id") REFERENCES "public"."contact"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "document_contact" ON "document" USING btree ("contact_id");--> statement-breakpoint
CREATE INDEX "payment_contact" ON "payment" USING btree ("contact_id");--> statement-breakpoint
CREATE INDEX "project_contact" ON "project" USING btree ("contact_id");--> statement-breakpoint
CREATE INDEX "recurring_payment_contact" ON "recurring_payment" USING btree ("contact_id");--> statement-breakpoint
DROP TRIGGER "task_types" ON "task";--> statement-breakpoint
CREATE TRIGGER "task_types" BEFORE INSERT OR UPDATE OF "id", "about_id" ON "task"
  FOR EACH ROW EXECUTE FUNCTION "check_types"('id', 'task',
    'about_id', 'company,contact,opportunity,proposal,meeting,document,recurring_payment,payment');
