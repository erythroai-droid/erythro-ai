# Playbook: Многоязычный сайт на Next.js + Payload CMS

Документ-сценарий для базы знаний. Описывает, **что было сделано** в проекте Erythro.ai и
**как повторить** тот же путь в новых проектах. Подходит для маркетинговых сайтов / лендингов,
где весь контент редактируется из админки и есть несколько языков, а деплой идёт на Vercel.

**Статус (2026-08-18):** v1 сайта **готов и задеплоен** (`https://erythro.ai`). Закрыты вёрстка,
CMS, внутренние страницы, почта форм, CI/деплой-гейт. Следующий трек — **масштабируемость**
(не описан здесь как закрытый этап). План повторения: **§3**. Каталог ошибок: **`PITFALLS.md`**.

**Связанные документы (RAG):**

| Документ | Зачем |
|---|---|
| [`RAG_INDEX.md`](./RAG_INDEX.md) | Карта корпуса: что индексировать и как роутить вопросы |
| [`PITFALLS.md`](./PITFALLS.md) | Каталог граблей (симптом → причина → фикс → профилактика) |
| [`PORTFOLIO_CMS.md`](./PORTFOLIO_CMS.md) | Контракт CMS/UI для `/portfolio` |
| [`DEPLOYMENT.md`](./DEPLOYMENT.md) | Инфра, Blob, CI, миграции |
| [`architecture/google-ads-conversions.md`](./architecture/google-ads-conversions.md) | Порядок Google Ads: тег, конверсии, CSP, проверка |
| [`HERO_MOTION.md`](./HERO_MOTION.md) | Кинематографический Hero |
| [`IMPORT_PROJECT.md`](./IMPORT_PROJECT.md) | Указатель на `scripts/import-project/` |
| [`scripts/import-project/README.md`](../scripts/import-project/README.md) | Импорт кейса в Portfolio CMS |

---

## 1. Стек

| Слой | Технология |
|---|---|
| Фреймворк | Next.js 15 (App Router) |
| CMS | Payload CMS 3.x (встроена в Next, общая кодовая база) |
| БД | PostgreSQL (`@payloadcms/db-postgres`) |
| Стили | Tailwind CSS 4 + точечный кастомный CSS |
| Анимации | GSAP + ScrollTrigger |
| i18n | Локализация Payload (`en`/`ru`/`he`, RTL) + cookie `NEXT_LOCALE` |
| Тесты | Vitest (integration), Playwright (e2e) |
| Линт | ESLint 9 (flat config) + `eslint-config-next` |
| Деплой | Vercel |
| Локальная инфра | Docker Compose (Postgres) |

Структура маршрутов: группы `src/app/(frontend)` и `src/app/(payload)` — публичный сайт и админка
в одном проекте.

---

## 2. Что было сделано (хронология этапов)

### Этап 1. UI и адаптив
- Сверстаны секции: Hero, Case Studies, Services, Solutions (тарифы), Footer, Let's Talk.
- Редизайн мобильной шапки под макет Figma (подложка, центрированное лого, бургер-иконка).
- Десктоп: плавающий виджет (контакты, соцсети, тема, язык, наверх).
- Светлая/тёмная тема (класс `dark` на `<html>`, состояние в React).

### Этап 2. Интернационализация (i18n)
- `src/middleware.ts` — markdown Accept rewrite + homepage Link discovery. Locale is **not** set here (CDN cache; PIT-056).
- Все строки вынесены в `src/translations/index.ts` (объекты `{ en, ru, he }`).
- Переключение языка на клиенте мгновенное (без перезагрузки), выбор пишется в cookie.
- Синхронизация `<html lang>` и `dir` (RTL для `he`).

### Этап 3. Cookie consent
- Баннер согласия в стиле navbar (тема-зависимый), cookie `cookie_consent`.

### Этап 4. Переиспользуемый модуль доступности (a11y)
- `src/components/accessibility/` — самодостаточный модуль (крупный текст, контраст,
  дислексия-режим, пауза анимаций и т.д.).
- Развязан с проектом: темизация через CSS-переменные `--a11y-*`, тексты и цели через props.

### Этап 5. SEO-ассеты
- Скрипты генерации из SVG: `scripts/generate-favicons.mjs` (полный набор favicon + `.ico` без
  внешних зависимостей, через `sharp`) и `scripts/generate-og.mjs` (OG-баннер 1200×630).
- `generateMetadata` в `layout.tsx`: title, локализованный description, OG, Twitter Card, robots,
  иконки, manifest.

### Этап 6. Контент из админки (ядро) — Payload CMS
- **Аудит**: коллекции существовали, но фронтенд их не использовал (всё было захардкожено).
- Спроектирована схема (Globals для секций-одиночек + Collections для списков), все текстовые поля
  локализованы.
- Серверный загрузчик контента + React-контекст с фолбэком на статические переводы.
- Все компоненты переведены на чтение из контекста (без изменения рендера).
- Сид начального контента из переводов на 3 языках.
- SEO подключён к глобалу Site Settings.

