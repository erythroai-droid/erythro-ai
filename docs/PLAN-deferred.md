# Deferred follow-ups (updated 2026-11-17)

Напомнить в следующем сеансе, когда пользователь спросит про безопасность / perf / R2 / admin.

**Критичных blocker сейчас нет** — cutover R2 + UFW baseline + home/portfolio ISR сделаны.

**Intake limits restored (2026-10-13):** free-audit cooldown = **7 days** (IP / email / domain); IP window on `POST /api/contact` is on (`AUDIT_INTAKE_LIMITS_OPEN_FOR_QA = false`). Override only via `AUDIT_SKIP_COOLDOWN=1` if needed for QA.

## Next when there is time

| Priority | Item | Notes |
|---|---|---|
| medium | CSP nonce (drop `'unsafe-inline'`) | **Not critical now** — defense-in-depth only; public prod already without `'unsafe-eval'` (`next.config.ts` adds `'unsafe-eval'` only when `NODE_ENV===development'` — see PIT-066). Needs middleware nonce + wire GA consent / JSON-LD / Turnstile / `next/script`; `style-src` still hard with `experimental.inlineCss`. Admin keeps `'unsafe-eval'` for Payload. |
| medium | Audit report route: 404 for a missing submission | `findAuditSubmission` (`src/lib/auditReportLoad.ts`) calls `payload.findByID`, which throws on a deleted/unknown id, so `/api/audit/report/:id` and `/:id/html` return 500 "Server error" instead of 404 (seen 2026-10-27 after test reports 226–228 were deleted). Catch NotFound → `null`; site PR to `main`. |
| medium | Desktop CLS (~1.1) | Partially addressed: poster LCP without isLg gate, heading min-height + cross-locale slot, useLayoutEffect locale — re-measure after deploy |
| low | Purge Vercel Blob copies | After admin upload→R2 verified; then drop `BLOB_READ_WRITE_TOKEN` |
| low | Leftover ~4 Blob URL mentions in HTML | Rewrite/cache already mostly on R2 |
| low | `AGENT_REQUIRE_HMAC=1` | Only after n8n signs bodies |
| medium | Drop consultant OTP after auth | Chat email verification is a stopgap: set `CONSULT_EMAIL_OTP=0`, delete `/api/consult/request-otp` + `verify-otp` and `src/lib/consultant/otp.ts`, drop the anonymous-quota cookie |
| medium | Consultant wizard / intent router (v2) | **Not now.** Dynamic chips + intent router + engineer in the same thread. How-we-work card and reply-language detection are already in v1. See § Consultant v2 below. |
| low | Purge `consult-sessions` older than 12 months | Retention promised on `/privacy` is manual today; add a cron |
| later | CF-only UFW 80/443 | Needs orange cloud + Origin Cert for n8n/agent-api |
| later | ISR remaining frontend pages | `/services/[slug]` done (2026-10-26). `/audit` + `/portfolio/[slug]` → ISR in A5 (2026-11-23). Still dynamic: `/order/*` (`getRequestPrefs`, PIT-056) |
| **high** | Locale URL routing EN + `/ru` `/he` (v2, 2026-11-29) | P0 из отчёта семантики Израиля: без `/he` `/ru` + hreflang Google видит только EN. Внутренний сегмент `[locale]` + rewrite EN в `proxy.ts`, мерж по фазам за флагом `LOCALE_ROUTES`. Открытое решение: LP-хосты vs `/{locale}/audit` (§3.8). Plan: [`architecture/locale-url-routing.md`](architecture/locale-url-routing.md). Старт — Фаза 0 по команде. |
| later | Custom domain `media.erythro.ai` | r2.dev is rate-limited |
| later | Supabase RLS / grants hardening (PIT-110) | **Not urgent / not an open leak.** Verified 2026-11-17 on `txyykmjocvbaqgkxlotu`: RLS off on **120/120** `public` tables (incl. `users`, `contact_submissions`, `consult_sessions`), but `anon`/`authenticated` have **0 SELECT** and no schema `USAGE` (revoke migrations applied 2026-10-15). App uses `DATABASE_URL` as `postgres` (`bypassrls`); Data API not used. When back: (1) re-check `has_table_privilege('anon',…)` after new Payload tables; (2) codify revoke SQL into `src/migrations/` (prod-only today); (3) optional `ENABLE ROW LEVEL SECURITY` on sensitive tables **without** client policies — does **not** break Payload. Never enable PostgREST exposed `public` / `GRANT … TO anon` on CMS tables. Canon: `docs/architecture/supabase-rls.md`. |

## Consultant v2 (wizard + grounded facts)

Канон v1: [`docs/architecture/gemini-consultant.md`](architecture/gemini-consultant.md). Сейчас: свободный чат, вся CMS-KB в system prompt, статичные 5 chips, чеклист ТЗ только для кастома. Extra knowledge и карточка **How we work** уже в v1. Язык ответа — по сообщению, не только по локали сайта. Техвопрос уходит письмом (`escalate_tech`); инженер в виджет **не** заходит.

Порядок, когда вернёмся (не делать раньше, чем чат станет основным входом или вранье начнёт стоить сделок):

1. Дерево 5–7 шагов; chips шлют `chip_id`, не свободный текст. Динамические 2–4 chips после ответа.
2. Intent router (правила / enum) → шаблон из CMS без LLM на пакеты, цены, процесс (~80% ходов).
3. Постобработка: ₪ / имя пакета сверить с whitelist; иначе rewrite / handoff.
4. Лог `вопрос → intent → источник факта`. Укоротить prompt (1–2 факта); prefix-cache Gemini — только после PIT-093 (tools внутри cache).
5. Инженер в ту же ленту: `handoff: queued | human`, пузыри `role: engineer`, флаг `features.humanJoin`. Контракт уже в типах/сессии; в v1 клиент ждёт ответ по email.

Не делать: кормить модель всем сайтом без дерева; «архитектор 24/7» без handoff; ждать, что RAG сам уберёт путаницу.

## Done

- [x] ISR for `/about`, `/contacts`, `/accessibility`, `/privacy`, `/terms`: `force-static` + `revalidate=60` + `clientHydratePrefs` (PIT-056)
- [x] Fix Desktop CLS in Hero motion: replace `fontSize` tween with GPU `scale` transform (PIT-063)
- [x] R2 media migrate 90/90 + site serving `pub-…r2.dev`
- [x] Blob→R2 rewrite in `publicMediaUrl` + cache key bump
- [x] UFW baseline 22/80/443 + DOCKER-USER DROP :8080
- [x] Audit worker SSRF + HMAC-ready deploy
- [x] Home + `/portfolio` ISR path: `force-static` + `revalidate=60`, no layout/`not-found` cookies, middleware without Set-Cookie, `getPayloadLocal` + shell content
- [x] `poweredByHeader: false` + middleware strip `x-powered-by`
- [x] Public CSP without `'unsafe-eval'` (admin path keeps looser policy)
- [x] DMARC `p=quarantine` + `rua=mailto:order@erythro.ai` (2026-09-06)
- [x] DMARC `p=reject` after clean Google aggregate reports (2026-09-18)
- [x] Cloudflare Access `/admin*`: empty subdomain + Allow email → `/admin` 302 to Cloudflare Access (2026-09-06)
- [x] Consultant: How we work card + reply language from last user message (PIT-097)
- [x] Restore free-audit intake limits: 7-day cooldown + remaining-time modal (2026-10-13)
