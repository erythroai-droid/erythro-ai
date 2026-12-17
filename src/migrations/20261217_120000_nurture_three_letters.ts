import { type MigrateDownArgs, type MigrateUpArgs, sql } from '@payloadcms/db-postgres'

/**
 * Free-audit follow-up series: 5 letters → 3 (2026-12-17). Data only, nothing is sent by this.
 *
 * `nurture_step` = the last letter sent. Running series move to the new numbering, by content:
 *   old 1 (findings)              → 1   next: new 2 (Pro + full SEO audit)
 *   old 2 (our numbers, now in 1) → 1   next: new 2
 *   old 3 (Pro offer, now 2)      → 2   next: new 3 (gift banners + «do it for you»)
 *   old 4 («do it for you»)       → 2   next: new 3; its banner task was already sent
 * `nurture_next_at` is kept: the next letter goes out when the old one was due.
 * Without this, the new code would close series at old steps 3–4 as finished (last step is now 3)
 * and the gift letter would never go out.
 */

const LOCK_ID = 202612171200

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`SELECT pg_advisory_xact_lock(${sql.raw(String(LOCK_ID))})`)
  await db.execute(sql`
    UPDATE "contact_submissions"
    SET "nurture_step" = CASE "nurture_step" WHEN 2 THEN 1 WHEN 3 THEN 2 WHEN 4 THEN 2 END,
        "updated_at" = now()
    WHERE "nurture_stop_reason" IS NULL
      AND "nurture_step" IN (2, 3, 4);
  `)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  // Not reversible: old 1/2 and old 3/4 collapse into one step. The old code would carry on
  // from the mapped step (repeat one letter at most), so rolling back needs no data change.
  await db.execute(sql`SELECT pg_advisory_xact_lock(${sql.raw(String(LOCK_ID))})`)
}