### Этап 7. Качество и деплой
- Полный прогон: lint / build / integration / e2e.
- Починен ESLint (flat config, см. §6).
- Коммит + пуш, проверка `.gitignore` под Vercel.

---

## 3. Переиспользуемый сценарий (план подобного проекта)

> Цель v1: многоязычный маркетинговый сайт, весь контент из админки, формы с почтой,
> деплой на Vercel + Postgres, тесты до прода. Ниже — порядок, который сработал у Erythro;
> после каждого блока — типичные грабли (`PIT-NNN`).

### Фаза A. Каркас

1. **Инициализация**: Payload 3 + Next App Router (postgres-шаблон). Postgres локально
   (`docker compose`) или сразу Supabase Direct. `pnpm`, один lockfile, `engines.node: "24.x"`
   (не `>=24.15.0` — PIT-013).
2. **Локализация в `payload.config.ts`**: `locales` + `defaultLocale` + `fallback: true`.
3. **Аудит контента**: секции главной и внутренние URL. Global = одна сущность на сайт;
   Collection = список (услуги, тарифы, кейсы, медиа).

### Фаза B. UI → i18n → CMS (не наоборот)

4. **Вёрстка и адаптив** без CMS (секции, тема, navbar). Иначе схема плодится под черновик.
5. **Статические переводы** `{ en, ru, he }` + cookie локали + RTL. Потом CMS копирует эту форму.
6. **Cookie consent + a11y-модуль** (самодостаточный, CSS-переменные, не вшивать в секции).
7. **SEO-ассеты**: favicon/OG-скрипты, `generateMetadata`, позже sitemap + GSC.
8. **Схема Payload** (`locText` / `locRichText`):
   - Globals: Header, Hero, intro-секции, Footer, SiteSettings, legal.
   - Collections: services, solution-plans, portfolio-projects, partners, media, users,
     contact-submissions.
   - Внутренние страницы читают `cmsPages.ts` / `legalPages` с фолбэком на статику.
9. **Типы**: `pnpm generate:types` после каждого изменения полей.
10. **Загрузчик** `getSiteContent` (`locale: 'all'`) + `SiteContentProvider`. Фолбэк на статику
    при любой ошибке БД (PIT-007: не сплющивать локаль на сервере).
11. **Сид** `scripts/seed.ts` с `applyIds` для локализованных массивов (PIT-014).
    Админов сид **не** создаёт — первый пользователь через `/admin`.

### Фаза C. Внутренние страницы и motion

12. **Portfolio / services / order / contacts / legal** — вёрстка, затем поля CMS, затем seed.
    Контракт кейсов: `PORTFOLIO_CMS.md`. Order/plans — те же правила i18n + Lexical.
13. **GSAP scroll-стек**: pin предыдущей секции с `pinSpacing: false`; на desktop не оборачивать
    pinned-секции в `overflow-hidden` (PIT-017). Каждая light-секция — `data-menu-contrast` (PIT-018).
14. **Hero motion** — отдельный контракт (`HERO_MOTION.md`); e2e-ассерт героя держать в синхроне
    с копирайтом (PIT-023).

### Фаза D. Медиа, формы, инфра

15. **Прод-storage до первого редеплоя**: Vercel Blob; после плагина — `generate:importmap` (PIT-001,
    PIT-002). Видео: `disablePayloadAccessControl` (PIT-003).
16. **Формы**: один `POST /api/contact`. Слои отдельно: sanitize/validate → CMS save → SMTP.
    Privacy consent обязателен. Rate limit: app (isolate) **и** edge (Cloudflare) — in-memory
    на Vercel не общий. Notify-адреса — Site Settings, From — SMTP-ящик (PIT-020, PIT-021).
17. **DNS почты там, где NS.** Смена NS (Vercel → Cloudflare) требует переноса MX/SPF/DKIM.
    Hostinger autodiscover бесполезен, если NS не Hostinger.

### Фаза E. Качество и выкладка

18. **Миграции, не push, на проде/CI.** Новое поле = migration в том же PR + при отставании
    `db:fix-*` до API tests (PIT-004…006, PIT-012). Локальный e2e: `PAYLOAD_DISABLE_PUSH=1`
    иначе drizzle спросит `y/N` и зависнет (PIT-022).
19. **Тесты**: lint → `test:int` → `test:e2e` (локально) → CI Unit+API → merge в `main` → Vercel.
    E2E в CI у Erythro пока выключены; локальный прогон обязателен перед релизом UI.
20. **Деплой-гейт**: GitHub checks + Vercel Deployment Checks + ruleset на `main`
    (`DEPLOYMENT.md` §11). Env: `DATABASE_URL` (pooler + `sslmode=no-verify`), `PAYLOAD_SECRET`,
    `NEXT_PUBLIC_SITE_URL`, Blob token, `SMTP_PASS`.
