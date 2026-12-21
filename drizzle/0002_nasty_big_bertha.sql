ALTER TABLE "reviews" ADD COLUMN "cone_count" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_cone_count_check" CHECK ("reviews"."cone_count" >= 0);