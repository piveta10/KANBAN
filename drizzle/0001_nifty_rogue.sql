CREATE TABLE "user_units" (
	"user_id" uuid NOT NULL,
	"unit_number" integer NOT NULL,
	CONSTRAINT "user_units_user_id_unit_number_pk" PRIMARY KEY("user_id","unit_number")
);
--> statement-breakpoint
ALTER TABLE "user_units" ADD CONSTRAINT "user_units_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_units" ADD CONSTRAINT "user_units_unit_number_units_number_fk" FOREIGN KEY ("unit_number") REFERENCES "public"."units"("number") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "user_units_unit_user_idx" ON "user_units" USING btree ("unit_number","user_id");
--> statement-breakpoint
INSERT INTO "user_units" ("user_id", "unit_number")
SELECT "id", "unit_number" FROM "users" WHERE "unit_number" IS NOT NULL
ON CONFLICT ("user_id", "unit_number") DO NOTHING;