21. **После деплоя**: `/admin`, главная en/ru/he, форма → строка в CMS **и** письмо, Range `206`
    у видео, sitemap в GSC.

### Фаза F. Контент-операции (после v1)

22. Наполнение кейсов: админка или `pnpm import:project` (`IMPORT_PROJECT.md`).
23. Смена формы закэшированных документов → bump cache key (PIT-015).

**Не смешивать с v1:** масштабирование (отдельный CMS/фронт, мульти-тенант, очередь писем,
общий rate-limit store) — следующий трек, после стабильного контракта выше.

---

## 4. Ключевые паттерны (с кодом)

### 4.1. Хелпер локализованного поля
```ts
// src/fields/localized.ts
import type { Field } from 'payload'
export const locText = (name: string, o: Partial<Field> = {}): Field => ({
  name, type: 'text', localized: true, ...(o as object),
})
```

### 4.2. Globals vs Collections
- **Global** — одна сущность на сайт: шапка, hero, заголовки секций, футер, настройки.
- **Collection** — повторяемые элементы: карточки услуг, тарифы, партнёры, медиа.

### 4.3. Загрузка всех локалей сразу (`locale: 'all'`)
Ключевой приём: Payload с `locale: 'all'` возвращает локализованные поля как `{ en, ru, he }` —
ровно та форма, что и в статических переводах. Это позволяет сохранить мгновенное переключение
языка на клиенте и НЕ переписывать рендер компонентов.

```ts
const hero = await payload.findGlobal({ slug: 'hero', locale: 'all', depth: 1 })
// hero.subtext === { en: '...', ru: '...', he: '...' }
```

### 4.4. Загрузчик с фолбэком
- Старт от глубокого клона статических дефолтов.
- Перезаписываем поле, только если в Payload есть непустое значение.
- Любая ошибка/недоступность БД → возврат дефолтов (сайт никогда не пустой).

### 4.5. Контекст вместо прямых импортов
Замена в каждом компоненте одной строки:
`import { hero as translations } from '../translations'`
→ `const translations = useSiteContent().hero`.
Форма данных идентична → тело компонента не трогаем.

### 4.6. Сид локализованных массивов (важная грабля)
Массивы с локализованными под-полями нельзя просто писать по локалям — Payload пересоздаёт строки и
теряет значения. Решение: записать сначала `en` (создаются строки с `id`), затем **перенести `id`
по индексу** в данные `ru`/`he` и обновить.

```ts
function applyIds(target, source) {
  if (Array.isArray(target) && Array.isArray(source)) {
    target.forEach((row, i) => {
      if (source[i]?.id != null && row) { row.id = source[i].id; applyIds(row, source[i]) }
    })
  } else if (target && source && typeof target === 'object') {
    for (const k of Object.keys(target)) if (k in source) applyIds(target[k], source[k])
  }
}
```

### 4.7. Контакты/SEO как редактируемые данные
Захардкоженные email/телефон/соцсети вынесены в `SiteSettings` и читаются из контекста во всех
точках (navbar, footer, floating widget, CTA-ссылки).

---

## 5. Тестирование

| Уровень | Инструмент | Запуск | Заметки |
|---|---|---|---|
| Линт/стиль | ESLint | `pnpm run lint` | flat config, см. §6 |
| Типы | TS (в редакторе) | — | `tsc` напрямую ругается на CSS-импорты — это норм |
| Integration | Vitest | `pnpm run test:int` / `pnpm test:ci` | unit без БД; `api.int.spec` нужен `DATABASE_URL` |
| E2E | Playwright | `pnpm run test:e2e` | нужен свободный порт 3000 |
| CI | GitHub Actions | `.github/workflows/test.yml` | **Unit Tests** + **API Tests** до прода на Vercel |

**CI / деплой-гейт (erythro-ai):** полный журнал — **`DEPLOYMENT.md` §11**. Кратко:
- PR → Actions (оба job’а) → merge в `main` (branch ruleset) → Vercel Deployment Checks на production.
- Прямой push в `main` без зелёных checks запрещён.
- Supabase на GHA: session pooler (IPv4), `sslmode`/insecure SSL только в CI, `push: false` у Payload.

Грабли тестов (Windows + Playwright) — подробно PIT-022, PIT-023:
- Перед `build` остановить dev-сервер (Windows блокирует `.next`).
- `pnpm exec playwright install chromium` (в sandbox путь браузеров может быть пуст).
- `webServer` ждёт `http://localhost:3000` (timeout 180s); порт должен быть свободен.
- Для e2e/seed: `PAYLOAD_DISABLE_PUSH=1` (playwright.config выставляет сам) — иначе hang на
  «Accept warnings and push schema?».
- Next.js `<Link>`: `waitForURL(..., { waitUntil: 'commit' })`, не `'load'`.
- Admin `beforeAll` (seed + `/admin/login`) — timeout ≥ 120s (первая компиляция Payload).
- Ассерты копирайта (hero title) синхронизировать с CMS/переводами, не с шаблоном Payload.

