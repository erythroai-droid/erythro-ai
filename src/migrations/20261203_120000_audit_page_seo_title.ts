import { type MigrateUpArgs, type MigrateDownArgs, sql } from '@payloadcms/db-postgres'

/**
 * Audit Page global: localized `seoTitle` — the `<title>` separate from the H1 (`title`).
 * Nullable, no data copy: empty → page falls back to the code default, then H1 + brand.
 */
export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
    ALTER TABLE "audit_page_locales"
      ADD COLUMN IF NOT EXISTS "seo_title" varchar;
  `)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
    ALTER TABLE "audit_page_locales"
      DROP COLUMN IF EXISTS "seo_title";
  `)
}
