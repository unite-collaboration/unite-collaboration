CREATE TYPE "public"."payment_category" AS ENUM('personnel', 'rent', 'software', 'contractors', 'taxes', 'travel', 'funding', 'other');--> statement-breakpoint
ALTER TABLE "document" ADD COLUMN "parent_id" uuid;--> statement-breakpoint
-- In the order in which they were made. The same keys as `positionBetween` in the contracts.
CREATE FUNCTION "position_key"(n bigint) RETURNS text LANGUAGE plpgsql IMMUTABLE AS $$
DECLARE
  digits text := '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
  size int := 1;
  result text := '';
BEGIN
  WHILE n >= 62 ^ size LOOP
    n := n - (62 ^ size)::bigint;
    size := size + 1;
  END LOOP;
  FOR i IN 1 .. size LOOP
    result := substr(digits, (n % 62)::int + 1, 1) || result;
    n := n / 62;
  END LOOP;
  RETURN chr(96 + size) || result;
END $$;--> statement-breakpoint
ALTER TABLE "document" ADD COLUMN "position" text COLLATE "C";--> statement-breakpoint
UPDATE "document" SET "position" = "position_key"("sorted"."place") FROM (
  SELECT "document"."id", row_number() OVER (ORDER BY "created_at", "document"."id") - 1 AS "place"
  FROM "document" JOIN "entity" ON "entity"."id" = "document"."id"
) "sorted" WHERE "sorted"."id" = "document"."id";--> statement-breakpoint
ALTER TABLE "document" ALTER COLUMN "position" SET NOT NULL;--> statement-breakpoint
DROP FUNCTION "position_key";--> statement-breakpoint
ALTER TABLE "payment" ADD COLUMN "category" "payment_category";--> statement-breakpoint
ALTER TABLE "recurring_payment" ADD COLUMN "category" "payment_category";--> statement-breakpoint
ALTER TABLE "document" ADD CONSTRAINT "document_parent_id_document_id_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."document"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "document_parent" ON "document" USING btree ("parent_id","position");--> statement-breakpoint
ALTER TABLE "document" ADD CONSTRAINT "document_placed" CHECK ("document"."position" ~ '^[A-Za-z][0-9A-Za-z]+$' and char_length("document"."position") <= 1000);--> statement-breakpoint
-- Nothing is inside itself, however deep.
CREATE FUNCTION "check_tree"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (
    WITH RECURSIVE "above" AS (
      SELECT NEW."parent_id" AS "id"
      UNION SELECT "document"."parent_id" FROM "document" JOIN "above" USING ("id")
        WHERE "document"."parent_id" IS NOT NULL
    ) SELECT FROM "above" WHERE "id" = NEW."id"
  ) THEN
    RAISE EXCEPTION 'The document % cannot be inside itself', NEW."id" USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;--> statement-breakpoint
CREATE TRIGGER "document_tree" BEFORE INSERT OR UPDATE OF "id", "parent_id" ON "document"
  FOR EACH ROW WHEN (NEW."parent_id" IS NOT NULL) EXECUTE FUNCTION "check_tree"();
