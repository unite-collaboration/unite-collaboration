ALTER TYPE "public"."entity_type" ADD VALUE 'view' BEFORE 'notification';--> statement-breakpoint
CREATE TABLE "view" (
	"id" uuid PRIMARY KEY NOT NULL,
	"title" text NOT NULL,
	"link" text NOT NULL,
	CONSTRAINT "view_named" CHECK (btrim("view"."title") <> '' and char_length("view"."title") <= 500),
	CONSTRAINT "view_is_page" CHECK ("view"."link" ~ '^/[a-z]+(\?[A-Za-z0-9_%&=.~*+-]*)?$' and char_length("view"."link") <= 500)
);
--> statement-breakpoint
ALTER TABLE "entity" DROP CONSTRAINT "entity_private";--> statement-breakpoint
ALTER TABLE "view" ADD CONSTRAINT "view_id_entity_id_fk" FOREIGN KEY ("id") REFERENCES "public"."entity"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "entity" ADD CONSTRAINT "entity_private" CHECK (case
        when "entity"."type"::text in ('conversation', 'participant', 'message', 'notification', 'view')
          then "entity"."audience" is not null
        when "entity"."type"::text in ('file', 'comment') then true
        else "entity"."audience" is null end);--> statement-breakpoint
-- An entity and the row with its fields only exist together, see 0004 and 0007.
CREATE TRIGGER "view_types" BEFORE INSERT OR UPDATE OF "id" ON "view"
  FOR EACH ROW EXECUTE FUNCTION "check_types"('id', 'view');--> statement-breakpoint
CREATE CONSTRAINT TRIGGER "view_whole" AFTER DELETE ON "view"
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION "check_whole"();
