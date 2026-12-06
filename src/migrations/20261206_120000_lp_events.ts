import { type MigrateDownArgs, type MigrateUpArgs, sql } from '@payloadcms/db-postgres'

/**
 * `lp-events`: cookieless funnel log of the AI-audit landing (src/collections/LpEvents.ts).
 * No Data API grants: Payload uses the postgres role. Do not GRANT this table to anon.
 */

const LOCK_ID = 202612061200

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`SELECT pg_advisory_xact_lock(${sql.raw(String(LOCK_ID))})`)

  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS "lp_events" (
      "id" serial PRIMARY KEY NOT NULL,
      "event" varchar NOT NULL,
      "visit" varchar NOT NULL,
      "host" varchar,
      "path" varchar,
      "utm_source" varchar,
      "utm_medium" varchar,
      "utm_campaign" varchar,
      "utm_content" varchar,
      "utm_term" varchar,
      "referrer" varchar,
      "country" varchar,
      "device" varchar,
      "data" jsonb,
      "updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
      "created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
    );
  `)

  await db.execute(sql`CREATE INDEX IF NOT EXISTS "lp_events_event_idx" ON "lp_events" USING btree ("event");`)
  await db.execute(sql`CREATE INDEX IF NOT EXISTS "lp_events_visit_idx" ON "lp_events" USING btree ("visit");`)
  await db.execute(sql`CREATE INDEX IF NOT EXISTS "lp_events_utm_campaign_idx" ON "lp_events" USING btree ("utm_campaign");`)
  await db.execute(sql`CREATE INDEX IF NOT EXISTS "lp_events_updated_at_idx" ON "lp_events" USING btree ("updated_at");`)
  await db.execute(sql`CREATE INDEX IF NOT EXISTS "lp_events_created_at_idx" ON "lp_events" USING btree ("created_at");`)

  await db.execute(sql`
    ALTER TABLE "payload_locked_documents_rels"
    ADD COLUMN IF NOT EXISTS "lp_events_id" integer;
  `)
  await db.execute(sql`
    DO $$ BEGIN
      ALTER TABLE "payload_locked_documents_rels"
      ADD CONSTRAINT "payload_locked_documents_rels_lp_events_fk"
      FOREIGN KEY ("lp_events_id")
      REFERENCES "public"."lp_events"("id")
      ON DELETE cascade ON UPDATE no action;
    EXCEPTION WHEN duplicate_object THEN null; END $$;
  `)
  await db.execute(sql`
    CREATE INDEX IF NOT EXISTS "payload_locked_documents_rels_lp_events_id_idx"
    ON "payload_locked_documents_rels" USING btree ("lp_events_id");
  `)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`SELECT pg_advisory_xact_lock(${sql.raw(String(LOCK_ID))})`)

  await db.execute(sql`
    ALTER TABLE "payload_locked_documents_rels"
    DROP COLUMN IF EXISTS "lp_events_id";
  `)
  await db.execute(sql`DROP TABLE IF EXISTS "lp_events";`)
}