---

## 6. ESLint (flat config под ESLint 9)

Проблема: `FlatCompat` (`@eslint/eslintrc`) под ESLint 9 падает с `Converting circular structure to JSON`.

Решение: использовать **нативные flat-конфиги** из `eslint-config-next` 16 и убрать `FlatCompat`:
```js
// eslint.config.mjs
import nextCoreWebVitals from 'eslint-config-next/core-web-vitals'
import nextTypescript from 'eslint-config-next/typescript'
export default [
  { ignores: ['.next/', 'node_modules/', 'src/payload-types.ts'] },
  ...nextCoreWebVitals,
  ...nextTypescript,
  { rules: { 'react-hooks/set-state-in-effect': 'warn', /* ... */ } },
]
```
`eslint-plugin-react-hooks` v7 делает `set-state-in-effect` ошибкой — для валидных паттернов
(чтение localStorage/cookie, async-подгрузка) понижаем до `warn`.

---

## 7. Деплой на Vercel — чеклист

`.gitignore` должен скрывать: `node_modules`, `.next/`, `.env*`, `.vercel`, `/media`, отчёты тестов.

Переменные окружения в Vercel (Settings → Environment Variables):
- `DATABASE_URL` — внешний Postgres (Vercel Postgres / Neon), не docker.
- `PAYLOAD_SECRET` — реальный секрет (не фолбэк).
- `NEXT_PUBLIC_SITE_URL` — продакшн-домен (canonical/OG).

⚠️ **Media на Vercel**: файловая система эфемерна — локальные загрузки (`/media`) не переживут
редеплой. Для прода подключить storage-адаптер Payload (Vercel Blob или S3).

Прочее:
- Миграции схемы: в dev Payload делает `push` автоматически; для прода настроить миграции
  (`payload migrate`), а не push.
- `pnpm run build` локально перед деплоем — быстрый сигнал, что всё компилируется.

---

## 8. Главные уроки / грабли

Полный каталог с ID для RAG: **[`PITFALLS.md`](./PITFALLS.md)**. Кратко:

1. **`locale: 'all'`** — главный приём: форма данных Payload совпадает со статическими переводами,
   миграция фронтенда сводится к замене импорта на чтение из контекста. **Клиентское**
   переключение языка требует сохранения LocaleMap на клиенте (PIT-007).
2. **Всегда делать фолбэк** на статику в загрузчике — сайт не ломается при пустой/недоступной БД.
3. **Сид локализованных массивов** требует переноса `id` строк между локалями (`applyIds`) (PIT-014).
4. **Реструктуризация коллекции** в dev (`push`) вызывает интерактивный вопрос drizzle —
   в CI/prod только миграции + idempotent fix-скрипты (PIT-004, PIT-006).
5. **Windows-специфика**: дев-сервер держит `.next`; порты 3000/3001; PowerShell без bash-heredoc
   (PIT-016).
6. **ESLint 9**: только нативный flat config, без `FlatCompat`.
7. **Разделять клиентский и серверный код**: дефолты в client-safe модуле, `getPayload` отдельно.
8. **После плагинов/Lexical features → `pnpm generate:importmap`** (PIT-001).
9. **Медиа на Vercel:** Blob + `disablePayloadAccessControl` для видео Range/`206` (PIT-003).
10. **Картинки кейсов:** не `object-cover` в жёстком aspect и не opaque bg под PNG (PIT-008, PIT-009).
11. **Смена формы CMS-документа → bump cache key** в том же PR (PIT-015).
12. **Письма с формы ≠ запись в админке.** CMS save и SMTP — разные шаги. DNS почты живёт
    **там, где NS** (сейчас Cloudflare, раньше Vercel; не Hostinger) — PIT-020, `DEPLOYMENT.md` §13.
13. **Локальный drizzle push интерактивен.** E2e/`getPayload` без `PAYLOAD_DISABLE_PUSH=1`
    зависают на предупреждении о потере данных (PIT-022).
14. **Playwright + App Router:** не ждать `load` после клиентского `<Link>`; ставить таймауты
    admin/splash; не копировать ассерты из Payload blank (PIT-023).

---

## 9. Хроника после базового деплоя (июнь–июль 2026)

Ниже — что сделано **после** этапов 1–7 и журнала в `DEPLOYMENT.md` (Supabase, Vercel Blob,
фикс Range/`206` для видео). Инфра и Blob подробно в `DEPLOYMENT.md` §8; здесь — продуктовые
и UI-изменения сайта.

### 9.1. Контактный UX и splash
- Модалка обратной связи (contact feedback): успех без заголовка, зелёная галочка.
- Brand splash screen: теглайн «digital agency», удлинённый hold intro; на mobile (&lt;1024px)
  intro отключён / показывается раз за сессию для производительности.
- Мелкие UI-фиксы: скрытие скроллбара, центрирование glyph splash, RTL close у модалки.

