import { type MigrateDownArgs, type MigrateUpArgs, sql } from '@payloadcms/db-postgres'

/**
 * Lead status of a free audit + the final letter 5 after «offer sent» and 7 days of silence
 * (docs/architecture/audit-nurture-funnel.md §11). Additive only (PIT-086).
 * Running series get `new`; stopped ones are mapped from their stop reason.
 */

const LOCK_ID = 202612151200

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`SELECT pg_advisory_xact_lock(${sql.raw(String(LOCK_ID))})`)

  await db.execute(sql`
    ALTER TABLE "contact_submissions"
      ADD COLUMN IF NOT EXISTS "lead_status" varchar,
      ADD COLUMN IF NOT EXISTS "lead_status_at" timestamp(3) with time zone,
      ADD COLUMN IF NOT EXISTS "partner_fit" boolean,
      ADD COLUMN IF NOT EXISTS "final_letter_due_at" timestamp(3) with time zone,
      ADD COLUMN IF NOT EXISTS "final_letter_at" timestamp(3) with time zone,
      ADD COLUMN IF NOT EXISTS "final_letter_channel" varchar;
  `)
  await db.execute(sql`
    CREATE INDEX IF NOT EXISTS "contact_submissions_final_letter_due_at_idx"
      ON "contact_submissions" ("final_letter_due_at")
      WHERE "final_letter_due_at" IS NOT NULL;
  `)

  // Backfill for leads already in the series (nothing is sent by this).
  await db.execute(sql`
    UPDATE "contact_submissions"
    SET "lead_status" = CASE
          WHEN "nurture_stop_reason" IS NULL THEN 'new'
          WHEN "nurture_stop_reason" IN ('replied', 'clicked') THEN 'replied'
          WHEN "nurture_stop_reason" = 'manual' THEN 'replied'
          WHEN "nurture_stop_reason" = 'ordered' THEN 'client'
          WHEN "nurture_stop_reason" = 'unsubscribed' THEN 'do_not_contact'
          WHEN "nurture_stop_reason" = 'finished' THEN 'silent'
          ELSE NULL
        END,
        "lead_status_at" = coalesce("nurture_stopped_at", "nurture_started_at")
    WHERE "nurture_step" IS NOT NULL AND "lead_status" IS NULL;
  `)
  await db.execute(sql`
    UPDATE "contact_submissions"
    SET "final_letter_at" = "nurture_last_sent_at", "final_letter_channel" = 'email'
    WHERE "nurture_step" >= 5 AND "final_letter_at" IS NULL;
  `)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`SELECT pg_advisory_xact_lock(${sql.raw(String(LOCK_ID))})`)
  await db.execute(sql`DROP INDEX IF EXISTS "contact_submissions_final_letter_due_at_idx";`)
  await db.execute(sql`
    ALTER TABLE "contact_submissions"
      DROP COLUMN IF EXISTS "lead_status",
      DROP COLUMN IF EXISTS "lead_status_at",
      DROP COLUMN IF EXISTS "partner_fit",
      DROP COLUMN IF EXISTS "final_letter_due_at",
      DROP COLUMN IF EXISTS "final_letter_at",
      DROP COLUMN IF EXISTS "final_letter_channel";
  `)
}
