import { type MigrateDownArgs, type MigrateUpArgs, sql } from '@payloadcms/db-postgres'

/**
 * Solution / AI Audit plans: `enabled` switch — hide a package on the site without deleting it.
 *
 * Safety (PIT-086 / PIT-004):
 * - Additive only (ADD COLUMN IF NOT EXISTS), existing rows → enabled = true
 * - pg_advisory_xact_lock — transaction-scoped
 */

const LOCK_ID = 202611291200

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`SELECT pg_advisory_xact_lock(${sql.raw(String(LOCK_ID))})`)

  await db.execute(sql`
    ALTER TABLE "solution_plans"
    ADD COLUMN IF NOT EXISTS "enabled" boolean DEFAULT true;
  `)
  await db.execute(sql`
    UPDATE "solution_plans" SET "enabled" = true WHERE "enabled" IS NULL;
  `)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`SELECT pg_advisory_xact_lock(${sql.raw(String(LOCK_ID))})`)

  await db.execute(sql`
    ALTER TABLE "solution_plans" DROP COLUMN IF EXISTS "enabled";
  `)
}
