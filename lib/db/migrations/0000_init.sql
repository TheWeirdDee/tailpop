CREATE TABLE "dictionary_change" (
	"seq" bigserial PRIMARY KEY NOT NULL,
	"workspace_id" text NOT NULL,
	"entry_id" text NOT NULL,
	"run_id" text,
	"unit_id" text,
	"action" text NOT NULL,
	"data" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "dictionary_entry" (
	"id" text PRIMARY KEY NOT NULL,
	"workspace_id" text NOT NULL,
	"language" text NOT NULL,
	"term" text NOT NULL,
	"data" jsonb NOT NULL,
	"uses" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "draft" (
	"id" text PRIMARY KEY NOT NULL,
	"seq" bigserial NOT NULL,
	"run_id" text,
	"unit_id" text,
	"data" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "guardrail_event" (
	"id" text PRIMARY KEY NOT NULL,
	"seq" bigserial NOT NULL,
	"run_id" text,
	"unit_id" text,
	"data" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "hearing" (
	"id" text PRIMARY KEY NOT NULL,
	"seq" bigserial NOT NULL,
	"run_id" text,
	"unit_id" text,
	"data" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "line" (
	"run_id" text NOT NULL,
	"n" integer NOT NULL,
	"start_ms" integer NOT NULL,
	"end_ms" integer NOT NULL,
	"speaker" text NOT NULL,
	"approved" text NOT NULL,
	"approved_hash" text NOT NULL,
	CONSTRAINT "line_run_id_n_pk" PRIMARY KEY("run_id","n")
);
--> statement-breakpoint
CREATE TABLE "line_event" (
	"seq" bigserial PRIMARY KEY NOT NULL,
	"run_id" text NOT NULL,
	"unit_id" text NOT NULL,
	"state" text NOT NULL,
	"cause" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "retake_plan" (
	"id" text PRIMARY KEY NOT NULL,
	"seq" bigserial NOT NULL,
	"run_id" text,
	"unit_id" text,
	"data" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "review" (
	"id" text PRIMARY KEY NOT NULL,
	"seq" bigserial NOT NULL,
	"run_id" text,
	"unit_id" text,
	"data" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "review_link" (
	"token_hash" text PRIMARY KEY NOT NULL,
	"run_id" text NOT NULL,
	"language" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "route_decision" (
	"id" text PRIMARY KEY NOT NULL,
	"seq" bigserial NOT NULL,
	"run_id" text,
	"unit_id" text,
	"data" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "run" (
	"id" text PRIMARY KEY NOT NULL,
	"workspace_id" text NOT NULL,
	"kind" text NOT NULL,
	"title" text NOT NULL,
	"rights" jsonb NOT NULL,
	"settings" jsonb NOT NULL,
	"state" text DEFAULT 'running' NOT NULL,
	"cap_usd" double precision NOT NULL,
	"spent_usd" double precision DEFAULT 0 NOT NULL,
	"visitor" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "run_language" (
	"run_id" text NOT NULL,
	"language" text NOT NULL,
	"state" text DEFAULT 'running' NOT NULL,
	"wav_url" text,
	"mp3_url" text,
	"track" jsonb,
	"rates_before" jsonb,
	"rates_after" jsonb,
	"finished_at" timestamp with time zone,
	CONSTRAINT "run_language_run_id_language_pk" PRIMARY KEY("run_id","language")
);
--> statement-breakpoint
CREATE TABLE "speaking_rate" (
	"workspace_id" text NOT NULL,
	"language" text NOT NULL,
	"model" text NOT NULL,
	"seconds" double precision NOT NULL,
	"characters" integer NOT NULL,
	"takes" integer NOT NULL,
	CONSTRAINT "speaking_rate_workspace_id_language_model_pk" PRIMARY KEY("workspace_id","language","model")
);
--> statement-breakpoint
CREATE TABLE "spend" (
	"day" text NOT NULL,
	"lane" text NOT NULL,
	"usd" double precision DEFAULT 0 NOT NULL,
	CONSTRAINT "spend_day_lane_pk" PRIMARY KEY("day","lane")
);
--> statement-breakpoint
CREATE TABLE "take" (
	"id" text PRIMARY KEY NOT NULL,
	"seq" bigserial NOT NULL,
	"run_id" text NOT NULL,
	"unit_id" text NOT NULL,
	"request_key" text NOT NULL,
	"peaks" jsonb,
	"data" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "tool_call" (
	"id" text PRIMARY KEY NOT NULL,
	"seq" bigserial NOT NULL,
	"run_id" text,
	"unit_id" text,
	"data" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "unit" (
	"id" text PRIMARY KEY NOT NULL,
	"run_id" text NOT NULL,
	"language" text NOT NULL,
	"n" integer NOT NULL,
	"supplied" text,
	"state" text DEFAULT 'queued' NOT NULL,
	"reason" text,
	"disagreed" boolean DEFAULT false NOT NULL,
	"kept_take_id" text,
	"approved_by" text,
	"settled_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "verdict" (
	"id" text PRIMARY KEY NOT NULL,
	"seq" bigserial NOT NULL,
	"run_id" text,
	"unit_id" text,
	"data" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "workspace" (
	"id" text PRIMARY KEY NOT NULL,
	"key_hash" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "workspace_key_hash_unique" UNIQUE("key_hash")
);
--> statement-breakpoint
ALTER TABLE "dictionary_entry" ADD CONSTRAINT "dictionary_entry_workspace_id_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspace"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "draft" ADD CONSTRAINT "draft_run_id_run_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."run"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "draft" ADD CONSTRAINT "draft_unit_id_unit_id_fk" FOREIGN KEY ("unit_id") REFERENCES "public"."unit"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "guardrail_event" ADD CONSTRAINT "guardrail_event_run_id_run_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."run"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "guardrail_event" ADD CONSTRAINT "guardrail_event_unit_id_unit_id_fk" FOREIGN KEY ("unit_id") REFERENCES "public"."unit"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hearing" ADD CONSTRAINT "hearing_run_id_run_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."run"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hearing" ADD CONSTRAINT "hearing_unit_id_unit_id_fk" FOREIGN KEY ("unit_id") REFERENCES "public"."unit"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "line" ADD CONSTRAINT "line_run_id_run_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."run"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "line_event" ADD CONSTRAINT "line_event_run_id_run_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."run"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "line_event" ADD CONSTRAINT "line_event_unit_id_unit_id_fk" FOREIGN KEY ("unit_id") REFERENCES "public"."unit"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "retake_plan" ADD CONSTRAINT "retake_plan_run_id_run_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."run"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "retake_plan" ADD CONSTRAINT "retake_plan_unit_id_unit_id_fk" FOREIGN KEY ("unit_id") REFERENCES "public"."unit"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "review" ADD CONSTRAINT "review_run_id_run_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."run"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "review" ADD CONSTRAINT "review_unit_id_unit_id_fk" FOREIGN KEY ("unit_id") REFERENCES "public"."unit"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "review_link" ADD CONSTRAINT "review_link_run_id_run_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."run"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "route_decision" ADD CONSTRAINT "route_decision_run_id_run_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."run"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "route_decision" ADD CONSTRAINT "route_decision_unit_id_unit_id_fk" FOREIGN KEY ("unit_id") REFERENCES "public"."unit"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "run" ADD CONSTRAINT "run_workspace_id_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspace"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "run_language" ADD CONSTRAINT "run_language_run_id_run_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."run"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "speaking_rate" ADD CONSTRAINT "speaking_rate_workspace_id_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspace"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "take" ADD CONSTRAINT "take_run_id_run_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."run"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "take" ADD CONSTRAINT "take_unit_id_unit_id_fk" FOREIGN KEY ("unit_id") REFERENCES "public"."unit"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tool_call" ADD CONSTRAINT "tool_call_run_id_run_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."run"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tool_call" ADD CONSTRAINT "tool_call_unit_id_unit_id_fk" FOREIGN KEY ("unit_id") REFERENCES "public"."unit"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "unit" ADD CONSTRAINT "unit_run_id_run_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."run"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "verdict" ADD CONSTRAINT "verdict_run_id_run_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."run"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "verdict" ADD CONSTRAINT "verdict_unit_id_unit_id_fk" FOREIGN KEY ("unit_id") REFERENCES "public"."unit"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "dictionary_term" ON "dictionary_entry" USING btree ("workspace_id","language","term") WHERE "dictionary_entry"."deleted_at" is null;--> statement-breakpoint
CREATE INDEX "draft_by_run" ON "draft" USING btree ("run_id","seq");--> statement-breakpoint
CREATE INDEX "draft_by_unit" ON "draft" USING btree ("unit_id","seq");--> statement-breakpoint
CREATE INDEX "guardrail_event_by_run" ON "guardrail_event" USING btree ("run_id","seq");--> statement-breakpoint
CREATE INDEX "guardrail_event_by_unit" ON "guardrail_event" USING btree ("unit_id","seq");--> statement-breakpoint
CREATE INDEX "hearing_by_run" ON "hearing" USING btree ("run_id","seq");--> statement-breakpoint
CREATE INDEX "hearing_by_unit" ON "hearing" USING btree ("unit_id","seq");--> statement-breakpoint
CREATE INDEX "line_event_by_run" ON "line_event" USING btree ("run_id","seq");--> statement-breakpoint
CREATE INDEX "retake_plan_by_run" ON "retake_plan" USING btree ("run_id","seq");--> statement-breakpoint
CREATE INDEX "retake_plan_by_unit" ON "retake_plan" USING btree ("unit_id","seq");--> statement-breakpoint
CREATE INDEX "review_by_run" ON "review" USING btree ("run_id","seq");--> statement-breakpoint
CREATE INDEX "review_by_unit" ON "review" USING btree ("unit_id","seq");--> statement-breakpoint
CREATE INDEX "route_decision_by_run" ON "route_decision" USING btree ("run_id","seq");--> statement-breakpoint
CREATE INDEX "route_decision_by_unit" ON "route_decision" USING btree ("unit_id","seq");--> statement-breakpoint
CREATE INDEX "run_by_workspace" ON "run" USING btree ("workspace_id","created_at");--> statement-breakpoint
CREATE INDEX "run_by_visitor" ON "run" USING btree ("visitor","created_at");--> statement-breakpoint
CREATE INDEX "take_by_unit" ON "take" USING btree ("unit_id","seq");--> statement-breakpoint
CREATE INDEX "take_by_request" ON "take" USING btree ("request_key");--> statement-breakpoint
CREATE INDEX "take_by_run" ON "take" USING btree ("run_id");--> statement-breakpoint
CREATE INDEX "tool_call_by_run" ON "tool_call" USING btree ("run_id","seq");--> statement-breakpoint
CREATE INDEX "tool_call_by_unit" ON "tool_call" USING btree ("unit_id","seq");--> statement-breakpoint
CREATE UNIQUE INDEX "unit_place" ON "unit" USING btree ("run_id","language","n");--> statement-breakpoint
CREATE INDEX "verdict_by_run" ON "verdict" USING btree ("run_id","seq");--> statement-breakpoint
CREATE INDEX "verdict_by_unit" ON "verdict" USING btree ("unit_id","seq");