### 9.2. Админка Media
- Превью изображений и видео в list view и edit view Media (не только иконка файла).

### 9.3. SEO и a11y
- Google Search Console: meta-тег в `head` (`layout.tsx` → `verification.google`) +
  файл `public/googlea9b1e6ba6a1fc012.html`.
- Sitemap: `src/app/sitemap.ts` + `src/lib/sitemapEntries.ts` — URL из CMS,
  ISR 1h + static fallback (PIT-085), home loc `https://erythro.ai` без `/`.
  **lastmod** = Payload `updatedAt` (services / portfolio / order plans) и
  `statementDate`/`updatedAt` у legal globals; статичные `/contacts` + legal pages
  тоже в карте. Revalidate на смене контента (`payload-content` → `/sitemap.xml`).
- После смены NS на Cloudflare: в GSC проверить ownership, sitemap
  `https://erythro.ai/sitemap.xml`, при необходимости «Проверить URL» главной
  и отправить индексацию. DNS mail (MX/SPF/DKIM) не влияет на GSC, но смена NS
  может временно затронуть DNS-проверку свойства.
- Self-host шрифтов; `aria-label` на лого-ссылках для скринридеров.

### 9.4. Картинки и перф
- Конвертация hero frames, lets-talk-bg и service images в WebP.
- Mobile: lazy-load нижеfold-секций; desktop: откат next/dynamic lazy-loading в `HomeClient`
  (вернулись к стабильному layout без регрессий пина).

### 9.5. Видео в секциях (Case Studies / Services / Hero)
- Case Studies: баннерное видео из CMS (Vercel Blob URL), мобильный portrait 9:16, prefetch
  при приближении, надёжный loop, копирайт RU/HE/EN.
- Services: ролики карточек из CMS + first-frame posters; баст кэша контента; loop.
- Hero: фон из видео (вместо прежней анимации кадров); медиа фона **динамическое из Payload**.
- Анимация «chip» перенесена из Hero в Footer.
- Solutions: merge plan disclaimers с дефолтами + revalidate layout.

### 9.6. Полировка главной (Services / Solutions / Footer / mobile stack)
- Typographic polish Services/Solutions/Footer; bold prefix перед двоеточием в фичах планов.
- Responsive layout Services & Solutions.
- **Mobile stacking** (наезд секций друг на друга с rounded top + shadow), по аналогии с
  «листками» над sticky hero:
  - Let's Talk наезжает на Services;
  - Solutions наезжает на Let's Talk (увеличен overlap; фикс bleed углов в light theme);
  - CSS-фон Let's Talk; Solutions pin на полный viewport;
  - clip section glows; Services top cut на mobile.
- Splash noise; выравнивание spacing логотипов партнёров в Case Studies.
- Navbar: восстановлен корректный `lg:z-0` на главной, чтобы шапка не перекрывала
  скролл-стек секций (регресс после portfolio-работы).

### 9.7. Страница Portfolio (`/portfolio`)
Новая внутренняя страница. Маршрут: `src/app/(frontend)/portfolio/`.
Контент кейсов редактируется в админке: коллекция **Portfolio Projects** (группа Pages).
Загрузчик: `getCachedPortfolioProjects` / `getPortfolioProjectBySlug` в `src/lib/cmsPages.ts`.

**Состав**
- `PortfolioClient.tsx` — оболочка (theme/locale, providers, без FloatingWidget/WhatsApp).
- `PortfolioSection.tsx` — сетка кейсов, фильтры категорий, light/dark.
- `LetsTalkSection` с `variant="simple"` (fade-in + pin без clipPath-reveal как на главной).
- `FooterSection` — общий футер; `id="footer"`.
- `ScrollSideButton` — боковой hint «Scroll» с счётчиком `01 | 03`.
- Ассеты: `public/images/portfolio/case-*.png`, `public/images/icons/burger_menu.svg`.

**Navbar в режиме `forceBurger`**
- Всегда лого + Menu (без desktop pill).
- Desktop: отступ шапки 50px; лого скрывается после скролла от верха.
- Mobile: подложка как на главной (`bg-coal-900/50` / `bg-gold-100` + blur), отступы
  лого/Menu **30px**; лого **не** скрывается при скролле.
- Open menu: шапка `z-[70]` над оверлеем; подложка снимается при открытом меню, чтобы
  Close и лого были белыми и кликабельными (раньше Close «пропадал» из-за stacking context).
- Пункты меню в стиле Emily Nolan (title + subtext, hover erythro + красный штрих).
- CTA в бургере — «Доступность» (открывает a11y panel), не «Обсудим».

**Скролл-стек и GSAP (desktop)**
- Portfolio пинится в конце (`start: 'bottom bottom'`, `pinSpacing: false`) → Let's Talk
  наезжает на последнюю «страницу» портфолио.
