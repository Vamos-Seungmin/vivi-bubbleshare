CREATE TABLE "action_events" (
	"event_id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"action_id" uuid NOT NULL,
	"event_type" text NOT NULL,
	"from_status" text,
	"to_status" text,
	"occurred_at" timestamp with time zone DEFAULT now() NOT NULL,
	"measurement_analysis_id" uuid,
	CONSTRAINT "measurement_once" UNIQUE("action_id","measurement_analysis_id"),
	CONSTRAINT "valid_measurement_event" CHECK (("action_events"."event_type"='remeasured')=("action_events"."measurement_analysis_id" is not null))
);
--> statement-breakpoint
CREATE TABLE "actions" (
	"action_id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"recommendation_id" uuid NOT NULL,
	"title" text NOT NULL,
	"target_url" text,
	"status" text DEFAULT 'todo' NOT NULL,
	"applied_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "actions_recommendation_id_unique" UNIQUE("recommendation_id"),
	CONSTRAINT "valid_work_status" CHECK ("actions"."status" in ('todo','in_progress','applied')),
	CONSTRAINT "valid_work_date" CHECK (("actions"."status"='applied')=("actions"."applied_at" is not null))
);
--> statement-breakpoint
CREATE TABLE "brands" (
	"brand_id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"role" text NOT NULL,
	"domain" text NOT NULL,
	"description" text,
	"archived_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "citations" (
	"citation_id" text PRIMARY KEY NOT NULL,
	"observation_id" text NOT NULL,
	"source_id" text NOT NULL,
	"citation_rank" integer NOT NULL,
	"citation_context" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "insights" (
	"insight_id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"analysis_id" uuid NOT NULL,
	"finding" text NOT NULL,
	"cause_hypothesis" text,
	"evidence_refs" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "mentions" (
	"mention_id" text PRIMARY KEY NOT NULL,
	"observation_id" text NOT NULL,
	"brand_id" text NOT NULL,
	"mention_rank" integer NOT NULL,
	"mention_context" text NOT NULL,
	"sentiment" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "observations" (
	"observation_id" text PRIMARY KEY NOT NULL,
	"question_id" text NOT NULL,
	"channel" text NOT NULL,
	"collected_at" timestamp with time zone NOT NULL,
	"response_text" text,
	"collection_status" text NOT NULL,
	"target_mentioned" boolean NOT NULL,
	"mention_count" integer NOT NULL,
	"citation_count" integer NOT NULL,
	"response_language" text NOT NULL,
	"source_snapshot_id" text NOT NULL,
	"quality_flag" text,
	"question_snapshot" jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "questions" (
	"question_id" text PRIMARY KEY NOT NULL,
	"topic_id" text NOT NULL,
	"query" text NOT NULL,
	"search_intent" text NOT NULL,
	"importance_score" smallint NOT NULL,
	"estimated_monthly_interest" integer NOT NULL,
	"language" text NOT NULL,
	"country" text NOT NULL,
	"archived_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "recommended_actions" (
	"recommendation_id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"insight_id" uuid NOT NULL,
	"option_no" smallint NOT NULL,
	"title" text NOT NULL,
	"rationale" text NOT NULL,
	"expected_output" text NOT NULL,
	"evidence_refs" jsonb NOT NULL,
	"steps" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "recommendation_option" UNIQUE("insight_id","option_no"),
	CONSTRAINT "option_range" CHECK ("recommended_actions"."option_no" between 1 and 3)
);
--> statement-breakpoint
CREATE TABLE "sources" (
	"source_id" text PRIMARY KEY NOT NULL,
	"domain" text NOT NULL,
	"url" text NOT NULL,
	"source_type" text NOT NULL,
	"title" text,
	"is_brand_owned" boolean NOT NULL,
	"brand_id" text
);
--> statement-breakpoint
CREATE TABLE "topic_analyses" (
	"analysis_id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"topic_id" text NOT NULL,
	"target_brand_id" text NOT NULL,
	"as_of_at" timestamp with time zone NOT NULL,
	"baseline_analysis_id" uuid,
	"snapshot" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "topics" (
	"topic_id" text PRIMARY KEY NOT NULL,
	"label" text NOT NULL,
	"description" text,
	"archived_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "action_events" ADD CONSTRAINT "action_events_action_id_actions_action_id_fk" FOREIGN KEY ("action_id") REFERENCES "public"."actions"("action_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "action_events" ADD CONSTRAINT "action_events_measurement_analysis_id_topic_analyses_analysis_id_fk" FOREIGN KEY ("measurement_analysis_id") REFERENCES "public"."topic_analyses"("analysis_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "actions" ADD CONSTRAINT "actions_recommendation_id_recommended_actions_recommendation_id_fk" FOREIGN KEY ("recommendation_id") REFERENCES "public"."recommended_actions"("recommendation_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "citations" ADD CONSTRAINT "citations_observation_id_observations_observation_id_fk" FOREIGN KEY ("observation_id") REFERENCES "public"."observations"("observation_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "citations" ADD CONSTRAINT "citations_source_id_sources_source_id_fk" FOREIGN KEY ("source_id") REFERENCES "public"."sources"("source_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "insights" ADD CONSTRAINT "insights_analysis_id_topic_analyses_analysis_id_fk" FOREIGN KEY ("analysis_id") REFERENCES "public"."topic_analyses"("analysis_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mentions" ADD CONSTRAINT "mentions_observation_id_observations_observation_id_fk" FOREIGN KEY ("observation_id") REFERENCES "public"."observations"("observation_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mentions" ADD CONSTRAINT "mentions_brand_id_brands_brand_id_fk" FOREIGN KEY ("brand_id") REFERENCES "public"."brands"("brand_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "observations" ADD CONSTRAINT "observations_question_id_questions_question_id_fk" FOREIGN KEY ("question_id") REFERENCES "public"."questions"("question_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "questions" ADD CONSTRAINT "questions_topic_id_topics_topic_id_fk" FOREIGN KEY ("topic_id") REFERENCES "public"."topics"("topic_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recommended_actions" ADD CONSTRAINT "recommended_actions_insight_id_insights_insight_id_fk" FOREIGN KEY ("insight_id") REFERENCES "public"."insights"("insight_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sources" ADD CONSTRAINT "sources_brand_id_brands_brand_id_fk" FOREIGN KEY ("brand_id") REFERENCES "public"."brands"("brand_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "topic_analyses" ADD CONSTRAINT "topic_analyses_topic_id_topics_topic_id_fk" FOREIGN KEY ("topic_id") REFERENCES "public"."topics"("topic_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "topic_analyses" ADD CONSTRAINT "topic_analyses_target_brand_id_brands_brand_id_fk" FOREIGN KEY ("target_brand_id") REFERENCES "public"."brands"("brand_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "topic_analyses" ADD CONSTRAINT "topic_analyses_baseline_analysis_id_topic_analyses_analysis_id_fk" FOREIGN KEY ("baseline_analysis_id") REFERENCES "public"."topic_analyses"("analysis_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "citation_observation" ON "citations" USING btree ("observation_id");--> statement-breakpoint
CREATE INDEX "mention_observation" ON "mentions" USING btree ("observation_id");--> statement-breakpoint
CREATE INDEX "observation_series" ON "observations" USING btree ("question_id","channel","source_snapshot_id");--> statement-breakpoint
CREATE INDEX "analysis_scope" ON "topic_analyses" USING btree ("topic_id","target_brand_id","as_of_at");