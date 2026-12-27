-- What was found in photos without any text was mostly noise. They are read once more, by the stricter rules.
UPDATE "blob" SET "state" = 'waiting', "attempts" = 0
WHERE "state" = 'done' AND "text" <> '' AND "hash" IN (SELECT "hash" FROM "file" WHERE "mime_type" LIKE 'image/%');