- Let's Talk simple: pin + `pinSpacing: false` → Footer наезжает (как Solutions → Footer
  на главной); у Footer остаётся `h-screen` spacer на главной (`pinSpacer`, по умолчанию
  `true`).
- Обёртки секций с `lg:contents` / `max-lg:overflow-hidden`, чтобы на desktop пин работал
  как на home, а на mobile сохранялся rounded overlap.
- Явный нижний спейсер ~150px под карточками в Portfolio.
- Чёрный «пустой» блок после Let's Talk: появлялся из-за пустого footer-spacer при сломанном
  пине/`overflow-hidden`; чинится корректным пином + `lg:contents`, без отключения наезда.

**Фильтры и карточки**
- Crossfade при смене категории (opacity GSAP; Flip отключён из-за дёрганья).
- Hover фильтров: быстрый вход, медленный ease-out при уходе курсора
  (класс `.portfolio-filter-btn` в `styles.css`).
- Light theme filters: белый фон, обводка = цвет текста; hover — обводка и текст
  `erythro/500`, фон белый.
- Dark theme filters: hover gold fill.
- Бейдж категории на карточке: dark — `#f7bbba` на `erythro/15`; light — `coal/500` +
  `gold/100`.

**Scroll hint**
- Вертикально по центру экрана; формат `01` | линия | `03`.
- Light theme: левое число и элементы hint — `coal/500` (белый не читался на `gold-100`).

**Ключевые коммиты**
- `8893c0e` — feat: portfolio page + burger.
- `6d65a58` — fix: home navbar stacking.
- `11af54c` — polish: scroll stack, filters, burger layout.
- `068e027` — fix: mobile header plate + scroll contrast.

### 9.8. CMS-редактируемые внутренние страницы
После утверждения вёрстки контент вынесен в Payload:

| Страница | Коллекция в `/admin` | Загрузчик |
|---|---|---|
| `/portfolio`, `/portfolio/[slug]` | **Portfolio Projects** (Pages) | `cmsPages.ts` |
| `/services/[slug]` | **Services** (+ slug, hero, summary, description, offerings) | `cmsPages.ts` |
| `/order/[slug]` | **Plans** (`kind`: solution \| audit; + slug, subtitle, promo, periods, addons) | `cmsPages.ts` |
| `/audit` | Global **Audit Page** (`audit-page`) | `auditPage.server.ts` |

Главная по-прежнему через `getSiteContent`. Пустая/недоступная CMS → статический фолбэк.
После добавления полей: перезапуск `npm run dev` (Postgres `push`), затем при необходимости
`pnpm exec tsx scripts/seed.ts` — зальёт slug/описания/кейсы.

### 9.9. Практические правила из этой фазы
1. **Пин + наезд**: предыдущая секция `pinSpacing: false`, следующая выше по `z-index`;
   scroll-room даёт spacer следующей секции (Footer `h-screen`) или собственный pin end.
2. **Не оборачивать pinned-секции в `overflow-hidden` на desktop** — ломает pin / даёт
   «чёрную дыру»; на home уже есть `lg:contents`.
3. **Кнопка поверх full-screen меню** должна жить в stacking context с `z-index` выше
   оверлея (родитель с `z-[70]`), иначе `z-index` на ребёнке не выигрывает у sibling-оверлея.
4. **PowerShell**: коммит-сообщения через файл + `git commit -F` (без bash heredoc).

### 9.10. Hero Motion (кинематографические заголовки)
Утверждены 4 кадра вращающихся headline в Hero (`HeroMotionText`). Полное описание кадров,
outline SVG, адаптива, z-index меню и правил выхода из красных плашек:

→ **[docs/HERO_MOTION.md](./HERO_MOTION.md)**

### 9.11. Portfolio project page — i18n, hero, rich text, images (июль–август 2026)

Полный контракт полей и UI: **[`PORTFOLIO_CMS.md`](./PORTFOLIO_CMS.md)**. Грабли: **[`PITFALLS.md`](./PITFALLS.md)** PIT-007…011, 015.

**Язык без reload (`a8b0305`)**  
Раньше сервер сплющивал portfolio copy в одну локаль (`pickStr`) → на клиенте переключение
языка не работало до F5. Исправление: держать `LocaleMap` / Lexical maps и резолвить через
`tLocale` / `RichText` (как у Services).

**Summary vs subtitle (`172164f` + миграции)**  
- `summary` — только в Hero.  
- `subtitle` — опционально под заголовком Body.  
Колонка `subtitle` + CI fix: `pnpm db:fix-portfolio-subtitle` (cast `$1::varchar` — PIT-005).

**Mobile hero**  
- Отдельный `heroMediaMobile`; рендер по **своему** типу слота (`18cebcb`).  
- Кадр ~`100dvh`, still с `object-top` (`4ec17c4`).  
- Градиентная плашка текста вместо глухого чёрного (`8f56927`, `af960d1`).  
- Отступ под «Visit project», чтобы body-наезд не прижимал ссылку (`694ebb2`).

