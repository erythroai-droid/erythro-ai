import { type MigrateDownArgs, type MigrateUpArgs, sql } from '@payloadcms/db-postgres'

/**
 * «Start» answer to letter 1 (docs/architecture/audit-nurture-funnel.md §16): when the client said it,
 * from where, the «before» measurement and the agreement draft. Additive only (PIT-086), nothing is sent.
 */

const LOCK_ID = 202612181200

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`SELECT pg_advisory_xact_lock(${sql.raw(String(LOCK_ID))})`)
  await db.execute(sql`
    ALTER TABLE "contact_submissions"
      ADD COLUMN IF NOT EXISTS "start_said_at" timestamp(3) with time zone,
      ADD COLUMN IF NOT EXISTS "start_source" varchar,
      ADD COLUMN IF NOT EXISTS "start_reply_text" varchar,
      ADD COLUMN IF NOT EXISTS "start_message_id" varchar,
      ADD COLUMN IF NOT EXISTS "start_subject" varchar,
      ADD COLUMN IF NOT EXISTS "start_draft_at" timestamp(3) with time zone,
      ADD COLUMN IF NOT EXISTS "start_measure" jsonb,
      ADD COLUMN IF NOT EXISTS "reply_scan_at" timestamp(3) with time zone;
  `)
  await db.execute(sql`
    CREATE INDEX IF NOT EXISTS "contact_submissions_start_pending_idx"
      ON "contact_submissions" ("start_said_at")
      WHERE "start_said_at" IS NOT NULL AND "start_draft_at" IS NULL;
  `)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`SELECT pg_advisory_xact_lock(${sql.raw(String(LOCK_ID))})`)
  await db.execute(sql`DROP INDEX IF EXISTS "contact_submissions_start_pending_idx";`)
  await db.execute(sql`
    ALTER TABLE "contact_submissions"
      DROP COLUMN IF EXISTS "start_said_at",
      DROP COLUMN IF EXISTS "start_source",
      DROP COLUMN IF EXISTS "start_reply_text",
      DROP COLUMN IF EXISTS "start_message_id",
      DROP COLUMN IF EXISTS "start_subject",
      DROP COLUMN IF EXISTS "start_draft_at",
      DROP COLUMN IF EXISTS "start_measure",
      DROP COLUMN IF EXISTS "reply_scan_at";
  `)
}
