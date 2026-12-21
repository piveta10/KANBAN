ALTER TABLE "users" ADD COLUMN "is_master_admin" boolean DEFAULT false NOT NULL;--> statement-breakpoint
WITH "first_admin" AS (
	SELECT "id"
	FROM "users"
	WHERE "role" = 'admin'
	ORDER BY "created_at", "id"
	LIMIT 1
)
UPDATE "users"
SET "is_master_admin" = true
WHERE "id" = (SELECT "id" FROM "first_admin");--> statement-breakpoint
CREATE UNIQUE INDEX "users_single_master_admin_idx" ON "users" USING btree ("is_master_admin") WHERE "users"."is_master_admin" = true;