**Lexical rich text (`f908fc6`)**  
`summary` / `subtitle` / body `paragraphs.text` → `locRichText`; миграция varchar→jsonb;
`pnpm db:fix-portfolio-richtext`; фронт `<RichText>`; cache key `portfolio-projects-v6`.

**Таблицы в админке (`2a2a511`, `2066a04`)**  
`EXPERIMENTAL_TableFeature` в `payload.config.ts` **и** `pnpm generate:importmap`
(`TableFeatureClient` в import map) — иначе в UI таблиц нет (PIT-001).

**Изображения в body**  
- Убран `bg-coal-800` под PNG с прозрачностью (`9b6a7ed`).  
- Убран crop `aspect-*` + `object-cover`; `max-w-full` для inline Upload (`f111eb3`).  
- `rounded-[10px]` + лёгкая тень (`0fba78e`).  
- Параграфы только с картинкой не отфильтровывать (`lexicalHasContent`).

**Схема / прод**  
Любое новое поле portfolio → migration + при необходимости `db:fix-*` + шаг в CI до API tests
(см. `DEPLOYMENT.md` §12). Не полагаться на interactive `push` в CI/Vercel (PIT-004, PIT-006).

### 9.12. Наполнение контента и автоматизация

**Админка / seed:** правка в `/admin` или `scripts/seed.ts` (медиа в seed часто пропускаются).

**Папка → CMS:** создать проект и Slug в админке → `content/imports/<slug>/brief.yaml` + images →
`pnpm import:project -- content/imports/<slug>`. Код и инструкция: `scripts/import-project/`.

**n8n / GitHub Action (план):** n8n пишет brief (без кликов по `/admin`) → dispatch workflow → тот же CLI.
Шаблон: `scripts/import-project/github-action.example.yml`. После записи при необходимости Save в админке (кэш).

### 9.13. Прочие продуктовые треки на той же ветке (кратко)

