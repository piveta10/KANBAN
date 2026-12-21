CREATE TYPE "public"."fuel_type" AS ENUM('gasolina', 'diesel_s10');--> statement-breakpoint
CREATE TYPE "public"."maintenance_action" AS ENUM('entrada', 'retorno');--> statement-breakpoint
CREATE TYPE "public"."reading_source" AS ENUM('revisao', 'abastecimento');--> statement-breakpoint
CREATE TYPE "public"."user_role" AS ENUM('admin', 'motorista', 'estagiario');--> statement-breakpoint
CREATE TABLE "fuel_records" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"vehicle_id" uuid NOT NULL,
	"reading_id" uuid NOT NULL,
	"recorded_by_user_id" uuid NOT NULL,
	"liters_milli" integer NOT NULL,
	"total_cents" integer NOT NULL,
	"km_since_last_refuel" integer,
	"average_km_per_liter" varchar(20),
	"whatsapp_message" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "fuel_records_reading_id_unique" UNIQUE("reading_id"),
	CONSTRAINT "fuel_records_liters_positive" CHECK ("fuel_records"."liters_milli" > 0),
	CONSTRAINT "fuel_records_total_positive" CHECK ("fuel_records"."total_cents" > 0)
);
--> statement-breakpoint
CREATE TABLE "review_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"review_id" uuid NOT NULL,
	"item_key" varchar(40) NOT NULL,
	"label" varchar(80) NOT NULL,
	"passed" boolean NOT NULL,
	"defect" text,
	CONSTRAINT "review_items_defect_required_when_failed" CHECK (("review_items"."passed" = true AND "review_items"."defect" IS NULL) OR ("review_items"."passed" = false AND length(trim("review_items"."defect")) > 0))
);
--> statement-breakpoint
CREATE TABLE "reviews" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"vehicle_id" uuid NOT NULL,
	"reading_id" uuid NOT NULL,
	"recorded_by_user_id" uuid NOT NULL,
	"driver_user_id" uuid NOT NULL,
	"intern_user_id" uuid,
	"supervisor_user_id" uuid,
	"arla_percent" integer NOT NULL,
	"km_driven" integer,
	"over_300_km_warning" boolean DEFAULT false NOT NULL,
	"general_notes" text DEFAULT '' NOT NULL,
	"shift_started_at" timestamp with time zone NOT NULL,
	"whatsapp_message" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "reviews_reading_id_unique" UNIQUE("reading_id"),
	CONSTRAINT "reviews_arla_percent_check" CHECK ("reviews"."arla_percent" IN (25, 50, 75, 100))
);
--> statement-breakpoint
CREATE TABLE "sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"token_hash" varchar(64) NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "sessions_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
CREATE TABLE "units" (
	"number" integer PRIMARY KEY NOT NULL,
	"name" varchar(60) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "units_name_unique" UNIQUE("name")
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" varchar(140) NOT NULL,
	"fibra" varchar(30) NOT NULL,
	"password_hash" text NOT NULL,
	"role" "user_role" NOT NULL,
	"unit_number" integer,
	"active" boolean DEFAULT true NOT NULL,
	"force_password_change" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_fibra_unique" UNIQUE("fibra"),
	CONSTRAINT "users_unit_required_for_non_admin" CHECK (("users"."role" = 'admin' AND "users"."unit_number" IS NULL) OR ("users"."role" <> 'admin' AND "users"."unit_number" IS NOT NULL))
);
--> statement-breakpoint
CREATE TABLE "vehicle_readings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"vehicle_id" uuid NOT NULL,
	"km" integer NOT NULL,
	"source" "reading_source" NOT NULL,
	"created_by_user_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "vehicle_status_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"vehicle_id" uuid NOT NULL,
	"action" "maintenance_action" NOT NULL,
	"note" text NOT NULL,
	"changed_by_user_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "vehicles" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"unit_number" integer NOT NULL,
	"name" varchar(50) NOT NULL,
	"fuel" "fuel_type" NOT NULL,
	"refuel_limit_km" integer NOT NULL,
	"maintenance_at" timestamp with time zone,
	"maintenance_note" text,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "vehicles_refuel_limit_check" CHECK ("vehicles"."refuel_limit_km" IN (100, 200))
);
--> statement-breakpoint
ALTER TABLE "fuel_records" ADD CONSTRAINT "fuel_records_vehicle_id_vehicles_id_fk" FOREIGN KEY ("vehicle_id") REFERENCES "public"."vehicles"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fuel_records" ADD CONSTRAINT "fuel_records_reading_id_vehicle_readings_id_fk" FOREIGN KEY ("reading_id") REFERENCES "public"."vehicle_readings"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fuel_records" ADD CONSTRAINT "fuel_records_recorded_by_user_id_users_id_fk" FOREIGN KEY ("recorded_by_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "review_items" ADD CONSTRAINT "review_items_review_id_reviews_id_fk" FOREIGN KEY ("review_id") REFERENCES "public"."reviews"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_vehicle_id_vehicles_id_fk" FOREIGN KEY ("vehicle_id") REFERENCES "public"."vehicles"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_reading_id_vehicle_readings_id_fk" FOREIGN KEY ("reading_id") REFERENCES "public"."vehicle_readings"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_recorded_by_user_id_users_id_fk" FOREIGN KEY ("recorded_by_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_driver_user_id_users_id_fk" FOREIGN KEY ("driver_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_intern_user_id_users_id_fk" FOREIGN KEY ("intern_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_supervisor_user_id_users_id_fk" FOREIGN KEY ("supervisor_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_unit_number_units_number_fk" FOREIGN KEY ("unit_number") REFERENCES "public"."units"("number") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vehicle_readings" ADD CONSTRAINT "vehicle_readings_vehicle_id_vehicles_id_fk" FOREIGN KEY ("vehicle_id") REFERENCES "public"."vehicles"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vehicle_readings" ADD CONSTRAINT "vehicle_readings_created_by_user_id_users_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vehicle_status_events" ADD CONSTRAINT "vehicle_status_events_vehicle_id_vehicles_id_fk" FOREIGN KEY ("vehicle_id") REFERENCES "public"."vehicles"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vehicle_status_events" ADD CONSTRAINT "vehicle_status_events_changed_by_user_id_users_id_fk" FOREIGN KEY ("changed_by_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vehicles" ADD CONSTRAINT "vehicles_unit_number_units_number_fk" FOREIGN KEY ("unit_number") REFERENCES "public"."units"("number") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "fuel_records_vehicle_time_idx" ON "fuel_records" USING btree ("vehicle_id","created_at");--> statement-breakpoint
CREATE INDEX "fuel_records_recorded_by_time_idx" ON "fuel_records" USING btree ("recorded_by_user_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "review_items_review_key_unique" ON "review_items" USING btree ("review_id","item_key");--> statement-breakpoint
CREATE INDEX "reviews_vehicle_shift_idx" ON "reviews" USING btree ("vehicle_id","shift_started_at","created_at");--> statement-breakpoint
CREATE INDEX "reviews_recorded_by_time_idx" ON "reviews" USING btree ("recorded_by_user_id","created_at");--> statement-breakpoint
CREATE INDEX "sessions_user_expiry_idx" ON "sessions" USING btree ("user_id","expires_at");--> statement-breakpoint
CREATE INDEX "users_unit_role_active_idx" ON "users" USING btree ("unit_number","role","active");--> statement-breakpoint
CREATE INDEX "vehicle_readings_vehicle_time_idx" ON "vehicle_readings" USING btree ("vehicle_id","created_at");--> statement-breakpoint
CREATE INDEX "vehicle_status_events_vehicle_time_idx" ON "vehicle_status_events" USING btree ("vehicle_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "vehicles_unit_name_unique" ON "vehicles" USING btree ("unit_number","name");--> statement-breakpoint
CREATE INDEX "vehicles_unit_active_idx" ON "vehicles" USING btree ("unit_number","active");