CREATE TYPE "public"."batch_kind" AS ENUM('beer', 'wine', 'cider', 'mead', 'kombucha', 'vegetables', 'hot_sauce', 'other');--> statement-breakpoint
CREATE TYPE "public"."batch_status" AS ENUM('planned', 'fermenting', 'conditioning', 'packaged', 'completed', 'dumped');--> statement-breakpoint
CREATE TYPE "public"."vessel_kind" AS ENUM('bucket', 'carboy', 'conical', 'crock', 'jar', 'keg', 'other');--> statement-breakpoint
CREATE TABLE "batch_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"batch_id" uuid NOT NULL,
	"from_status" "batch_status",
	"to_status" "batch_status" NOT NULL,
	"happened_on" date NOT NULL,
	"note" text,
	"from_vessel_id" uuid,
	"to_vessel_id" uuid,
	"created_at" timestamp with time zone DEFAULT clock_timestamp() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "batch_tasks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"batch_id" uuid NOT NULL,
	"day_offset" integer NOT NULL,
	"title" text NOT NULL,
	"notes" text,
	"position" integer DEFAULT 0 NOT NULL,
	"done_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "batch_tasks_offset_range" CHECK ("batch_tasks"."day_offset" BETWEEN -14 AND 365),
	CONSTRAINT "batch_tasks_title_length" CHECK (char_length("batch_tasks"."title") BETWEEN 1 AND 120)
);
--> statement-breakpoint
CREATE TABLE "batches" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"recipe_id" uuid,
	"vessel_id" uuid NOT NULL,
	"name" text NOT NULL,
	"kind" "batch_kind" NOT NULL,
	"status" "batch_status" DEFAULT 'planned' NOT NULL,
	"volume_liters" numeric(7, 2) NOT NULL,
	"planned_start" date NOT NULL,
	"started_on" date,
	"packaged_on" date,
	"finished_on" date,
	"occupied_from" date NOT NULL,
	"occupied_until" date NOT NULL,
	"og" numeric(4, 3),
	"target_fg" numeric(4, 3),
	"target_ph" numeric(4, 2),
	"temp_min_c" numeric(4, 1),
	"temp_max_c" numeric(4, 1),
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "batches_volume_positive" CHECK ("batches"."volume_liters" > 0),
	CONSTRAINT "batches_booking_order" CHECK ("batches"."occupied_until" >= "batches"."occupied_from"),
	CONSTRAINT "batches_name_length" CHECK (char_length("batches"."name") BETWEEN 1 AND 80),
	CONSTRAINT "batches_started_when_running" CHECK (("batches"."status" = 'planned') = ("batches"."started_on" IS NULL)),
	CONSTRAINT "batches_packaged_dates" CHECK (("batches"."status" IN ('packaged', 'completed')) = ("batches"."packaged_on" IS NOT NULL)),
	CONSTRAINT "batches_finished_dates" CHECK (("batches"."status" IN ('completed', 'dumped')) = ("batches"."finished_on" IS NOT NULL)),
	CONSTRAINT "batches_og_range" CHECK ("batches"."og" IS NULL OR "batches"."og" BETWEEN 0.980 AND 1.200),
	CONSTRAINT "batches_fg_range" CHECK ("batches"."target_fg" IS NULL OR "batches"."target_fg" BETWEEN 0.980 AND 1.200),
	CONSTRAINT "batches_ph_range" CHECK ("batches"."target_ph" IS NULL OR "batches"."target_ph" BETWEEN 0 AND 14),
	CONSTRAINT "batches_temp_order" CHECK ("batches"."temp_min_c" IS NULL OR "batches"."temp_max_c" IS NULL OR "batches"."temp_min_c" <= "batches"."temp_max_c")
);
--> statement-breakpoint
CREATE TABLE "readings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"batch_id" uuid NOT NULL,
	"taken_at" timestamp with time zone NOT NULL,
	"gravity" numeric(4, 3),
	"ph" numeric(4, 2),
	"temperature_c" numeric(4, 1),
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "readings_has_measurement" CHECK ("readings"."gravity" IS NOT NULL OR "readings"."ph" IS NOT NULL OR "readings"."temperature_c" IS NOT NULL),
	CONSTRAINT "readings_gravity_range" CHECK ("readings"."gravity" IS NULL OR "readings"."gravity" BETWEEN 0.980 AND 1.200),
	CONSTRAINT "readings_ph_range" CHECK ("readings"."ph" IS NULL OR "readings"."ph" BETWEEN 0 AND 14),
	CONSTRAINT "readings_temp_range" CHECK ("readings"."temperature_c" IS NULL OR "readings"."temperature_c" BETWEEN -20 AND 100)
);
--> statement-breakpoint
CREATE TABLE "recipe_steps" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"recipe_id" uuid NOT NULL,
	"day_offset" integer NOT NULL,
	"title" text NOT NULL,
	"notes" text,
	"position" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "recipe_steps_offset_range" CHECK ("recipe_steps"."day_offset" BETWEEN -14 AND 365)
);
--> statement-breakpoint
CREATE TABLE "recipes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"name" text NOT NULL,
	"kind" "batch_kind" NOT NULL,
	"style" text,
	"duration_days" integer NOT NULL,
	"target_og" numeric(4, 3),
	"target_fg" numeric(4, 3),
	"target_ph" numeric(4, 2),
	"temp_min_c" numeric(4, 1),
	"temp_max_c" numeric(4, 1),
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "recipes_duration_range" CHECK ("recipes"."duration_days" BETWEEN 1 AND 730),
	CONSTRAINT "recipes_gravity_order" CHECK ("recipes"."target_og" IS NULL OR "recipes"."target_fg" IS NULL OR "recipes"."target_fg" < "recipes"."target_og"),
	CONSTRAINT "recipes_temp_order" CHECK ("recipes"."temp_min_c" IS NULL OR "recipes"."temp_max_c" IS NULL OR "recipes"."temp_min_c" <= "recipes"."temp_max_c")
);
--> statement-breakpoint
CREATE TABLE "sessions" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"email" text NOT NULL,
	"display_name" text NOT NULL,
	"password_hash" text NOT NULL,
	"time_zone" text DEFAULT 'UTC' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_display_name_length" CHECK (char_length("users"."display_name") BETWEEN 1 AND 60)
);
--> statement-breakpoint
CREATE TABLE "vessels" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"name" text NOT NULL,
	"kind" "vessel_kind" DEFAULT 'bucket' NOT NULL,
	"capacity_liters" numeric(7, 2) NOT NULL,
	"notes" text,
	"archived_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "vessels_id_user_key" UNIQUE("id","user_id"),
	CONSTRAINT "vessels_capacity_range" CHECK ("vessels"."capacity_liters" > 0 AND "vessels"."capacity_liters" <= 5000),
	CONSTRAINT "vessels_name_length" CHECK (char_length("vessels"."name") BETWEEN 1 AND 60)
);
--> statement-breakpoint
ALTER TABLE "batch_events" ADD CONSTRAINT "batch_events_batch_id_batches_id_fk" FOREIGN KEY ("batch_id") REFERENCES "public"."batches"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "batch_events" ADD CONSTRAINT "batch_events_from_vessel_id_vessels_id_fk" FOREIGN KEY ("from_vessel_id") REFERENCES "public"."vessels"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "batch_events" ADD CONSTRAINT "batch_events_to_vessel_id_vessels_id_fk" FOREIGN KEY ("to_vessel_id") REFERENCES "public"."vessels"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "batch_tasks" ADD CONSTRAINT "batch_tasks_batch_id_batches_id_fk" FOREIGN KEY ("batch_id") REFERENCES "public"."batches"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "batches" ADD CONSTRAINT "batches_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "batches" ADD CONSTRAINT "batches_recipe_id_recipes_id_fk" FOREIGN KEY ("recipe_id") REFERENCES "public"."recipes"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "batches" ADD CONSTRAINT "batches_vessel_owner_fk" FOREIGN KEY ("vessel_id","user_id") REFERENCES "public"."vessels"("id","user_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "readings" ADD CONSTRAINT "readings_batch_id_batches_id_fk" FOREIGN KEY ("batch_id") REFERENCES "public"."batches"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recipe_steps" ADD CONSTRAINT "recipe_steps_recipe_id_recipes_id_fk" FOREIGN KEY ("recipe_id") REFERENCES "public"."recipes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recipes" ADD CONSTRAINT "recipes_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vessels" ADD CONSTRAINT "vessels_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "batch_events_batch_idx" ON "batch_events" USING btree ("batch_id","created_at");--> statement-breakpoint
CREATE INDEX "batch_tasks_batch_idx" ON "batch_tasks" USING btree ("batch_id","day_offset");--> statement-breakpoint
CREATE INDEX "batches_user_status_idx" ON "batches" USING btree ("user_id","status");--> statement-breakpoint
CREATE INDEX "batches_vessel_idx" ON "batches" USING btree ("vessel_id","occupied_from");--> statement-breakpoint
CREATE INDEX "readings_batch_time_idx" ON "readings" USING btree ("batch_id","taken_at");--> statement-breakpoint
CREATE INDEX "recipe_steps_recipe_idx" ON "recipe_steps" USING btree ("recipe_id","day_offset","position");--> statement-breakpoint
CREATE INDEX "recipes_user_id_idx" ON "recipes" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "sessions_user_id_idx" ON "sessions" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "users_email_lower_key" ON "users" USING btree (lower("email"));--> statement-breakpoint
CREATE UNIQUE INDEX "vessels_user_name_key" ON "vessels" USING btree ("user_id",lower("name"));