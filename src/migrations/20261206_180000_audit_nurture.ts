import { type MigrateDownArgs, type MigrateUpArgs, sql } from '@payloadcms/db-postgres'

/**
 * Free audit → follow-up email series to a free report review (docs/architecture/audit-nurture-funnel.md).
 * Additive only (PIT-086): nurture state on `contact_submissions` + the opt-out checkbox of the audit form.
 */

const LOCK_ID = 202612061800

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`SELECT pg_advisory_xact_lock(${sql.raw(String(LOCK_ID))})`)

  await db.execute(sql`
    ALTER TABLE "contact_submissions"
      ADD COLUMN IF NOT EXISTS "nurture_step" integer,
      ADD COLUMN IF NOT EXISTS "nurture_next_at" timestamp(3) with time zone,
      ADD COLUMN IF NOT EXISTS "nurture_started_at" timestamp(3) with time zone,
      ADD COLUMN IF NOT EXISTS "nurture_last_sent_at" timestamp(3) with time zone,
      ADD COLUMN IF NOT EXISTS "nurture_stopped_at" timestamp(3) with time zone,
      ADD COLUMN IF NOT EXISTS "nurture_stop_reason" varchar,
      ADD COLUMN IF NOT EXISTS "nurture_lock_at" timestamp(3) with time zone,
      ADD COLUMN IF NOT EXISTS "mail_opt_out" boolean,
      ADD COLUMN IF NOT EXISTS "mail_notice_version" varchar;
  `)
  await db.execute(sql`
    CREATE INDEX IF NOT EXISTS "contact_submissions_nurture_next_at_idx"
      ON "contact_submissions" ("nurture_next_at")
      WHERE "nurture_next_at" IS NOT NULL;
  `)
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS "mail_clicks" (
      "id" serial PRIMARY KEY NOT NULL,
      "submission_id" integer NOT NULL,
      "kind" varchar NOT NULL,
      "target" varchar NOT NULL,
      "user_agent" varchar,
      "clicked_at" timestamp(3) with time zone DEFAULT now() NOT NULL
    );
  `)
  await db.execute(sql`
    CREATE INDEX IF NOT EXISTS "mail_clicks_submission_idx" ON "mail_clicks" ("submission_id");
  `)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`SELECT pg_advisory_xact_lock(${sql.raw(String(LOCK_ID))})`)
  await db.execute(sql`DROP TABLE IF EXISTS "mail_clicks";`)
  await db.execute(sql`DROP INDEX IF EXISTS "contact_submissions_nurture_next_at_idx";`)
  await db.execute(sql`
    ALTER TABLE "contact_submissions"
      DROP COLUMN IF EXISTS "nurture_step",
      DROP COLUMN IF EXISTS "nurture_next_at",
      DROP COLUMN IF EXISTS "nurture_started_at",
      DROP COLUMN IF EXISTS "nurture_last_sent_at",
      DROP COLUMN IF EXISTS "nurture_stopped_at",
      DROP COLUMN IF EXISTS "nurture_stop_reason",
      DROP COLUMN IF EXISTS "nurture_lock_at",
      DROP COLUMN IF EXISTS "mail_opt_out",
      DROP COLUMN IF EXISTS "mail_notice_version";
  `)
}
