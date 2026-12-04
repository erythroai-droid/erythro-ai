# Locale URL routing (EN unprefixed + `/ru` / `/he`) — v2

План поэтапной миграции: **отдельные индексируемые URL** для RU/HE при сохранении всех текущих EN-путей, рекламных Final URL и ads LP.

**Версия:** v2 — 2026-11-29 (пересмотр v1 от 2026-10-20 под Next 16, блог, индексируемые LP и выводы `audit/erythro-ai-israel-keywords-ru-en-he-2026-11-29.md`).  
**Статус:** Фазы 0–2 на проде (PR #475, #478, #480). **Флаг включён 2026-11-30** (`LOCALE_ROUTES=ru,he`): живые только `/ru`, `/he` (главная), smoke прода ✓ — §4 «Фаза 2». GSC/GA4 сделаны. **Фаза 3** (about, contacts, legal) на проде с 2026-12-01 (PR #483). **Фаза 4** (services, portfolio) на проде с 2026-12-01 (PR #485), smoke прода ✓ — §4 «Фаза 4 — как устроено». **Фаза 5** (блог) на проде с 2026-12-01 (PR #487), smoke прода ✓ — §4 «Фаза 5 — как устроено». **Фаза 6** (audit + order) на проде с 2026-12-02 (PR #493), на текущем хабе по решению пользователя; smoke прода ✓, оплата не проверена (тестовой оплаты на проде нет, реальных оплат ещё не было) — §4 «Фаза 6 — как устроено». Правки после фазы (CMS-пробелы, LP → `/ru|he/privacy`, canonical success/cancel) — на проде (PR #494, #495). **Фаза 7** (ссылки в письмах сайта) на проде с 2026-12-02 (PR #498), smoke прода ✓ — §4 «Фаза 7 — как устроено».

Связано: [`audit-ads-landing.md`](audit-ads-landing.md), PIT-056 (CDN / no locale cookie in proxy), PIT-007 / PIT-036 (client locale maps / fonts), first-visit browser locale в `src/lib/sitePrefs.ts`, отчёт по семантике Израиля (Obsidian `audit/erythro-ai-israel-keywords-ru-en-he-2026-11-29.md`).

### Что изменилось относительно v1

| v1 (2026-10-20) | v2 (2026-11-29) | Почему |
|---|---|---|
| Next 15, `middleware.ts` | **Next 16.4, `src/proxy.ts`** | Апгрейд; в Next 16 middleware = Proxy |
| Два варианта роутинга: дубль деревьев `ru/`, `he/` **или** rewrite + header | **Один внутренний сегмент `[locale]`** + rewrite EN в proxy | header → `headers()` → динамика, теряем ISR (PIT-056); дубль деревьев не даёт SSR `lang`/`dir` (общий root `<html>`) |
| Долгая feature-ветка, merge в конце | **Мерж по фазам в `main` за флагом `LOCALE_ROUTES`** | Ветка `feat/locale-url-routing` за месяц отстала на 176 коммитов без единой строки кода |
| Ссылки/навигация — Фаза 6 | **Фаза 1** (вместе с каркасом) | Иначе с `/he` первый клик уводит на EN |
| Блога нет | **Блог — отдельная фаза** | Главный контент-канал по отчёту семантики |
| Ads LP все `noindex` | **Хаб `/{locale}/audit` + free LP `ai-audit-{locale}`** (решение 2026-11-29) | `/audit` — выбор аудита и платные; бесплатный — LP (§3.8) |
| — | Markdown negotiation, `llms.txt`, `og:locale`, `inLanguage` | AI-поиск / GEO |
| — | GA4 / GSC по префиксам | Иначе не измерить эффект |
| Worktree `c:\dev\erythro-ai-locale` | **Не использовать** (занят `feat/light-theme`) | — |

---

## 1. Цель

| Цель | Как |
|------|-----|
| Google индексирует RU и HE | Отдельные URL + SSR HTML на языке URL (`lang`/`dir`/контент) + hreflang + sitemap |
| AI-ассистенты видят RU/HE | Markdown negotiation и `llms.txt` по языковым URL, `inLanguage` в JSON-LD |
| Не ломать ссылки и Ads | EN остаётся на `/`, `/audit`, `/services/...`; LP-хосты без изменений |
| Не терять ISR / CDN | Язык из пути, не из cookie/headers; `generateStaticParams` по локалям |
| UX | Переключатель ведёт на URL локали; cookie/first-visit — только вспомогательно на EN-URL |

**Не цель:** авторедирект `/` → `/ru` по браузеру или гео; префикс `/en/`; поддомены `ru.erythro.ai`; локализованные (ивритские/русские) slug'и.

---

## 2. Целевая модель URL

| Locale | Публичный path | Роль в SEO |
|--------|----------------|------------|
| `en` | `/…` (без префикса) | `hreflang=en` и `x-default` |
| `ru` | `/ru/…` | `hreflang=ru` |
| `he` | `/he/…` | `hreflang=he` |

| EN (без изменений) | RU | HE |
|--------------------|----|----|
| `/` | `/ru` | `/he` |
| `/audit` | `/ru/audit` | `/he/audit` |
| `/services/development` | `/ru/services/development` | `/he/services/development` |
| `/portfolio/ember` | `/ru/portfolio/ember` | `/he/portfolio/ember` |
| `/blog`, `/blog/page/2`, `/blog/{slug}` | `/ru/blog…` | `/he/blog…` |
| `/about`, `/contacts`, `/privacy`, `/terms`, `/accessibility` | `/ru/…` | `/he/…` |

- **Slug'и остаются английскими** во всех локалях (`/he/blog/nextjs-…`). Решение зафиксировано: локализованные slug'и не делаем.
- **`/en/…`** → `308` на путь без префикса (не плодим дубль EN).
- **Trailing slash:** как сейчас на сайте (без завершающего `/`); `/ru/` → `308` `/ru`. Зафиксировать тестом в Фазе 0.
- **Каноникал:** каждая языковая страница каноникальна сама на себя. Не каноникалить `/ru/audit` на `/audit`.

**hreflang** (на каждой странице набора, только для существующих переводов — §3.7):

```text
en:        https://erythro.ai{path}
ru:        https://erythro.ai/ru{path}
he:        https://erythro.ai/he{path}
x-default: https://erythro.ai{path}
```

**Вне префиксов (осознанно):**

- Ads / LP-хосты — без изменений: `audit-{en,ru,he}` (free), `audit-pro-*`, `audit-diag-*`, `leak-*` (calc), `ai-audit-*` (AI-audit leak LP) → `/lp/audit/...`. Политика индексации — §3.8.
- Служебные: `/api/*`, `/admin`, `/unsubscribe`, `/order/*` return-URL платёжки — язык через cookie / `?lang=` как сейчас.
- `/audit/report/[id]` — персональные ссылки, `noindex`; оставить `?lang=`.

---

## 3. Архитектурные решения

### 3.1 Routing — внутренний сегмент `[locale]`

Схема из официального guide Next 16 (`node_modules/next/dist/docs/01-app/02-guides/internationalization.md`), адаптированная под «EN без префикса»:

```text
src/app/(frontend)/[locale]/layout.tsx        ← root <html lang dir> из params
src/app/(frontend)/[locale]/page.tsx          ← home
src/app/(frontend)/[locale]/audit/page.tsx
src/app/(frontend)/[locale]/services/[slug]/page.tsx
src/app/(frontend)/[locale]/blog/...
...
```

`src/proxy.ts` (публичный URL не меняется):

| Входящий путь | Действие |
|---|---|
| `/ru/...`, `/he/...` | `next()` (сегмент уже есть) — **только если флаг `LOCALE_ROUTES` включает локаль**, иначе 404 как сейчас |
| `/en`, `/en/...` | `308` → путь без `/en` |
| остальные маркетинговые (`/`, `/audit`, `/blog/...`) | `rewrite` → `/en/...` (URL в адресной строке прежний) |
| `/api`, `/admin`, `/_next`, `/lp/...`, LP-хосты, markdown negotiation | как сейчас, без rewrite |

- `generateStaticParams` → `[{locale:'en'},{locale:'ru'},{locale:'he'}]` (× slug'и где есть).
- `hasLocale(params.locale)` иначе `notFound()`.
- Проверить в Фазе 0 `next/root-params` (Next 16) как способ читать `locale` в глубоких серверных компонентах без проброса props.
- Текущий `(frontend)/[...slug]` (catch-all → `notFound`) переезжает под `[locale]`.

**Не делать:** rewrite + `x-locale` header с чтением через `headers()` — переводит все страницы в dynamic и ломает ISR (PIT-056).

### 3.2 Источник языка на сервере

1. Сегмент `[locale]` (после rewrite EN всегда `en`).
2. Cookie / browser — только клиентский UX на EN-URL (first-visit подсказка), **не** для HTML.
3. `LOCALE_BOOTSTRAP_SCRIPT` на префиксных страницах — не переопределяет язык пути (как path-lock на LP).

Итог: Googlebot на `/he/audit` получает HE HTML с `dir="rtl"` и шрифтом Heebo без cookie.

### 3.3 ISR / CDN (PIT-056)

- Все маркетинговые страницы: `force-static` / `revalidate`, без `cookies()` / `headers()` / `getRequestPrefs` для выбора языка.
- Уже ISR: home, `/portfolio`, `/portfolio/[slug]`, `/services/[slug]`, `/audit`, `/blog/[slug]`.
- **Ещё читают cookie/prefs (переделать по ходу фаз):** `about`, `accessibility`, `contacts`, `blog` (index), `not-found`, `order/success`, `order/cancel`, `audit/report/[id]`.
- Proxy по-прежнему **не** делает `Set-Cookie` locale.

### 3.4 Клиентский переключатель

- `setLocale('ru')` на `/audit` → `router.push('/ru/audit')` + persist cookie.
- `setLocale('en')` на `/ru/audit` → `/audit`.
- На странице без перевода (блог-пост без HE) — переключатель ведёт на `/he/blog` (индекс), а не на 404.
- LP-хосты — без изменений (host navigation).

### 3.5 Ссылки

`src/lib/localePath.ts`:

- `SUPPORTED_LOCALES`, `parsePathLocale(pathname)`, `stripLocalePrefix`, `localePath(locale, path)`.
- `localePath('en','/audit')` → `/audit`; `localePath('ru','/audit')` → `/ru/audit`; `localePath('he','/')` → `/he`.
- Обёртка `LocaleLink` (над `next/link`) + `useLocalePath()` для клиентских компонентов.
- Все внутренние `href="/..."`: Navbar, mobile menu, Footer, CTA, карточки портфолио/блога, хлебные крошки, `RelatedLinks`, CMS-ссылки в Lexical (относительные пути) — через helper.

### 3.6 CMS

- На префиксных страницах — `locale: params.locale` вместо `locale: 'all'` + client maps (меньше HTML).
- `getSiteContent` / кэш-ключи — с локалью в ключе (`site-content-…-{locale}`).
- Client LocaleMaps (PIT-007) на маркетинге после URL-switch не нужны — упростить по ходу фаз.

### 3.7 Только существующие переводы (блог, портфолио)

- Страница `/{ru|he}/blog/{slug}` существует, только если у поста есть title + body на этой локали. Иначе `notFound()`, не EN-фолбэк.
- hreflang и sitemap перечисляют только реально существующие языковые версии.
- Тот же принцип для портфолио-кейсов с неполным переводом.
- Причина: EN-текст под `/he/` = дубль / thin content для Google.

### 3.8 Схема аудитов: хаб `/audit` + LP бесплатного аудита ✅ решено 2026-11-29

Решение пользователя:

| Шаг | URL | Роль | Индексация |
|---|---|---|---|
| Выбор аудита | `/audit`, `/ru/audit`, `/he/audit` | **Хаб**: страница запуска аудитов + платные технические аудиты (доработка отменена 2026-12-03 — остаётся как есть) | index, hreflang между тремя языками |
| Бесплатный аудит | `ai-audit-en` / `ai-audit-ru` / `ai-audit-he.erythro.ai` | **LP бесплатного AI-аудита** — сюда ведёт выбор «бесплатный» с хаба | index, hreflang между тремя LP (уже есть) |
| Платные аудиты | с хаба `/{locale}/audit` → `/order/...` | Технические платные (Pro / Diagnostic и т.п.) | хаб — index; checkout — noindex |

Следствия для миграции:

- **Нет каннибализации хаб vs LP:** разный интент. Хаб — «какой аудит выбрать / цены», LP — «бесплатный AI-аудит сайта». Семантика из отчёта Израиля: GEO / AI-visibility / «бесплатная проверка» (`בדיקת אתר ai`, `בדיקת נראות ב-chatgpt`, `ai аудит сайта бесплатно`, `free ai website audit`) → **LP `ai-audit-{locale}`**; «аудит сайта / цена / технический аудит / website audit service israel» → **хаб `/{locale}/audit`**.
- **CTA «бесплатный аудит» на хабе** ведёт на LP той же локали: `/audit` → `ai-audit-en`, `/ru/audit` → `ai-audit-ru`, `/he/audit` → `ai-audit-he` (helper `localizeLeakLpHref` уже маппит локаль).
- **LP → хаб:** ссылка «все аудиты / платные» с `ai-audit-{locale}` → `https://erythro.ai/{locale-prefix}/audit` (сейчас `?lang=` — перевести на префикс в Фазе 6).
- **Ads-редирект** `/audit?utm_campaign=…` → `audit-{locale}` (proxy) — пересмотреть вместе с доработкой хаба: целевой бесплатный LP теперь `ai-audit-{locale}`.

**Старые LP бесплатного аудита — выводятся ✅ решено 2026-11-29:**

- `leak-{en,ru,he}` (калькулятор утечек) — **не нужен**, дублирует новый LP. **301 на проде** (2026-12-03, PR #502): любой путь → `https://ai-audit-{locale}.erythro.ai/` + исходный query, `noindex`; `/api/`, `/_next/` на leak-* оставлены для открытых старых страниц.
- `audit-{en,ru,he}` (прежний бесплатный аудит) — **входит в новый LP** `ai-audit-{locale}`. **301 на проде** (2026-12-03), вместе с алиасом `audit-rus`; поведение как у leak-*.
- Действие: оба хоста → **`301` на `ai-audit-{locale}`** той же локали с сохранением query (`utm_*`, `gclid`), чтобы не потерять Ads-трафик и атрибуцию. Убрать `free` и `calc` из `isIndexableAuditLpProduct`, из `AUDIT_LP_ALL_HOSTS`-логики индексации и из sitemap/`llms.txt`/`auditLpLanguageAlternates`. ✅ 2026-12-03: индексируется только `ai-audit-*`; в sitemap, `llms.txt`, `robots.txt` и на 180 страницах сайта старых хостов нет; `auditLpLanguageAlternates` остался только на страницах старых LP, до которых после 301 не доходят (мёртвый код). ✅ 2026-12-03, ветка `chore/old-lp-cleanup-rss`: страницы и компоненты старых free/calc LP удалены, продукты LP — только `pro`/`diagnostic`, старые хосты — `RETIRED_LP_HOSTS` (301 + `/api`).
- Proxy-редирект `/audit?utm_campaign=…` → вести сразу на `ai-audit-{locale}` (не на `audit-{locale}`).
- Перед 301: проверить в Google Ads, какие Final URL ещё на `audit-*` / `leak-*`, и обновить их на `ai-audit-*` (301 — страховка, не замена правки кампаний). Проверено пользователем 2026-12-03: `audit-*` — в 3 старых Search-кампаниях (+1 удалённая тестовая), все кампании на паузе; Final URL поменять перед включением.
- `audit-pro-*`, `audit-diag-*` — платные технические, остаются `noindex`; их судьба — вместе с доработкой хаба.
- **Можно сделать независимо от миграции локалей** (отдельная небольшая задача в `proxy.ts` + `auditLp.ts`), раньше Фазы 0.

### 3.9 AI-поиск / машиночитаемые форматы

- Markdown negotiation (`/api/markdown-negotiate?path=`) — понимает префикс, отдаёт язык пути.
- `<link rel="alternate" type="text/markdown">` — на языковой URL.
- `llms.txt` — перечислить языковые версии ключевых страниц.
- JSON-LD: `inLanguage`, `url` на языковой URL; FAQ на языке страницы. `og:locale` + `og:locale:alternate`.
- `Link` header (RFC 8288) — на `/`, `/ru`, `/he`.

### 3.10 Аналитика

- GA4: page path уже различается; добавить параметр `page_language` (из пути) для отчётов.
- GSC: отслеживать `/ru/` и `/he/` отдельными фильтрами / property-префиксами.
- Ads-конверсии не затрагиваются (LP-хосты без изменений).

### 3.11 Флаг выката

- `LOCALE_ROUTES` (env, напр. `ru,he` | пусто). Пусто = текущее поведение: `/ru`, `/he` → 404, в sitemap их нет.
- Sitemap/hreflang включают раздел только когда он помечен готовым (`LOCALE_ROUTES_SECTIONS` или константа в коде).
- Откат = выключить флаг; EN-пути от флага не зависят.

### 3.12 Что не ломаем

| Актив | Правило |
|-------|---------|
| Ads Final URL `erythro.ai/audit` и т.п. | Без 301 на `/ru/...`; `/audit?utm_campaign=…` → LP-хост как сейчас |
| LP-хосты | `ai-audit-*` — основной free LP; `audit-*`, `leak-*` → 301 на `ai-audit-*` (§3.8); `audit-pro-*`, `audit-diag-*` — без изменений |
| Письма с `?lang=` | Работают; prefix — опционально в Фазе 7 |
| Старые внешние EN-ссылки | 200 на тех же path |
| `*.vercel.app` → canonical 308 | Сохранить порядок в proxy |

---

## 4. Фазы выполнения

Каждая фаза — отдельный набор коммитов → merge в `main` (за флагом) → smoke → следующая.  
Проверки (tsc / vitest / браузер) — по команде пользователя (AGENTS.md).

### Фаза 0 — Контракт и хелперы (поведение прода не меняется)

- [x] `src/lib/localePath.ts`: `SUPPORTED_LOCALES`, `parsePathLocale`, `pathLocalePrefix`, `stripLocalePrefix`, `isLocalizablePath`, `localePath`, `absoluteLocaleUrl`, `buildLocaleAlternates(path, availableLocales, { currentLocale })`.
- [x] `src/components/LocaleLink.tsx`: `LocaleLink` + `useLocalePath()` + `usePathLocale()` (нигде пока не подключены).
- [x] Флаг: `src/lib/localeRoutes.ts` — `parseLocaleRoutes`, `enabledLocaleRoutes`, `isLocaleRouteEnabled`, `routableLocales`; env `LOCALE_ROUTES` пуст = выключено.
- [x] Spike (локально, в ветку не входит): `[locale]` root layout + proxy rewrite на тестовой `/locale-spike`.
- [x] Unit-тесты: `tests/int/localePath.int.spec.ts`, `localeRoutes.int.spec.ts`, `localeLink.int.spec.ts` (27 тестов).

**Готово когда:** хелперы с тестами; spike подтвердил static + SSR `lang`/`dir`.  
**Риск:** низкий.

#### Фаза 0 — результат spike (2026-11-29, `next build` + `next start`, отдельный worktree)

Схема: `src/app/(locale-spike)/[locale]/layout.tsx` (свой `<html lang dir>` из `params`, шрифты по локали, `generateStaticParams` en/ru/he, `revalidate=3600`) + `[locale]/locale-spike/page.tsx`; в proxy только для этого пути: без префикса → `rewrite` `/en/…`, `/en/…` → `308`, `/ru|he/…` при выключенном флаге → `rewrite` на несуществующий `/en/__locale-route-disabled` (404).

| Проверка | Результат |
|---|---|
| Build output | `● /en/locale-spike`, `/ru/…`, `/he/…` — SSG, revalidate 1h; `/`, `/audit` и остальные — без изменений; `/admin` — ƒ как раньше |
| EN через rewrite | `/locale-spike` 200, `x-nextjs-cache: HIT`, `s-maxage=3600`, `lang="en" dir="ltr"`; URL в адресной строке прежний |
| RU/HE (флаг `ru,he`) | `/ru/…` → `lang="ru"`, `/he/…` → `lang="he" dir="rtl"`, оба HIT, текст на языке пути, без cookie |
| Флаг выключен | `/ru/…`, `/he/…`, `/ru`, `/he` → 404 (как сейчас на проде) |
| `/en/…` | `308` на путь без префикса, query сохраняется |
| Trailing slash | `/locale-spike/` → 308 `/locale-spike`; `/ru/locale-spike/` → 308 `/ru/locale-spike` (делает Next, `trailingSlash:false`) |
| `next/root-params` | `import { locale } from 'next/root-params'` во вложенном серверном компоненте → `ru`/`he`/`en` без проброса props |
| `LocaleLink` | на `/he/…` `href="/contacts"` → `/he/contacts`; на EN — `/contacts`; гидратация без ошибок (в т.ч. на rewrite-странице) |
| Переключение HE → RU → EN по ссылкам | работает (смена root-param = полная навигация), `lang`/`dir` корректны |
| `/admin`, `/audit`, `/` | 200, без регрессий |

**Выводы для Фазы 1 (обязательно учесть):**

1. **Не ставить `dynamicParams = false` и не вызывать `notFound()` в `[locale]/layout.tsx`.** Над root layout нет 404-границы → `/xx/…` давал **500** (`Internal: NoFallbackError`). Рабочий вариант: layout для неизвестного значения рендерит `en`, страницы проверяют `isSiteLocale` и зовут `notFound()`, ловит `[locale]/not-found.tsx` → 404. Альтернатива — experimental `global-not-found.js`, не нужна.
2. **Proxy должен пропускать в `[locale]` только `en|ru|he`.** Всё без префикса — rewrite в `/en/…`. Пути с точкой (`/foo.bar/x`) proxy не видит (matcher) — они попадают в `[locale]=foo.bar` и дают 404 по п.1. Такие 404 кэшируются ISR (`HIT`) — следить, что это не плодит мусор в кэше; при необходимости сузить matcher-исключение до известных расширений.
3. **`LOCALE_ROUTES` читается в двух местах в разное время:** proxy — в рантайме, metadata/sitemap SSG — **при сборке**. Spike: build без флага + start с флагом → `/he/…` открылся, но hreflang только `en`/`x-default`. Значит флаг меняется **только вместе с редеплоем** (на Vercel смена env и так требует redeploy) — не переключать «на лету».
4. RU/HE-страницы пререндерятся при любом флаге — это нормально, закрывает их proxy.
5. `next build` в конце иногда падал с `SecurityFatalError` (уведомление Next CLI об уязвимости версии 16.4.3); повторный запуск проходил. К локалям не относится.

### Фаза 1 — Перенос под `[locale]` + home + навигация

- [x] Перенести `(frontend)` под `(frontend)/[locale]` (`git mv`; EN через rewrite; URL не меняются). Снаружи остался только `(frontend)/blog/rss.xml` (путь с точкой proxy не видит).
- [x] Root layout: SSR `lang`, `dir` по `params.locale` (font vars — все, как раньше: useSitePrefs переключает их сам); bootstrap-скрипт на `/ru|he` берёт язык из пути и сохраняет в cookie.
- [x] Home `/ru`, `/he`: SSR на языке URL (`HomeClient pathLocale`), title/description/OG из layout по локали, canonical на себя + hreflang (только когда флаг включён).
- [x] Navbar (меню + логотип + якоря) / Footer / CTA (`ctaNav`, SolutionSection) / скролл к секциям / логотип-заставка → `routeHref*` / `useLocalePath`. ScrollSideButton не трогали — он только скроллит, ссылок нет.
- [x] Переключатель языка → навигация по URL (`localeSwitchTarget` в `useSitePrefs.setLocale`); без живого URL — переключение на месте, как раньше.
- [x] `/en/*` → 308; `/ru/` → 308 `/ru` (делает Next, `trailingSlash:false`).

**Smoke:** `/` EN HTML без cookie; `/ru` RU; `/he` HE + `dir=rtl`; переключатель меняет path; клики из меню на `/he` остаются в `/he`; `/audit?utm_campaign=…` → LP как раньше; Payload `/admin` работает.  
**Риск:** средний–высокий (перенос всего дерева, layout fonts, hero CLS — PIT-057).

#### Фаза 1 — результат (2026-11-30)

**Как устроено (код):**

- `src/lib/localeRoutes.ts` — флаг `LOCALE_ROUTES` **вшивается при сборке** (`next.config.ts` → `NEXT_PUBLIC_LOCALE_ROUTES`, проверено: в бандле proxy стоит литерал); `LOCALIZED_SECTIONS = ['/']` — готовые разделы; `routeHref` (ссылка: префикс только если URL живой, иначе EN), `localeSwitchTarget` (переключатель), `localeProxyDecision` (proxy), `NON_LOCALE_ROOT_SEGMENTS` (что не переписывать), `localeRevalidationPaths`.
- `src/lib/routeLocale.ts` — `requireRouteLocale(params, section)` в **каждой** странице под `[locale]` (404 для мусорных значений и неготовых разделов); `localeStaticParams()` в layout (EN + включённые локали).
- Proxy: EN → `rewrite /en/…`; `/en/…` → 308; `/ru|he/…` — `pass`, если флаг + раздел готов, иначе rewrite на `/en/__locale-route-unavailable` (404 как раньше).
- Язык ссылок = язык **URL**, не UI. На EN-адресах всё как прежде (UI-язык из cookie/браузера). На `/ru`, `/he` ссылки на главную остаются в префиксе, на остальные разделы — EN-URL, язык подхватывает cookie.
- Ревалидация: `revalidatePath('/[locale]/blog', 'layout')` (старый `/blog` не совпадает с маршрутом), `/api/revalidate?path=` бьёт все варианты `/en|ru|he`.

**Проверено:**

| Проверка | Результат |
|---|---|
| unit (как CI, без БД) | 40 файлов / 349 тестов ✓ (новые: `localeRoutes`, `localeProxy`, `localeLink`, `localeClientPaths`, `cssImports`) |
| API (read-only прод-БД, как CI) | 3/3 ✓ |
| `tsc` | 0 новых ошибок (88 = 88, сверка с чистым `main`) |
| ESLint изменённых файлов | новых ошибок нет (3 ошибки — старые, те же строки в `main`) |
| `next build`, флаг off | ✓; тот же набор страниц (22 ○ → 22 ● `/en/…`, revalidate 1h), ƒ-маршруты те же |
| флаг off vs **прод** (22 URL, без cookie) | идентично: статус, `<html lang dir>`, title, canonical, hreflang, robots, og, JSON-LD, H1, splash-плашка; sitemap/robots/rss совпадают. Единственное отличие — `/en/audit` 404 → 308 `/audit` |
| кэш | `/`, `/audit`, `/portfolio/ember`, `/services/development` — `HIT`, `s-maxage=3600` |
| LP-хосты (`ai-audit-*`, `leak-*`) | 200, `lang`/`dir`/lock как раньше, стили на месте |
| флаг off: переключатель на `/` | на месте: URL `/`, `lang=ru`, cookie `ru` (как сейчас на проде) |
| `next build`, флаг `ru,he` | ✓; `● /ru`, `● /he` (+ пререндеры 404 для неготовых разделов) |
| флаг on: `/ru`, `/he` | 200 HIT; `lang="ru"` / `lang="he" dir="rtl"`; текст на языке URL; canonical на себя; hreflang en/ru/he/x-default; `og:locale he_IL` |
| флаг on: `/ru/audit`, `/he/blog`, `/ru/api/x` | 404 |
| мусор с точкой (`/wp-login.php`, `/x.y/audit`) | 404 (без guard было бы 200) |
| `/he` при cookie `ru` | язык из пути (he/rtl), cookie → `he`; ошибок гидратации нет |
| переключатель `/he`→RU→EN, `/`→HE | `/ru` → `/` → `/he`; cookie и `lang` следуют |
| `/ru` → меню «Аудит» | `/audit` (EN-URL) по-русски |

**Не проверено:** анимации заставки и переходов глазами (панель браузера была скрыта — `requestAnimationFrame` стоит; на проде в том же окне то же самое), мобильные ширины визуально, реальные устройства, Vercel-сборка (`build` там ещё делает `payload migrate`).

**Наблюдения сборки:** `next build` иногда завершается `SecurityFatalError` (уведомление CLI о версии Next) — повтор проходит. В одной локальной сборке пререндер `/accessibility` взял статический фолбэк: Supabase `remaining connection slots` (15 воркеров + параллельно работающий dev-сервер); в повторных сборках не повторилось, ISR обновит за час.

**Правила для следующих фаз (обязательно):**

1. Раздел становится RU/HE так: страница SSR'ит язык из `params` (без cookie) → metadata/hreflang → добавить путь в `LOCALIZED_SECTIONS` → тесты. Пока раздел не в списке, `/ru/{раздел}` — 404, ссылки ведут на EN.
2. Любая проверка `pathname` — только через `stripLocalePrefix` (SSR видит `/en/…`).
3. Новый маршрут вне `[locale]` → в `NON_LOCALE_ROOT_SEGMENTS` (тест-инвентаризация `localeProxy.int.spec.ts` упадёт, если забыть).
4. Флаг меняется только вместе с редеплоем.

### Фаза 2 — SEO-сигналы (home)

- [x] Sitemap: home EN + `/ru` + `/he` с `alternates`.
- [x] `robots.txt` — без блокировки `/ru`, `/he` (уже так; закреплено тестом).
- [x] JSON-LD `WebPage` home с `inLanguage` (Organization/WebSite уже `['en','ru','he']`); `og:locale` + `og:locale:alternate`.
- [x] Markdown negotiation + `Link` header для `/ru`, `/he`; `llms.txt`.
- [x] GA4 `page_language`.
- [x] **Включить флаг на проде для home** (2026-11-30: Vercel Production env `LOCALE_ROUTES=ru,he`, тип Config, + Vercel site deploy без build cache; smoke ✓).
- [x] GSC: sitemap переотправлен (58 страниц), URL Inspection `/ru`, `/he` + запрос индексирования; GA4 Admin — custom dimension `page_language` (event) — 2026-11-30.

**Риск:** низкий.

#### Фаза 2 — как устроено (2026-11-30, ветка `feat/locale-routes-phase-2`)

Всё ниже зависит от одного источника — `liveLocalesForPath(path)` / `liveUrlLocale(pathname)` / `isLiveHomePath(pathname)` в `src/lib/localeRoutes.ts` (флаг `LOCALE_ROUTES` × `LOCALIZED_SECTIONS`). **Флаг выключен → вывод как до фазы**, кроме нового `WebPage`-узла JSON-LD на EN-главной.

| Сигнал | Где | Флаг off | Флаг `ru,he` |
|---|---|---|---|
| Sitemap | `src/app/sitemap.ts` → `withLocaleVersions()` | EN URL, без `alternates` | `/`, `/ru`, `/he` — отдельные `<url>`, у каждого `xhtml:link` en/ru/he/x-default; остальные разделы EN-only, пока не в `LOCALIZED_SECTIONS` |
| `og:locale:alternate` | home `generateMetadata` (`src/lib/siteMetadata.ts` — общие title/description/OG с layout) | нет | другие живые локали (`en_US`, `ru_RU`, `he_IL`) |
| JSON-LD `WebPage` | home page (`buildWebPageSchema` в `brandSchema.ts`) | `inLanguage: en`, `url` = `/` | `inLanguage` = язык URL; EN → `workTranslation`, RU/HE → `translationOfWork` |
| `<link rel=alternate type=text/markdown>` | root layout | `/` | `/ru`, `/he` на своих версиях |
| Markdown negotiation | `generateMarkdownForRoute` | `/ru` → 404 (как HTML) | язык из префикса (сильнее cookie/`Accept-Language`), canonical на себя, строка «Language versions»; `/ru/audit` → 404 |
| `Link` header (RFC 8288) | `src/proxy.ts` | только `/` | `/`, `/ru`, `/he` |
| `llms.txt` | `src/lib/llmsTxt.ts` + route `src/app/llms.txt/route.ts` (был `public/llms.txt`) | тот же текст байт-в-байт | + раздел «Language versions» |
| GA4 `page_language` | `src/lib/analyticsPageLanguage.ts` → все `gtag('config')` | `en` / язык LP-хоста (`data-locale-lock`) | язык префикса URL |

**Решения:**

- `llms.txt` перенесён в код: статический файл не может зависеть от флага, а флаг вшивается при сборке — route `force-static` собирается вместе с ним.
- `page_language` = язык **версии страницы** (префикс URL; на LP — `data-locale-lock` хоста), а не UI-язык: на EN-URL UI может быть по cookie. Чтобы видеть параметр в отчётах, в GA4 Admin нужно создать event-scoped custom dimension `page_language`.
- Organization/WebSite остались общими сущностями (описание EN): язык страницы несёт `WebPage`.
- Тесты: `tests/int/localeSeo.int.spec.ts`.

**Проверено (2026-11-30):** unit 41/367 ✓, API 3/3 ✓, tsc без новых ошибок (идентично `main`), ESLint без новых. Флаг off: `llms.txt`, `sitemap.xml`, `robots.txt` байт-в-байт с продом, HTML `/` отличается только узлом `WebPage`. Флаг `ru,he`: все строки таблицы выше подтверждены curl'ом против `next start`. Markdown через proxy локально проверять нельзя (PIT-184) — вызывать `/api/markdown-negotiate?path=` напрямую. GA4 `page_language` — только после деплоя (DebugView).

**Включение на проде (после merge):** Vercel → Production env `LOCALE_ROUTES=ru,he` → Vercel site deploy (флаг вшивается при сборке — без редеплоя не работает) → smoke: `/ru`, `/he` 200 + `lang`/`dir`, canonical/hreflang, `/sitemap.xml` с `xhtml:link`, `/llms.txt` с «Language versions», `curl -H 'Accept: text/markdown' /ru` → RU, `Link` header на `/ru`; EN без регрессий. Затем GSC: отправить sitemap, URL Inspection `/ru`, `/he`. Откат — убрать env + редеплой.

### Фаза 3 — Статика: about, contacts, legal, accessibility

- [x] Префиксные версии; язык из пути, без cookies (ISR).
- [x] Metadata + hreflang + sitemap.

**Риск:** низкий–средний.

#### Фаза 3 — как устроено (2026-12-01, ветка `feat/locale-routes-phase-3`)

- `LOCALIZED_SECTIONS` += `/about`, `/contacts`, `/privacy`, `/terms`, `/accessibility` → proxy пропускает `/ru|he/…`, sitemap (`withLocaleVersions`), hreflang, переключатель, `routeHref` / `LocaleLink` подхватывают их сами.
- Страницы: EN как раньше (SSR `en` + `clientHydratePrefs`); RU/HE — `pathLocale` в `AboutClient` / `ContactsClient` / `LegalPageClient` → `useSitePrefs({ pathLocale })`, как главная. Юридические три страницы — общий `src/lib/legalPageRoute.tsx`.
- Метаданные — `src/lib/localePageMetadata.ts`: title/description на языке URL, canonical на себя; hreflang и `og:locale`(+alternate) только если версий > 1 (флаг off → вывод как до фазы). `openGraph` всегда с картинками (PIT-079).
- Ссылки на эти разделы внутри компонентов → `LocaleLink` / `useLocalePath`: privacy в cookie-баннере и в согласии форм (`ContactPrivacyConsent`), «Связаться» в `AboutBody` и `AuditBody`, заявление о доступности в `AccessibilityPanel`. Абсолютные ссылки LP (`mainSiteUrl`) не трогали — Фаза 6/7.
- Markdown: `markdownCanonical` / `markdownLanguageVersions` — canonical и «Language versions» для home, about, contacts, legal.
- `llms.txt`: в «Language versions» рядом с главной каждого языка — About и Contacts.
- Переводы: RU/HE есть у всех пяти страниц (about/contacts — `aboutPage.ts` / `contactsPage.ts`, legal — CMS; проверено через markdown прода 2026-12-01).
- Тесты: `tests/int/localeStaticPages.int.spec.ts`; обновлены `localeRoutes`, `localeLink` (`/contacts` больше не «неготовый» раздел).

### Фаза 4 — Services + portfolio

- [x] `/services/[slug]`, `/portfolio`, `/portfolio/[slug]` × локали; `generateStaticParams`.
- [x] CMS по URL-locale; кейсы без перевода — по §3.7.
- [x] Metadata / hreflang / sitemap; карточки и CTA через `localePath`.

**Риск:** средний.

#### Фаза 4 — как устроено (2026-12-01, ветка `feat/locale-routes-phase-4`)

- `LOCALIZED_SECTIONS` += `/services`, `/portfolio` → proxy пропускает `/ru|he/services/{slug}`, `/ru|he/portfolio`, `/ru|he/portfolio/{slug}`; переключатель и `routeHref` подхватывают сами. Индекса `/services` нет и не было — `/ru/services` 404, как `/services`.
- **Переводы по элементам (§3.7)** — `src/lib/localeContent.ts`: `portfolioProjectLocales` (свои title + description карточки; `summary` не годится — маппер CMS подставляет EN в пустые языки), `serviceLocales` (title + summary), `liveItemLocales(path, translated)` = живые URL ∩ переводы, `ownText` (текст языка без EN-фолбэка — для RU/HE SEO-полей), `itemLinkLocale` (ссылка на непереведённый элемент с `/ru/…` ведёт на EN).
- Страницы: EN как раньше (SSR `en` + `clientHydratePrefs`); RU/HE — `pathLocale` в `ServiceClient` / `PortfolioClient` / `ProjectClient`. Кейс/услуга без перевода на языке URL → `notFound()`. Алиас услуги (`management`) → 308 на канонический slug в том же языке.
- Метаданные — `localePageMetadata` (расширен: `liveLocales`, `ogTitle`, `ogDescription`, `ogType`, `ogImage`, `ogImageAlt`): title/description на языке URL (RU/HE — `ownText`, без EN-фолбэка; «Services/Услуги/שירותים», «Portfolio/Портфолио/תיק עבודות»), canonical на себя, hreflang и `og:locale` только по переведённым живым версиям. EN-вывод при выключенном флаге — как до фазы (title, canonical, og, twitter, alt картинки).
- FAQ JSON-LD услуги: `@id` = URL версии страницы (`/ru/services/{slug}#faq`).
- Ссылки → `LocaleLink` / `useLocalePath`: «подробнее» в `ServicesSection` (главная), карточки `PortfolioSection` (с учётом перевода кейса), «все работы» в `CaseStudiesSection`, `ServiceBody` (портфолио + связанные кейсы), `RelatedLinks` (связанные кейсы с учётом перевода, связанная услуга), `ProjectBody` / `ProjectNav` (назад/вперёд с учётом перевода, «все работы»). Ссылки на `/order/…` и `/audit` остаются EN (их фазы впереди).
- Sitemap: `withLocaleVersions` принимает `locales` строки; для услуг и кейсов — переводы из `getCachedServicePages` / `getCachedPortfolioProjectCards` (ленивый импорт `cmsPages`, при выключенном флаге не читаются; сбой CMS → решает готовность раздела).
- Markdown: canonical на себя + «Language versions» для `/portfolio`, кейса, услуги; непереведённый элемент под его языком → 404; ссылки индекса портфолио — на версию языка URL, если она есть. Индекс `/services` есть только в markdown (HTML-страницы нет) — остаётся EN-only, `/ru/services` → 404 как HTML.
- `llms.txt`: Portfolio рядом с About/Contacts в «Language versions».
- Данные на 2026-12-01 (read-only выборка из CMS): все 12 кейсов и 4 услуги заполнены на EN/RU/HE (у `next-project` нет тела ни на одном языке — скрытая заглушка).
- **Известное ограничение:** «подробнее» на главной ведёт на `/ru/services/{slug}` по готовности раздела, без проверки перевода услуги (у карточки главной нет данных страницы услуги). Сейчас все услуги переведены; новая услуга без RU дала бы с `/ru` ссылку на 404.
- Тесты: `tests/int/localeServicesPortfolio.int.spec.ts`; обновлены `localeRoutes`, `localeStaticPages` (`/services` больше не «неготовый» раздел).
- **Не от фазы, найдено при проверке:** H1 `/…/portfolio` зашит как «PORTFOLIO» (`PortfolioSection`), метки шапки кейса `Category / Date / Stack` (`ProjectHero`) — английские на всех языках (так же и на проде на EN-URL с RU/HE UI).

**Проверено (2026-12-01, по команде):**

| Проверка | Результат |
|---|---|
| unit как CI (без БД) | 44 файла / 397 ✓ (новый файл — 15; прогон и после правки markdown) |
| API (read-only прод-БД) | 3/3 ✓ |
| tsc | 128 = 128 (как `main`), в изменённых файлах 0 |
| ESLint изменённых файлов | 8 ошибок = 8 в `main` (те же строки, сдвиг на 1–3), новых нет |
| `next build`, флаг off | ✓ (1-я попытка — `SecurityFatalError` после сборки, повтор ✓) |
| флаг off vs **прод**: `/portfolio`, `/portfolio/{ember,la-scala,ai-audit-agent}`, `/services/{development,ai-automation,design-branding}` | идентично: статус, `lang`/`dir`, title, description, canonical, hreflang, robots, og/twitter, JSON-LD, H1, ссылки; HIT. `/services/management` → 308 на тот же URL |
| флаг off: sitemap / `llms.txt` / markdown | 59 EN-URL без `xhtml:link`, без ru/he; `llms.txt` без языкового раздела; markdown `/portfolio/ember` canonical EN, `/ru/portfolio` 404 |
| `next build`, `ru,he` | ✓; `● /ru|he/portfolio`, 33 пути кейсов (11 × 3), 12 услуг (4 × 3) |
| флаг on: `/ru/portfolio`, `/he/portfolio/ember`, `/ru/services/development`, `/he/services/ai-automation` | 200 HIT; `lang`/`dir`; title/description на языке URL; canonical на себя; hreflang en/ru/he/x-default; `og:locale` + 2 alternate; кейс `og:type article` + своя картинка; FAQ `@id` = `/ru/services/development#faq`; ссылки в `/ru|he/…` |
| флаг on: 404 / 308 | `/ru/portfolio/nope`, `/he/services/nope`, `/ru/services`, `/he/blog` — 404; `/ru/services/management` → 308 `/ru/services/enterprise-engineering`; `/en/portfolio/ember` → 308; `/ru/portfolio/ember/` → 308 |
| флаг on: sitemap / `llms.txt` / markdown | 103 URL (71 + 32), 264 `xhtml:link`, алиаса нет; Portfolio по языкам; markdown кейса/услуги/индекса — язык URL, canonical на себя, «Language versions»; через proxy `Accept: text/markdown` `/ru/portfolio` → 200 |
| браузер | `/ru/portfolio`: карточки/меню/футер → `/ru/…`, `/audit`/`/blog`/`/order` — EN; клик по карточке → `/ru/portfolio/ember` (назад/вперёд/«все работы»/связанная услуга в `/ru`, аудит → `ai-audit-ru`); переключатель → `/he/portfolio/ember` (rtl, cookie `he`); главная `/ru`: «подробнее» и «все проекты» → `/ru/…`, EN-утечек нет; 375 px `/he/services/development` — rtl, без гориз. скролла. Консоль везде пустая |

Разница 404-страниц `next start` и Vercel (meta по умолчанию) — та же на нетронутых адресах (`/no-such-page-xyz`), не от фазы. Правка markdown `/ru/services` → 404 сделана после сборки, проверена unit-тестом.

**Не проверено:** реальные устройства, анимации глазами (панель браузера скрыта).

**Прод (2026-12-01):** PR #485 → `main` `0652b1a`; Vercel site deploy. Smoke: sitemap 103 URL / 264 `xhtml:link`; все 48 URL (индекс портфолио + 11 кейсов + 4 услуги × en/ru/he) — 200, `lang` и canonical на себя; hreflang ×4, `og:locale`, FAQ `@id`, ссылки в префиксе; 404/308 как в таблице выше; `/`, `/ru`, `/about`, `/audit`, `/blog` 200, рекламный `/audit?utm_campaign=…` → `ai-audit-ru`; `llms.txt` и markdown через proxy ✓; браузер (карточка → кейс, переключатель RU → HE, 375 px HE, главная `/ru`) — консоль пустая. GSC (ресурс `https://erythro.ai/`): `/sitemap.xml` переотправлен → «Успешно», 103 страницы (было 71).

### Фаза 5 — Блог

- [x] `/blog`, `/blog/page/[page]`, `/blog/[slug]` × локали; пагинация по локали.
- [x] Пост существует в локали только при наличии перевода (§3.7); `BlogIndexJsonLd`/`BlogPosting` с языком страницы.
- [x] `relatedLinks` / Lexical-ссылки в теле → префикс по локали читателя (сейчас `localizeLeakLpHref` уже делает это для LP).
- [x] RSS по локалям (опционально) — 2026-12-03, ветка `chore/old-lp-cleanup-rss`: `/ru|he/blog/rss.xml` (`[locale]/blog/rss.xml`, только переведённые посты, сам проверяет флаг — пути с точкой минуют proxy); EN `/blog/rss.xml` без изменений; `alternate` RSS на индексе каждого языка.
- [x] Hreflang + sitemap только для существующих переводов.

**Риск:** средний.

#### Фаза 5 — как устроено (2026-12-01, ветка `feat/locale-routes-phase-5`)

- `LOCALIZED_SECTIONS` += `/blog` → proxy пропускает `/ru|he/blog`, `/ru|he/blog/page/{n}`, `/ru|he/blog/{slug}`. `/blog/rss.xml` вне `[locale]` (`NON_LOCALE_PATHS`): `/ru/blog/rss.xml` → 404.
- **Переводы и пагинация по языку** — `src/lib/blogLocale.ts`: `blogPostLocales` (свой title + своё тело; тело, совпадающее с EN, — не перевод: старый нелокализованный пост маппер копирует во все языки), `blogPostsForLocale`, `blogPageCountForLocale`, `blogIndexLiveLocales(posts, page)` (у RU может быть меньше страниц → нет hreflang `ru` на `/blog/page/N`), `blogPostLiveLocales`.
- Страницы: индекс и пагинация — общий `src/lib/blogIndexRoute.tsx` (`BlogIndexView`) + `src/lib/blogMetadata.ts` (`blogIndexMetadata`: title/description из `blogUi` на языке URL, canonical на себя, hreflang по живым версиям страницы, RSS-ссылка только на EN `/blog`). `page/[page]` — `generateStaticParams` получает `params.locale` от `[locale]`-layout и строит страницы из постов этого языка; `/ru/blog/page/1` → 308 `/ru/blog`. Пост — 404 без перевода; метаданные на языке URL (RU/HE — `ownText`, без EN-фолбэка), Twitter-title как раньше = `<title>`; FAQ JSON-LD `@id` = URL версии.
- RU/HE — `pathLocale` в `BlogClient` / `BlogPostClient`; EN — как раньше (SSR `en` + `clientHydratePrefs`).
- JSON-LD (`blogSchema.ts`): `BlogPosting` / `BreadcrumbList` / `Blog` — URL версии (`/ru/blog/…`), `inLanguage` языка URL (EN-индекс как раньше `['en','ru','he']`), крошки «Главная / Блог» на RU/HE; при > 1 живой версии — `workTranslation` (EN) / `translationOfWork` (RU/HE). Флаг off → вывод как до фазы.
- **Ссылки:** карточки индекса и пагинация → `LocaleLink`; в посте «Блог» / «← назад» / связанные ссылки / **ссылки внутри текста (Lexical)** → `localizeBlogHref`: пути сайта и абсолютные `https://erythro.ai/…` → версия языка URL, если она живая (`routeHref`, абсолютные остаются абсолютными); LP `ai-audit-*` → язык UI (как раньше у связанных ссылок; в тексте статей LP раньше не локализовался вовсе). Тексты статей ссылаются на `erythro.ai/audit`, `/portfolio`, `/contacts`, `ai-audit-en` (read-only выборка 2026-12-01).
- Sitemap: посты — `locales` по переводам; страницы пагинации — языки, где страница N существует (`getCachedPublishedBlogPosts`, ленивый импорт; пустой список = ошибка БД → решает готовность раздела).
- Markdown: индекс/страницы — посты и число страниц языка URL, canonical + «Language versions»; пост — 404 без перевода, canonical + версии, связанные ссылки через `localizeBlogHref`, ссылки «Blog index» / «About» / «Portfolio» — на версию языка URL.
- `llms.txt`: Blog рядом с About/Contacts/Portfolio.
- Данные на 2026-12-01 (read-only выборка из CMS): все 25 опубликованных постов переведены на EN/RU/HE (свои title/excerpt/body) → при включённом флаге живы все `/ru|he/blog/*`, 5 страниц индекса на каждом языке.
- Ревалидация не менялась: `revalidatePath('/[locale]/blog', 'layout')` уже покрывает все языки.
- **Известное ограничение (как в Фазе 4):** ссылка из текста поста на другой пост (`/blog/{slug}`) локализуется по готовности раздела, без проверки перевода целевого поста; сейчас переведены все.
- Тесты: `tests/int/localeBlog.int.spec.ts`; обновлены `localeRoutes`, `localeStaticPages`, `localeServicesPortfolio`, `localeProxy`, `localeLink` (`/blog` больше не «неготовый» раздел).

**Проверено (2026-12-01, по команде):**

| Проверка | Результат |
|---|---|
| unit как CI (без БД) | 45 файлов / 413 ✓ (новый `localeBlog` — 16). Первый прогон: 2 старых теста (`localeProxy`, `localeLink`) держали `/blog` за «неготовый» раздел — обновлены |
| API (read-only прод-БД) | 3/3 ✓ |
| tsc | 128 = 128 (как `main`); в файлах блога только старые `CookieConsent` без `theme` (те же строки в `main`) |
| ESLint изменённых файлов | 0 ошибок (в `main` тоже 0) |
| `next build`, флаг off | ✓ (`SecurityFatalError` с 1-й попытки, повтор ✓); 25 постов, страницы 2–5 |
| флаг off vs **прод** | `/blog`, `/blog/page/2`, `/blog/page/5`, 4 поста — идентично (title, description, canonical, og/twitter, JSON-LD, H1, ссылки, HIT); `/blog/page/6`, выдуманный пост — 404 на обоих; `/blog/page/1` → 308 `/blog`; markdown поста и `/blog/page/2` — байт-в-байт; RSS 25 записей; в sitemap 30 EN-адресов блога, как на проде |
| `next build`, `ru,he` | ✓; 231 страница: `/ru|he/blog`, посты 75 (25 × 3), пагинация 12 (4 × 3) |
| флаг on: `/ru/blog`, `/he/blog/page/3`, RU/HE-посты | 200 HIT, `lang`/`dir`, title/description на языке URL, canonical на себя, hreflang ×4, `og:locale` + 2 alternate, посты `og:type article` |
| JSON-LD | RU-пост: `@id`/`isPartOf` в `/ru`, `inLanguage: ru`, `translationOfWork` → EN; EN-пост: `workTranslation` RU/HE; крошки «Главная → Блог» в `/ru`; `/he/blog`: `Blog` `@id` `/he/blog#blog`, `inLanguage: he` |
| Ссылки в тексте статей (SSR) | RU: `erythro.ai/portfolio` → `erythro.ai/ru/portfolio`, `ai-audit-en` → `ai-audit-ru`, внешние не тронуты, `/audit` — EN |
| 404 / 308 | `/ru/blog/page/6`, `/ru/blog/nope`, `/ru/blog/rss.xml`, `/he/blog/page/x` — 404; `/ru/blog/page/1` → 308 `/ru/blog`; `/en/blog` → 308; `/ru/blog/` → 308; `/blog/rss.xml` 200 |
| sitemap / `llms.txt` / markdown | 163 URL (103 + 60: по 30 адресов блога RU и HE), 624 `xhtml:link`; Blog по языкам; markdown индекса/страниц/поста — язык URL, canonical на себя, «Language versions»; `/ru/blog/page/6` 404 |
| браузер | `/ru/blog`: карточки и пагинация в `/ru` (EN — только `/audit`, `/order/*`); клик «Вперёд» → `/ru/blog/page/2`; клик по посту → ссылки статьи `/ru`, `/ru/blog`, `/ru/portfolio`; переключатель → `/he/blog/…` (rtl, cookie `he`, ссылки статьи в `/he`); EN-пост с cookie `he` — UI на иврите, ссылки сайта EN, LP → `ai-audit-he`, без ошибок гидратации; 375 px `/he/blog` — rtl, без гориз. скролла. Консоль везде пустая |

**Ловушка проверки:** локальный `.next/cache/fetch-cache` переживает пересборки (`unstable_cache` с `revalidate: false`) — первая сборка взяла старый список блога (23 поста вместо 25). Перед сверкой с продом — `rm -rf .next/cache/fetch-cache`.

**Не проверено:** реальные устройства, анимации глазами (панель браузера скрыта).

**Прод (2026-12-01):** PR #487 → `main` `97f01be`; Vercel site deploy (Production `success`). Smoke: sitemap 163 URL / 624 `xhtml:link` (блог 30/30/30 en/ru/he); все 90 адресов блога (индекс, 4 страницы, 25 постов × 3 языка) — 200 PRERENDER, свой `lang`, canonical на себя, hreflang ×4; JSON-LD с переводами и крошками языка URL; ссылки в тексте статей → `/ru|he/portfolio`, `ai-audit-ru|he`; `/ru/blog/page/1` → 308, `/ru/blog/page/6`, `/ru/blog/rss.xml` — 404; `/blog/rss.xml` 25 записей; markdown через proxy и `llms.txt` ✓; регрессий в других разделах нет. Браузер: `/ru/blog` (ссылки в `/ru`, EN — только `/audit`, `/order/*`), пост, переключатель → `/he/blog/…` (rtl, cookie `he`).

**Найдено на проде (старое, не от фазы) — PIT-188:** React #418 на первой странице списка (EN/RU/HE) и двух самых свежих постах: `formatBlogDate` форматирует дату без `timeZone`, сервер Vercel — UTC, браузер в Израиле — `Asia/Jerusalem`; посты от 30.11 23:38 UTC → «30 ноября» на сервере, «1 декабря» в браузере. Так же на EN `/blog`. Не исправлено. На постах с другими датами консоль пустая.

### Фаза 6 — Audit + order (воронка)

- [ ] **Предусловие:** доработанный хаб `/audit` (выбор аудита); `audit-*` / `leak-*` уже 301 на `ai-audit-*` (§3.8). — **Решение пользователя 2026-12-02: Фаза 6 на текущем хабе**, доработка хаба и 301 старых LP — отдельными задачами.
- [x] `/audit`, `/ru/audit`, `/he/audit` — хаб выбора: SSR copy/plans по URL-locale; CTA «бесплатный» → `ai-audit-{locale}`; платные → `/{locale}/order/...`.
- [x] `/order/[slug]`, success/cancel по URL-locale.
- [x] Формы: `locale` в payload = URL-locale.
- [x] Ссылки на checkout из `/he/...` не сбрасывают язык. Ссылка на статус отчёта (`/audit/report/{id}`) — служебный путь, остаётся EN-URL с `?lang=` (как решено в Фазе 0).
- [x] Ссылки с `ai-audit-{locale}` на хаб → префиксный URL вместо `?lang=`.

**Smoke:** `/ru/audit` → CTA бесплатного ведёт на `ai-audit-ru`; платный → `/ru/order/...` с `locale=ru`; PayPlus checkout/return из `/he/order/...`; с `ai-audit-he` ссылка на хаб → `/he/audit`; Ads Final URL без регрессии.  
**Риск:** высокий (деньги, Turnstile, PayPlus).

#### Фаза 6 — как устроено (2026-12-02, в `main` PR #493)

- `LOCALIZED_SECTIONS` += `/audit`, `/order` → proxy пропускает `/ru|he/audit`, `/ru|he/order/{slug}`, `/ru|he/order/success`, `/ru|he/order/cancel`; sitemap (`withLocaleVersions` — хаб и публичные тарифы, скрытые/manual как раньше вне карты), hreflang, переключатель, `routeHref` / `LocaleLink` подхватывают сами.
- **Служебные пути внутри раздела не локализуются:** `isLocalizedSection` теперь отсекает всё, что `isLocalizablePath` считает служебным (`NON_LOCALIZED_PREFIXES`: `/audit/report`, `/unsubscribe`, …). `/ru/audit/report/1` → 404, как до фазы; ссылки на отчёт остаются EN-URL с `?lang=`.
- Хаб `/audit`: как about — EN SSR `en` + `clientHydratePrefs`, RU/HE — `pathLocale` в `AuditClient`; метаданные через `localePageMetadata` (title/description из `auditPage` на языке URL, картинка `audit-free`); JSON-LD `WebApplication` и FAQ — `@id`/`url` версии (`/ru/audit#app`, `#faq`).
- Checkout `/order/[slug]` (динамика, cookies): RU/HE — язык URL важнее `?lang=` и cookie (`orderCopyLocale`), `OrderClient` получает `pathLocale` → `useSitePrefs` фиксирует язык → `locale` в `/api/payment/create` и `/api/contact` = язык URL. EN-URL — как раньше (`?lang=` от LP, затем cookie). Метаданные публичного тарифа — `localePageMetadata` (canonical на себя, hreflang при > 1 версии; на EN-URL текст title может быть на языке cookie, как раньше). Скрытый промо-тариф — noindex, как раньше. 308 алиаса и редирект manual → хаб остаются в языке URL.
- Возврат с оплаты: `/api/payment/create` строит `successUrl` / `cancelUrl` через `routeHref(locale)` → `/ru/order/success?…`, пока RU живой (иначе EN-URL, как раньше). Это касается и оплат с LP (`AuditLpPaidForm` шлёт язык LP). Страницы success/cancel — язык из URL (`returnPageLocale`), на EN-URL — cookie; кнопки «повторить» / «на главную» в языке URL.
- Ссылки → язык URL: карточки цен на хабе (`AuditBody`, `LocaleLink`), чипы цен и «все пакеты» на главной (`AiAuditHomeSection`), кнопка «AI-аудит» в шапке (`AiAuditHeaderButton`), CTA решений без своей ссылки (`SolutionSection`), переход из AI-консультанта (`ErythroConsultant`), `PaymentReturn`, соседние тарифы и «все аудиты» в `ProjectNav` (уже `LocaleLink`).
- LP → хаб / home / legal: `mainSiteUrlWithLang` — префиксный URL (`https://erythro.ai/ru/audit`, `/ru`, `/ru/privacy`, `/ru/terms`), если версия живая; иначе EN + `?lang=`, как раньше. Используется в `AuditLpForm` / `AuditLpPaidForm` / `AuditLpClient` / `LeakLpClient` (ai-audit-*) / calc.
- **Ранняя аналитика Ads/Meta на страницах конверсии** (`AnalyticsBootstrap` inline + `needsEagerAdAnalytics`) — путь без языкового префикса: `/ru/order/…`, `/he/audit` грузят gtag/Meta сразу, как EN. Без этого на RU/HE checkout конверсии ждали бы согласия cookie.
- Markdown: `/audit` и `/order/{slug}` — canonical на себя + «Language versions»; ссылка Contacts в markdown хаба — версия языка URL. `llms.txt`: «AI-аудит сайта» рядом с About/Contacts/Portfolio/Blog.
- Ревалидация не менялась: `localeRevalidationPaths('/audit')` уже покрывает все языки.
- Не трогали: рекламный редирект `/audit?utm_campaign=…` (только EN-URL, как в Ads Final URL), ссылки в письмах (Фаза 7), `/audit/report`.
- Тесты: `tests/int/localeAuditOrder.int.spec.ts`; обновлены `localeRoutes`, `localeStaticPages`, `localeServicesPortfolio`, `localeProxy`, `localeLink`, `localeSeo`, `localeBlog` (`/audit`, `/order` больше не «неготовые» разделы; пример неготового пути — `/audit/report/1`).
- Тесты: при прогоне упали ещё 3 старых ожидания (`localeLink` ×2, `localeSeo` sitemap — `/audit` как «неготовый» раздел) — переписаны на `/unsubscribe` и `/audit/report/1`.

**Проверено (2026-12-02, по команде):**

| Проверка | Результат |
|---|---|
| unit как CI (без БД) | 49 файлов / 437 ✓ |
| API (read-only прод-БД) | 3/3 ✓ (Payload при этом переписал `payload-types.ts` — только EOL, откачено) |
| tsc | 128 = 128 (как `main`); в изменённых файлах — только старая `order/success/page.tsx` (`doc.source`, в `main` та же строка) |
| ESLint изменённых файлов | новых ошибок нет; 1 старая в `auditLp.ts` (`usePathLpHref`, в `main` та же); warnings не выросли |
| `next build`, флаг off | ✓ (после сборки — `SecurityFatalError` проверки версии Next, артефакт готов, как в прошлых фазах) |
| флаг off vs **прод**: `/audit`, 6 публичных тарифов, `/order/audit-free` (404), алиас `ai-business-card` (308), `audit-manual` (308), промо без токена (404), success, cancel, `/ru/audit`, `/he/order/audit-pro`, `/ru/audit/report/1`, `/audit/report/1` | идентично: статус, `location`, `lang`/`dir`, title, description, robots, canonical, hreflang, og, JSON-LD `@id`, H1, ссылки |
| `next build`, `ru,he` | ✓ (`● /en|ru|he/audit`; при сборке 5 сбоев соединения с прод-БД — фолбэки «not cached», поэтому title хаба локально статический «Free…») |
| флаг on: `/ru/audit`, `/he/audit`, `/ru/order/audit-pro`, `/he/order/ai-smart-card` | 200; `lang`/`dir`; title/description на языке URL; canonical на себя; hreflang ×4; `og:locale`; JSON-LD `/ru/audit#app`, `#faq`; ссылки на тарифы, хаб, privacy/terms — в префиксе |
| флаг on: редиректы / 404 | `/ru/order/ai-business-card` → 308 `/ru/order/ai-smart-card`; `/he/order/audit-manual` → 308 `/he/audit`; `/en/audit` → 308; `/ru/audit/report/1`, `/ru/order/audit-pro-ads` (без токена) — 404 |
| флаг on: success / cancel | `/ru/order/success` — RU, noindex; `/he/order/cancel?slug=audit-pro` — HE, rtl, «повторить» → `/he/order/audit-pro` |
| sitemap / `llms.txt` / markdown | 180 URL (на проде 163; +2 хаба RU/HE, +12 тарифов RU/HE, остальное — новый контент), 720 `xhtml:link`; хаб и 6 тарифов × en/ru/he; «AI-аудит сайта» по языкам; markdown API `/he/audit`, `/ru/order/audit-pro` — canonical на себя, «Language versions», Contacts `/he/contacts`; `/ru/audit/report/1` 404 |
| рекламный редирект | `/audit?utm_campaign=search_ru&gclid=1` → 307 `ai-audit-ru` с query; `/ru/audit?utm_campaign=…` — 200 (не трогаем) |
| LP → хаб | `audit-ru`, `audit-pro-ru` → `https://erythro.ai/ru/audit`; `audit-pro-he`, `audit-diag-he` → `/he/audit`; `audit-pro-en` → `/audit?lang=en` |
| аналитика | отрисованный inline `barePath`: `/he/order/audit-pro` → `/order/audit-pro`, `/he` → `/`, `/russia` без изменений |
| браузер | `/ru/audit` → «Цены»: free → `ai-audit-ru`, Diagnostic/Pro → `/ru/order/…`, Contacts/privacy в `/ru`; клик Pro → `/ru/order/audit-pro` (RU, ссылки в `/ru`); cookie `he` + перезагрузка — страница остаётся RU, cookie → `ru`; переключатель → `/he/order/audit-pro` (rtl, cookie `he`, ссылки в `/he`); `/he/audit` 375 px — rtl, без гориз. скролла. Консоль везде пустая |

**Особенность локальной проверки:** через proxy локальный `next start` на `Accept: text/markdown` отдаёт markdown главной для любого пути (и для `/about`, не от фазы); на проде так не было. Markdown проверен напрямую через `/api/markdown-negotiate?path=…`.

**Добито после Фазы 6 (2026-12-02):** LP logo/privacy/terms → `mainSiteUrlWithLang` (включая `LeakLpClient` / ai-audit-*); success/cancel — self-canonical + `og:url` (больше не наследуют главную из layout). На `ai-audit-*` по-прежнему нет отдельной ссылки на хаб.

**Не проверено:** реальная оплата и возврат с Grow/Make на `/he/order/success`; отправка форм; работа gtag/Meta на проде; реальные устройства. Сайт шлёт `successUrl` / `cancelUrl` в тело запроса Make; берёт ли их модуль Grow в сценарии Make или там вписаны фиксированные `/order/success` — не проверено. Если вписаны, RU/HE покупатель вернётся на EN-URL (текст по cookie): не поломка, но возврат в языке URL не сработает. Проверить на первой реальной оплате.

**Прод (2026-12-02):** PR #493 → `main` `5e4fa2d`; Vercel site deploy. Smoke (без cookie): sitemap 180 URL / 720 `xhtml:link` (хаб и 6 тарифов × en/ru/he); `/audit`, `/ru|he/audit`, `/order/audit-pro`, `/ru/order/audit-pro`, `/he/order/audit-diagnostic` — 200, `lang`/`dir`, title/description на языке URL, canonical на себя, hreflang ×4, `og:locale`, JSON-LD `/ru/audit#app`, `#faq`, ссылки на тарифы в префиксе; `/en/audit` → 308 `/audit`; `/order/audit-manual` → 308 `/audit`, `/ru/order/audit-manual` → 308 `/ru/audit`; `/ru/audit/report/1` — 404; `/ru/order/success`, `/he/order/cancel?slug=audit-pro` — свой язык, noindex, ссылки в префиксе; markdown (`/api/markdown-negotiate` и `Accept: text/markdown` через proxy) — canonical на себя + «Language versions»; `llms.txt` — хаб у каждой языковой главной; `/audit?utm_campaign=search_ru|he` → 307 `ai-audit-ru|he`; LP: `audit-pro-ru` → `/ru/audit`, `audit-diag-he` → `/he/audit`, `audit-pro-en` → `/audit?lang=en`. Браузер: `/he/audit` → «מחירים» → `/he/order/audit-pro` (rtl, форма), переключатель → `/ru/order/audit-pro` (cookie `ru`), консоль пустая. Найдено (не от фазы, исправлено в «Добито после Фазы 6»): двойной пробел в HE title/H1 и пробел перед `:` в description хаба (CMS), EN-ссылки `ai-audit-*` на главную/privacy/terms, canonical главной у success/cancel. Ожидаемо: `/order/audit-pro` с cookie `ru` — RU-текст при `lang="en"` (EN-URL по-прежнему по cookie, боты без cookie получают EN). GSC: `/sitemap.xml` переотправлен → «Успешно», 180 страниц (было 163).

### Фаза 7 — Письма и handoff (опционально)

- [x] Ссылки в письмах сайта (pro offer / nudge / reminder / paid_dev, подтверждение заявки) → `https://erythro.ai/ru/...` с fallback `?lang=`. Отчёт (`/audit/report/{id}`) и отписка (`/unsubscribe`) — служебные пути (Фаза 0), остаются EN-URL с `?lang=`.
- [x] `mainSiteUrlWithLang` — path-aware (Фаза 6) + LP home/privacy/terms (добито после Фазы 6); теперь обёртка над общим `siteUrlInLocale`.
- [ ] **Не** менять Google Ads Final URL без отдельного решения.

#### Фаза 7 — как устроено (2026-12-02, в `main` PR #498)

- Общий хелпер `siteUrlInLocale(siteUrl, path, locale)` в `localeRoutes.ts`: префиксный абсолютный URL, если версия живая (`routeHref`); иначе EN-URL + `?lang=` (и для EN — перебивает старую cookie); служебные пути — всегда `?lang=`; неизвестный язык — EN без параметра. Query пути сохраняется (`/ru/order/audit-pro-ads?t=…`). `mainSiteUrlWithLang` (LP) — та же логика через этот хелпер, поведение не изменилось.
- `auditProOffer.ts`: ссылка оплаты промо `buildProOfferCheckoutUrl` → `/ru|he/order/audit-pro-ads?t=…` (EN — `/order/audit-pro-ads?t=…&lang=en`; гейт по токену тот же); `siteUrlWithLang` (услуги, главная, CTA `paid_dev`) → хелпер; логотип и «erythro.ai» в шапке/подвале письма → главная языка письма (EN — голый домен, как было). Пример отчёта Pro (`/samples/…`), ссылка на отчёт клиента и отписка — без изменений.
- `contactNotification.ts`: строка «URL:» в подписи подтверждения заявки (и после оплаты — то же письмо) → `https://erythro.ai/ru` / `/he`, пока главная живая; EN и флаг off — `https://erythro.ai`, как было. Уведомление команде не трогали.
- Воркер аудита (VPS) не меняли: его письмо ведёт на `/audit/report/{id}` (служебный путь) или шаг LP. В HTML-отчётах воркера CTA тарифов — `https://erythro.ai/order/{slug}?lang=…`, `/audit?lang=…` (`render-v2-reports.mjs`, шаблоны `audit_template_free|diagnostic_*`): работают при любом состоянии флага; перевод на `/ru|he/…` — отдельное решение (нужен VPS worker redeploy, воркер не знает флаг, отчёты noindex — SEO-выгоды нет).
- **Откат флага после Фазы 7:** ссылки `/ru|he/…` в уже отправленных письмах начнут отдавать 404 (промо-ссылка живёт 72 ч, ссылки на услуги/главную — бессрочно). Откатывать флаг только вместе с редиректом `/ru|he/…` → EN + `?lang=`.
- Тесты: `tests/int/localeEmails.int.spec.ts` (хелпер, промо-ссылка + проверка токена, ссылки `paid_dev`, логотип, отписка/отчёт EN, подпись подтверждения; флаг on/off). Старые тесты писем — при выключенном флаге (как unit CI), ожидания не меняли.

**Проверено (2026-12-02, по команде):**

| Проверка | Результат |
|---|---|
| unit как CI (без api) | 50 файлов / 447: 446 ✓, 1 ✗ — `sitemap.int.spec.ts` (портфолио), падает так же на чистом `main`: локально тест ходит в прод-БД, `sitemap()` и `getPortfolioSitemapEntries()` читают CMS по отдельности, без кэша фолбэков (PIT-189) одна из них может взять статический сид. В CI без БД обе берут сид — не от фазы. Письма и locale: `localeEmails`, `auditProOffer`, `contactNotification`, `localeAuditOrder` — 51/51 ✓ |
| tsc | 128 = 128 (`main`), набор ошибок тот же (без учёта номеров строк); 5 в `auditProOffer.ts` — старые типы Payload `select` |
| ESLint изменённых файлов | новых нет; 1 старая в `auditLp.ts` (`usePathLpHref`, в `main` та же) |
| письма с флагом `ru,he` (offer / nudge / reminder / paid_dev × en/ru/he + подтверждение) | RU/HE: логотип → `/ru`, `/he`; промо → `/ru|he/order/audit-pro-ads?t=…`; услуги → `/ru|he/services/…`; отчёт и отписка — EN + `?lang=`; пример отчёта — `/samples/audit/pro-{ru,he}.html`; подпись — `https://erythro.ai/ru|he`. EN — как было (`?lang=en`, логотип и подпись — голый домен) |
| цели ссылок на проде | `/ru`, `/he`, `/ru|he/services/development|ai-automation`, `/samples/audit/pro-*.html`, `/?lang=en`, `/services/development?lang=en` — 200 в своём языке; `/ru/order/audit-pro-ads` без токена или с плохим — 404, как EN. С валидным токеном не проверено (нужен прод-секрет): по коду гейт `verifyProOfferCheckoutAccess` не зависит от языка URL, `pathLocale` даёт RU |

**Не проверено:** сборка (`next build` — правки только в серверных хелперах писем и LP); реальная отправка писем; промо-страница `/ru|he/order/audit-pro-ads` с валидным токеном.

**Прод (2026-12-02):** PR #498 → `main` `4fe53bc`; Vercel site deploy (прод отдаёт сборку с #499 поверх). Smoke: ссылки LP на сайт — `ai-audit-ru|he` → `/ru|he`, `/ru|he/privacy`; `audit-ru|he`, `audit-pro-ru|he`, `audit-diag-ru|he` → `/ru|he`, `/ru|he/audit`, `/ru|he/privacy`, `/ru|he/terms`, `/ru|he/accessibility`; EN-хосты → `?lang=en`; примеры отчётов `/samples/…` без изменений. `/order/success`, `/ru|he/order/success`, `/ru|he/order/cancel` — свой `lang`, canonical и `og:url` на себя, noindex. Регрессии нет: `/`, `/ru`, `/he`, хаб и тарифы, about / contacts / services / portfolio / blog / privacy / terms на RU/HE — 200, canonical на себя, hreflang ×4; `/en/audit`, `audit-manual`, `ai-business-card` — 308 в языке URL; `/ru/audit/report/1` — 404; `/audit?utm_campaign=…_ru|he` → 307 `ai-audit-ru|he`; sitemap 180 / 720 `xhtml:link`; `llms.txt` и markdown через proxy ✓. Письма на проде не отправляли — проверить на первом реальном RU/HE письме.

### Фаза 8 — Зачистка и мониторинг

- [ ] Убрать «SSR всегда en + hydrate» и client LocaleMaps там, где язык задаёт путь.
- [ ] GSC: Coverage / hreflang-ошибки через 1–2 недели; URL Inspection выборочно.
- [ ] Обновить `AI_VISIBILITY.md`, `audit-ads-landing.md`, `PITFALLS.md` по факапам.
- [ ] Удалить флаг `LOCALE_ROUTES`, когда всё стабильно.

---

## 5. Вне скоупа / non-goals

- Префикс `/en/...` и редирект EN → `/en`.
- Поддомены `ru.erythro.ai` / `he.erythro.ai` для всего сайта.
- Локализованные slug'и.
- Автоматический geo/browser-redirect корневых URL.
- Изменение Ads Final URL.

---

## 6. Тест-матрица (на релиз каждой фазы, для её страниц)

| Проверка | EN | RU | HE |
|----------|----|----|-----|
| curl HTML (без cookie): `lang` + текст | en | ru | he |
| `dir` | ltr | ltr | rtl |
| canonical | self | self | self |
| hreflang | полный (только существующие) | полный | полный |
| sitemap | да | да | да |
| static / ISR (не dynamic) | да | да | да |
| переключатель языка | path | path | path |
| внутренние ссылки | без префикса | `/ru/…` | `/he/…` |
| markdown negotiation | en | ru | he |
| Ads `/audit` + `utm_campaign` | → LP-хост | — | — |
| LP-хосты (`audit-*`, `leak-*`, `ai-audit-*`) | без регрессии | без регрессии | без регрессии |

---

## 7. Откат

- Выключить `LOCALE_ROUTES` → `/ru`, `/he` 404, sitemap без них. EN-пути не зависят от флага.
- Перенос под `[locale]` (Фаза 1) откатывается revert'ом коммитов фазы.
- Никаких деструктивных 301 с EN на RU/HE.

---

## 8. Порядок старта

1. **Фаза 0** — хелперы + тесты + spike `[locale]` (static/ISR подтвердить до переноса).
2. Фаза 1 → ручной OK → Фаза 2 (включить home на проде).
3. Фазы 3 → 4 → 5, каждая включается на проде после smoke.
4. Доработка хаба `/audit` → Фаза 6. (301 `audit-*`/`leak-*` → `ai-audit-*` — отдельно, можно раньше.)
5. Фазы 7–8 после стабилизации воронки.

**Работать в `c:\dev\erythro-ai`** (новая короткая ветка от `main` на каждую фазу, напр. `feat/locale-routes-phase-0`). Старую `feat/locale-url-routing` (только docs v1, −176 коммитов) не продолжать.