На `fix/order-page-solutions` параллельно шли (см. `git log` / merge PR #20…#77):

- Order / Solution Plans: addons, mandatory subscription, localized prices, rich `full`, layout totals
  (отдельный `ORDER_CMS.md` ещё не заведён — схема в коллекциях + миграции `20260801*`…`20260805*`).
- Header: CMS nav children/subtitles; burger accordion; SEO title localized.
- i18n/RTL QA: BiDi isolate, HE services scrub, phones LTR, mirrored arrows.
- Home scroll: Let's Talk holds, Solutions overlap timing, Case Studies poster while buffering.
- DB backups workflow (`pnpm db:backup`).

Legal / contacts / page heroes — **§9.15**. Формы и адресная книга — **§9.16**.

Детали инцидентов деплоя/CI — в `DEPLOYMENT.md`; повторяемые ошибки — в `PITFALLS.md`.

### 9.14. Почта заказов с сайта (Hostinger)

Контактная форма всегда писала в коллекцию `contact-submissions` (видно в `/admin`). Письмо на
`order@erythro.ai` появилось после двух шагов (2026-08-14):

1. MX/SPF/DKIM/DMARC в **Cloudflare DNS** (ранее Vercel; nameservers не Hostinger —
   автоконнект в hPanel бесполезен).
2. SMTP из `POST /api/contact` через `src/lib/contactNotification.ts` + `SMTP_PASS` на Vercel.
   From: `"Erythro.ai" <order@erythro.ai>`. To: Site Settings notify (contact / order).
3. Защита: app rate limit 5/60s + Cloudflare Rate Limiting на `/api/contact`
   (Free: **5/10s** edge Block; `DEPLOYMENT.md` §13.3, `pnpm cf:contact-rate-limit`).
4. Если Hostinger → Spam, а forward на Gmail ок — PIT-021 (фильтр ящика или notify → Gmail).

Проверено на проде: письма с сайта доходят. Журнал и таблица DNS: `DEPLOYMENT.md` §13. Грабли: PIT-020, PIT-021.

### 9.15. Legal, Contacts, page heroes (июль 2026)

Вынесены из «прочих треков» 9.13 в отдельный этап — без них v1 неполный.

| URL | Источник | Заметки |
|---|---|---|
| `/privacy`, `/terms`, `/accessibility` | Globals Legal* | Израильское право; `statementDate`; фолбэк `legalPages.ts` |
| `/contacts` | страница + Site Settings | форма → тот же `POST /api/contact` |
| Header strip heroes | Site Settings → Page Heroes | contacts / portfolio / legal / order |

Миграции: `20260729_120000_legal_pages_globals`, `20260731_120000_legal_statement_date`,
`20260727_103500_add_site_settings_page_heroes` (+ `pnpm db:fix-site-settings-page-heroes`).

### 9.16. Защита форм и адресная книга (август 2026)

После того как SMTP заработал:

- **Sanitize/validate** до CMS и почты: `contactSanitize` + `guardContactSubmission`
  (HTML/control chars, лимиты, обязательный `privacyConsent`). Тесты:
  `tests/int/contactGuard.int.spec.ts`.
- **Site Settings emails** (`20260815_010000_site_settings_emails`): массив адресов + селекты
  display (footer / contacts / legal) и notify (contact / order). SMTP From по-прежнему
  `order@erythro.ai`.
- **UX отправки:** `ContactSendingPanel`, согласие `ContactPrivacyConsent`.
- **Rate limit:** app 5/60s + Cloudflare edge 5/10s (`pnpm cf:contact-rate-limit`).
- **NS → Cloudflare:** MX/SPF/DKIM перенесены с Vercel DNS; GSC ownership/sitemap — §14
  `DEPLOYMENT.md`. PIT-020 обновлён: писать почтовые записи **в текущие NS**.

### 9.17. Закрытие v1 (2026-08-18)

Считаем продуктовую v1 **закрытой**: прод работает, контент из CMS, формы с письмом, CI-гейт.
План повторения зафиксирован в **§3**. Каталог ошибок — `PITFALLS.md` (включая PIT-022/023
с локального полного прогона тестов). Дальше — масштабируемость, не доделки v1.

### 9.18. AI visibility (август 2026)

Внешний AI visibility audit выявил пробелы: нет `llms.txt`, schema, MCP, security headers,
блокировка AI-ботов в Cloudflare robots.

**Сделано (коммит `10d0d80`, деплой 2026-08-22):**

| Компонент | Путь |
|---|---|
| llms.txt | `src/lib/llmsTxt.ts` (route `src/app/llms.txt/route.ts`) |
| MCP manifest | `src/app/.well-known/mcp/route.ts` |
| Brand API | `src/app/api/mcp/route.ts` |
| About / Brand Facts | `/about` |
| JSON-LD | `StructuredData.tsx`, `brandSchema.ts` |
| GA bootstrap | `AnalyticsBootstrap.tsx`, `aiReferral.ts` |
| Security headers | `next.config.ts` |
| robots Allow AI | `src/app/robots.txt/route.ts` (ранее `robots.ts`) |

**Ops:** Cloudflare → AI Crawl Control → **Managed robots.txt: OFF**.

Документация: [`docs/AI_VISIBILITY.md`](./AI_VISIBILITY.md).  
Промпт для QA_Auditor: `C:\agents\website-auditor\erythro-ai\QA_Auditor\PROMPT_ADD_AI_VISIBILITY_TESTS.md`.

### 9.19. Agent readiness — Content Signals, Link headers, API Catalog (2026-08-28)

Доработки под [isitagentready.com](https://isitagentready.com/) / Cloudflare agent skills:

| Компонент | Путь | Зачем |
|---|---|---|
| Content Signals | `src/app/robots.txt/route.ts` | `ai-train=no, search=yes, ai-input=yes` |
| Homepage Link headers | `src/middleware.ts`, `src/lib/agentDiscovery.ts` | RFC 8288: `api-catalog`, `service-desc`, `service-doc`, `describedby` |
| API Catalog | `src/app/.well-known/api-catalog/route.ts` | RFC 9727 linkset |
| OpenAPI | `src/app/openapi.json/route.ts` | machine-readable `service-desc` |
| Markdown negotiation | `src/lib/markdownNegotiation.ts`, `src/app/api/markdown-negotiate/` | `Accept: text/markdown` |
| ACP discovery | `src/app/.well-known/acp.json/`, `acp/` | Agentic Commerce Protocol |

**Почему не `robots.ts`:** Next 15 не умеет эмитить `Content-Signal` через Metadata Route
(поле `other` — с Next 16.3). Кастомный `robots.txt/route.ts` отдаёт полный текст.

**Проверка:** см. curl-чеклист в [`AI_VISIBILITY.md`](./AI_VISIBILITY.md).

### 9.20. Agent readiness — CI / Vercel баги (2026-08-28)

После пуша Content Signals + Link headers + markdown negotiation упали Vercel и Unit Tests.
Исправления на ветке `fix/order-page-solutions` (деплой preview ок после фиксов).

| Баг | Симптом | Исправление | PIT |
|---|---|---|---|
| Middleware → Payload | Vercel webpack `node:console` / UnhandledSchemeError | `markdownAccept.ts` для Edge; negotiation только в API route | PIT-024 |
| Тест `/order/:slug` | 404 на `audit-diagnostic` в Unit CI | slug из `getAllOrderSlugs()[0]` (static) | PIT-025 |
| Unhandled rejections | 68 pass, Vitest exit 1, 14× Unhandled Rejection | mock `getPayload` без `DATABASE_URL` в `vitest.setup.ts` | PIT-026 |

**Не делать:** поднимать пустой Postgres в Unit job «ради 5432» — без сида планов это не лечит PIT-025 и не убирает PIT-026 без мока Payload.

Подробности: [`PITFALLS.md`](./PITFALLS.md) PIT-024…026.
