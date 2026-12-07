import { type MigrateDownArgs, type MigrateUpArgs, sql } from '@payloadcms/db-postgres'

/** Traffic source of a lead on `contact_submissions` (src/lib/leadAttribution.ts). Additive only (PIT-086). */

const LOCK_ID = 202612071200

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`SELECT pg_advisory_xact_lock(${sql.raw(String(LOCK_ID))})`)
  await db.execute(sql`
    ALTER TABLE "contact_submissions"
      ADD COLUMN IF NOT EXISTS "utm_source" varchar,
      ADD COLUMN IF NOT EXISTS "utm_medium" varchar,
      ADD COLUMN IF NOT EXISTS "utm_campaign" varchar,
      ADD COLUMN IF NOT EXISTS "utm_content" varchar,
      ADD COLUMN IF NOT EXISTS "utm_term" varchar,
      ADD COLUMN IF NOT EXISTS "utm_id" varchar,
      ADD COLUMN IF NOT EXISTS "referrer" varchar;
  `)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`SELECT pg_advisory_xact_lock(${sql.raw(String(LOCK_ID))})`)
  await db.execute(sql`
    ALTER TABLE "contact_submissions"
      DROP COLUMN IF EXISTS "utm_source",
      DROP COLUMN IF EXISTS "utm_medium",
      DROP COLUMN IF EXISTS "utm_campaign",
      DROP COLUMN IF EXISTS "utm_content",
      DROP COLUMN IF EXISTS "utm_term",
      DROP COLUMN IF EXISTS "utm_id",
      DROP COLUMN IF EXISTS "referrer";
  `)
}
