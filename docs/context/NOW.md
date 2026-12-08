# Latest changes

Обновлено: 2026-12-09 (цены услуг по верхней планке Upwork, прод-CMS); ранее 2026-12-08 (домен сайта в плашке «Audit results», ветка `feat/audit-results-site-name`; подсказка «Scroll» внизу экрана убрана, ветка `fix/lp-remove-scroll-hint`; выступ следующего блока на `ai-audit-*`, ветка `feat/lp-section-peek`; первый экран `ai-audit-en` под баннеры LinkedIn `ad_leak_*`, ветка `feat/lp-ad-leak-hero`; метка своих устройств для `lp-events`, ветка `feat/lp-internal-device`); ранее 2026-12-07 (Google и Meta только после Accept, PIT-197, ветка `feat/tags-after-accept`; строгое согласие в формах + источник заявки, ветка `feat/lead-utm-strict-consent`; cookie-баннер, PIT-196, ветка `fix/cookie-decline-banner`); ранее 2026-12-06 (цепочка писем после free-аудита, ветка `feat/audit-nurture`; журнал воронки лендинга без cookies `lp-events`, PIT-193, ветка `feat/lp-funnel-log`); ранее 2026-12-05 (слайдер ожидания: без чёрного хвоста + 5-й ролик Consulting; пример HTML-отчёта аудита → статичный демо `?sample=1`, PIT-192; LinkedIn: определение источника по рефереру, ветка `fix/linkedin-referrer-source`; профиль основателя обновлён)
Статус (2026-12-03, из main): **Зачистка старых LP + RSS RU/HE** — ветка `chore/old-lp-cleanup-rss` (worktree `C:/dev/erythro-ai-locale-p2`), закоммичена и запушена без проверок (решение пользователя; tsc/unit/сборка не запускались — смотреть CI и Vercel build), ждёт GitHub PR. **301 audit-* на проде** — PR → `main`, Vercel site deploy, smoke прода ✓ (unit/tsc/ESLint не запускали). **Правки 2026-12-03 на проде** — PR #502 → `main` `61af5ca`, Vercel site deploy, smoke прода ✓ (unit/tsc/ESLint не запускали; письмо команде по-настоящему не отправляли). **Фаза 7 на проде** — PR #498 → `main` `4fe53bc`, Vercel site deploy (прод отдаёт сборку с #499 поверх неё), smoke прода ✓ (письма по-настоящему не отправляли). **Кейсы на главной** — PR #496, #497 в `main` (`e0b4d97`): H2 и subtitle по центру, компактная «Все проекты» под субзаголовком. **Фаза 6 на проде** — PR #493 → `main` `5e4fa2d`, Vercel site deploy, smoke прода ✓ (оплата не проверена — тестовой оплаты на проде нет, реальных оплат ещё не было). Правки после Фазы 6 — в `main` (PR #494, #495), на проде ✓ (smoke 2026-12-02 вместе с Фазой 7: LP-ссылки, canonical success/cancel). CMS HE/RU SEO на проде ✓ (после soft-save Audit Page в Production admin, 12:13): `/he/audit`, `/ru/audit` — исправленные title, description, `og:title`, H1; `/audit` без изменений.

## 0. Цены услуг выровнены по верхней планке Upwork (2026-12-09, только прод-CMS, код не менялся)
- **Сделано в прод-БД:** AI-час 800 → 650 ₪; дизайн-ретейнер 8 000 → 6 500 ₪ (до 20 ч); ретейнер разработки 5 000 → 4 000 ₪ (до 10 ч); AI-ретейнер 8 000 ₪, часы «до 12»; моушн 300 ₪/сек, потолок 9 000 ₪ до 30 сек и 23 000 ₪ длиннее; SEO+i18n 18 500 → 16 000; DNS 11 000 → 8 000; API 55 000 → 26 000; QA 29 500 → 26 000; Java 165 000 → 130 000; OAuth 55 500 → 49 000; Cloudflare 12 000 → 10 000. Подписка AI-визитки RU 199 → 400 ₪ (EN/HE уже 400).
- **Не трогали:** аудит, главные пакеты, чат-бот 10 000, архитектура 55 000, брендбук 12 000.
- **Кэш:** правки через SQL, хук revalidate не сработал. На сайте старые цены, пока не сделать один soft-save любой из услуг (Design & Branding, Development, Enterprise Engineering, AI & Automation) или плана AI Smart Card в Production admin.
- **Следующий шаг:** soft-save в прод-админке → проверить страницы услуг и `/ru/order/ai-smart-card`.

## 0. Домен сайта в плашке «Audit results» (2026-12-08, ветка `feat/audit-results-site-name`, worktree `C:/dev/erythro-ai-result-site`, git push ✓ без проверок — решение пользователя, ждёт GitHub PR)
- **Сделано:** `CalcReport.tsx` — в чёрной полосе карточки результата на `ai-audit-*` после «Audit results» / «Результаты аудита» / «תוצאות הביקורת» стоит домен проверенного сайта; длинный обрезается многоточием.
- **Не проверено:** dev (EN / RU / HE, телефон), tsc, unit, ESLint.
- **Следующий шаг:** GitHub PR (пользователь) → Vercel site deploy → посмотреть плашку на `?sample=1` EN / RU / HE, телефон.

## 0. Подсказка «Scroll» внизу экрана убрана с `ai-audit-*` (2026-12-08, ветка `fix/lp-remove-scroll-hint`, worktree `C:/dev/erythro-ai-lp-ad-hero`, git push ✓, ждёт GitHub PR)
- **Почему:** на телефоне вверху страницы (cookie-плашка закрыта) подсказка лежала на кнопке «Run Free AI Audit» и по коду перехватывала нажатие. Показывалась и на десктопе: CSS перебивал `lg:hidden`.
- **Сделано:** кнопка `.lk-scroll-hint`, её стили и `atTop` удалены из `LeakLpClient.tsx` и `leakLp.css`. Боковой указатель справа на десктопе (Top · 01 | 06 · Scroll) остался.
- **Не проверено:** dev, tsc, unit, ESLint.
- **Следующий шаг:** GitHub PR (пользователь) → Vercel site deploy.

## 0. Выступ следующего блока на `ai-audit-*` (2026-12-08, ветка `feat/lp-section-peek`, worktree `C:/dev/erythro-ai-lp-ad-hero`, на проде: PR #529 → `main` `c37453a`)
- **Почему:** от 640px секция занимала весь экран и ещё 40svh прокрутки стояла неподвижно — не было видно, что ниже есть контент.
- **Сделано (`leakLp.css`, `.lk-stack`):** снизу виден край следующей секции без заголовка: `--lk-peek` 64px при верхнем отступе секции 88px; окно ≥1024px шириной и ≤920px высотой — 40px при 52px и плотнее карточки «What we check», FAQ, финальный блок. Выступ считается над cookie-плашкой (`--cookie-consent-h`); при её закрытии посреди страницы `keepPlace` в `LeakLpClient.tsx` держит то же место. Под финальным блоком виден футер. Задержка 40svh (правка 19) и пустой блок в конце `main` (правка 20) убраны: с ними выступ невозможен. Sticky-наезд и snap остались.
- **Исправлено:** `#checks`, `#how`, `#faq` останавливались на 80px ниже шапки — убран `scroll-mt-20` (складывался со `scroll-padding-top`).
- **Телефоны (<640px):** без изменений — секции выше экрана, снизу всегда виден обрезанный контент. Экраны ожидания и результата — без изменений.
- **Исправлено (было и на проде):** на телефонной ширине перезагрузка уводила к FAQ. Меню записывало `#faq` в адрес (`scrollToStack`) — больше не записывает; на <640px на шаге формы `history.scrollRestoration = manual`, перезагрузка начинается с первого экрана. Проверено на dev в Chrome.
- **Проверено на dev (без БД):** EN / RU / HE × 1920×945, 1440×900, 1440×780, 1024×768, 768×1024, с плашкой и без; все секции встают ровно под шапку, горизонтального скролла нет; колесо, закрытие плашки посреди страницы, `#faq`, экран ожидания, EN и HE на 390. Не помещается (контент выше экрана): с открытой плашкой на 1440×780 — «What we check» EN / RU, FAQ, первый экран RU; окна ~650px высотой; часть блоков на планшете. **Прод 8.12 ✓:** EN на 1440×900, 1920×945, 1440×780, 768×1024; RU и HE на 1440×900; меню ставит блоки под шапку и не пишет `#` в адрес; закрытие плашки посреди страницы не сдвигает; на 390 перезагрузка от FAQ начинается сверху (доводку до формы в скрытой панели браузера проверить не удалось). **Не проверено:** Safari, tsc, unit и ESLint локально.
- **Следующий шаг:** перезагрузить лендинг в Safari на iPhone (пользователь).

## 0. Первый экран `ai-audit-en` под баннеры LinkedIn `ad_leak_*` (2026-12-08, ветка `feat/lp-ad-leak-hero`, worktree `C:/dev/erythro-ai-lp-ad-hero`, на проде: PR #528 → `main` `321ed60`)
- **Почему:** в Campaign Manager 8.12 активны только два объявления: `ad_leak_safe_v1` (набор Founders, «Your ads work. Your website leaks the leads.») и `ad_leak_wallet_v1` (набор Mktg, «Paid clicks up. Conversions down?»). Остальные 10 выключены. Прежний Hero говорил про ChatGPT / Gemini, баннеры — про потерю платных кликов.
- **Сделано:** `src/lib/leakLpAdHero.ts` — по `utm_content` (`ad_leak_wallet*` → wallet, другие `ad_leak_*` → safe) меняются плашка, H1, подзаголовок без AI-движков, заголовок и подпись формы (шаг 1). Выбор на сервере (`page.tsx`, `searchParams`), без подмены после загрузки. Только EN; без метки, на экранах ожидания и ошибки — прежние тексты. Meta / OG не меняются.
- **Проверено на dev (без БД, статические тексты):** выбор текста на сервере — 10 адресов; оба варианта на ширинах 320–1920 без горизонтального скролла и ошибок гидратации; автопрокрутка к форме на 375; RU / HE и страница без метки прежние. По итогам: второе предложение H1 с новой строки, заголовок формы safe — «See where clicks drop», неразрывное «in 5 min». Форму не отправляли. CI (Unit, API) и Vercel build ✓. **Прод 8.12 ✓:** оба варианта на 390 и 1440, EN без метки / `slow_site_v1`, RU и HE прежние. Отправку формы не проверяли.
- **Найдено:** на 8.12 у `ad_leak_wallet_v1` 1 платный клик (1,90 $), визита с этой меткой в `lp_events` нет; причина не установлена.
- **Следующий шаг:** сравнивать в `lp_events` визиты и `form_start` по `ad_leak_*` после 2026-12-08 13:35 UTC. Два визита до этого (safe 10:27, wallet 10:49 UTC) видели старый Hero, форму не начали.

## 0. Свои устройства не попадают в `lp-events` (2026-12-08, ветка `feat/lp-internal-device`, worktree `C:/dev/erythro-ai-lp-internal`, git push ✓ без проверок — решение пользователя, ждёт GitHub PR)
- **Почему:** 7.12 из 43 открытий внешних 8, остальное — похоже на свои визиты и тесты.
- **Сделано:** `GET /api/lp-internal` ставит cookie `erythro_internal` (HttpOnly, `.erythro.ai`, 400 дней; `?off=1` снимает); `POST /api/lp-event` с этой cookie отвечает 204 и ничего не пишет. Обычные посетители cookie не получают. Миграции нет.
- **Как включить (после Vercel site deploy):** один раз открыть `https://erythro.ai/api/lp-internal` в каждом своём браузере, отдельно во встроенном браузере приложения LinkedIn. Инкогнито и очистка cookies метку не держат. Тест самого журнала — сначала `?off=1`.
- **Не проверено:** dev, tsc, unit, ESLint, прод. Старые строки не удалены.
- **Метки LinkedIn в журнале:** `cold_audit_il_en_mktg`, `cold_audit_il_en_founders` (фильтр `cold_audit_il_en%`).
- **Следующий шаг:** GitHub PR (пользователь) → Vercel site deploy → открыть ссылку на своих устройствах.

## 0. Google и Meta загружаются только после Accept (2026-12-07, ветка `feat/tags-after-accept`, worktree `C:/dev/erythro-ai-lead-utm`, на проде ✓ — PR #525 → `main` `cf8c734`, Vercel site deploy, PIT-197)
- **Решение пользователя («да, только после»):** заменяет решение от 2026-12-07 «gtag + Meta оставить как есть» и правило PIT-108 о теге в `<head>`.
- **Сделано:** `AnalyticsBootstrap.tsx` — только заглушка `gtag`, снимок UTM и загрузчик; события без Accept отбрасываются; `<noscript>`-пиксель Meta убран. `AnalyticsLoader.tsx` — после Decline `ga-disable-…`. `needsEagerAdAnalytics` удалён. Тест `analyticsBootstrap.int.spec.ts`.
- **Политика:** §4 EN/RU/HE — «до согласия не загружаются вовсе»; CMS — `scripts/patch-privacy-tags-after-accept.ts`.
- **Цена:** Google Ads может показывать тег неактивным; `gclid` теряется, если Accept нажат после перехода на другую страницу.
- **Проверено (2026-12-07, по команде, без `.env`):** unit 55 файлов, 481/481; tsc 122 — список тот же, что до правки; ESLint изменённых файлов 0 ошибок. **Не проверено:** PSI.
- **Прод (2026-12-07, `ai-audit-en`):** без выбора и после Decline + перезагрузка — 0 запросов к Google / Meta / LinkedIn; после Accept — GA4, Google Ads, LinkedIn идут. **Meta Pixel после Accept молчал** — см. исправление ниже.
- **Исправление (ветка `fix/meta-pixel-after-accept`, git push ✓, ждёт GitHub PR):** `consent revoke` в очереди до загрузки fbevents.js запирал пиксель; из загрузчика убраны `revoke` и лишний PageView. Проверено подменой скрипта на живой странице: один PageView, `_fbp` есть. Unit 481/481, tsc без новых ошибок (122), ESLint 0 (2026-12-07, по команде). До выкладки Meta получает заявки только с сервера (CAPI, после Accept).
- **CMS политики:** §4 EN/RU/HE записан; нужен один soft-save Legal — Privacy Policy (обе правки).
- **Найдено:** счётчик Cloudflare Web Analytics (`static.cloudflareinsights.com`, ставит сам Cloudflare) грузится без согласия; в политике Cloudflare не упомянут. Решения нет.
- **Следующий шаг:** GitHub PR → Vercel site deploy → после Accept на проде есть `facebook.com/tr` PageView.

## 0. Строгое согласие в формах + источник заявки (2026-12-07, ветка `feat/lead-utm-strict-consent`, worktree `C:/dev/erythro-ai-lead-utm`, на проде ✓ — PR #524 → `main` `5671295`, Vercel site deploy)
- **Решение пользователя («да, обе»):** отправка формы и оплата не считаются согласием на cookie; UTM хранить в самой заявке.
- **Согласие (PIT-196, часть 2):** `adsConversion.ts` — Google / Meta / LinkedIn получают конверсию только после Accept. Выбора ещё нет → конверсия ждёт в памяти страницы: Accept позже на той же странице — уйдёт, Decline или уход — нет. Серверный Meta CAPI (`/api/contact`) тоже только при `accepted` (раньше — при любом, кроме `declined`).
- **Источник:** `contact_submissions` + 7 колонок (`utm_source|medium|campaign|content|term|id`, `referrer`), миграция `20261207_120000_contact_submissions_attribution` (только добавляет). Все формы `/api/contact` и платный заказ `/api/payment/create`. `utm_source` — строчными. В админке — строка «Traffic source» в карточке заявки. `payload-types.ts` руками.
- **Политика:** §4 EN/RU/HE — новый абзац (`legalPages.ts`), для CMS `scripts/patch-privacy-lead-source.ts`.
- **Ожидаемо после выкладки:** в Google Ads / GA4 / Meta / LinkedIn меньше конверсий, с прошлым периодом не сравнивать; считать заявки по базе.
- **Ограничения:** WhatsApp — только «Ref: LI»; переход `ai-audit-*` → `erythro.ai` UTM не переносит (останется реферер лендинга); `utm_id` — только пока он в адресе страницы.
- **Проверено (2026-12-07, по команде, без `.env`):** unit как CI — 54 файла, 480/480; tsc — 122 ошибки, в изменённых строках нет; ESLint изменённых файлов — новых ошибок нет (1 старая, есть и в `main`: `AuditLpPaidForm.tsx`, `window.location.href = …`).
- **Найдено попутно, не исправлено:** `<noscript>`-пиксель Meta в `AnalyticsBootstrap.tsx` срабатывает без согласия (браузер без JS); политика не упоминает серверную отправку хеша email / телефона в Meta (CAPI).
- **Прод (2026-12-07):** миграция batch 38, 7 колонок есть. `ai-audit-en` без выбора в баннере, `/api/contact` подменён в браузере (заявка не создана): в теле формы `attribution` с UTM; cookie согласия не появилась, `qualify_lead` / Ads conversion / Meta Lead / LinkedIn не ушли. Не проверено: реальная заявка с UTM, серверный Meta CAPI. Служебные строки `lp_events` с `prodtest_leadutm` не удалены.
- **CMS политики:** абзац записан EN/RU/HE (повторный `--dry` — «already has»). На живом сайте ещё старый кэш → нужен soft-save Legal — Privacy Policy в прод-админке.
- **Найдено:** до Accept на `ai-audit-*` Google получает cookieless-пинги Consent Mode (`gcs=G100`): `ccm/collect` page_view, GA4 `lp_step` / `form_start` — без cookies, но с адресом страницы и UTM. Политика §5 обещает Google «только после согласия». Запись PIT-193 «запросов к google-analytics 0» этому замеру не соответствует. Решено: запись выше.
- **Следующий шаг:** soft-save политики → реальная заявка с UTM → строка в `contact_submissions`.

## 0. Лендинг на телефоне сам прокручивается к форме (2026-12-07, ветка `feat/lp-mobile-to-form`, worktree `C:/dev/erythro-ai-consent`, git push ✓, ждёт GitHub PR)
- **Почему:** на телефоне форма `ai-audit-*` ниже первого экрана (CTA на 375×812 — 914–962 px).
- **Сделано:** `LeakLpClient.tsx` — `formScrollTop()` + один раз через 0.9 с после загрузки плавная прокрутка (< 640 px, шаг 1 формы): форма до красной кнопки над cookie-баннером. Отмена — касание, клавиша, прокрутка; с `#якорем`, `?sample=`, `?report=` не срабатывает. Финальная кнопка «Запустить аудит» на телефоне ведёт туда же (раньше — в начало страницы, форма была не видна).
- **Проверено (dev):** 375×812 EN/RU, 360×620 RU/HE — кнопка видна; 1280 и `?sample=1` — без прокрутки; `#faq` — остаётся на FAQ. ESLint 0 ошибок. Не проверено: отмена касанием, реальный телефон, PSI, tsc, unit.
- **Учесть в `lp_leave.scroll`:** после выкладки у мобильных визитов минимальный % прокрутки выше — со старыми строками не сравнивать.

## 0. Cookie-баннер: отказ соблюдается, выбор в журнале, баннер заметнее (2026-12-07, ветка `fix/cookie-decline-banner`, worktree `C:/dev/erythro-ai-consent`, PR #519 → `main` `504a46a`, PIT-196)
- **Решение:** грузить Insight Tag / GA4 без согласия для IL не стали (риск по закону, противоречит политике); сначала измеряем реальную долю Accept.
- **Сделано:** `adsConversion.ts` — после Decline формы и оплата не включают Google / Meta / LinkedIn (если выбора не было, отправка формы включает их, как раньше); `lp-events` — событие `cookie_banner` (`action`: shown / accepted / declined), миграция не нужна; `CookieConsent.tsx` (весь сайт) — текст целиком 13 px (до 1024 px ширины — короткий), две одинаковые кнопки 44 px, сильнее тень, `scroll-padding-bottom` по высоте баннера; подсказка «Scroll» на LP скрыта, пока баннер открыт; политика §4 EN/RU/HE и дата 7.12 в коде.
- **Проверено (2026-12-07, по команде):** unit 475/475 (`sitemap` падает только с живой БД в `.env`; без неё, как в CI, проходит); tsc 124, в изменённых строках ошибок нет; ESLint 0 ошибок. Dev :3220: LP EN/RU/HE (320–1440, выборочно), `/about`, `/blog`, `/contacts`: баннер 65 px на ноутбуке, 112 px на телефоне (EN). CTA на 375×812 и без баннера ниже первого экрана; RU 1366×650 — баннер закрывает нижние 9 px CTA. Decline → cookie `declined`, в `lp_events` строки shown / declined.
- **Не проверено:** сборка, реальный телефон (приложение LinkedIn, клавиатура), отправка формы после Decline в браузере (только unit). Тестовые строки `lp_events` id 83–89 (`devtest_cookie`, localhost) не удалены.
- **Найдено попутно, не исправлено:** RU LP на 768 px — пункт меню «Вопросы» наезжает на кнопку WhatsApp в шапке.
- **Доля согласия:** `select data->>'action', count(distinct visit) from lp_events where event='cookie_banner' and host like 'ai-audit-%' group by 1;`
- **Открыто:** отправка формы без выбора в баннере — исправлено в ветке `feat/lead-utm-strict-consent` (запись выше); на `ai-audit-*` нет ссылки «Настройки cookie».
- **Тёмная плашка (2026-12-07, ветка `fix/cookie-bar-dark`, в `main`):** по просьбе пользователя баннер тёмный на всех страницах и в обеих темах; проп `theme` у `CookieConsent` убран.
- **Следующий шаг:** проверка на телефоне из приложения LinkedIn. Политика §4 и дата 7.12 записаны в прод-CMS 2026-12-07 (EN/RU/HE), на живом сайте видны, soft-save не нужен.

## 0. Мобильная скорость `ai-audit-*` (2026-12-07, ветка `perf/ai-audit-lp-mobile`, worktree `C:/dev/erythro-ai-lp-perf`, на проде ✓ — PR #518 → `main` `8b1bba4`, Vercel site deploy, PIT-195)
- **Почему:** мобильный PSI 74 (у пользователя) / 81 (pagespeed.web.dev 7.12): FCP 1.7 с, LCP 4.6 с (H1), TBT 120 мс.
- **Сделано:** один `Inter()` вместо двух (весь сайт — убрана двойная загрузка 48 KB); ₪ — отдельный шрифт 2 KB вместо latin-ext 85 KB (только лендинг EN/RU); H1 въезжает без прозрачности и размытия; лендинг получает из CMS только телефон, тексты cookie-баннера и формы (HTML 971 → ~859 KB, сжатый 128 → 98 KB).
- **Проверено:** Lighthouse mobile через локальный прокси прод-страницы с теми же правками, медиана 5 прогонов: балл 79 → 83, FCP 2.1 → 1.3 с, LCP 4.15 → 3.3 с, SI 2.5 → 1.3 с, вес 931 → 774 KB. Наблюдаемый LCP = FCP.
- **Прод (2026-12-07, pagespeed.web.dev, mobile):** EN 96 / 96 / 99, RU 90 / 98, HE 77 / 99 (было EN 74–81); FCP и LCP 1.5–1.6 с, кроме HE 77 (LCP 6.0 с). HTML EN 853 KB. Шрифты EN/RU — каждый файл один раз, latin-ext нет. 375 px EN/RU/HE: без гориз. скролла; EN/HE — итоговый кадр Lighthouse в порядке.
- **Не проверено:** tsc, unit, главная `erythro.ai` глазами после смены шрифта.
- **Решение пользователя (2026-12-07):** gtag + Meta оставить как есть (PIT-108), сначала выкатить правки и посмотреть реальный балл. Если отложить их до `load`, тот же замер даёт медиану 89. `inlineCss` (CSS вшит в HTML дважды) — отдельный замер на Vercel Preview.
- **HE (2026-12-07, ветка `fix/ai-audit-lp-he-lcp`, git push ✓, ждёт GitHub PR):** LCP бывал абзацем под коротким H1 (`p.lk-rise`, opacity 0) → абзацу дан `lk-rise-lcp` (EN/RU/HE). Lighthouse через локальный прокси HE: абзац как LCP 2 из 4 → 0 из 4 прогонов, наблюдаемый LCP = FCP; CLS до 0.034 (норма < 0.1).
- **Следующий шаг:** GitHub PR (пользователь) → merge → Vercel site deploy → PSI HE 3–4 раза. gtag + Meta откладывать не нужно.

## 0. Цепочка писем после free-аудита → бесплатный разбор (2026-12-06, ветка `feat/audit-nurture` от `main` `3bd378a`, закоммичено и запушено, флаг выкл.)
- **Зачем:** заявки с `ai-audit-*` (`leak_calc`) получали одно письмо с отчётом — воркер не ставит follow-up, телефона форма не собирает. Старая free-цепочка Pro ₪390 выключена флагом.
- **Решения пользователя:** цель — бесплатный разбор 15 мин (ответ / WhatsApp); Pro ₪390 — внутри цепочки (письмо 3, P.S. письма 4); письма от основателя простым текстом, подпись Вадим / Vadym / ודים; без имени клиента; письмо 2 — PageSpeed наших проектов из портфолио; цены на правки — только после созвона; в форме короткий чекбокс-отказ.
- **Сделано (код):** `auditNurtureCopy.ts` (тексты EN/RU/HE, расписание +1/+3/+5/+7/+12 дн, 09:00–10:59 IL, без субботы), `auditNurture.ts` (cron через `/api/audit/reconcile`, остановка: ответ IMAP / клик / заказ / новая заявка / отписка / вручную в админке, письмо «горячий лид» на team@), `/api/mail/go` + `mail_clicks` (фильтр сканеров почты), one-click `List-Unsubscribe-Post` → `/api/unsubscribe`, чекбокс в `AuditLpForm` → `mail_opt_out` / `mail_notice_version`, политика §3 EN/RU/HE (`legalPages.ts`) + скрипт `scripts/patch-privacy-audit-nurture.ts`, FAQ LP, текст `/unsubscribe`, миграция `20261206_180000_audit_nurture`, `payload-types` руками, тесты `tests/int/auditNurture.int.spec.ts`. Старая free Pro → `skipped` при включённом флаге; `paid_dev` не тронут. Подробно — §10 `docs/architecture/audit-nurture-funnel.md` (+ Obsidian).
- **Проверено:** предпросмотр 15 писем (`scripts/preview-audit-nurture.ts` → `docs/design/audit-nurture-preview.html`, не коммитить) — тексты, ссылки, RTL HE во встроенном браузере. tsc — 128 ошибок = базовая линия `main`, в новых/изменённых строках нет. Vitest 7 файлов (auditNurture, auditProOffer, auditProOfferClaim, contactGuard, contactSubmit, contactNotification, auditLp) — 73/73. Dev `:3000`: RU `/lp/audit/leak/ru` 705 px — чекбокс в одну строку над юр. строкой, по умолчанию выкл., клик переключает, консоль чистая; HE 375 — rtl, чекбокс справа, новый FAQ «מה יישלח למייל שלי?», без гориз. скролла. **Не проверено:** ESLint, сборка, отправка формы (dev ходит в прод-БД без миграции — не отправляли), реальная отправка писем, IMAP-поиск, миграция не применена, CMS политики не записан.
- **Открыто:** проверка юристом (ст. 30А, «פרסומת» в теме писем 3–4).
- **Следующий шаг:** GitHub PR (пользователь) → merge → миграция к прод-БД (с разрешения) → Vercel site deploy → скрипт политики + soft-save → тестовый free-аудит на свой адрес с `AUDIT_NURTURE_ENABLED=1` → включить на проде.

## 0. Журнал воронки лендинга без cookies — `lp-events` (2026-12-06, на проде ✓ — PR #515 → `main` `3bd378a`, Vercel site deploy, PIT-193)
- **Прод (2026-12-06, встроенный браузер, баннер не принят → Decline):** `ai-audit-en` с UTM `prodtest_lpfunnel` — `POST /api/lp-event` 204, запросов к google-analytics 0; в `lp_events`: `lp_view`, `lp_step form` (один раз), `form_start`, `lp_leave` (19 с, 18%), host `ai-audit-en.erythro.ai`, utm, country, device. `ai-audit-he` — `lp_view` (`lang: he`), `lp_step`, `lp_leave`. Политика `/privacy`, `/ru/privacy`, `/he/privacy` — новый абзац и дата 6.12 (soft-save сделан). Тестовые строки (7 шт.) удалены, таблица пустая. Не проверено: `audit_submit` (реальную заявку не отправляли), мобильный UA / приложение LinkedIn, unit/tsc.
- **Почему:** 4 клика LinkedIn (`audit_il_en`) — в GA4 за 1–6.12 ноль сеансов кампании, Vercel Web Analytics в проекте выключен (API «not found»), заявок нет. На `ai-audit-*` GA4 / Vercel Analytics / LinkedIn Insight стартуют только после «Accept» → кто не нажал баннер, не виден нигде. Комментарий про «cookieless pings» в `leakLpAnalytics.ts` был неверен (исправлен).
- **Сделано:** `src/lib/lpFunnelLog.ts` — `startLpFunnel()` (в `LeakLpClient`: `lp_view`, `lp_leave` с секундами и % прокрутки, до 3 раз на скрытие вкладки) + `logLpFunnel()`; `trackLeakLp` пишет каждое событие и в журнал; `AuditLpForm` → `audit_submit` с `submission_id` (связь визита с заявкой). sendBeacon `text/plain`, код визита только в памяти страницы, без cookies/localStorage, `?preview=` не пишется, `?sample=` / `?report=` помечены `mode`. API `POST /api/lp-event` (`src/lib/lpFunnelEvent.ts`): белый список событий и ключей, только хосты `ai-audit-*` (или `/lp/audit/leak/*` на erythro.ai; localhost — только dev), боты по UA отсекаются (LinkedIn in-app браузер проходит), IP — только для in-memory лимита 120/10 мин, страна из `x-vercel-ip-country`, тип устройства по UA. Коллекция Payload `lp-events` (группа Analytics, только чтение/удаление), миграция `20261206_120000_lp_events`, `payload-types.ts` руками. Хранение 12 мес: 2% запросов чистят старше 365 дней.
- **Политика:** §4 EN/RU/HE — новый абзац про журнал, дата 2026-12-06 (`legalPages.ts`). CMS — скрипт `scripts/patch-privacy-lp-funnel.ts` (дописывает абзац к §4 из CMS, дата): **записан в прод-CMS 2026-12-06** (EN/RU/HE, дата 2026-12-06; повторный `--dry` — «already has»). Кэш прода скриптом не сброшен → нужен soft-save Legal — Privacy Policy в прод-админке.
- **Миграция применена к прод-БД (2026-12-06, с разрешения):** batch 36, только `20261206_120000_lp_events`. Старый прод таблицу не замечает.
- **Проверено на dev :3000 (против прод-БД):** LP EN с UTM `devtest_lpfunnel`, баннер — Decline: в `lp_events` 7 строк — `lp_view`, `lp_step form` (×2 — StrictMode dev), `form_start`, `lp_leave` (sec/scroll), `whatsapp_click`; UTM, device пишутся. API: неизвестное событие / плохой код визита / чужой путь / мусор → 400. Ошибок сервера нет. Тестовые строки (`host = localhost:3000`, `devtest_lpfunnel`, 8 шт.) удалены 2026-12-06 — таблица пустая.
- **Не проверено:** unit (`tests/int/lpFunnelEvent.int.spec.ts` написан, не запускался), tsc, сборка, `audit_submit` (реальную заявку на dev не отправляли), админка `lp-events` глазами, прод.
- **Как смотреть:** `select visit, event, data, utm_content, created_at from lp_events where utm_campaign='audit_il_en' order by visit, id;`
- **Следующий шаг:** soft-save политики в прод-админке → GitHub PR (пользователь) → merge → Vercel site deploy → на проде открыть объявление-ссылку без Accept и увидеть строки.

## 0. Картинка LinkedIn-объявления №1: реальный аудит mustang.erythro.ai (2026-12-05, локально, не закоммичено)
- **Зачем:** экран результата для скриншота в рекламе с реальной заметной потерей (на erythro.ai потеря 7–9% = «сайт в порядке»). Прод-форма отказала 429 (лимит 1 free-аудит / 7 дней на IP/email).
- **Локальный аудит:** QA_Auditor напрямую через Maven (без Node-сервера воркера → без записи в CMS, R2 и писем), `TARGET_URL=https://mustang.erythro.ai AUDIT_TIER=FREE REPORT_LANG=en`. Итог: score **58 (D)**, шкалы speed 63 / leads 45 / seo 65 / security 65 / ai 43, PSI mobile 63 (LCP 9.1 s) → на LP **22% / 78%**, KPI +22% / 4/4 / 57/100 / 8%.
- **Ловушка Windows:** Java 17 `Selector.open()` падает «Unable to establish loopback connection / Invalid argument: connect» (AF_UNIX-сокет в TEMP с 8.3-путём `7C77~1`). Лечится `MAVEN_OPTS=-Djdk.net.unixdomain.tmpdir=C:\dev\uds-test` (обычный ASCII-путь).
- **Код (dev-only):** `useLeakCalcFlow.ts` — `?preview=ready` принимает `&score=&speed=&leads=&seo=&security=&ai=` (в production ветка preview не выполняется). Ссылка: `localhost:3000/lp/audit/leak/en?preview=ready&site=https://mustang.erythro.ai&score=58&speed=63&leads=45&seo=65&security=65&ai=43`. Проверено во встроенном браузере 1440: экран 22% / 78%, консоль чистая. tsc не запускался.

## 0. Слайдер промо-видео на экране ожидания (2026-12-05, ветка `fix/promo-slider-black-tail`, коммит + push)
- **Проблема:** в двух последних роликах в конце пустой чёрный экран. Замер кадров (яркость 0): Rosso — с 41.93 с до конца 50.05 с (8 с), Coffee — с 13.43 с до 18.04 с (4.6 с); склейка резкая. У EMBER / ORA 60A / Consulting в конце тёмная заставка с логотипом — не пустой кадр, не трогали.
- **Сделано (`LeakPromoSlider.tsx`):** у ролика опциональный `end` (Rosso 41.75, Coffee 13.25 — запас ~0.18 с до склейки); на каждом кадре (`requestVideoFrameCallback`, rAF где нет, плюс `timeupdate` как запасной) при `currentTime >= end` — `pause()` на последнем хорошем кадре и переход к следующему (тот же `complete` в GA4, что и `onEnded`). Файлы не перекодированы — ffmpeg на машине нет, чёрный хвост остаётся в файле, но не показывается.
- **Новый ролик:** `public/videos/promo/consulting-1920x1080-en.mp4` (из AE `Consulting/Video/en/1920x1080_en_short.mp4`, 17.8 MB, 16.75 с, не сжат), label «Business Consulting», 3-м в списке (полноэкранный кадр; Coffee по-прежнему последний). Итого 5 роликов, один список для EN/RU/HE.
- **Проверено на dev :3000 (`?preview=waiting`):** RU — 3 прогона Rosso→Coffee и Coffee→EMBER, чёрных кадров 0, переключение на ~41.75 / ~13.25 с, следующий ролик играет; HE 375 — 5 точек, Consulting играет, 342×192, без гориз. скролла; консоль чистая. Заметка: в скрытой панели браузера rAF почти не срабатывает (2 раза за 1.5 с) — поэтому основной таймер `requestVideoFrameCallback`. tsc не запускался.
- **На проде (2026-12-06):** PR #511 (чёрный хвост + Consulting) и PR #513 (ссылки на кейсы) → `main` `3d957e7`, Vercel site deploy. Проверка без живого аудита (на проде `?preview=waiting` не работает): прод-чанк LP содержит новый список слайдов (слаги, «PSB Consulting» / «ORIGIN Coffee», `open_case`), CSS — `.lk-promo-link` / `.lk-promo-case`; 5 роликов `/videos/promo/*.mp4` → 200; RU/HE включены (футер LP → `/ru/privacy`, `/he/privacy`), значит слайды ведут на `/ru|he/portfolio/{slug}` — все 10 + 5 EN → 200 с верным языком. Внимание: `/portfolio/{slug}?lang=ru` на проде отдаёт EN-HTML без редиректа (не используется слайдером, но ловушка для других ссылок через `?lang=`). **Не проверено:** экран ожидания на проде глазами (нужен реальный free-аудит).
- **2026-12-06, слайды → кейсы портфолио (PR #513, на проде):** у ролика поле `slug`; весь кадр — `<a>` на `mainSiteUrlWithLang('/portfolio/{slug}', lang)`, `target="_blank"` (ожидание аудита не теряется), поверх кадра светлая плашка «название · Смотреть кейс ↗» (верхний угол начала строки, в HE справа; <480 px только «Смотреть кейс»). Стрелки / звук / точки остаются над ссылкой. GA4: `promo_video` `action: open_case`. При клике и скрытой вкладке видео на паузе, при возврате продолжает. Слаги: ember, ora-60a, psb-consulting, rosso-garage, origin-coffee (все 15 URL EN/RU/HE на проде 200). Подписи переименованы под кейсы: «Business Consulting» → «PSB Consulting», «Coffee» → «ORIGIN Coffee» (меняется и `video` в GA4). На dev ссылка выходит `…/portfolio/ember?lang=ru` — штатно для хелпера (префикс `/ru/` только когда раздел live в env). Проверено на dev :3000 `?preview=waiting`: RU 800 и HE 375 — плашка видна, клики по стрелкам/звуку/точкам попадают в кнопки, центр кадра — в ссылку, без гориз. скролла, консоль чистая. tsc не запускался.

## 0. Пример HTML-отчёта аудита сломан → статичный демо (2026-12-05, PIT-192, на проде ✓ — ветка `fix/audit-sample-static` смержена, Vercel site deploy)
- **Симптом (прод):** «Смотреть пример HTML-отчёта» на `/audit` (вкладка Free) и на `ai-audit-*` → «Не удалось завершить аудит». `GET /api/audit/report/271?k=…` → 404.
- **Причина:** демо-заявки #271 в прод-БД нет (чтение с разрешения пользователя: строки нет, в `contact_submissions` 22 строки, max id 278). 2026-12-03 она ещё открывалась — удалили вручную при чистке.
- **Сделано в коде:** `src/lib/leakLpSampleReport.ts` — статичные данные демо (score 87, шкалы 66/94/90/100/100, Lighthouse mobile/desktop — как в `public/samples/audit/free-{locale}.html`, сайт erythro.ai); `buildLeakLpSampleReportUrl` → `https://ai-audit-{locale}.erythro.ai/?sample=1`; `useLeakCalcFlow(locale)` при `?sample=1` или старой ссылке `?report=271&k=…` сразу показывает экран результата без API; «Открыть отчёт Free» → `https://erythro.ai/samples/audit/free-{locale}.html`; GA4 `lp_step` для демо не шлётся. `LEAK_CALC_SAMPLE_REPORT` удалён (других ссылок не было). Запись «Не удалять #271» ниже устарела.
- **Проверено на dev :3000:** RU 1440 `?sample=1` — экран результата (9% / 91%), ссылка Free → `free-ru.html`, запросов `/api/audit` 0, консоль чистая; HE 375 со старой ссылкой `?report=271&k=…` — rtl, без гориз. скролла, ссылка → `free-he.html`; `/audit?lang=ru` — ссылка → `ai-audit-ru.erythro.ai/?sample=1`. tsc/unit не запускались.
- **Прод (2026-12-05, встроенный браузер):** `/audit`, `/ru/audit`, `/he/audit` → ссылка `ai-audit-{en,ru,he}.erythro.ai/?sample=1`; RU 1024 и EN — экран результата (9% / 91%), «Открыть отчёт Free» → `erythro.ai/samples/audit/free-{locale}.html` (все 3 — 200), запросов `/api/audit` 0, консоль чистая, без гориз. скролла; HE 375 со старой ссылкой `?report=271&k=…` — rtl, тот же демо. Мелочь: в `free-he.html` скорость 65, на экране демо 66 (данные взяты из EN). Не проверено: tsc, unit.

## 0. LinkedIn Ads — подготовка к запуску (2026-12-04, в `main` PR #507, Vercel site deploy сделан)
- **LinkedIn по рефереру (2026-12-05, на проде ✓ — PR #509 → `main` `bb6cfd3`, Vercel site deploy):** LinkedIn выбрасывает UTM из карточек «Избранного» (берёт `og:url`). `isLinkedInTraffic` (`src/lib/linkedinInsight.ts`): при пустом `utm_source` смотрит `document.referrer` — `*.linkedin.com`, `lnkd.in`, `android-app://com.linkedin.android` → «Ref: LI» в WhatsApp на LP. UTM важнее реферера (`utm_source=fb` с LinkedIn-реферером → не LinkedIn). GA4 не трогали (видит реферер сам). Заявки аудита UTM в базу не пишут — это только про WhatsApp. Проверено: регулярка на 10 примерах (node). Не проверено: tsc, unit, браузер (реферер на dev не подделать). Прод (2026-12-05, встроенный браузер): клик по карточке аудита в «Избранном» → реферер linkedin.com, 3/3 ссылки WhatsApp с «Ref: LI»; прямой заход — 0/3. Не проверено: мобильные приложения LinkedIn.
- **Профиль основателя (2026-12-04):** сравнение с `in/donnellychris` → полный чек-лист в разделе E плана (`docs/reports/linkedin-ads-launch-plan.md`). 🔴 до запуска: «Опыт» говорит «7+ years / 15+ systems» против «15+ лет / 300+» в About; «Erythro AI» в постах; телефон в контактах ≠ WhatsApp на LP; заголовок со стеком. Кнопка «Visit my website» — Premium.
- **Прод проверен 2026-12-04 (встроенный браузер):** ai-audit-en/ru/he — «60+» вместо 230+, счётчика нет, баннер с LinkedIn Insight Tag на EN/RU/HE, консоль чистая, `lintrk` нет (ID пустые — ожидаемо); erythro.ai/privacy, /ru/privacy, /he/privacy — дата 4 декабря 2026, LinkedIn Ireland, Meta, хранение. «Ref: LI» был только в ссылке WhatsApp из FAQ: до результата аудита у шапки и плавающей кнопки пустой текст. **Исправлено в ветке `fix/linkedin-wa-ref-header`:** для LinkedIn-трафика пустой текст заменяется приветствием из FAQ (`faqWaText`) + «Ref: LI»; остальные источники — без изменений (проверено на dev EN/HE/RU, а также на `?preview=ready`). Экран результата на проде не смотрели (`?preview=ready` только на dev).
- **План и чек-лист:** `docs/reports/linkedin-ads-launch-plan.md` (копия в Obsidian `reports/`). Раздел 0 — сводный чек-лист правок до запуска.
- **Решения пользователя:** бренд **Erythro.ai** везде; 2 объявления, бюджет 6 недель (~1 050 $); счётчик скрыть до появления заказов; WhatsApp отвечает 24/7, до пары часов.
- **«15+ years / 300+ projects»:** опыт с 2011 г.; по `D:\Freelance` + `D:\Disk E\Freelance` с подпапками ≈ 340 проектов, всё для сайтов; папки-контейнеры = white-label для студий-партнёров; это нижняя граница (часть утеряна, часть — IP заказчиков, мелкие не учтены). Формулировка: «300+ web projects since 2011, many white-label for partner studios». В объявлениях — только «since 2011».
- **LinkedIn (проверено под входом пользователя):** страница компании `company/erythro-ai` (ID 146546997) есть, пользователь — админ; рекламный аккаунт Erythro.ai ID 558736738 на паузе: «Требуется способ оплаты»; второй аккаунт 558730776 остановлен, не использовать. Запись «LinkedIn Company — не сделано» ниже устарела.
- **Сделано в коде:** `LeakToolsGraph.tsx` — флаг `SHOW_COUNTER = false` прячет счётчик «Checks run 1,284,517» (заглушка) на десктопе и мобиле, viewBox десктопа 420 → 372. Проверено на dev: EN 1440, HE 375, консоль чистая. tsc не запускался.
- **Сделано в коде (2):** «230+» → «60+» во всех текстах лендинга/отчёта/калькулятора EN/RU/HE (`leakLpCopy.ts`, `auditCalcCopy.ts`, `CalcReport.tsx`, `AuditCalcFlow.tsx`; HE «מ-230» → «מ-60»). `auditLpSampleData.ts` `checks: 230` не тронут (реальные данные образца Pro). Новый ключ `waReplyNote` + `<p class="calc-hero-wa-note">` под hero-CTA результата (только ветка `!signedLoss`; мобила — `text-align: start` в `leakLp.css`); `waNote` дополнен «replies within 2 hours». Проверено на dev `?preview=ready`: EN 1440, HE 375, RU 375 (2 строки, без переполнения), консоль чистая. tsc не запускался.
- **Сделано в коде (3):** `src/lib/linkedinInsight.ts` — Insight Tag (грузится из `AnalyticsLoader` только после cookie consent и на prod-хостах), `trackLinkedInConversion` (`audit_submit` из `trackFreeAuditLead`, дедуп по localStorage `erythro:li-lead:`; `wa_click` из `bindLeakLpClickTracking`), `isLinkedInTraffic` + `withWaLeadRef` → «Ref: LI» в тексте WhatsApp на LP (`LeakLpClient`, флаг после mount — без hydration mismatch). `clearAnalyticsCookies` стирает `li_fat_id`, `li_giant`. ID пустые → всё no-op. Cookie-баннер (`translations/index.ts`) и privacy (`legalPages.ts`: раздел 4, субпроцессоры LinkedIn Ireland / Meta / Google Ads, хранение, дата 2026-12-04) обновлены в коде; tsc по этим файлам чистый. Проверено на dev: Ref: LI с `utm_source=LinkedIn` во всех 5 ссылках, без него — нет; консоль чистая. tsc не запускался.
- **CMS (прод БД, 2026-12-04):** `solution_plans_locales.disclaimer` business-automation EN/HE «₪2.000» → «₪1.666» прямым SQL (RU был верный). Revalidate вернул 401 (локальный `REVALIDATION_TOKEN` ≠ прод) → на проде старый текст до soft-save пакета в админке.
- **PIT-191:** Payload-скрипт через `tsx` с этой ветки предложил destructive schema push на прод (ESM hoisting: `PAYLOAD_DISABLE_PUSH` выставлялся после импорта config). Не подтверждено, данные целы (проверено чтением). Скрипт удалён.
- **Не сделано:** partner ID + 2 conversion ID от пользователя → `LINKEDIN_PARTNER_ID` / `LINKEDIN_CONVERSION_IDS`; GitHub PR → merge → Vercel site deploy; soft-save Legal — Privacy Policy в прод-админке (CMS уже обновлён 2026-12-04 скриптом `scripts/patch-privacy-linkedin.ts` через Payload Local API, `cross-env PAYLOAD_DISABLE_PUSH=1`; кэш прода скриптом не сбрасывается). Enterprise HE ₪6.000 — исправлен пользователем в админке. На dev баннер и /privacy EN/RU/HE с LinkedIn проверены.
- **Следующий шаг:** получить ID → вписать → коммит → push → Vercel site deploy → проверить тег в Campaign Manager.

## 0. SEO-аудит 2026-12-03 (Obsidian `audit/erythro-ai-post-fixes-seo-audit-2026-12-03.md`) — п.2 и п.3
- **Сверка отчёта с продом и GSC:** факты верны. П.1 (noindex на `ai-audit-*`) не делаем — противоречит §3.8 (LP и `/audit` индексируются, разный интент). GSC: 12 ключевых URL indexed; `ai-consultant`/`ember`/`rosso-garage` — unknown, `ai-audit-agent` — discovered (Request indexing — руками в UI). MCP `google-search-console` добавлен в Claude Code (local scope).
- **П.3 услуги — на проде ✓:** `seo.title`/`seo.description` 4 услуг × EN/RU/HE записаны в прод-CMS скриптом `scripts/fix-service-seo-israel.ts` (+ `scripts/assets/service-seo-israel-2026-12-03{,.backup}.json`; откат — тем же скриптом с бэкапом; в этой ветке). Soft-save в админке → curl 12/12: title, description, `og:title` новые.
- **П.3 /audit — ветка `feat/audit-seo-title` (worktree `C:/dev/erythro-ai-audit-seo`):** в Audit Page новое локализованное поле `seoTitle` (`<title>` отдельно от H1 `title`), миграция `20261203_120000_audit_page_seo_title` (ADD COLUMN `audit_page_locales.seo_title`, nullable), `payload-types`, загрузчик (`pickAll`, кэш `audit-page-v13-seo-title`), metadata: `seoTitle || title + " | Erythro.ai"`. Дефолт в коде (`auditPage.seoTitle`) — без «бесплатно» (это интент LP): EN «AI Website Audit: SEO, GEO & AI Visibility Check | Erythro.ai» (61), RU «AI-аудит сайта: SEO, GEO и видимость в ChatGPT | Erythro.ai» (59), HE «ביקורת AI לאתר: בדיקת SEO, GEO ונראות ב-ChatGPT | Erythro.ai» (60). CMS-поле пустое → берётся дефолт; H1 не меняется.
- **П.2 H1 главной (PIT-190, в этой ветке):** `<h1>` содержал невидимый слот с самой длинной фразой из всех локалей (всегда RU «МАСШТАБИРУЕМЫЕ СИСТЕМЫ»). Слот в `HeroSection.tsx` / `HeroMotionText.tsx` теперь пустой, текст — `data-reserve` + `before:content-[attr(data-reserve)]`. Проверено в dev (старая ветка, по команде): SSR `/` — текст H1 только фраза; 374px и 1440px — размеры H1/слота = прод; анимация и HE (rtl) ок, консоль чистая. На ветку от `main` перенесено патчем без конфликтов; после переноса не перепроверялось. PIT-190 — `docs/PITFALLS.md` + Obsidian.
- **Проверено (`feat/audit-seo-title`, по команде):** tsc — 124 ошибки и с правкой, и без (все из `main`), новых 0. Dev :3210 (`LOCALE_ROUTES=ru,he` в `.env.local` worktree): `/audit`, `/ru/audit`, `/he/audit` — 200, `<title>` и `og:title` = новые SEO title. Миграция к прод-БД **не применялась** → в логе `column audit_page__locales.seo_title does not exist`, загрузчик отдаёт статику (не кэшируется), поэтому H1 в dev был из кода, а не из CMS.
- **Миграция применена к прод-БД (2026-12-03, с разрешения):** `pnpm db:migrate` из worktree — только `20261203_120000_audit_page_seo_title` (713ms), других pending не было. Прод (старый код) колонку игнорирует, `/audit` ×3 — 200.
- **После миграции (dev :3210, против прода):** `/audit`, `/ru/audit`, `/he/audit` — H1 и description = прод (из CMS), `<title>` = новый SEO title (CMS-поле пустое → дефолт из кода).
- **Не проверено:** поле SEO title в админке глазами, заполненное CMS-значение `seoTitle`, `next build`.
- **На проде ✓:** PR #505 → `main` `963405a`, Vercel site deploy (`dpl_3LnHG6UzJdSZPVnQBwXn9LKnhCQF`). Curl (Googlebot UA): `/audit`, `/ru/audit`, `/he/audit` — `<title>` и `og:title` = новые SEO title, H1 из CMS без изменений; `/`, `/he`, `/ru` — текст `<h1>` только фраза локали («ENGINEERING FUTURE» / «הנדסת העתיד» / «Проектируем будущее»), резерв в `data-reserve`. Кэш: первый запрос после деплоя `BYPASS`, дальше `HIT`, без `Set-Cookie`.
- **Не проверено:** поле SEO title в админке глазами; hero глазами после деплоя.
- **Следующий шаг (GSC, руками):** Request indexing для `/audit` ×3, 12 URL услуг и 4 кейсов портфолио; переотправить sitemap (в GSC 180, живой 183).

### П.4 — ветка `feat/seo-audit-p4` (тот же worktree, от `main` `963405a`)
- **FAQPage в блоге (код):** `src/lib/blogBodyFaq.ts` — `faqItemsFromBlogBody`: в теле статьи H2 «FAQ / Вопросы и ответы / Частые вопросы / שאלות נפוצות / שאלות ותשובות» → H3 = вопрос, абзацы/списки до следующего H3/H2 = ответ. `blog/[slug]/page.tsx`: CMS-поле `faq` в приоритете, иначе FAQ из тела на языке страницы → `FaqJsonLd`. Видимая страница не меняется, CMS не трогали (в поле `faq` ссылки в ответах потерялись бы). Read-only прогон по прод-CMS: 5 статей (#23–#27) × EN/RU/HE — 15/15 находят FAQ, 4–7 вопросов. Регулярка без `\b` (после кириллицы/иврита не работает).
- **Title (код):** `/about` и `/contacts` — новый `seoTitle` в `aboutPage.ts`/`contactsPage.ts` (H1 `title` не меняется), без дубля бренда; `/blog` — `blogUi.metaTitle`; `/portfolio` — `PORTFOLIO_SEO`. 43–59 симв., с гео/специализацией. Тест `localeBlog.int.spec.ts` обновлён под новый Title блога.
- **Description статей (прод-CMS ✓):** `scripts/fix-blog-seo-description.ts` + `scripts/assets/blog-seo-description-2026-12-03{,.backup}.json` — 10 самых длинных (161–211 → 121–155): #27 ×3, #25 ×3, #26 EN, #23 EN, #24 RU, #1 HE (был обрезанный абзац с «…»). Перечитано из БД; `seo.title` 18/18 без изменений. 42 описания на 156–160 симв. не трогали. Кэш блога не сброшен (хук из скрипта без request scope) → нужен soft-save любой статьи.
- **Проверено (по команде):** tsc — 124, по файлам = `main`, новых 0. Unit: новый `tests/int/blogBodyFaq.int.spec.ts` + `localeBlog` (2 ожидания Title обновлены) + `localeStaticPages` — 29/29. Dev :3210: 12 Title (`/about`, `/contacts`, `/blog`, `/portfolio` × EN/RU/HE) = новые, `og:title` = title, H1 прежние; FAQPage — 15/15 версий статей #23–#27 (язык страницы, 4–7 вопросов, `@id` = URL страницы + `#faq`), видимый FAQ на месте; статья без FAQ — без FAQPage; новые description статей видны.
- **Побочный эффект:** у статей #1, #23–#27 сдвинулся `updatedAt` → на странице «Обновлено 3 декабря 2026» и `dateModified` в JSON-LD.
- **Не проверено:** прод. Не закоммичено.

## 0. Удалён код старых LP (audit-*, leak-*) + RSS блога по языкам (2026-12-03, ветка `chore/old-lp-cleanup-rss`)
- **Удалено (после 301 до этого кода никто не доходил):** страницы `/lp/audit/{locale}` (старый free) и `/lp/audit/calc/{locale}` (калькулятор), `AuditCalcClient`, `AuditCalcFlow` (~1000 строк), папка `components/audit/_backup_dark` (неиспользуемая копия старого дизайна калькулятора — компилировалась tsc и импортировала `AuditCalcFlow`; есть в истории git), `ogImageForLeakCalc` + `public/images/og/leak-calc-{en,ru,he}.jpg`, `auditLpLanguageAlternates`, `buildLeakCalcResultsUrl` / `buildLeakCalcSampleReportUrl`, `AUDIT_LP_HOST_BY_LOCALE`, тексты `aiDescription` (JSON-LD старых LP с хостами audit-*/leak-*). `displayDomain` перенесён в `src/lib/displayDomain.ts` (его использует лендинг ai-audit).
- **`auditLp.ts`:** продукты LP — только `pro`, `diagnostic` (`free`, `calc` убраны из типа и `AUDIT_LP_HOSTS_BY_PRODUCT`). Старые хосты — в `RETIRED_LP_HOSTS` (`audit-{en,ru,he}`, `audit-rus`, `leak-{en,ru,he}`) + `retiredLpLocaleFromHost`: proxy по нему делает 301 (как было), `/api` на них отвечает (noindex, тот же lead channel: audit-* → `meta_ads`, leak-* → `leak_calc`), остаются в `AUDIT_LP_ALL_HOSTS` (Turnstile/аналитика). `/_next` на старых хостах теперь тоже 301 (страниц нет). `AuditLpClient` — только платные LP (всегда `AuditLpPaidForm`).
- **Не трогали:** `auditCalcCopy.ts` (~200 ключей выглядят неиспользуемыми, но есть динамический доступ — чистить только с tsc), `auditLpCopy` (free-бандл: его тексты использует форма `AuditLpForm` на ai-audit), `leak_calc` в CMS, хосты в inline-скриптах (`sitePrefs` bootstrap, splash, analytics — общие шаблоны), воркер (`LEAK_CALC_HOSTS`, ветка писем калькулятора — VPS).
- **RSS по языкам:** EN `/blog/rss.xml` — как было (маршрут вне `[locale]`, вывод тот же; общий билдер `src/lib/blogRss.ts`). Новое: `/ru/blog/rss.xml`, `/he/blog/rss.xml` (`[locale]/blog/rss.xml/route.ts`) — только переведённые посты (как индекс блога этого языка), ссылки `/ru|he/blog/{slug}`, `<language>`, заголовок/описание канала на языке. Пути с точкой минуют proxy, поэтому маршрут сам проверяет флаг/раздел: язык не live → 404, `/en/blog/rss.xml` → 308 на EN-ленту. `localeProxyDecision` пропускает `/ru|he/blog/rss.xml` при живом блоге (`LOCALIZED_FILE_PATHS`). `<link rel=alternate type=application/rss+xml>` на `/ru/blog`, `/he/blog` — лента своего языка (EN без изменений); markdown-версия индекса блога — тоже. `llms.txt` не меняли (там EN-лента).
- **Тесты обновлены:** `auditLp.int.spec.ts`, `localeProxy.int.spec.ts`, `localeBlog.int.spec.ts`.
- **Не проверено (по AGENTS.md — только по команде):** unit, tsc, ESLint, сборка. Для этой ветки tsc и сборка особенно желательны (удаление ~4600 строк).
- **Следующий шаг:** GitHub PR (CI и Vercel build — первая проверка tsc/сборки) (пользователь) → merge → Vercel site deploy → прод: `audit-ru`/`leak-ru` 301 как раньше, `audit-pro-ru`, `audit-diag-he`, `ai-audit-*` 200, `/ru/blog/rss.xml`, `/he/blog/rss.xml` 200 с переведёнными постами, `/blog/rss.xml` без изменений.

## 0. 301 audit-* → ai-audit-* (2026-12-03, в `main`)
- **Сделано (`src/proxy.ts`):** старый бесплатный LP `audit-{en,ru,he}.erythro.ai` и алиас `audit-rus` — тот же 301, что у `leak-*`: любой путь → `https://ai-audit-{locale}.erythro.ai/` + исходный query (`utm_*`, `gclid`), `noindex, nofollow`; `/api/`, `/_next/` остаются. `audit-pro-*`, `audit-diag-*` без изменений. Тест в `localeProxy.int.spec.ts`.
- **Google Ads (со слов пользователя):** Final URL на `audit-*` есть в 3 старых Search-кампаниях от 19.10.2026 (+1 удалённая тестовая); активных кампаний нет — все 7 рабочих на PAUSED. Перед включением любой из них — поменять Final URL на `ai-audit-*` (301 подстрахует, но лишний редирект в Ads нежелателен).
- **Зачистка (§3.8):** на проде ссылок на `audit-*` / `leak-*` нет — 180 URL из sitemap, `llms.txt`, `robots.txt` чистые; в sitemap LP-хостов и не было. В коде поправлены только подсказки полей меню в админке (`Header.ts` + `payload-types.ts`: пример `ai-audit-ru`, `audit-diag-he` вместо `audit-ru`, `diag-he`) и комментарий `isIndexableAuditLpProduct`.
- **Не трогали (мёртвый код, отдельная задача по желанию):** страницы старых LP `/lp/audit/{locale}`, `/lp/audit/calc/{locale}`, `AuditCalcFlow`, `auditCalcCopy` (текст с хостами leak-*), хосты в `AUDIT_LP_HOSTS_BY_PRODUCT` / bootstrap-скрипте локали — после 301 до них не доходят; `leak_calc` в CMS.
- **Не проверено (по AGENTS.md — только по команде):** unit, tsc, ESLint.
- **Прод (smoke 2026-12-03):** `audit-ru/?utm_source=…&utm_campaign=…&gclid=…` → 301 `ai-audit-ru/` с тем же query → 200; `audit-he/?utm_campaign=…` → 301 `ai-audit-he/`; `audit-en/`, `audit-en/terms` → 301 `ai-audit-en/`; все `noindex, nofollow`. `audit-rus` — ENOTFOUND (в DNS его нет и не было, правило в proxy — на всякий случай). `leak-ru` 301 как раньше; `ai-audit-ru|he` 200 индексируются; `audit-pro-ru`, `audit-diag-he` 200 noindex без изменений; `/audit?utm_campaign=search_ru` → 307 `ai-audit-ru`; `/ru/audit` 200.
- **Следующий шаг:** нет; перед включением старых Search-кампаний — Final URL на `ai-audit-*`.

## 0. 301 leak-* → ai-audit-*, письмо команде без «leak», стрелки блога (HE), H1 /audit по центру (2026-12-03, в `main` PR #502)
- **301 (`src/proxy.ts`):** `leak-{en,ru,he}.erythro.ai`, любой путь → `301` на `https://ai-audit-{locale}.erythro.ai/` с исходным query (`utm_*`, `gclid`, а также `?report=&k=&rev=&clients=` из старых писем — лендинг ai-audit открывает тот же отчёт), `X-Robots-Tag: noindex, nofollow`. `/api/` и `/_next/` на leak-* не трогаем — открытая старая страница может досабмитить форму. `audit-*` (старый free) **не** редиректим — не просили; `audit-pro-*`, `audit-diag-*` без изменений. Тест в `localeProxy.int.spec.ts`.
- **Перед Vercel site deploy:** проверить в Google Ads Final URL на `leak-*` и перевести на `ai-audit-*` (301 — страховка, план §3.8).
- **Письмо команде о заявке на аудит (`contactNotification.ts` `buildContactEmail`):** для заявок с ai-audit-* тема «Erythro.ai free AI audit AUD-…» (было «leak calculator»), `Source: ai_audit_lp`, `Lead channel: ai_audit_lp` (в CMS значение по-прежнему `leak_calc` — без миграции), Note «Free AI audit only…». Клиентское письмо воркера для ai-audit уже было без «leak» (`mail.js`, ветка `aiAuditLp`); ветку «leak calculator» в воркере не трогали — после 301 новых заявок с leak-* нет (VPS worker redeploy не нужен).
- **Не трогали:** в админке раздел «Leak Calculator» (`contactSubmissionSources.ts`) и значение `leak_calc` в CMS.
- **Блог, иврит:** «עוד →» в карточках → «עוד ←» (стрелка слева от слова, hover влево; `BlogIndexBody.tsx`); там же и в пустом списке. Заодно те же жёсткие стрелки: связанные ссылки в статье → `←`, «назад в блог» → `→` (`BlogPostBody.tsx`), пагинация «предыдущая →» / «← следующая» (`BlogPagination.tsx`). EN/RU без изменений.
- **Портфолио, canonical — оставляем (решение пользователя 2026-12-03):** на проде все 33 URL кейсов — canonical на себя, `x-default` = EN, `<html lang>`/`og:locale` по языку URL.
- **Хаб `/audit` — доработку не делаем (решение пользователя 2026-12-03):** `/audit`, `/ru/audit`, `/he/audit` — страница запуска аудитов, остаётся как есть. Правка: H1 «AI-аудит сайта и AI Visibility» по центру (`AuditBody.tsx`: `text-center` на H1, `items-center` на header; на всех ширинах и языках). LP (`AuditLpClient`) этот H1 не использует.
- **Не проверено (по AGENTS.md — только по команде):** unit, tsc, ESLint, сборка, браузер (стрелки на `/he/blog`, 375 px).
- **Прод (smoke 2026-12-03):** `leak-ru/?utm_campaign=…&gclid=…` → 301 `ai-audit-ru/` с тем же query; `leak-he/?report=271&k=…&rev=…` → 301 → 200 на ai-audit-he с отчётом; `leak-en/privacy` → 301 `ai-audit-en/`; все с `noindex, nofollow`. `ai-audit-ru` 200 (индексируется), `audit-pro-ru`, `audit-ru` — 200 noindex, как раньше. H1 `/audit`, `/ru/audit`, `/he/audit` — `text-center`, по центру на 375 px и 1440 px. `/he/blog`: «עוד ←» (стрелка слева от слова), пагинация «הבא ←», в статье связанные ссылки `←`, «→ כל הפוסטים»; `/ru/blog` «подробнее →» без изменений.
- **Следующий шаг:** нет; Google Ads Final URL на `leak-*` — проверить пользователю (301 подстрахует).

## 0. Locale URL routing — Фаза 7: ссылки в письмах (2026-12-02, в `main` PR #498)
- **Сделано:** общий `siteUrlInLocale` (`localeRoutes.ts`) — префиксный URL, если версия живая, иначе EN + `?lang=`; `mainSiteUrlWithLang` (LP) — через него. Письма оффера Pro (`auditProOffer.ts`): ссылка оплаты промо → `/ru|he/order/audit-pro-ads?t=…`, услуги/главная/CTA `paid_dev` и логотип/«erythro.ai» → язык письма. Подпись подтверждения заявки (`contactNotification.ts`, и после оплаты) — «URL: https://erythro.ai/ru|he». EN и флаг off — как было.
- **Не меняли:** ссылки на отчёт (`/audit/report/{id}`) и отписку (`/unsubscribe`) — служебные пути, EN + `?lang=`; примеры отчётов `/samples/…`; уведомление команде; воркер аудита (VPS) — его письмо ведёт на страницу статуса отчёта, CTA тарифов в HTML-отчётах остаются `/order/{slug}?lang=…` (перевод — отдельное решение, нужен VPS worker redeploy).
- **Риск:** после Фазы 7 откат флага ломает ссылки `/ru|he/…` в уже отправленных письмах — откатывать только с редиректом на EN + `?lang=`. Подробно — план §4 «Фаза 7 — как устроено» (+ Obsidian).
- **Тесты:** новый `tests/int/localeEmails.int.spec.ts`; старые тесты писем не менялись (флаг выключен, как в unit CI).
- **Проверено (2026-12-02, по команде):** unit как CI 447: 446 ✓, 1 ✗ — `sitemap.int.spec.ts` падает так же на чистом `main` (локально тест ходит в прод-БД и ловит гонку CMS / статический сид после PIT-189; в CI без БД проходит) — не от фазы; тесты писем и locale 51/51 ✓; tsc 128 = 128, набор ошибок как в `main`; ESLint — новых нет. Письма всех видов × en/ru/he отрисованы с флагом — ссылки как задумано; цели ссылок на проде — 200 в своём языке, промо без токена 404. Таблица — план §4 «Фаза 7».
- **Не проверено:** сборка; реальная отправка писем; промо `/ru|he/order/audit-pro-ads` с валидным токеном (по коду гейт от языка не зависит).
- **Найдено, не от фазы:** `tests/int/sitemap.int.spec.ts` нестабилен локально при доступе к прод-БД.
- **Прод (2026-12-02):** PR #498 → `main` `4fe53bc`, Vercel site deploy. Smoke: LP → главная/privacy/terms/accessibility/хаб — `ai-audit-ru|he` → `/ru|he`, `/ru|he/privacy`; `audit-*`, `audit-pro-*`, `audit-diag-*` RU/HE → `/ru|he`, `/ru|he/audit`, `/privacy`, `/terms`, `/accessibility` в префиксе, EN → `?lang=en`; `/ru|he/order/success|cancel` — свой `lang`, canonical и `og:url` на себя, noindex; регрессии нет: главные, хаб, тарифы, about/contacts/services/portfolio/blog/legal RU/HE — 200, canonical на себя, hreflang ×4; 308 (`/en/audit`, `audit-manual`, алиас) в языке URL; `/ru/audit/report/1` 404; рекламный редирект → `ai-audit-ru|he`; sitemap 180 / 720; `llms.txt`, markdown ✓. Письма на проде не отправляли — проверить на первом реальном RU/HE письме (логотип и ссылки → `/ru|he/…`).
- **Следующий шаг:** через 1–2 недели — GSC Coverage / hreflang (Фаза 8).

## 0. Homepage case studies — view-all: справа от заголовка / под слайдером (2026-12-02, ветка `fix/case-studies-view-all-placement`, worktree `C:/dev/erythro-ai-cases-link`)
- **Запрос:** заголовок и субзаголовок по центру; на десктопе «Все проекты» справа, на уровне субзаголовка; на мобильном (<768) — под слайдером.
- **Сделано:** `CaseStudiesSection.tsx` — от `md` (768) шапка блока = grid из 3 колонок (`minmax(7.5rem,1fr) auto minmax(7.5rem,1fr)`): H2 + subtitle по центру в средней колонке, ссылка в end-колонке на строке субзаголовка (baseline), в RTL зеркально (слева). До 768 заголовок по центру, ссылка — отдельный слот под слайдером по центру (`md:hidden`, `py-2` для тапа), плавно появляется в мобильном GSAP-твине. Одна разметка ссылки (`renderViewAll`) в двух слотах; скрытый — `display:none`. Admin hint `viewAllProjects` в `CaseStudies.ts` + `payload-types.ts` (dev перегенерировал). Тексты не менялись.
- **Проверено глазами (dev, `LOCALE_ROUTES=ru,he`):** `/`, `/ru`, `/he` × 1440 / 1024 / 768 / 375 — заголовок/субзаголовок по центру слайдера, ссылка на baseline субзаголовка у края слайдера (HE — слева), на 375 по центру под слайдером; горизонтального скролла нет; pin `cases-pin` и snap на 1440 работают.
- **Не запускали:** tsc / ESLint / тесты / сборку. Первый вариант (заголовок слева) — коммит `6f71898`, запушен; центрирование — следующим коммитом.
- **Следующий шаг:** push центрирования → GitHub PR (пользователь) → merge → Vercel site deploy → глазами на проде.

## 0. Homepage case studies — centered title + smaller view-all (2026-12-02)
- **Запрос:** заголовок по центру; ссылка «Все проекты» мельче; под субзаголовком.
- **Сделано:** `CaseStudiesSection.tsx` — стек H2 → subtitle → compact link; `VIEW_ALL_COMPACT`; translations укорочены; admin hint в `CaseStudies.ts`.
- **Следующий шаг:** push в PR #497 → merge → Vercel site deploy → глазами `/`, `/ru`, `/he`.

## 0. Homepage case studies — view-all beside title (2026-12-02)
- **Было:** заголовок блока прижат к краю pinned-стека (title + subtitle + баннер + CTA снизу); «Смотреть все проекты» отдельной строкой под видео.
- **Сделано:** `CaseStudiesSection.tsx` — CTA маленькой ссылкой в одной строке с H2 (`justify-between`, logical start/end); под баннером ссылки нет; `lg:pt-20`; GSAP без отдельного `linkRef`.
- **Git / прод:** PR #496 → `main` `cf98961`.
- **Следующий шаг:** follow-up выше (центр + мельче).

## 0. Audit hub SEO + LP locale links + return canonical (2026-12-02)
- **1. HE/RU SEO (CMS `audit-page`):** HE title — убран двойной пробел после удаления «בחינם» → `ביקורת אתר AI וכלי נראות AI`; HE metaDescription — пробел перед `:` убран; RU title — `AI аудит` → `AI-аудит` (как в description). Скрипт `scripts/fix-audit-page-seo-spaces.ts` (уже прогнан). Статический fallback в `auditPage.ts` приведён к тем же HE-строкам.
- **Кэш прода:** `POST /api/revalidate` из скрипта → 401 (локальный `REVALIDATION_TOKEN` не совпадает с Vercel). **Нужен soft-save** Audit Page в Production admin (или revalidate с прод-токеном). Сам кэш не истечёт: `unstable_cache` хаба без `revalidate`, только тег — ISR раз в час перерисует HTML со старыми данными. **Сделано (2026-12-02 12:13):** soft-save → прод проверен: HE title/`og:title`/H1 `ביקורת אתר AI וכלי נראות AI`, HE description `ביקורת אתר AI: בדיקת…`, RU title/H1 `AI-аудит сайта и AI Visibility`; EN без изменений.
- **2. LP → локализованные home/privacy/terms:** `mainSiteUrl` → `mainSiteUrlWithLang` в `AuditLpClient`, `AuditLpForm`, `AuditLpPaidForm`, `AuditCalcFlow`, `AuditCalcClient`, `LeakLpClient` (ai-audit-*). Samples/reports по-прежнему EN-URL через `mainSiteUrl`. Тесты в `localeAuditOrder.int.spec.ts` дополнены.
- **3. `/order/success|cancel`:** self-canonical + `og:url` через `absoluteLocaleUrl` (язык URL), больше не наследуют главную из layout.
- **Docs:** `locale-url-routing.md` (+ Obsidian) — LP legal/home и return canonical отмечены как добитые после Фазы 6.
- **Не проверено:** unit/tsc/build/браузер (по AGENTS — только по команде).
- **Следующий шаг:** новый GitHub PR из `feat/locale-routes-phase-6` (пользователь; PR #493 уже смержен) → merge → Vercel site deploy → smoke LP `ai-audit-ru/he` (logo/privacy → `/ru|/he/…`) и `/ru/order/success` canonical на себя.

## 0. Locale URL routing — Фаза 6: audit + order (2026-12-02, в `main` PR #493)
- **Решение пользователя:** Фаза 6 на текущем хабе `/audit`; доработка хаба и 301 `audit-*`/`leak-*` → `ai-audit-*` — отдельными задачами (предусловия плана сняты).
- **Сделано:** `/ru|he/audit`, `/ru|he/order/{slug}`, `/ru|he/order/success|cancel` — живые при флаге; хаб SSR на языке URL (как about), checkout — язык URL важнее `?lang=`/cookie, `locale` в формах и оплате = язык URL; возврат с оплаты → `/ru/order/success`; ссылки хаб → тариф, главная → тарифы/хаб, шапка, консультант, LP → хаб (`mainSiteUrlWithLang` — префикс вместо `?lang=`) — в языке URL; sitemap/hreflang/markdown/`llms.txt`. `/audit/report/{id}` остаётся EN-URL (служебный путь, `/ru/audit/report/…` → 404). Попутно: ранняя аналитика Ads/Meta на `/ru|he/order`, `/ru|he/audit` (без этого конверсии ждали бы согласия). Подробно — [`locale-url-routing.md`](../architecture/locale-url-routing.md) §4 «Фаза 6 — как устроено» (+ Obsidian).
- **Тесты:** новый `tests/int/localeAuditOrder.int.spec.ts`; обновлены 7 старых locale-тестов (`/audit`, `/order` были примером «неготового» раздела).
- **Проверено (2026-12-02, по команде):** unit как CI 49 / 437 ✓; API 3/3 ✓; tsc 128 = 128; ESLint — новых ошибок нет; `next build` off и `ru,he` ✓ (после сборки — привычный `SecurityFatalError`); флаг off vs прод — 17 адресов `/audit`, `/order/*` идентичны; флаг on — хаб/тарифы RU/HE (язык, canonical, hreflang, JSON-LD, ссылки), 308 в языке URL, success/cancel, sitemap 180, `llms.txt`, markdown, рекламный редирект, LP → `/ru|he/audit`, inline-аналитика; браузер — клики хаб → тариф, приоритет URL над cookie, переключатель RU → HE, 375 px HE, консоль пустая. Таблица — в плане §4 «Фаза 6».
- **Прод (2026-12-02):** PR #493 → `main` `5e4fa2d`, Vercel site deploy. Smoke ✓: sitemap 180 / 720 `xhtml:link`; хаб и тарифы RU/HE — `lang`/`dir`, canonical на себя, hreflang ×4, `og:locale`, JSON-LD, ссылки в префиксе; 308 в языке URL, `/ru/audit/report/1` 404; success/cancel RU/HE; markdown (API и через proxy), `llms.txt`; рекламный `/audit?utm_campaign=…_ru|he` → `ai-audit-ru|he`; LP `audit-pro-ru` / `audit-diag-he` → `/ru|he/audit`; браузер `/he/audit` → «מחירים» → `/he/order/audit-pro` → переключатель → `/ru/order/audit-pro`, консоль пустая. Таблица — в плане §4 «Фаза 6», строка «Прод».
- **Не проверено:** реальная оплата/возврат с Grow/Make на `/he/order/success`, отправка форм, gtag/Meta на проде. **Решение пользователя (2026-12-02):** тестовой оплатой не проверяем (на проде Grow без test mode, локально ключей Grow/Make нет), реальных оплат ещё не было — разбираем при первой проблеме. Открытый вопрос: берёт ли сценарий Make `successUrl` / `cancelUrl` из запроса сайта или там вписаны фиксированные `/order/success` (тогда RU/HE вернутся на EN-URL, текст по cookie — не поломка).
- **Добито после фазы (см. запись выше):** LP home/privacy/terms → `mainSiteUrlWithLang`; success/cancel self-canonical.
- **Ожидаемо (по плану):** `/order/{slug}` (EN-URL) с cookie `ru` — RU-текст при `lang="en"`; боты без cookie получают EN. Пересмотреть в Фазе 8.
- **GSC (2026-12-02):** `/sitemap.xml` переотправлен (ресурс `https://erythro.ai/`, аккаунт по умолчанию встроенного браузера, без `/u/1/`) → «Успешно», 180 страниц (было 163).
- **Следующий шаг:** Фаза 7 (ссылки в письмах). Через 1–2 недели — GSC Coverage / hreflang (Фаза 8).

## 0. Portfolio — English H1 and case labels on /ru, /he (2026-12-02, в `main` PR #492)
- **Было (найдено при Фазе 4):** на индексируемых `/ru|he/portfolio` H1 «PORTFOLIO» и подзаголовок «Projects built end-to-end», в шапке кейса метки «Category / Date / Stack / Client» — по-английски (зашиты в компонентах).
- **Сделано:** `PortfolioSection.tsx` — `PORTFOLIO_HEADING`: ПОРТФОЛИО / Проекты под ключ, תיק עבודות / פרויקטים מקצה לקצה (как title/OG страницы); `ProjectHero.tsx` — `META_LABELS`: Категория / Дата / Стек / Клиент, קטגוריה / תאריך / טכנולוגיות / לקוח; ключ строки и `forceLtr` для стека — по `id`, не по английской метке. EN без изменений. Остальные строки компонентов портфолио уже были переведены.
- **Не проверено (решение пользователя — без проверок):** ни unit/tsc/ESLint, ни сборка, ни браузер.
- **Следующий шаг:** GitHub PR (пользователь) → merge → Vercel site deploy → глазами `/ru/portfolio`, `/he/portfolio`, кейс на RU/HE (H1, метки, RTL, 375 px), EN без изменений.

## 0. Blog — empty list cached after a DB error (PIT-189, 2026-12-02)
- **Найдено при проверке PIT-188 (старое):** `fetchPublishedBlogPosts` при ошибке БД возвращает `[]`, а `unstable_cache` (`revalidate: false`) хранит его навсегда — как было с site-content до PIT-186. Локально после «remaining connection slots» на сборке RSS стал пустым и markdown блога — «статей пока нет», страницы при этом полные (другой бандл — другой ключ кэша). Прод сейчас в порядке (RSS 25).
- **Сделано:** `src/lib/blogCms.ts` — лоадер бросает при ошибке БД; `getCachedPublishedBlogPosts` ловит и отдаёт `[]` только на текущий запрос (не кэшируется); ключ `blog-posts-v2-no-fallback-cache`. Тест `tests/int/blogCacheFallback.int.spec.ts` (кэш как в Next: хранит успехи, не ошибки).
- **Остальные CMS-загрузчики (2026-12-02, `fix/cms-cache-no-fallback`):** `cmsPages.ts` — `fetchPortfolioProjects` / `…Cards` / `…Categories` / `fetchServicePages` / `fetchOrderPlans` бросают при ошибке БД; общий `cachedCmsRead(load, key, fallback, label)` отдаёт статический сид только на текущий запрос; `legalPages.server.ts` — `loadLegalPage` бросает, `getCachedLegalPage` ловит (`fetchLegalPage` для прямых вызовов по-прежнему с фолбэком). Ключи кэша новые (`…-no-fallback-cache`). Пустая коллекция в CMS по-прежнему → сид (это реальный ответ, кэшируется). При проверке найдено и исправлено так же: `auditPage.server.ts` (локальная сборка со сбоем БД закэшировала статический заголовок «Free AI Website Audit…», на проде — CMS-заголовок) и `consultantKnowledge.server.ts` (знания — снапшот `live: false`, правила — дефолты). Других `unstable_cache` в `src/` нет (`getSiteContent.ts` — PIT-186). `vitest.config.mts`: алиас `server-only` → пустой модуль Next (иначе `*.server.ts` не импортируются в тестах). Тест `tests/int/cmsCacheFallback.int.spec.ts`.
- **Проверено (2026-12-02, по команде):** новый тест 6/6 ✓, на старых загрузчиках падают 5 из 6; unit как CI 48 / 424 ✓; API 3/3 ✓; tsc 128 = 128; ESLint 0 ошибок, warnings как в `main`. `next build` (`ru,he`) прошёл при реальных сбоях БД (434 ошибки «cannot connect» / «Failed query»): все фолбэки в логе «not cached», в кэше данных только ответы CMS; `next start` против прода — `/audit`, `/portfolio`, `/ru/portfolio/ember`, `/services/development`, `/he/services/ai-automation`, `/order/audit-pro`, `/privacy`, `/ru/terms`, `/he/accessibility` — идентично (до фикса `/audit` отличался заголовком из статики).
- **Git / прод (остальные загрузчики):** `0b46a99` → PR #490 → `main` `0d3533d`; Vercel site deploy (Production `success`).
- **Проверено на проде (2026-12-02):** после смены ключей кэша всё из CMS: `/audit` — title и H1 «AI Website Audit & AI Visibility Tool» (не статический «Free…»), цены — тарифы CMS (бесплатно, ₪290/₪99, ₪490, ₪2490); markdown портфолио — 11 кейсов с ORIGIN Coffee, услуги — 4; кейсы, услуги, `/order/audit-pro`, `/order/ai-smart-card`, юр. страницы (EN/RU/HE), `/blog`, `/ru`, `/about` — 200; sitemap 163 (6 тарифов); RSS 25; рекламный редирект → `ai-audit-ru`. Консоль на `/audit`, `/ru/portfolio` пустая.
- **Не проверено на проде:** консультант (знания/правила) — нужен реальный запрос в чат (вызов модели и запись сессии в БД); покрыт тестом.
- **Следующий шаг:** нет (готово). Фаза 6 — после доработки хаба `/audit`.
- **Проверено (2026-12-02, по команде):** новый тест 2/2 ✓, на старом `blogCms` падает (пустой список кэшируется); unit как CI 47 / 418 ✓; API 3/3 ✓; tsc 128 = 128; ESLint 0 ошибок (2 старых warning `any`). `next build` (`ru,he`): во время сборки запрос блога к БД упал (`Failed query … blog_posts`) — в логе «fallback not cached», в `fetch-cache` только полные списки (оба бандла по 638 КБ), пустой записи нет; `next start`: RSS 25 (в прошлый раз после такой же ошибки — 0), markdown `/ru/blog` и поста с постами, sitemap 163.
- **Git / прод:** `833196d` → PR #489 → `main` `52c09a2`; Vercel site deploy (Production `success`).
- **Проверено на проде (2026-12-02):** RSS 25; sitemap 163 / 624 `xhtml:link` (блог 30/30/30); markdown `/blog`, `/ru/blog` — 6 постов, `/he/blog/page/5` — 1, посты EN/RU с датами; все 90 адресов блога 200 + canonical на себя; `/`, `/ru`, `/portfolio`, `/he/services/development`, `/about`, `/audit` 200, рекламный редирект → `ai-audit-ru`. Браузер (свежие вкладки): `/ru/blog`, свежий пост — консоль пустая.

## 0. Blog — hydration #418 on dates near midnight (PIT-188, 2026-12-01)
- **Баг (прод, старый):** React #418 на первой странице `/blog` (EN/RU/HE) и двух самых свежих постах. `formatBlogDate` без `timeZone`: Vercel — UTC «30 ноября», браузер в Израиле — «1 декабря» (`publishedAt` 2026-11-30T23:38Z). Есть и на EN `/blog` → не от локалей.
- **Сделано (2026-12-02):** `src/lib/siteTimeZone.ts` — `SITE_TIME_ZONE = 'Asia/Jerusalem'`; `timeZone` в `formatBlogDate` (`blogPosts.ts`: список, шапка поста, markdown) и в `LegalBody` `formatUpdatedAt` (тот же риск у полных ISO-дат «обновлено»). Тест `tests/int/blogDateTimeZone.int.spec.ts` — пост PIT-188 → «December 1, 2026» / «1 декабря 2026 г.», одинаково при `TZ` UTC / Jerusalem / Los Angeles / Tokyo. PITFALLS + Obsidian обновлены.
- **Заметно для читателя:** даты постов, опубликованных 22:00–24:00 UTC, на сервере и в markdown теперь по Израилю (+1 день против прежнего SSR); в браузере в Израиле — как и раньше.
- **Проверено (2026-12-02, по команде):** новый тест в `TZ=UTC` (как CI) 3/3 ✓; на старом `formatBlogDate` тот же тест падает (`'November 30, 2026'` вместо `'December 1, 2026'`) — ловит баг; unit как CI в UTC 46 / 416 ✓; tsc 128 = 128, в изменённых файлах 0; ESLint чистый. `next build` (`ru,he`) и `next start` в `TZ=UTC` (как Vercel; конфиг `locale-p2-start-utc` в `.claude/launch.json`): SSR `/blog`, `/ru/blog`, `/he/blog` — «December 1, 2026» / «1 декабря 2026 г.» / «1 בדצמבר 2026» (прод со старым кодом — «30 ноября»). Браузер в `Asia/Jerusalem`, каждая страница в свежей вкладке: `/blog`, `/ru/blog`, свежий пост `/he/blog/…ora-60a`, `/ru/privacy` («Последнее обновление: 25 ноября 2026 г.») — консоль пустая (на проде на этих страницах #418).
- **Git / прод:** `46bd243` → PR #488 → `main` `201c6b7`; Vercel site deploy (Production `success`).
- **Проверено на проде (2026-12-02):** HTML `/blog`, `/ru/blog`, `/he/blog`, свежий пост EN/RU — «December 1, 2026» / «1 декабря 2026 г.» / «1 בדצמבר 2026» (было «30 ноября»), PRERENDER; markdown `/ru/blog` — «1 декабря»; RSS 25. Браузер (`Asia/Jerusalem`), каждая страница в свежей вкладке: `/blog`, `/ru/blog`, `/he/blog/…ora-60a`, `/ru/privacy` — консоль пустая (до фикса — #418).
- **Следующий шаг:** нет (готово).

## 0. Locale URL routing — Фаза 5: блог (2026-12-01)
- **Сделано:** `LOCALIZED_SECTIONS` += `/blog`; индекс, пагинация и посты SSR'ят язык URL (`pathLocale`); новый `src/lib/blogLocale.ts` — переводы постов (§3.7: свой title + своё тело; без перевода → 404, без hreflang/sitemap) и пагинация по языку (RU/HE считают только свои посты); общий индекс `blogIndexRoute.tsx` + `blogMetadata.ts`; JSON-LD `BlogPosting`/`Breadcrumb`/`Blog` — URL и язык версии + `workTranslation`/`translationOfWork`; ссылки карточек/пагинации/«назад»/связанных и **внутри текста статей** (Lexical) → язык URL, LP `ai-audit-*` → язык UI; sitemap по переводам постов и страниц; markdown; `llms.txt` + Blog. RSS остаётся EN. Подробно — [`locale-url-routing.md`](../architecture/locale-url-routing.md) §4 «Фаза 5 — как устроено» (+ Obsidian).
- **Данные (read-only выборка CMS):** все 25 опубликованных постов переведены на EN/RU/HE → при включённом флаге живы все `/ru|he/blog/*`, по 5 страниц индекса.
- **Проверено (2026-12-01, по команде):** unit как CI 45 / 413 ✓ (новый `localeBlog` — 16; 2 старых теста `localeProxy`/`localeLink` держали `/blog` за «неготовый» раздел — обновлены); API 3/3 ✓; tsc 128 = 128 (как `main`); ESLint 0 ошибок. `next build` off: EN `/blog`, `/blog/page/2`, `/blog/page/5`, 4 поста против прода — идентично (title, canonical, og/twitter, JSON-LD, H1, HIT), markdown байт-в-байт, RSS 25. `next build` `ru,he`: 231 страница (посты 75, пагинация 12); RU/HE 200 HIT, язык URL, canonical на себя, hreflang ×4, JSON-LD с переводами, ссылки текста статей → `/ru/portfolio`, `ai-audit-ru`; 404/308 ✓; sitemap 163 / 624 `xhtml:link`; markdown и `llms.txt` ✓. Браузер: пагинация, клик по посту, переключатель RU → HE, EN-пост с cookie `he`, 375 px `/he/blog` — консоль пустая. Таблица — в плане §4 «Фаза 5».
- **Ловушка проверки:** `.next/cache/fetch-cache` переживает пересборки — первая сборка взяла старый список блога (23 поста вместо 25). Перед сверкой с продом: `rm -rf .next/cache/fetch-cache`.
- **Известное ограничение:** ссылка из текста поста на другой пост локализуется без проверки перевода целевого поста (сейчас переведены все).
- **Git / прод:** `42eabfb` → PR #487 → `main` `97f01be`; Vercel site deploy (Production `success`).
- **Проверено на проде (2026-12-01):** sitemap 163 URL / 624 `xhtml:link` (блог 30/30/30); все 90 адресов блога × en/ru/he — 200 PRERENDER, `lang`, canonical на себя, hreflang ×4; JSON-LD (переводы, крошки языка URL); ссылки в тексте статей → `/ru|he/portfolio`, `ai-audit-ru|he`; 404/308 ✓; RSS 25; markdown и `llms.txt` ✓; `/`, `/ru`, `/ru/portfolio`, `/he/services/development`, `/about`, `/audit` 200, рекламный редирект ✓. Браузер: `/ru/blog` ссылки в `/ru`, пост, переключатель → `/he/blog/…`. Консоль: на постах с обычной датой пустая; #418 — PIT-188 (выше).
- **Не проверено:** реальные устройства, анимации глазами (панель скрыта).
- **Следующий шаг:** GSC — переотправить `/sitemap.xml` (163). Фаза 6 (audit + order) — после доработки хаба `/audit`, по команде.

## 0. Locale URL routing — Фаза 4: services + portfolio (2026-12-01)
- **Сделано:** `LOCALIZED_SECTIONS` += `/services`, `/portfolio`; страницы `services/[slug]`, `portfolio`, `portfolio/[slug]` SSR'ят язык URL (`pathLocale`); новый `src/lib/localeContent.ts` — переводы по элементам (§3.7: кейс/услуга без своего RU/HE → 404, без hreflang/sitemap, ссылки на него с `/ru` → EN); `localePageMetadata` расширен (per-item `liveLocales`, og type/image/alt); ссылки карточек/CTA/назад-вперёд/связанных кейсов → `LocaleLink`; sitemap с переводами по элементам; markdown canonical + «Language versions»; `llms.txt` + Portfolio; FAQ JSON-LD `@id` на URL версии. Подробно — [`locale-url-routing.md`](../architecture/locale-url-routing.md) §4 «Фаза 4 — как устроено» (+ Obsidian).
- **Данные (read-only выборка CMS):** все 12 кейсов и 4 услуги заполнены на EN/RU/HE → при включённом флаге живы все `/ru|he/portfolio/*` и `/ru|he/services/*`.
- **Проверено (2026-12-01, по команде):** unit как CI 44 / 397 ✓ (новый `localeServicesPortfolio` — 15); API 3/3 ✓; tsc 128 = 128 (как `main`, 0 в изменённых файлах); ESLint — те же 8 старых ошибок, новых нет. `next build` off: 7 EN-страниц услуг/портфолио против прода — идентично (title, canonical, og/twitter, JSON-LD, H1, ссылки, HIT); sitemap 59 без ru/he. `next build` `ru,he`: RU/HE-страницы 200 HIT, язык URL, canonical на себя, hreflang, FAQ `@id`, алиас `management` → 308 в том же языке; sitemap 103 / 264 `xhtml:link`; markdown и `llms.txt` ✓. Браузер: ссылки на `/ru/portfolio` и главной `/ru` остаются в `/ru/…` (аудит/блог/order — EN), клик по карточке, переключатель → `/he/portfolio/ember`, 375 px `/he/services/development` — без гориз. скролла; консоль пустая. Таблица — в плане §4 «Фаза 4».
- **Исправлено по ходу проверки:** markdown `/ru/services` отдавал 200 (RU-индекс с EN-canonical), а HTML — 404 → теперь 404 (HTML-индекса услуг нет ни на одном языке). Проверено unit-тестом, в собранную сборку не попало.
- **Ловушки проверки:** `next build` — `SecurityFatalError` после сборки, повтор проходит (как в Фазе 0); в Git Bash `node script.mjs /path` переписывает `/path` в `C:/Program Files/Git/path` → `MSYS_NO_PATHCONV=1`; curl в Git Bash падает (`libcurl (43)`) — брать `node fetch`; при скрытой панели браузера ref-клики промахиваются (ссылка за экраном / кадр 800 px) — `scroll_to` перед кликом; vitest/payload переписывает `src/payload-types.ts` в LF (git diff пуст) — `git checkout -- src/payload-types.ts`.
- **Известное ограничение:** «подробнее» на главной ведёт на `/ru/services/{slug}` без проверки перевода конкретной услуги (сейчас переведены все).
- **Не от фазы (на проде так же):** H1 «PORTFOLIO» зашит в `PortfolioSection`, метки `Category / Date / Stack` в `ProjectHero` — английские на `/ru`, `/he`. Исправляется в `fix/portfolio-ru-he-labels` (запись вверху).
- **Git / прод:** `4c6a2ff` → PR #485 → `main` `0652b1a`; Vercel site deploy (пользователь).
- **Проверено на проде (2026-12-01):** sitemap 103 URL / 264 `xhtml:link` (32 новых RU/HE, алиаса `management` нет); все 48 страниц (индекс портфолио + 11 кейсов + 4 услуги × en/ru/he) — 200, `lang` и canonical на себя; выборочно `/ru|he/portfolio`, кейсы, услуги — PRERENDER, title на языке URL, hreflang ×4, `og:locale` + 2 alternate, кейсы `og:type article`, FAQ `@id` = URL версии, все ссылки в префиксе. 404: `/ru/portfolio/nope`, `/he/services/nope`, `/ru/services`, `/he/blog`, `/ru/audit`; 308: `/ru/services/management` → `/ru/services/enterprise-engineering`, `/en/portfolio/ember`, `/ru/portfolio/ember/`. Регрессий нет: `/`, `/ru`, `/about`, `/audit`, `/blog` 200; `/audit?utm_campaign=search_ru` → 307 `ai-audit-ru`. `llms.txt` — Portfolio по языкам; markdown через proxy: `/ru/portfolio/ember`, `/he/services/development`, `/ru/portfolio` — canonical на себя + «Language versions», `/ru/services` 404, `/services` 200. Браузер: `/ru/portfolio` — 21 ссылка в `/ru`, EN только `/audit`, `/blog`, `/order/*`; клик по карточке → `/ru/portfolio/la-scala` (назад/вперёд/«все работы»/услуга в `/ru`, аудит → `ai-audit-ru`); переключатель → `/he/portfolio/la-scala` (rtl, cookie `he`); 375 px `/he/portfolio` — rtl, без гориз. скролла; главная `/ru` — услуги и портфолио в `/ru`, EN-утечек нет. Консоль везде пустая.
- **Не проверено:** реальные устройства, анимации глазами (панель браузера скрыта).
- **GSC (2026-12-01, встроенный браузер, вход — пользователь):** ресурс `https://erythro.ai/` (доменного `sc-domain:erythro.ai` у этого аккаунта нет) → `/sitemap.xml` переотправлен → «Успешно», 103 страницы (было 71).
- **Следующий шаг:** по желанию URL Inspection `/ru/portfolio`, `/he/services/development`. Через 1–2 недели — Coverage/hreflang по `/ru/…`, `/he/…`. Фаза 5 (блог) — по команде.

## 0. Splash — hydration mismatch on inner pages ≤ 1023px (PIT-187, 2026-12-01)
- **Баг (прод):** React #418 на любой внутренней странице на ширине ≤ 1023px (и на десктопе при `?fbclid=`/`utm_*`): сервер рисует заставку, клиент в первом рендере решает «пропустить» по `matchMedia` / query → React перестраивает весь корень на клиенте (лишняя работа на мобильных).
- **Сделано:** `splash.ts` — `shouldSkipSplashForPath()` (правила только по пути) и `isSplashSkippedByBootstrap()`; `SplashHost` — флаг «гидратировано» через `useSyncExternalStore`: в рендере гидратации только правила по пути (как на сервере), сразу после — полные `shouldSkipSplashSurface()`; `SplashScreen` с `hydrating` при уже выставленном bootstrap-атрибуте ничего не делает (без `resetSplashDone`, scroll, GSAP), плашку прячет CSS до размонтирования. Поведение для пользователя то же: на мобильных внутренних и при рекламных метках заставки нет, на десктопе и на главной — есть.
- **Тест:** `tests/int/splashHydration.int.spec.ts` — `renderToString` (без query, как `force-static`) → bootstrap → `hydrateRoot`, `onRecoverableError` пуст; мобильная внутренняя, десктоп + `fbclid`, десктоп обычный (заставка остаётся), `/audit`. На старом `SplashHost` падают 2 (мобильная + `fbclid`), на фиксе 6/6.
- **Побочный эффект, найден при проверке и исправлен:** теперь гидратация сохраняет SSR-DOM → на EN-URL с ивритом из cookie закрытая панель доступности меняет `--right` → `--left` и CSS-переход протаскивал её через экран при загрузке (раньше это прятала заставка или пересоздание DOM). Фикс: закрытая `.a11y-panel` — `visibility: hidden` (с задержкой 0.5 с, чтобы закрытие анимировалось), `.is-open` — `visible` сразу. `accessibility.css`.
- **Проверено (2026-12-01, по команде):** unit 43 файла / 382 ✓; API 3/3 ✓; tsc 128 = 128 (список совпадает с `main`); ESLint — новых нет (2 старые ошибки «refs during render» в `SplashHost` есть и в `main`). `next build` (`ru,he`) + браузер: 404px `/privacy`, `/ru/about`, `/contacts` (иврит из cookie) — без #418, заставки нет, панель скрыта, гориз. скролла нет; 404px `/` — заставка показывается; 1280 `/he/privacy` — заставка показывается и завершается; 1280 `/about?fbclid=` — заставки нет, панель не пролетает; панель доступности открывается (фокус на «закрыть») и закрывается с анимацией. Консоль во всех случаях без ошибок.
- **Git / прод:** `f7f45e5` → PR #484 → `main` `2e25194`; Vercel site deploy (CSS прода содержит `visibility 0s linear .5s`).
- **Проверено на проде (встроенный браузер, каждая страница в свежей вкладке):** 404px `/privacy` (иврит из cookie), `/ru/about`, `/` — консоль пустая (до фикса на `/privacy` был #418), заставки на внутренних нет, панель доступности скрыта, гориз. скролла нет; 1280 `/he/privacy` — заставка показалась (скриншот) и завершилась; 1280 `/about?fbclid=` — заставки нет, панель не пролетает (`visibility: hidden`), консоль пустая. Мобильную заставку на главной скриншот на проде не поймал (короткая, успевает до снимка); логика главной не менялась, плашка видна на локальной сборке.
- **Следующий шаг:** нет (готово).

## 0. Locale URL routing — Фаза 3: about, contacts, privacy, terms, accessibility (2026-12-01)
- **Сделано:** разделы добавлены в `LOCALIZED_SECTIONS`; страницы SSR'ят язык URL (`pathLocale`, как главная), метаданные — `localePageMetadata.ts` (canonical на себя, hreflang/`og:locale` при > 1 версии), юр. страницы — общий `legalPageRoute.tsx`; внутренние ссылки на эти разделы (cookie-баннер, согласие форм, about/audit «Связаться», панель доступности) — через `LocaleLink`/`useLocalePath`; markdown canonical + «Language versions»; `llms.txt` — About/Contacts по языкам. Переводы RU/HE есть у всех пяти (проверено через markdown прода). Подробно — [`locale-url-routing.md`](../architecture/locale-url-routing.md) §4 «Фаза 3».
- **Проверено (2026-12-01, по команде):** unit как CI — 42 файла / 376 тестов ✓ (новый `localeStaticPages`, правлены `localeRoutes`, `localeLink`); API 3/3 ✓; tsc 128 = 128, список идентичен `main`; ESLint — 0 ошибок, 9 старых warnings (в `main` ещё 5 ошибок `no-html-link-for-pages` в `AccessibilityPanel` — ушли). `next build` off ✓: `/about`, `/contacts`, `/privacy`, `/terms`, `/accessibility` против прода — те же title/canonical/og/meta/H1/JSON-LD; `/ru/about`, `/he/privacy` 404; HIT. `next build` `ru,he` ✓: 10 новых URL 200 HIT; `lang`/`dir`, title на языке URL, canonical на себя, hreflang en/ru/he/x-default, `og:locale` + 2 alternate (EN тоже); `/ru/audit`, `/he/blog` 404; sitemap 68 URL / 72 `xhtml:link`; `llms.txt` с About/Contacts; markdown API `/ru/about`, `/he/contacts`, `/ru/terms`, `/he/accessibility` — язык URL + canonical на себя. Браузер: `/ru/about` — ссылки на contacts/privacy/terms/accessibility → `/ru/…`, прочие → EN; cookie-баннер → `/ru/privacy`, панель доступности → `/ru/accessibility`; переключатель `/ru/about` → `/he/about` (rtl, cookie `he`); `/he/privacy` 375 — rtl, без гориз. скролла; `/ru/contacts` — форма на месте, согласие → `/ru/privacy` (не отправляли).
- **Ошибка по ходу (моя, исправлена до коммита):** в `generateMarkdownForRoute` дважды объявил `urlLocale` → упали 3 файла тестов при загрузке; первый переименован в `liveLocale`.
- **Нашли (старое, не от фазы):** PIT-187 — гидратация #418 на любой внутренней странице ≤ 1023px (SplashHost: сервер рисует заставку, клиент на узком экране — нет), есть и на проде `/privacy`; на 1280 ошибок нет. Не исправлено. Ещё: `<link rel=alternate type=text/markdown>` в общем layout ведёт на главную языка (`/ru`), а не на текущую страницу — было так и на EN (`/about` → `/`). `cssImports.int.spec` иногда не укладывается в 5 с под нагрузкой полного прогона (отдельно проходит).
- **Git:** `c795fa4` + merge `origin/main` (PR #482) в `feat/locale-routes-phase-3`; конфликты только в `NOW.md` / `PITFALLS.md` (оба PIT-186 → баг заставки стал PIT-187, + Obsidian).
- **Прод (2026-12-01):** PR #483 → `main` `c43b4b3`; Vercel site deploy. Smoke: 15 URL (5 страниц × en/ru/he) — 200; `lang`/`dir`, title на языке URL, canonical на себя, hreflang en/ru/he/x-default, `og:locale` + 2 alternate, `og:url` на себя. `/ru/audit`, `/he/blog`, `/ru/services/development`, `/ru/portfolio` — 404; `/en/about` → 308 `/about`; `/ru/about/` → 308 `/ru/about`. Sitemap 71 URL (68 + 2 новых поста блога и 5-я страница пагинации — новый контент 30.11), 72 `xhtml:link`, из префиксных — только 12 живых. `llms.txt` — About/Contacts по языкам. Markdown через proxy: `/ru/about`, `/he/contacts`, `/ru/privacy`, `/he/terms`, `/ru/accessibility` — язык URL + canonical на себя, «Language versions»; `/ru/audit` 404. robots без блокировки. Браузер 1280: на `/ru/about` ссылки contacts/privacy/terms/accessibility → `/ru/…`, остальные → EN; cookie-баннер → `/ru/privacy`, панель доступности → `/ru/accessibility`; переключатель `/ru/about` → `/he/about` (rtl, cookie `he`, privacy → `/he/privacy`). Регрессий нет: `/`, `/ru`, `/he`, `/audit`, `/blog`, `/portfolio`, `/services/development` 200; `/audit?utm_campaign=search_ru` → 307 `ai-audit-ru`; `ai-audit-ru/he` 200; `leak-ru` noindex; `/admin` → Cloudflare Access.
- **Ловушка проверки:** десктопный переключатель языка (`LanguageLiquidSwitch`) раскрывает варианты анимацией (смещение ~−36/+34px); клик по ref варианта сразу после открытия попадает в саму кнопку и закрывает меню — ждать ~1 с и кликать по реальной позиции варианта.
- **GSC (2026-12-01, встроенный браузер, вход — пользователь):** `/sitemap.xml` переотправлен → «Успешно», 71 страница (было 58 от 30.11).
- **Следующий шаг:** по желанию URL Inspection для `/ru/about`, `/he/about`. Через 1–2 недели — GSC Coverage/hreflang по `/ru/…`, `/he/…`. Фаза 4 — по команде.

## 0. Blog + Portfolio — burger menu ≠ rest of site (2026-12-01)
- **Баг:** на `/blog` и `/portfolio` в бургере старое меню (КЕЙСЫ/CASE STUDIES, без Главная/Ai-Аудит/аккордеонов) и старый телефон; на `/` и `/about` — актуальный Header из CMS.
- **Причина:** list-страницы берут `getCachedShellSiteContent`; после Postgres `EAUTHTIMEOUT` лоадер вернул `defaultSiteContent`, и `unstable_cache` это закэшировал (PIT-186; номер сдвинут: PIT-185 = cookie/consultant). Full `getCachedSiteContent` остался живым.
- **Сделано:** при ошибке DB лоадеры бросают; soft-fallback только в обёртках `getCached*`; ключи кэша `site-content-v21-…`, `site-shell-content-v7-…`, `seo-settings-v2-…`. PIT-186.
- **Merge:** `origin/main` влит в `feat/locale-routes-phase-0`; конфликты в `NOW.md` / `PITFALLS.md` (оба PIT-185).
- **Не проверено:** прод после деплоя (нужен Vercel site deploy → Soft-save Header или `POST /api/revalidate`, чтобы ISR `/blog`/`/portfolio` пересобрались).
- **Git:** смержено в `main` (PR #482, `cf915ed`).
- **Следующий шаг:** Vercel site deploy (если ещё не было) → soft-save Header → сверить бургер на `/blog`, `/portfolio`, `/about`.

## 0. Cookie bar — AI consultant covered «Принять» (2026-11-30, ветка `fix/consultant-cookie-overlap`)
- **Баг (прод):** лаунчер консультанта лежал поверх «Принять» → клик открывал чат, согласие не сохранялось (PIT-185).
- **Сделано:** `--cookie-consent-h` на `<html>`; `ChatButton` / LP WhatsApp FAB поднимаются на высоту баннера.
- **Git / прод:** смержено в `main` (PR #481, `09a96f5`).
- **Проверено на проде:** клик в центр «Принять» на `/ru` 1280 → согласие `accepted`, GA `granted`, чат не открылся; кнопки баннера свободны на `/ru`, `/he` 1280/375 и `ai-audit-ru` 375.
- **Ловушка проверки:** в фоновой вкладке встроенного браузера CSS-переход `transition-[bottom]` висит на `currentTime: 0` — проверять в активной вкладке (`tabs_select`) или через `getAnimations()`.

## 0. Locale URL routing — Фаза 2: SEO-сигналы главной (2026-11-30)
- **На проде:** флаг `LOCALE_ROUTES=ru,he`; `/ru`, `/he` живые; sitemap 58; GSC переотправка + запрос индексирования; GA4 `page_language` подтверждён вживую.
- **Следующий шаг:** через 1–2 недели — GSC Coverage `/ru`/`/he`. Фаза 3 (about/contacts/legal/accessibility) — по команде.

## 0. Homepage — case slider flashes first frame on advance (2026-11-30)
- **Баг:** ролик доходит до конца → ~1с первый кадр того же ролика → следующий баннер (PIT-183; номер сдвинут: PIT-182 занят locale Phase 1).
- **Причина:** при смене `src` viewport-эффект вызывал `play()` на ещё видимом старом слое → seek в 0; плюс мгновенный `removeAttribute('src')` на кроссфейде.
- **Сделано:** `play()` только если `frontSrcRef === src`; на `ended` — `pause()` и advance; выгрузка старого слоя через ~320ms (не трогать, если слой уже занят следующим). `CaseStudiesSection.tsx`, PIT-183.
- **Merge:** `origin/main` влит в `feat/locale-routes-phase-0`; конфликты только в `NOW.md` / `PITFALLS.md`.
- **Не проверено:** в браузере до конца (dev поднимался; проверка прервана).
- **Git:** смержено в `main` (PR #479, `cba960d`).
- **Следующий шаг:** после Vercel site deploy (если ещё не было) — визуально досмотреть до `ended`.

## 0. Locale URL routing — Фаза 1 (2026-11-30, ветка `feat/locale-routes-phase-1` от `main`, worktree `C:/dev/erythro-ai-locale-p1`)
- **Почему worktree:** в `C:/dev/erythro-ai` работает dev-сервер другой сессии и лежат незакоммиченные правки пользователя — перенос всего дерева там бы их задел.
- **Сделано:** `(frontend)/*` → `(frontend)/[locale]/*` (`git mv`); proxy: EN → rewrite `/en/…`, `/en/…` → 308, `/ru|he` только при флаге + готовом разделе (иначе 404); root layout `lang`/`dir` из пути; главная `/ru`, `/he` — SSR на языке URL + canonical/hreflang; ссылки меню/футера/CTA/якорей/логотипа и переключатель — по URL (`src/lib/localeRoutes.ts`); guard `requireRouteLocale` во всех страницах; заставка/скролл/bootstrap без учёта префикса; ревалидация блога и `/api/revalidate` под `[locale]`; флаг вшивается при сборке (`next.config` → `NEXT_PUBLIC_LOCALE_ROUTES`). Готовые разделы — только `/`.
- **Нашли и исправили по ходу:** `(audit-lp)/layout.tsx` импортировал `../(frontend)/styles.css` (сломало бы LP-сборку) → PIT-182 (+ Obsidian) + тест `cssImports`.
- **Проверено:** unit 40/349 ✓, API 3/3 ✓, tsc 0 новых, ESLint 0 новых ошибок; `next build` флаг off и `ru,he` ✓; флаг off vs прод на 22 URL — идентично, кроме `/en/audit` 404 → 308; флаг on — `/ru`, `/he` SSR/hreflang/переключатель/ссылки ✓. Подробно — [`locale-url-routing.md`](../architecture/locale-url-routing.md) §4 «Фаза 1 — результат».
- **Не проверено:** анимации глазами (панель браузера скрыта), мобильные ширины, Vercel-сборка. `admin.e2e` не запускался (пишет пользователя в прод-БД).
- **Git:** смержено в `main` (PR #478, `c015e5b`). Фаза 2 — запись выше.

## 0. Homepage — case slider sound (2026-11-30)
- **Запрос:** добавить звук в слайдер баннеров «Наши работы».
- **Сделано:** старт muted (автоплей на главной без жеста); кнопка unmute/mute в контролах (EN/RU/HE); буферный слой всегда muted; preference сохраняется между слайдами; если браузер режет audible play — UI снова muted. CMS copy: audio optional. Файл: `CaseStudiesSection.tsx`, `CaseStudies.ts`.
- **Не проверено:** в браузере (по AGENTS — только по команде). Нужны ролики с аудиодорожкой в CMS.
- **Следующий шаг:** визуально unmute → смена слайда со звуком → Vercel site deploy.

## 0. Homepage — mobile case slider aspect jump (2026-11-30)
- **Баг:** на мобилке в «Наших работах» при смене слайда рамка прыгает как 1080×1920, хотя баннеры 1080×1080.
- **Причина:** до `loadedmetadata` fallback был `9/16`; у нового `src` ещё нет записи в `aspectBySrc` → краткий портрет, потом snap в 1:1 (PIT-181).
- **Сделано:** mobile fallback → `1`; `lastAspectRef` держит прошлую измеренную пропорцию между слайдами; CMS `videoMobile` + `payload-types` → 1080×1080. Файлы: `CaseStudiesSection.tsx`, `CaseStudies.ts`, `payload-types.ts`, `docs/PITFALLS.md`.
- **Не проверено:** в браузере/на телефоне (по AGENTS — только по команде).
- **Следующий шаг:** визуально на 375px (стрелки / точки / auto-advance) → Vercel site deploy.

## 0. Locale URL routing — Фаза 0 выполнена (2026-11-29, ветка `feat/locale-routes-phase-0` от `origin/main`)
- **Сделано:** `src/lib/localePath.ts` (path math: `parsePathLocale`, `stripLocalePrefix`, `localePath`, `isLocalizablePath`, `absoluteLocaleUrl`, `buildLocaleAlternates`), `src/lib/localeRoutes.ts` (флаг `LOCALE_ROUTES`, пусто = выкл.), `src/components/LocaleLink.tsx` (`LocaleLink`, `useLocalePath`, `usePathLocale`). Нигде не подключены — **поведение прода не меняется**. Тесты: `tests/int/localePath|localeRoutes|localeLink.int.spec.ts` (27).
- **Spike** (отдельный worktree, в ветку не входит): `[locale]` root layout + rewrite EN — SSG/ISR HIT, SSR `lang`/`dir` по пути, `next/root-params` работает, `/admin` цел. Выводы для Фазы 1 (500 от `dynamicParams=false` в root layout, флаг только с редеплоем) — в [`locale-url-routing.md`](../architecture/locale-url-routing.md) §4 «Фаза 0 — результат» (+ Obsidian).
- **Проверено (по команде пользователя «прогон всех тестов»):** unit как в CI (`--exclude api.int.spec`, без `DATABASE_URL`) — 37 файлов / 299 тестов ✓; `api.int.spec.ts` (read-only к прод-БД, как CI) — 3/3 ✓; e2e `frontend` + `mobile-nav` против dev :3000 — 3/3 ✓; `next build` (tsc внутри) в worktree ✓. **Не запускался** `admin.e2e.spec.ts`: он создаёт пользователя `dev@payloadcms.com` / пароль `test` в БД из `.env` (= прод).
- **Git / прод:** коммит `2f52fb9` → GitHub PR #475 смержен в `main` (`21ee508`); CI Unit + API Tests ✓; Vercel site deploy (Production) ✓. Smoke прода после деплоя: `/`, `/audit`, `/blog`, `/portfolio`, `/contacts` — 200 PRERENDER; `/ru`, `/he`, `/ru/audit` — 404 (как и должно при выключенном флаге); в sitemap нет `/ru`/`/he`; `/audit?utm_campaign=search_ru` → 307 `ai-audit-ru`; `ai-audit-he` 200; `leak-ru` 200 + noindex; `/admin` → Cloudflare Access.
- **Следующий шаг:** Фаза 1 — см. запись выше.

## 0. Old audit LPs `audit-*` / `leak-*` → noindex (2026-11-29)
- **Запрос:** старые аудиты (`leak-ru.erythro.ai` и т.п.) закрыть от индексации — пока не используем.
- **Сделано:** `isIndexableAuditLpProduct` → только `leak` (= `ai-audit-*`); `proxy.ts` ставит `X-Robots-Tag: noindex, nofollow` на `audit-*` и `leak-*`; metadata `robots` noindex/nofollow в `lp/audit/[locale]` (free) и `lp/audit/calc/[locale]`. robots.txt не трогали (на LP-хостах он 308 на erythro.ai; Disallow помешал бы увидеть noindex).
- **Проверено (dev, curl с Host):** `leak-ru/en`, `audit-ru/he` — 200, header + meta `noindex, nofollow`; `ai-audit-ru/he` — без header, meta `index, follow`. На `/`, `/audit`, `/blog`, `/llms.txt` ссылок на старые хосты нет.
- **Реклама (по запросу):** `proxy.ts` — `/audit?utm_campaign=…` теперь 307 на `freeAuditLpUrl(locale)` = `ai-audit-{locale}` (query сохраняется). Проверено dev: `search_ru` → `ai-audit-ru/?utm_campaign=…&utm_source=…`, `brand_he&gclid` → `ai-audit-he` с gclid, `lang=en` → `ai-audit-en`; без локали в кампании и `?lang=ru` без кампании — 200 на `/audit`. Заявки с этой рекламы теперь идут как `leadChannel=leak_calc` + `lp=ai-audit` (по хосту), а не как старый free LP.
- **Осталось:** сверить Final URL в Google Ads (прямые ссылки на `audit-*`/`leak-*` в объявлениях этим не переведены); 301 старых хостов на `ai-audit-*` — позже.
- **Git:** noindex + рекламный редирект закоммичены в `feat/leak-lp-waiting-green` и запушены. GitHub PR не открывался.
- **CI-фикс:** `tests/int/auditLp.int.spec.ts` ждал старое правило (free/calc indexable) → тест переписан: indexable только `leak` (ai-audit), free/calc/pro/diagnostic — false. Локально `vitest run` этого файла — 6/6.
- **Следующий шаг:** GitHub PR → merge → Vercel site deploy → curl прод-хостов (`leak-*`/`audit-*` noindex, `/audit?utm_campaign=…_ru` → `ai-audit-ru`); в GSC — удаление/переобход старых URL при желании.

## 0. Plans — «Enabled» switch for audit & solution packages (2026-11-29)
- **Запрос:** в админке у пакетов аудита и решений — выключение пакета (не удаление).
- **Сделано:** `SolutionPlans` — checkbox `enabled` (sidebar, default true, колонка в списке). Migration `20261129_120000_solution_plan_enabled` (ADD COLUMN IF NOT EXISTS `enabled boolean DEFAULT true`, NULL→true) + index; `payload-types` вручную. Сайт: `OrderPlan.enabled`; `cmsPages` — `getCachedAllOrderPlans` (кэш `order-plans-v11-enabled`, выключенные остаются в списке, чтобы static ORDER_PLANS их не вернул), `getCachedOrderPlans` = только включённые, `getOrderPlanBySlug` → undefined для выключенного (`/order/{slug}` 404, `/api/payment/create` откажет), `getAllOrderSlugsCms` без них; `mergeAuditPricingPlans` — без карточки и без static-fallback для выключенного id (`planCardId` экспортирован); `getSiteContent`/shell — фильтр solutions + `disabledAuditPlanIds` (кэши `site-content-v20-plan-enabled`, `site-shell-content-v6-plan-enabled`) → чипы цен в AI Visibility на главной; consultant KB — `where enabled != false`; sitemap — выключенные вне карты и не возвращаются из static.
- **Важно:** пока миграция не применена, запросы к `solution_plans` падают (`column enabled does not exist`) → сайт на дефолтном контенте (видно в dev-логе). На Vercel `build` сам делает `payload migrate`; локальный dev работает с прод-БД — нужен `pnpm db:migrate`.
- **Миграция применена (2026-11-29, с разрешения):** `pnpm db:migrate` к прод-БД — только `20261129_120000_solution_plan_enabled` (1270ms). Кэш локального dev сброшен через `/api/revalidate` (до миграции в кэш попал дефолтный контент). После: `/`, `/audit`, `/order/audit-pro`, `/sitemap.xml` — 200, в dev-логе нет `Failed query`/`Falling back`; `/audit` — 4 карточки (Free/Diagnostic/Pro/Manual), главная — 4 чипа цен.
- **Не проверено:** выключение пакета вживую (галочку ни у одного пакета не снимали), админка глазами, tsc. Прод-сайт (старый код) колонку игнорирует.
- **Git:** закоммичено в `feat/leak-lp-waiting-green` и запушено (13 файлов; из `payload-types.ts` взяты только строки `enabled`, чужая правка описания CaseStudy `videoMobile` осталась незакоммиченной). GitHub PR не открывался.
- **Следующий шаг:** GitHub PR → merge → Vercel site deploy (миграция уже в БД; VPS worker redeploy не нужен); затем в админке снять галочку у пакета и проверить главную/`/audit`/`/order/{slug}`.

## 0. Audit funnel — free CTA → ai-audit LP, form removed from /audit (2026-11-29)
- **Запрос:** на главной в AI Visibility «Запустить бесплатный аудит» → лендинг; на `/audit` во вкладке «Бесплатный аудит сайта» убрать форму, дополнить текст как на главной, кнопка → лендинг.
- **Сделано:** `auditLp.ts` — `freeAuditLpUrl(locale)` (`https://ai-audit-{locale}.erythro.ai/`) и `freeAuditCtaHref(planId, href, locale)` (план `free` → LP). `AiAuditHomeSection`: CTA → LP по локали (CMS `ctaHref` больше не используется), карточка цены Free → LP. `AuditBody`: форма, `AuditLanguageSelect`, success-модалка и их импорты удалены; новая `AuditFreePanel` — заголовок `form.heading` + headline/body/CTA/micro из `homeAiAudit` (CMS главной), 3 факта из `proofSlides` списком с hairline, ссылка «пример отчёта» → демо #271 на LP; карточка Free во вкладке «Цены» → LP.
- **Не трогали:** `/order/audit-free` и API формы (остались, просто без входа с `/audit`); CMS-поля `form.intro/introNote` теперь не выводятся.
- **Проверено локально (dev :3000, по команде):** `/audit` — формы нет; RU dark 375/800, HE light 375/768/1440 (RTL, без гориз. скролла), колонка цифр фиксированной ширины (`w-[5.75rem] md:w-[6.75rem]`) — текст фактов на одной линии; пример отчёта → `ai-audit-{ru,he}/?report=271`; клик CTA EN → `ai-audit-en.erythro.ai`. Главная RU: клик CTA → `ai-audit-ru`, карточка «Бесплатно» → `ai-audit-ru`. Консоль без ошибок. tsc не запускался.
- **Доработка (по запросу):** факты справа — карусель как на главной (`AuditProofCarousel` в `AuditBody`: «Lab protocol», count-up цифры, support/impact/ask с красной точкой, точки-табы, автосмена 4.2 с, пауза при hover/focus), без `BorderBeam` — простая рамка hairline (`bg-gold-100/40` light / `bg-white/[0.03]` dark). Проверено: RU dark 1440 (автосмена 0→1), HE light 375 (RTL, без гориз. скролла, текст внутри карточки); консоль чистая после перезагрузки.
- **Git:** закоммичено в `feat/leak-lp-waiting-green` (только 4 файла: `auditLp.ts`, `AiAuditHomeSection.tsx`, `AuditBody.tsx`, `NOW.md`), git push сделан. GitHub PR не открывался.
- **Следующий шаг:** GitHub PR → merge → Vercel site deploy (VPS worker redeploy не нужен).

## 0. Homepage — case slider stuck on poster after reload (2026-11-29)
- **Баг:** после перезагрузки в «Наших работах» висит заглушка, слайды стартуют только после клика по стрелке.
- **Причина:** эффект загрузки в `CaseStudyBannerPlayer` зависел от `sectionNear` и `inView` по отдельности; второй флаг перезапускал эффект посреди загрузки — cleanup снимал слушатели `canplay/playing`, а повторный запуск выходил по `loadingSrcRef === src` (PIT-180).
- **Сделано:** один гейт `canLoad = sectionNear || inView`; cleanup сбрасывает `loadingSrcRef`; `load()` только при новом `src`.
- **Проверено локально (dev, RU):** 1024px — перезагрузка с восстановленным скроллом на блоке и скролл к `#cases`: видео играет без клика, постер скрыт; 375px — mobile-файл 1080×1920 играет без клика. Ошибок в консоли нет. Авто-переход по `ended`, EN/HE и реальные устройства не смотрел.
- **Следующий шаг:** commit + Vercel site deploy.

## 0. Blog — mobile preview card radius 5px (2026-11-29)
- **Сделано:** `BlogIndexBody` карточка превью `rounded-[20px]` → `rounded-[5px] sm:rounded-[20px]` (на `<640px` 5px, cover сверху наследует скругление через `overflow-hidden`).
- **Не проверено:** в браузере (по AGENTS — только по команде).
- **Следующий шаг:** commit + Vercel site deploy.

## 0. Locale URL routing — план v2 (2026-11-29)
- **Повод:** отчёт `audit/erythro-ai-israel-keywords-ru-en-he-2026-11-29.md` (Obsidian) — P0: `/ru` `/he` 404, 0 hreflang, sitemap 56 EN-URL.
- **Нашли v1:** `locale-url-routing.md` от 2026-10-20; ветка `feat/locale-url-routing` — только docs, кода нет, −176 от main; worktree `erythro-ai-locale` занят `feat/light-theme`.
- **Сделано:** план переписан → [`docs/architecture/locale-url-routing.md`](../architecture/locale-url-routing.md) (+ Obsidian `architecture/`). Ключевое: Next 16 `proxy.ts`; внутренний `[locale]` + rewrite EN (не headers — ломает ISR); мерж по фазам в `main` за флагом `LOCALE_ROUTES`; навигация в Фазе 1; блог отдельной фазой; в hreflang только существующие переводы; markdown/llms.txt/`inLanguage`; GA4/GSC по префиксам. `PLAN-deferred.md` — строка high.
- **Решено (пользователь, §3.8):** `/audit` (+ `/ru`, `/he`) — хаб выбора аудита и платные технические аудиты (страницу доработаем); выбор «бесплатный» → LP `ai-audit-{locale}.erythro.ai`. Оба индексируемы, разный интент.
- **Решено:** `leak-*` не нужен (дублирует новый LP); `audit-*` (старый бесплатный) входит в новый LP → оба `301` на `ai-audit-{locale}` с сохранением query; убрать free/calc из индексируемых; `/audit?utm_campaign` → сразу `ai-audit-{locale}`. Можно сделать отдельно, до миграции локалей. Перед этим — сверить Final URL в Google Ads.
- **Следующий шаг:** Фаза 0 сделана (см. запись выше); дальше — Фаза 1 по команде.

## 0. Blog — mobile preview cover full card width (2026-11-29)
- **Запрос:** на мобиле в превью статей картинка на всю ширину карточки.
- **Сделано:** `BlogIndexBody` — `<640px` cover сверху edge-to-edge (`-mx-6 -mt-6`, скругление от карточки), `sm+` — прежний float 42% с обтеканием; `sizes` 100vw на мобиле.
- **Проверено локально:** 375px — картинка = ширина карточки; 768px — float 42%, radius 5px.
- **Попутно:** в dev на `/blog` hydration mismatch в `SplashHost` (не связано с правкой).

## 0. Homepage — swap AI Visibility ↔ Our works (2026-11-29)
- **Запрос:** поменять местами блоки AI Visibility и «Наши работы».
- **Порядок теперь:** Hero → Cases («Наши работы») → AI Visibility → Services. `HomeClient`: обёртки переставлены (mobile stacking: Cases `z-10`, AI `z-[15]`), `scrollSectionIds` — `cases` перед `ai-audit`.
- **Desktop-анимация:** lead-in 160vh переехал из `CaseStudiesSection` в `AiAuditHomeSection`. AI Visibility больше не раскрывается clip-path из Hero (+ wheel-gate settle удалён) — наезжает панелью на закреплённые Cases, контент проявляется по `top 70%`, затем `ai-audit-pin` (+=260%) держит его под Services. Cases root `z-10`, AI section `z-[15]` (< Services `z-20`).
- **Проверено локально (dev, RU):** 1440×900 — Cases pin → AI наезжает и пинится → Services наезжает на AI; `#cases` → pin start, `/#ai-audit` → pin start; 375×812 — Cases панелью поверх Hero, AI панелью поверх Cases. Ошибок в консоли нет. EN/HE и реальные устройства не смотрел.
- **Следующий шаг:** commit + Vercel site deploy.

## 0. Homepage — mobile slider skips slides without mobile video (2026-11-29)
- **Запрос:** если у слайда нет mobile-видео, на мобиле он не показывается (раньше подставлялся горизонтальный desktop).
- **Сделано:** `getSiteContent` больше не подставляет desktop в `videoMobile` (кэш `site-content-v19-mobile-banners-only`); `CaseStudiesSection.resolveSlides` на `<1024px` фильтрует слайды без `videoMobile`; описание поля в CMS. Если mobile-видео нет ни у одного слайда — на мобиле остаётся статичный постер.
- **Не проверено:** в браузере/на телефоне.
- **Следующий шаг:** commit + Vercel site deploy → главная на мобиле.

## 0. Homepage mobile banners + Performance alignment (2026-11-29)
- **Баг 1:** на мобиле в «Наших работах» не показывались вертикальные видео-баннеры (`videoMobile`).
- **Причина:** iOS Safari не грузит `<video>` без `play()` → `canplay/loadeddata` не приходили, скрытый слой так и оставался `opacity-0`; плюс рамка жёстко 16:9 резала портрет.
- **Сделано (`CaseStudiesSection`):** скрытый слой стартует `play()` (muted/inline), swap ещё и по `playing`; рамка берёт пропорцию из `videoWidth/videoHeight` (до метаданных: отдельный mobile-файл → 9:16, иначе 16:9); портрет — `max-w-[420px]` по центру. Описание `videoMobile` в CMS: 1080×1920 или 16:9.
- **Баг 2:** в кейсах Performance значения стояли с неровным шагом (ширина колонки = длина подписи).
- **Сделано (`ProjectPerformanceScores`):** grid `auto-fill minmax(6.5rem / 7.5rem sm, 1fr)` — равные колонки; цифра `leading-none`.
- **Проверено:** выравнивание Performance — примеркой стилей на живом `/portfolio/ember` (1024px). Мобильный баннер в браузере/на iPhone не проверен.
- **Следующий шаг:** commit + Vercel site deploy → проверить главную на телефоне (iOS + Android) и кейс с scores на mobile/HE.

## 0. Blog + Portfolio — localization audit fixes (2026-11-28)
- **Источник:** `docs/reports/erythro_blog_and_portfolio_audit.md` (+ Obsidian `reports/`). Решения пользователя: audit RU/HE → поддомены `ai-audit-ru/he`; противоречия «балл не приводится» убраны из текста (карточки баллов остались); HE трёх кейсов переведён заново с RU; HE «аудит» = `ביקורת AI`; бренд `Erythro.ai`; `A44` убран; пост 7 — прямые ссылки на 3 сайта; La Scala — 2016.
- **CMS блог (прод):** `scripts/fix-blog-portfolio-audit-blog.ts` — CTA LinkedIn/«первый комментарий» → `/audit`/`/contacts`/демо (ID 1,3,5,6,7,9,15,17,18,19); `relatedLinks` ID 20 (3 строки: PSB demo, audit, blog); RU/HE body ID 21/22 → `ai-audit-ru/he`; удалён дубль H1 в RU ID 12; excerpt/SEO EN/HE хвосты; ID 16/19 RU шкалы на русском; `Erythro AI` → `Erythro.ai` во всех полях.
- **CMS портфолио (прод):** `scripts/fix-blog-portfolio-audit-portfolio.ts` — категория #3 `Websites/Сайты/אתרים`; услуга #4 `AI & Automation` (+ trim пробелов у RU/HE названий услуг); pro-interior: SEO, client, stack ×5, categoryLabel пусто, ZWSP; HE `pro-interior`/`ai-audit-agent`/`ai-consultant` пересобран из структуры RU; точечные HE/EN/RU правки (דוכן חי, קרצוף, סלאם, דיוקן, ייבוש, ערימת UI, «», PIT-031, TZ briefs, visitors, CI→Поставка, agentBrowse 2/2, `relatedAuditLabel.he`, слэш в `relatedAuditHref.he`).
- **Код:** `localizeLeakLpHref` (`auditLp.ts`) в `BlogPostBody` + `markdownNegotiation` — audit-ссылка в relatedLinks по локали читателя; HE `הזוחל` → `הזחלן` (`translations/index.ts`); PIT-179 (+ Obsidian).
- **Не сделано:** `cover.alt` ID 20–22 (Media `alt` не локализован — нужна схема); пустые `tags` ID 5/14/15/16; мелкие EN-стилистика ID 1/3 из аудита; ревалидация из скрипта не сработала (нет request scope).
- **Не проверено:** сборка/tsc и вид страниц в браузере (по AGENTS — только по команде).
- **Следующий шаг:** Vercel site deploy → Soft-save в админке (или ISR 1 ч) → проверить `/blog/...` 7, 20, 21 и `/portfolio/pro-interior`, `/portfolio/ai-audit-agent` на HE.

## 0. Homepage — case banner slider bugs (2026-11-28)
- **Баги:** при смене слайда мигал постер первого; «Смотреть все проекты» налазила на видео.
- **Сделано:** dual-buffer player (держим кадр, грузим следующий слой, crossfade; постер только до первого play); убран `lg:flex-1` у media (overflow aspect-video + z-20 CTA); prefetch следующего файла.
- **Следующий шаг:** проверить смену стрелками/точками и auto-advance на desktop/mobile.

## 0. Homepage — case banners 1920×1080 (2026-11-28)
- **Запрос:** видеобаннеры 1920×1080.
- **Сделано:** `CaseStudiesSection` — `aspect-video` вместо mobile `9:16` / desktop stretch+`scale-[1.14]`; CMS descriptions → 1920×1080 (16:9), mobile = тот же кроп, легче файл.
- **Следующий шаг:** проверить главную desktop/mobile после загрузки баннеров.

## 0. Homepage — video banner slider + remove Featured (2026-11-28)
- **Запрос:** в блоке «Наши работы» — слайдер видео-баннеров; в админке отдельно desktop/mobile; не грузить все сразу; убрать «Избранные проекты».
- **CMS:** `CaseStudies` — массив `banners[]` (`video` + `videoMobile` на слайд). Старые одиночные `bannerVideo*` убраны из админки; migrate копирует их в первый слайд.
- **Миграция:** `20261128_120000_case_studies_banner_slider` (+ index). Кэш `site-content-v18-case-banners`.
- **UI:** `CaseStudiesSection` — один активный `<video>`, `preload=none` до near-viewport, смена слайда по `ended` / стрелки / точки; при смене слайда предыдущий src снимается. `FeaturedCaseLinks` и fetch карточек портфолио с главной убраны.
- **Следующий шаг:** `payload migrate` (или деплой) → Admin → Case Studies Section → Video banners (desktop + mobile) → Soft-save → проверить главную desktop/mobile.

## 0. Blog — preview cover radius 5px (2026-11-28)
- **Сделано:** `BlogIndexBody` cover wrapper `rounded-[12px]` → `rounded-[5px]`.

## 0. Blog — preview cover float + inset (2026-11-28)
- **Запрос:** в превью изображение с отступом от края слева и обтекаемое текстом.
- **Сделано:** `BlogIndexBody` — убран split flex/колонка; cover `float-start` + `me-*`, карточка с `p-6/p-8`; title/excerpt обтекают; footer `clear-both`.
- **Следующий шаг:** проверить `/blog` (EN/RU/HE, mobile + desktop).

## 0. Blog — images cropped in preview & post (2026-11-28)
- **Симптом:** превью на `/blog` и cover в посте обрезались; inline Upload без `max-w-full` мог клипаться (PIT-009).
- **Причина:** `BlogIndexBody` — `aspect-[16/10]` + `fill` + `object-cover` (на lg колонка тянется по тексту → ещё сильнее L/R crop); `BlogPostBody` cover — `16/9` / `21/9` + `object-cover`; body без media-классов как у portfolio.
- **Сделано:** intrinsic `width`/`height` + `h-auto w-full`; body — `[&_img]/[&_picture]/[&_video]` как в `ProjectBody`; PIT-009 (+ Obsidian) обновлён.
- **Следующий шаг:** commit/deploy → проверить `/blog` и пост с cover + inline-картинкой.

## 0. Portfolio — mustang-6663rt EN/HE from RU (2026-11-28)
- **RU правки:** overview без «вымышленного»; §05 intro укорочен до «Инженерные решения под Core Web Vitals…» (без «лаб. балл не приводится»).
- **CMS (id 10):** summary EN/RU/HE = overview; §05 intro EN/HE; HE summary пересобран в 1 абзац.
- **Источники:** `body.ts`, `brief.yaml`.
- **Следующий шаг:** Soft-save Mustang в Production admin → проверить EN/HE `/portfolio/mustang-6663rt`.

## 0. Portfolio — psb-consulting EN/HE from RU (2026-11-27)
- **Находка:** RU overview уже без «Демо-», summary/EN/HE ещё со старым префиксом.
- **CMS (id 12):** RU summary без «Демо-»; EN/HE overview+summary без Demo/דמו; HE polish (הירו, →, דוכן חי, seo).
- **Источники:** `facts.ru/en/he.json`, `brief.yaml`.
- **Следующий шаг:** Soft-save PSB в Production admin → проверить EN/HE.

## 0. Portfolio — origin-coffee EN/HE from RU (2026-11-27)
- **База:** RU описание Origin Coffee.
- **CMS (id 13):** EN summary/overview ближе к RU; HE — без «פיצול (Fork)» / «מצייני מיקום» / «גיבור (Hero)», стрелки →, «דוכן חי», seo_description.
- **Источники:** `facts.en.json`, `facts.he.json`, `brief.yaml`.
- **Следующий шаг:** Soft-save Origin Coffee в Production admin → проверить EN/HE на `/portfolio/origin-coffee`.

## 0. Portfolio — ember EN/HE copy from RU (2026-11-27)
- **База:** RU правки пользователя (убрано «вымышленный», SEO без «демо», AI-модуль «готов к подключению»).
- **CMS (id 11):** summary + overview + challenges + features AI + audit notes + seo_title/seo_description для EN/HE; RU seo_description double-space починен.
- **Источники:** `content/imports/ember/body.ts` + `brief.yaml`.
- **Следующий шаг:** Soft-save Ember в Production admin (или revalidate) → проверить `/portfolio/ember` на EN/HE.

## 0. Portfolio — Performance scores dark contrast (2026-11-27)
- **Проблема:** gauges/цифры на `*-600` плохо читались в dark theme.
- **Сделано:** `ProjectPerformanceScores` — light: `*-600`/`*-500`; dark: `*-400` + track `/25`; labels `text-white/80`; Agent pill тоже.
- **Следующий шаг:** commit/deploy → проверить кейс с scores в dark theme.

## 0. Portfolio — Related Audit Link per locale (2026-11-27)
- **Запрос:** свой `relatedAuditHref` на EN/RU/HE.
- **Сделано:** `locText('relatedAuditHref')`; map → `LocaleMap`; UI `tLocale`; migrate `20261127_040000_…` применена (2230ms); кэш `v36`; CMS_FIELD_MAP (+ Obsidian).
- **Следующий шаг:** commit/deploy → Admin: EN/RU/HE → Related Audit Link → Soft-save.

## 0. n8n security upgrade → 2.49.7 (2026-11-27)
- **Причина:** bi-weekly advisories 2026-11-26 — High GHSA-w6f8-8qh4-h3j4 (sandbox escape → RCE); Medium GHSA-g45f / p3cc / rqx8. Stable floor: `2.49.7`.
- **Сделано:** pin `infra/n8n/docker-compose.yml` `2.47.6` → `2.49.7`; docs `vps-n8n.md` + `ai-audit-architecture.md` (+ Obsidian); `py -3 scripts/upgrade_n8n_image.py`.
- **Live:** было `2.47.6` → стало `2.49.7`. Backup `/root/n8n/backups/20261127T084818Z-image-2.49.7`. healthz 200. Active: Email Autoresponder, Marketing Digest, Telegram Bot, Meta CAPI, ORA 60A lead form.
- **Следующий шаг:** коммит репо по команде; опционально smoke IMAP/Telegram/CAPI.

## 0. Portfolio — Performance scores (2026-11-27)
- **Запрос:** опциональное поле «производительность» (чекбокс) + числа → диаграммы как Lighthouse.
- **Сделано:** group `performanceScores` (enabled + performance/accessibility/bestPractices/seo 0–100 + agentBrowse); UI `ProjectPerformanceScores`; migrate `20261127_030000_…` применена; кэш `v35`.
- **Следующий шаг:** commit/deploy → Admin: **Show performance scores** → цифры → Soft-save.

## 0. Portfolio — Related Audit CTA в админке (2026-11-27)
- **Запрос:** менять ссылку «Бесплатный AI-аудит» как Related Service.
- **Сделано:** `relatedAuditHref` (default `/audit`) + `relatedAuditLabel` (loc) в sidebar Portfolio Projects; UI `RelatedServiceAndAudit`; migrate `20261127_020000_…` применена; кэш `v34`.
- **Следующий шаг:** commit/deploy → Admin sidebar: **Related Audit Link** / **Related Audit Label** → Soft-save.

## 0. Portfolio — ember Related Service смена (2026-11-27)
- **Admin save:** `ember` `related_service_id=3` (`enterprise-engineering`), `updated_at` 23:31 UTC.
- **Live:** `/portfolio/ember` → «Enterprise Engineering» (+ Free AI audit). ISR сначала STALE, потом HIT.
- **Если не видно:** Ctrl+Shift+R; на RU после гидрации — «Инжиниринг».

## 0. Portfolio — Related Service не видно в admin (2026-11-27)
- **Деплой #454 READY**, поле в коде на main есть.
- **Где:** не в Services и не в списке без колонки — **Pages → Portfolio Projects → открыть кейс** (например Ember). Поле рядом с Solution Plan / теперь в **sidebar**.
- **Сделано:** `label`, `admin.position: 'sidebar'`, колонка в `defaultColumns`; CMS_FIELD_MAP.
- **Следующий шаг:** deploy → hard-refresh admin (Ctrl+Shift+R) → открыть Ember → sidebar Related Service.

## 0. Portfolio — Related service verify + seed fix (2026-11-27)
- **Прод deploy OK:** merge #453 `READY` (relatedService CMS).
- **Live check:** блок есть; `psb-consulting` → «Enterprise Engineering»; `ember`/`ora-60a` → generic «Services» (PIT-178).
- **Причина:** `services` id 1/2/4 имели пустой `slug` → seed join по slug почти ничего не записал.
- **Сделано:** migrate `20261127_010000_fix_service_slugs_related_seed` (slug backfill + seed по id); `mapPortfolioDoc` → `SERVICE_ID_TO_SLUG` fallback; PIT-178 (+ Obsidian).
- **БД сейчас:** все 9 кейсов с `related_service_id`; services 1–4 со slug.
- **Revalidate API:** локальный `REVALIDATION_TOKEN` ≠ прод (401).
- **Следующий шаг:** commit/deploy фикса → Soft-save Portfolio Project (или ждать ISR 1h) → проверить лейбл «Development» на `/portfolio/ember`.

## 0. Portfolio — Related service в админке (2026-11-26)
- **Сделано:** поле `relatedService`; migrate `20261126_110000_…` применена; fallback static map.
- **Аудит-CTA** всё ещё в коде (`RelatedLinks.tsx`).

## 0. Blog — Lexical Upload populated object (2026-11-25)
- **Симптом (admin):** Body RU — `Upload value should be a string or number. The Lexical Upload component should not receive the populated value object.` (пост PSB demo, id 20).
- **Причина:** `fix-blog-localization-audit.ts` читал `depth:1` и записывал body с populated Media в upload-ноде.
- **Сделано:** `fix-blog-lexical-upload-ids.ts` — value→id в EN/RU/HE у id 20; скрипт аудита → `depth:0`.
- **Следующий шаг:** обновить страницу поста в admin → Soft-save для ISR блога.

## 0. Blog — localization audit fixes (2026-11-25)
- **Источник:** `docs/reports/erythro_blog_localization_audit.md` (Translater, 20 постов RU→EN/HE).
- **CMS (прод БД):** `relatedLinks` EN/RU/HE; `seoDescription` smart-cut; junk/CTA LinkedIn; критичные EN/HE/RU замены; скрипты `fix-blog-localization-audit*.ts`.
- **Код:** `smartMetaDescription`; HE UI `הזחלן`; PIT-176.
- **Не трогали:** Media `alt` у ID 20 не локализован (одно поле).
- **Следующий шаг:** Soft-save Blog Post в Production admin → проверить `/blog`.

## 0. Legal — /privacy /terms съехало (2026-11-25)
- **Коммит кода OK** (operator line в `legalPages.ts` / translations). Живые страницы сломал **CMS-скрипт**, не git-дифф фронта.
- **Причина (PIT-174):** `patch-legal-operator-line.ts` читал `locale:'all'`, писал `locale:en|ru|he` с объектами `{en,ru,he}` → Payload сохранил JSON-строки в heading/paragraphs/bullets. §1 paragraphs остались нормальными.
- **Сделано:** `restore-legal-globals.ts` восстановил privacy/terms (EN/RU/HE); патч-скрипт исправлен (read/write по одной локали); `legalPages.server.ts` игнорит locale-JSON dumps → fallback на defaults.
- **Проверено live:** после Soft-save JSON-дампов нет; заголовки §1/§2 и Osek Patur на `/privacy` и `/terms` ок.
- **Следующий шаг:** commit скриптов + guard (`restore-legal-globals.ts`, патч, `legalPages.server.ts`, PIT-174) по команде.

## 0. Legal — operator line (2026-11-25)
- **Строка:** `Kovalenko Vadym (קובלנקו ודים), Osek Patur · Eilat, Israel` (+ RU/HE).
- **Сделано:** defaults `legalPages.ts` (Privacy §1, Terms §1); footer `purchaseTermsNotice` в `translations`; CMS патч применён, затем данные починены (см. PIT-174 выше).

## 0. Blog API — локали `relatedLinks` / `links` (2026-11-25, из main)
- **Симптом:** POST/PATCH с label `{en,ru,he}` → 200, остаётся только последняя локаль (he). EN на чтении падает в URL, RU пустой. PATCH без `relatedLinks` на посте со ссылками → `Related Links > Label invalid`. Пост `psb-consulting-demo-site-from-first-screen-to-request` (id 20).
- **Причина:** массив не локализован, `label` локализован. Запись по локалям без row id пересоздавала строки (PIT-014 / PIT-171). Пустой label в локали валил любой update этой локали (`required: true`).
- **Сделано:** те же row id (href, иначе индекс при той же длине); строка по-прежнему пишется во все локали; объект пишет только присланные ключи; пропуск поля не трогает ссылки; `[]` очищает; `label` больше не required. Док `blog-api.md`, PIT-171. Тест `tests/int/blogApi.int.spec.ts` (мок Payload, без БД).
- **Не сделано:** починить прод-пост id 20 (данные не трогали); FAQ-массив той же формы не менялся.
- **Следующий шаг:** merge → deploy. Повторная отправка links на id 20 перезапишет лейблы; Soft-save поста в Production admin, если HTML блога выглядит старым (ISR 1 час).

## 0. Supabase egress — волна 2 (2026-11-25, день)
- **Диагноз (`pg_stat_statements` с 26.06):** главный потребитель — `solution_plans` locale-all (~215 KB/запрос, ~25k вызовов ≈ 5 GB), не `html_result` (вернулись единицы строк). Фон низкий (крон reconcile ~30 conn/ч); всплески 230–330 conn/ч = деплои (Preview + Production, оба на прод-БД) и сохранения в CMS (полный сброс кэша).
- **Сделано (код, закоммичено):** `getSiteContent` — `select` карточных полей планов (без `includes`/`addons`); блог → свой тег `payload-blog` + `revalidatePath('/blog','layout')` + sitemap; Media → полный сброс только на `update`, не на `create`. PIT-172 (+ Obsidian).
- **Проверено на проде:** `/order/{ai-smart-card,enterprise-custom,free-start}` — includes и описания допов на EN/RU/HE есть (волна 1 их не сломала).
- **Починено (закоммичено):** fallback отчёта — `resolveAuditReportHtml` дочитывает `htmlResult` точечным `findByID` (только поле), если R2 пусто; только для `report_sent`/`in_progress`. Воркер ставит `storageKey` только после успешного R2 PutObject — запись без дыры. PIT-173 (+ Obsidian).
- **Preview-сборки (вариант A):** `ignoreCommand` на `VERCEL_ENV` отменял и Production (PR #449/#450 не выкатились, прод остался на `851b310`, PIT-175). Заменено на `git.deploymentEnabled` по маскам веток (`feat/**`, `fix/**`, `cursor/**`… = false); `main` деплоится. После merge — проверить, что у merge-коммита есть Production-деплой.
- **CI (2026-11-25):** шаг `db:fix-*` убран из `test.yml` — API Tests только читают прод-БД. PR с новой колонкой: перед merge `pnpm db:migrate` к проду, затем Re-run API Tests (Preview больше не мигрирует). Правило — `docs/DEPLOYMENT.md` § «Схема БД и API Tests».
- **Не сделано:** регион функций Vercel (US East) ≠ БД (Сингапур).
- **Следующий шаг:** push → PR → merge (Production) → после деплоя через 1–2 дня Usage Shared Pooler MB/день. Базовая точка `pg_stat_statements` 08:35 UTC: queryid `6799518027359341062` calls=25378.

## 0. Supabase — режем pooler egress (2026-11-25, утро)
- **Контекст:** Free Egress **5.61/5 GB**; ~99.6% Shared Pooler; grace до **2026-12-25**.
- **Сделано (код):**
  - `ContactSubmissions` `beforeOperation`: list/`find` → `select.htmlResult: false`.
  - Lean `select` на pro-offer / report / internal GET·PATCH / payment status.
  - `resolveAuditReportHtml` — сначала R2; internal PATCH не пишет `html_result`, если есть `storageKey`.
  - `fetchOrderPlans`: **4 find → 1** `locale:'all'`; кэш `order-plans-v10-…`.
  - PIT-170 (+ Obsidian).
- **Сделано (prod DB):** `UPDATE … SET html_result = NULL` где есть `storageKey` → **0** строк с HTML (~2.8 MB снято из ответов).
- **Деплой:** в проде (`906911b`). VACUUM не критичен.

## 0. Blog — links для бота (local WIP)
- **Сделано локально (не в egress-коммите):** alias `links` = `relatedLinks`; body markdown links → Lexical; док `blog-api.md`.
- **Следующий шаг:** отдельный commit/push.

## 0. Supabase — письмо Fair Use / egress (2026-11-25)
- Usage/разбивка зафиксированы; патч — § выше.

## 0. Blog — media upload API (2026-11-25)
- **Сделано:** `POST /api/blog/media` (multipart ≤4MB или JSON `{url,alt}` ≤12MB); jpeg/png/webp/gif/avif + mp4/webm/mov → Payload Media/R2; `cover` в POST/PATCH принимает id или `{url,alt}`; SSRF-guard на URL. Док `blog-api.md` (+ Obsidian).
- **Следующий шаг:** commit/push → deploy → curl upload + cover на пост.

## 0. Blog — API для бота (2026-11-25)
- **Сделано:** `GET/POST /api/blog`, `GET/PATCH/DELETE /api/blog/[slug]`; auth `BLOG_API_TOKEN`; upsert по slug; EN/RU/HE; plain→Lexical; hooks→ISR. Токен в Vercel Production+Preview + `.env.local`. Прод GET проверен (19 постов, 401 без токена).
- **Не сделано:** markdown→H2; inline Lexical upload из простого plain text.

## 0. Blog — pagination (2026-11-24)
- **Сделано:** `BLOG_PAGE_SIZE=6`; `/blog` = p1; `/blog/page/[n]` ISR + generateStaticParams; UI prev/next/номера; sitemap pages 2…N; slug `page` reserved.
- **Также:** card titles `normal-case`; date left / more right (`dir=ltr`).
- **Следующий шаг:** проверить `/blog` и `/blog/page/2` после деплоя.

## 0. Blog — анонсы: case + дата/more (2026-11-24)
- **Сделано:** card `h2` → `normal-case`; date + more в одной строке.

## 0. Blog — letter-spacing в заголовках (2026-11-24)
- **Причина:** сняли Tailwind `tracking-*`, но DS в `styles.css` задаёт `h2/h4/h5 { letter-spacing: 0.2em }`.
- **Сделано:** `tracking-normal` на h1/h2 индекса и поста (+ body h2–h4).
- **Следующий шаг:** проверить `/blog`.

## 0. Blog — общий стиль services/portfolio (2026-11-24)
- **Сделано:** service-cards, StylizedSectionTitle, post body как Service/Project.

## 0. Blog — LinkedIn import (2026-11-24)
- **Источник:** `linkedin.com/in/erythro-ai/recent-activity/all/` → `content/imports/linkedin-posts-raw.json` (20 карт; 1 дубль Free AI audit снят).
- **Импорт:** `scripts/import-linkedin-blog.mjs` — clean + Gemini RU/HE → Payload `blog-posts` published.
- **CMS:** 19 docs, 57 locale rows (EN/RU/HE). Скрипт: `--dry` / upsert по slug.
- **PIT-169:** первая миграция blog не добавила `payload_locked_documents_rels.blog_posts_id` → create падал после insert. Фикс: `20261124_150000_blog_posts_locked_rels` (применена на prod DB) + бэкфилл в `20261124_120000_*`.
- **Опц.:** 2 HE (EMBER #6, 15-years #17) могли остаться EN при Gemini 503 — `scripts/retry-blog-he.mjs 6 17`.
- **Следующий шаг:** Soft-save любой Blog Post в Production admin (ISR 1h) → проверить `/blog` → commit/push миграции + скрипты → GSC.

## 0. Blog — SEO & GEO (2026-11-24)
- **Цель:** регулярные посты для индексации и цитирования AI; ссылка только в футере (не в Header).
- **Сделано:**
  - CMS `blog-posts` + страницы `/blog`, `/blog/[slug]`, RSS, schema, sitemap, llms.txt, markdown.
  - **Migrate на DB:** `20261124_120000_blog_posts` + `20261124_150000_blog_posts_locked_rels`. `PAYLOAD_DISABLE_PUSH=1`.
  - Preview READY `531f82b` (фикс client Payload import).
- **Следующий шаг:** Soft-save → `/blog` на preview/prod.

## 0. Портфолио — порядок: newest first (2026-11-24)
- **Симптом:** на `/portfolio` первыми шли AI Consultant / AI Audit Agent, а не последние добавленные (Origin, PSB, Ember…).
- **Причина:** SEO-коммит `5672b06` (A5, 23.11) добавил `PORTFOLIO_PIN_SLUGS` + `sortPortfolioForDisplay` — pinned `ai-consultant` / `ai-audit-agent` наверх сетки и featured на home.
- **Сделано (локально):** пин убран; CMS fetch `sort: ['order', '-createdAt']` (ручной `order`, внутри — newest); кэш `v32-newest-first` / cards `v9-newest-first`.
- **Ожидаемый порядок (order=0):** origin-coffee → psb-consulting → ember → mustang → la-scala → ora-60a → rosso → ai-consultant → ai-audit-agent → pro-interior → montblanc (order=1).
- **Следующий шаг:** commit/deploy → Soft-save любого portfolio project в Production admin (ISR 1h) или дождаться TTL → проверить `/portfolio`.

## 0. A5 — Недоиндекс 6 URL + ISR `/audit` (2026-11-23)
- **GSC (браузер, 23.11, last update 16.11):** Indexed **24** / Not indexed **33** / 5 причин.
  - **Обнаружена, не проиндексирована (5)** — целевые: `/portfolio/ai-audit-agent`, `ai-consultant`, `ora-60a`, `rosso-garage`, `/services/management` (crawl = Отсутствует; ai-consultant: найден через sitemap, никогда не crawлился).
  - **`/portfolio/ember`:** Inspection → «URL неизвестен Google», нет referring sitemap (хотя **сейчас** ember есть в live `sitemap.xml` — Google ещё не подхватил).
  - **Просканирована, не проиндексирована (24):** шум `_next/static/css/*` + favicon — не кейсы.
  - **404 (2):** `/&`, `/portfolio/Interior`. **Redirect (1):** `/portfolio/next-project`. **Canonical (1):** `/?utm_…Scamadviser`.
  - Indexed уже есть: `/audit`, `/services/enterprise-engineering`, `/portfolio` + la-scala/mustang/montblanc/pro-interior — **не** 5 кейсов выше.
- **Прод (curl):** все 6 (+ management) всё ещё в sitemap; management рядом с enterprise-engineering (A5-дроп не задеплоен).
- **Сделано (локально):** ISR PIT-056 `/audit`+`/portfolio/[slug]` `revalidate=3600`; SSR-перелинковка; sitemap drop management + 308 → enterprise-engineering.
- **Не сделано:** commit/deploy; GSC Request indexing по 5–6 URL (кнопка есть); `/he/audit` путей нет.
- **Следующий шаг:** deploy → curl HIT `/audit`; в GSC Request indexing: ember, ai-consultant, ai-audit-agent, ora-60a, rosso-garage (+ enterprise-engineering уже indexed; management после 308 уйдёт в redirect).

## 0a. A4 — Audit LP HTML lang/dir + robots (2026-11-23, локально)
- **Прод было:** все LP SSR `<html lang="en" dir="ltr">` (даже HE); `audit-*`/`leak-*` — meta `index,follow` + `X-Robots-Tag: noindex`; `ai-audit-*` уже index без конфликта; `/lp/audit/*` на apex тоже meta index.
- **Сделано:**
  - Роуты `/lp/audit/**` → группа `(audit-lp)` с отдельным root layout: SSR `lang`/`dir` из `x-lp-locale` (proxy), HE → `he`+`rtl`. Main `(frontend)` ISR не трогали (PIT-056).
  - Indexable отдельные страницы: `audit-*` (free), `leak-*` (calc), `ai-audit-*`. Pro/diag — noindex (meta уже был).
  - Apex `/lp/audit/*` → `X-Robots-Tag: noindex` (не конкурируют с `/audit`); canonical по-прежнему на субдомен.
  - Bootstrap: lock `leak-*` + path `calc|leak`; splash-skip для `ai-audit-*`/`leak-*`.
- **Тесты:** обновить/прогнать `auditLp.int.spec.ts` по команде. DoD A4 «leak-he noindex» сознательно снят — по запросу лендинги индексируются.
- **Следующий шаг:** commit/deploy → curl `ai-audit-he` / `audit-he` / `leak-he`: `lang="he" dir="rtl"`; free/calc/ai-audit без `X-Robots-Tag` noindex; apex `/lp/audit/he` — noindex header.

## 0a. A3 — Organization JSON-LD / Entity Graph (2026-11-23, локально)
- **Проблема (прод):** `founder.name: "Founder"`; `sameAs` без Instagram/YouTube; Facebook = share `…/share/1DKaM3k5ox/`.
- **Сделано:** `src/lib/brandSchema.ts` — founder Vadym Kovalenko + `@id`/`jobTitle`; `CANONICAL_SAME_AS` + IG/YT/FB vanity; `normalizeSameAsUrl` (share/profile → `https://www.facebook.com/erythro.ai`); `knowsAbout` GEO/audit/Next.js/agents/CRO; `areaServed` + Tel Aviv/Jerusalem/Haifa/Eilat. MCP `/api/mcp` и default/seed Facebook на vanity. Тесты `brandSchema.int.spec.ts` — 7/7 green. Docs: `AI_VISIBILITY.md`, `consultant/erythro-knowledge-base.md` (+ Obsidian).
- **Не сделано:** LinkedIn Company / Clutch / Crunchbase / Easy.co.il (Track E); CMS Site Settings Facebook на проде всё ещё share (JSON-LD всё равно нормализует); commit/deploy; Rich Results Test на проде после деплоя.
- **Следующий шаг:** commit/PR/deploy → проверить SSR HTML (`Vadym Kovalenko`, IG, YT, FB vanity) → Schema Validator / Rich Results Test. Опц.: Soft-save Site Settings Facebook на vanity.

## 0a. Templates — правило noindex для всех шаблонов (2026-11-23)
- **Запрос:** в https://github.com/erythroai-droid/templates.git добавить правило — закрыть шаблоны от индексации.
- **Сделано + push** (`2868cef` Close all templates from search indexing by default.):
  - Repo: `AGENTS.md`, `.cursor/rules/demo-noindex.mdc`, README § Demo noindex.
  - `ai-smart-card` + `scroll-film`: meta `robots: noindex`, `X-Robots-Tag`, demo `robots.txt`, пустой `sitemap.ts`; правила + AGENTS/CLAUDE/GEMINI/README; skill/playbook `ai-search-visibility` — демо noindex до client-domain go-live.
- **Следующий шаг:** нет (закрыто). Новые клиентские форки с `*.erythro.ai` уже noindex из коробки.

## 0a. Портфолио — закрыть демо от индексации (2026-11-22)
- **Запрос:** проверить все проекты портфолио и закрыть поддомены от индексации.
- **Сделано + push (коммит «Close portfolio demo from search indexing.»):**
  | host | repo | commit |
  |---|---|---|
  | ember.erythro.ai | ember `main` | `82c546b` |
  | la-scala.erythro.ai | LaScala `main` | `4239ae6` |
  | mustang.erythro.ai | Mustang `main` | `f8c42cb` |
  | ora60a.erythro.ai | ora60a `main` | `200d355` |
  | origin.erythro.ai | coffee `main` | `92222cf` |
  | psb.erythro.ai | consulting `main` (+`master`) | `58b03e3` |
  | rosso-garage.erythro.ai | rosso-garage `main` | `3ed4489` |
  | montblanc-frontend.vercel.app | Montblanc `main` | `c1e96b1` |
  | pro-interier.vercel.app | Pro-interier `main` | `f5c7b70` |
- Правки: `robots: noindex,nofollow` + `X-Robots-Tag` + `robots.txt` без Sitemap + пустой `sitemap.ts` где был. `erythro.ai` (AI Consultant / Auditor) не трогали.
- **Прод проверен (curl):** все 9 — `X-Robots-Tag: noindex, nofollow`, meta `noindex, nofollow`, новый `robots.txt`.
- **Следующий шаг:** если URL уже в Google — Removals в GSC; иначе закрыто.

## 0a. Портфолио — PSB Consulting + ORIGIN Coffee (2026-11-22)
- **Запрос:** кейсы по https://psb.erythro.ai/ (`C:\dev\consalting\redesign`) и https://origin.erythro.ai/ (`C:\dev\Coffee`) через `import:project`; EN/HE через Translater.
- **Сделано:** `content/imports/{psb-consulting,origin-coffee}/` (brief + facts.ru/en/he + media) → `pnpm import:project -- … --create`.
  - CMS: **#12** `psb-consulting` (websites, link psb.erythro.ai, media #220–226, без `solutionPlan`).
  - CMS: **#13** `origin-coffee` (websites, link origin.erythro.ai, media #227–233, `solutionPlan` → `ai-smart-card` #2).
- **Переводы:** `translate.erythro.ai` без DNS A → воркер недоступен; EN/HE через Gemini (`scripts/import-project/translate-facts.mjs`, `gemini-3.8-flash`). Helper `set-solution-plan.ts` для линка пакета.
- **Код (локально, не в main):** кэш `portfolio-projects-v31-psb-origin` + cards `v8-psb-origin`; OG `public/images/og/{psb-consulting,origin-coffee}.jpg` + карта в `ogImages.ts`.
- Админ: `/admin/collections/portfolio-projects/12` · `/13`. Страницы: `/portfolio/psb-consulting` · `/portfolio/origin-coffee` (после деплоя + Save).
- **Следующий шаг:** Soft-save #12 и #13 в Production admin (ISR 1h) → commit/deploy по команде для OG/ключей кэша → визуально EN/RU/HE. Опц.: DNS A `translate` → `46.202.155.56` (DNS-only), чтобы следующий импорт шёл через воркер.

## 0b. Leak LP waiting slider (2026-11-22, ветка `feat/leak-lp-waiting-green`)
- Правки 99–101: 4 EN-ролика Ember→ORA→Rosso→Coffee, жёсткое 16:9, `scale(1)`, новый Coffee render. Коммит/деплой — по команде.
- **Следующий шаг:** hard-refresh `?preview=waiting` → остальные ролики при необходимости → коммит.

## 0c. Leak LP (новый, Searchable-style) — подключён на тестовый маршрут (2026-11-18, локально)
- **Было:** WIP `5df6fa4` — только компоненты `src/components/leak-lp/*` + `leakLpCopy.ts`, ни одна страница их не рендерила.
- **Сделано:** `LeakLpClient.tsx` (полоса сверху, sticky header + языки, hero + окно продукта «Новый аудит / Пример результата» с автопрокруткой вкладок, «Измеряем…», bento, тёмный «Как это работает» + цифры + карточка отчёта, FAQ, финальный CTA, футер; шаг `ready` → `CalcResult`). Маршрут `src/app/(frontend)/lp/audit/leak/[locale]/page.tsx`, **noindex**, ни откуда не слинкован; `leak-*` и `/lp/audit/calc` не тронуты.
- `leakLp.css`: `text-transform: none` для h1–h3 (глобальные h2 были капсом). Bento: AI-карточка на 2 колонки (пустая ячейка).
- **Проверено в браузере:** RU 1440 и HE 375 — рендер без ошибок консоли, нет горизонтального скролла. `tsc`/build не запускались. Отправку формы не пробовал (создаст заявку).
- **Правка 2 (тот же день):** красный — только узкие акценты (1px-полоса заголовков, точки, 2px прогресс вкладок, маркеры потерь в примере, ошибки полей). Основные кнопки, шаги, переключатель, слайдеры шага 2 → чернильный `--lk-ink`; вторая строка H1 и надзаголовки → `--lk-faint`; красные dither-панели (bento «Потери», финальный CTA) убраны. Поля формы — 8px, рамка stone, фокус ink (оверрайд `.lk-form .audit-pill-shell` в `leakLp.css`, общий `FormPills` не тронут). Новый `LeakFinalCta.tsx`: тёмная сцена, дрейф точечной сетки, сканирующий свет, 3 ленты запросов к ChatGPT/Perplexity/Gemini/Google (точка green/red = попал ли бизнес в ответ); петли на паузе вне экрана и при reduced-motion. Проверено RU 1440, HE/RU 375.
- **Правка 3:** стиль приведён к HTML-отчёту (`erythro.ai/samples/audit/free-ru.html`): токены `.lk-root` — фон #f3f3f3, белые карточки 10px без теней, линии #e0e0e0/#d6d6d6, ink #1e1e1e, muted #554f42, gold #ffe9c7. Кнопки и поля формы — «пилюли» (999px, 1px ink-рамка, 14px/600, ~48px). Заголовки лёгкие (h1 500, h2 400). Надзаголовки — `.lk-label` (12px uppercase), бейдж hero — `.lk-badge-dark` (gold на ink), инструменты — `.lk-chip`, языки/вкладки окна — `.lk-seg`. Проверено RU 1440 (hero, bento, how) и HE 375; финальный блок — по DOM (панель браузера была скрыта).
- **Правка 4:** убраны все лишние CTA — кнопки hero («Рассчитать мои потери», «Пример отчёта»), кнопка в шапке, ссылка в верхней полосе, карточка «Сначала посмотрите реальный отчёт» в «Как это работает», кнопка в финальном блоке, полоса «Шаг 1 из 3» над формой. Единственный путь — форма в окне (кнопка «Запустить AI-аудит» + ссылка на пример отчёта). Блок «Измеряем…» → `LeakToolsGraph.tsx`: SVG-граф (десктоп — 2 колонки инструментов → узел «Ваш сайт»; мобайл — сверху/снизу), бегущие штрихи и пакеты (SMIL animateMotion) к центру, золотой скан в узле, красная точка-пинг; пауза вне экрана, reduced-motion без пакетов. Монограммы вместо логотипов (своих логотипов сервисов в проекте нет). clipPath внутри SVG ломал отрисовку узла в Chromium — скан сделан SMIL без clipPath.
- **Правка 5:** слово ChatGPT/Perplexity/Gemini/Google в подзаголовке — красная плашка с белым текстом (`.lk-engine`): все имена в одной grid-ячейке (ширина = самое длинное, текст вокруг не прыгает), смена — cross-fade + лёгкий blur 0.6s, раз в 2.6s. Заголовок формы 22/26px semibold. Логотип в шапке h-11/sm:h-14, шапка 72px. Граф «Измеряем…»: настоящие марки из simple-icons@13.21.0 (CC0 path data) в `toolLogos.ts` в фирменных цветах; Core Web Vitals — нарисованный спидометр, Chromium — марка Chrome. Центр — «облако графа» (26/20 точек golden-angle + точки входа проводов, рёбра к 3 ближайшим; рёбра мерцают по очереди, красные/золотые узлы пульсируют, золотое свечение «дышит»), подпись «230+ проверок». Точечные фоны убраны → `.lk-grad-dark` (bento «Потери», «Как это работает») и `.lk-grad-move` (медленно плывущий градиент в финальном блоке). Финальный блок: бейдж «Так клиенты ищут в AI-поиске» + легенда точек (зелёная — бизнес в ответе AI, красная — нет, клиент уходит к конкуренту).
- **Правка 6:** облако графа живое (rAF в `Cloud`, `LeakToolsGraph.tsx`): узлы кружат по эллипсу каждый со своей скоростью/направлением + лёгкое собственное покачивание; связи пересчитываются каждый кадр по расстоянию (пул из 140 `<line>`), поэтому сеть постоянно перестраивается; каждые ~0.5–1 с «вспыхивает» случайный узел — его связи краснеют и гаснут; концы проводов всегда пристёгнуты к ближайшему узлу. Анимирует только видимый вариант (десктоп/мобайл), пауза вне экрана; reduced-motion — статичная сеть. Проверка при скрытой панели — через подмену rAF на setTimeout (в скрытой вкладке rAF не тикает).
- **Правка 7:** убрано золотое свечение за облаком. Облако крупнее и плотнее: десктоп эллипс 175×135 / 42 узла / связь до 62, мобайл 145×108 / 30 узлов / связь до 54; узлы крупнее (3–5px), скорость вращения 0.14–0.44 рад/с, покачивание 10/8px, «вспышки» каждые 0.22–0.6 с, пул линий 260. Координаты облака округлены до 0.1 — убирает hydration mismatch (сервер и браузер по-разному округляли sin/cos).
- **Правка 8 (детализация облака):** глубина в 3 слоя по z узла — дальний (мелкие, бледные, медленнее: параллакс), средний, ближний (белые кольца с точкой и тенью `feDropShadow`). Вспышка = масштаб узла + расходящееся кольцо. Теги-показания (десктоп 6, мобайл 3; `LCP 3.8s`, `Schema.org`, `llms.txt` и т. д., точка зелёная/красная) висят на внешних узлах, разнесены по углам, едут за узлом и плавно меняют показание раз в 1.3 с без повторов на экране. Размытие дальнего слоя пробовали — убрано по просьбе, теги уменьшены (9.5/8.5px).
- **Правка 9:** больше внутренних отступов в карточках (облако, бенто, шаги «Как», статистика, форма калькулятора, финальный CTA). Шапка и футер — на всю ширину экрана (`max-w-none`, `lg:px-10`); контент секций остаётся в 1200px. Пробовали тёмную инверсию блока «Измеряем» и весь макет на всю ширину — оба отменены.
- **Правка 10:** блок «Измеряем» — белая полоса на всю ширину экрана (`border-y`, фон `--lk-card`), граф по центру в 1200px. Заголовок с lg выровнен влево по линии H1 героя (те же боковые отступы `px-4 sm:px-6`); на мобильном по центру, как и герой.
- **Правка 11 (граф инструментов):** карточки инструментов — плитка с логотипом на тонированном фоне, имя + что читаем (локализовано), мини-эквалайзер активности (десктоп), порт провода, мягкая тень. Заголовки групп — разделитель с пилюлей, бейдж-счётчик «4». Вместо «230+ проверок» — карточка-счётчик «Проверок проведено», число растёт на 1–9 каждые 0.25–0.9 с, пока блок на экране. **Стартовое число `COUNTER_BASE = 1 284 517` в `LeakToolsGraph.tsx` — заглушка, нужно реальное.** Мобайл: нижние провода входят в облако сбоку, чтобы обойти счётчик.
- **Правка 12:** в графе убраны все тени (карточки, заголовки, счётчик, передние узлы, теги). Скругление карточек 5px (плитка логотипа 4px). Обводки карточек — `.lk-hair`: `non-scaling-stroke` толщиной 1 физический пиксель (`--lk-hair` = 1/devicePixelRatio). Красная полоса заголовков `.lk-bar` — теперь `border-left` 1px (чётко при дробном масштабе экрана), отступ до текста 20px.
- **Правка 13:** фон блока «Измеряем» `#f8f8f8` (`!bg-[var(--lk-stone-50)]`), плашки белые. Счётчик ниже (десктоп y 362, мобайл 412). Заголовки разделов (h2) крупнее: 34→48px (блок «Измеряем» 32→44px). Пилюли групп — текст меньше (10/9px), отступы больше. Карточки инструментов выше (десктоп 68, мобайл 58) с бо́льшими внутренними отступами. Полоса `.lk-bar` — `border-left: 2px` (по просьбе).
- **Правка 14:** «Как это работает» — шаги связаны линиями от номера к номеру со стрелкой и бегущей красной точкой (`.lk-step-link`, `.lk-step-run`). 4 колонки: 1→2→3→4; 2 колонки (планшет): 1→2 и 3→4 (между рядами связи нет); 1 колонка: вертикальные линии. Последний шаг — номер на красном. RTL учтён.
- **Правка 15:** меню шапки абсолютно по центру (совпадает с центром верхней плашки), расстояние между ссылками 16/32px. Над формой убраны вкладки «Новый аудит / Пример результата» и вся вкладка-пример (`LeakShowcase` больше не импортируется). Форма в стиле карточек отчёта: красная верхняя граница 3px, рамка `--lk-line-2`; сверху строка «Экспресс-аудит · Free» + «~5 мин», под подзаголовком — «Потери в ₪ в месяц / Топ-3 проблемы / Отчёт на email» (шаг 1). Подзаголовок героя без «Google и» (en/ru/he), плашка 5px. Смена слова на плашке — GSAP (`gsap` 3.15 уже в зависимостях): буквы старого слова уезжают вверх, нового — въезжают снизу со стаггером; ширина плашки = самое длинное слово, текст не прыгает.
- **Правка 16:** у заголовка формы убрана красная линия. Кнопка «Запустить AI-аудит» красная (`.lk-btn-red`, на ховере темнее + красная тень). Плашка со сменой слова — скругление 3px; смена побуквенная (stagger 0.05/0.07 с, `back.out`), каждые 3.2 с. Первый экран `sticky` (z-0), всё ниже — слой `.lk-cover` (z-10, фон, тень сверху) и футер наезжают на него, как на основном сайте. `top` считается в JS: 72px, если герой влезает в экран, иначе отрицательный (прилипает, когда низ героя на экране) — на мобайле форма видна целиком до перекрытия.
- **Правка 17:** стек по секциям — каждая `section[data-stack]` (герой, «Измеряем», «Что проверяем», «Как», FAQ, финальный CTA) = `.lk-stack`: sticky, мин. высота `100svh − 72px`, контент по центру, тень сверху у каждой следующей; следующая наезжает на предыдущую по отдельности. `--stack-top` в JS на каждую: 72px или отрицательный, если секция выше экрана. Примагничивание: на `<html>` ставится `scroll-snap-type: y proximity` + `scroll-padding-top: 72px` (только на шаге формы, снимается при уходе). Обёртка `.lk-cover` удалена. Красная кнопка на ховере — только тень, цвет не меняется.
- **Правка 18:** секции больше не заходят под шапку: sticky всегда `top: 72px`; секция, чей контент выше `экран − 72px`, помечается `data-tall` и прокручивается обычно (без прилипания). Вертикальные отступы секций на lg — от высоты окна (`clamp(..vh..)`), карточки бенто на lg плотнее — при 1440×900 и 1920×1080 все 6 секций ровно в экран и стопкой; при 1440×760 «Что проверяем» — обычная прокрутка; на мобайле стопкой только FAQ и финальный блок. Футер — своя точка snap (`scroll-snap-align: end`), в конце страницы больше не отскакивает.
- **Правка 19:** «задержка» перед наездом — у каждой прилипающей секции (кроме `data-tall` и последней) `margin-bottom: 40svh`: секция стоит целиком под шапкой ещё 40% экрана прокрутки, потом наезжает следующая.
- **Правка 20:** плашка «Бесплатно · 230+ проверок» перенесена внутрь sticky-шапки (только на шаге формы) — больше не уезжает. Высота шапки меряется в JS → `--lk-head` на `<html>` (109px на десктопе), от неё `top`/`min-height` секций, `scroll-padding-top` и проверка `data-tall`. В конце `main` — пустой блок `h-[40svh]`, футер перенесён внутрь `main`: sticky-секция не может пережить свой контейнер, поэтому раньше FAQ уезжал, когда финальный блок наезжал до середины, а финальный блок уходил под шапку, когда появлялся футер. Теперь FAQ стоит до полного перекрытия, финальный блок стоит до конца, футер наезжает на него. «Что проверяем» на lg ещё плотнее (`gap-6`, `py clamp(20px,2.5vh,96px)`) — при 1440×900 все 6 секций влезают.
- **Правка 21 (позиционирование «аудит», не «калькулятор потерь»):** тексты лендинга в `leakLpCopy.ts` переписаны на en/ru/he — без «калькулятор», «потери», «расчёт», «во сколько обходится»: title/description, кикер «AI-аудит сайта · CRO и GEO», H1 «Узнайте, что мешает сайту получать заявки — и что исправить в первую очередь», бенто «Четыре направления. Один понятный план.» / «Бизнес-эффект», «Как» до «плана исправлений», FAQ про «оценку эффекта», финал «Посмотрите на сайт глазами клиентов и AI.». Тексты формы (общие с `auditCalcCopy`) переопределены только в `LeakCalcPanel.tsx` (`copy = {...baseCopy, …}`), общий файл не тронут. Логика формы не менялась (шаг с выручкой = «оценка эффекта в ₪»). Неиспользуемые ключи `tab*`/`pv*` (только для `LeakShowcase`) не правились. В финальном блоке кнопка «Запустить аудит» (`.lk-btn-red`) → плавный скролл наверх и фокус в поле «Адрес сайта» (пропуская honeypot `hp_*`). **Не тронуто:** экран результата после отправки (общий `CalcResult`) — там по-прежнему «потери».
- **Правка 22:** секции больше не центрируются по вертикали (`.lk-stack` → `justify-content: flex-start`); верхний отступ во всех 6 секциях одинаковый — `pt-12` / `lg:pt-10` (40px), снизу свободное место (у «Что проверяем» `lg:pb-4`). Финальный чёрный блок ниже (контент `py-8/sm:py-10`, ленты `pt/pb-5–6`): 544px при 1440. Плашка сверху — одна строка, `text-[11px] sm:text-[12px]`, `whitespace-nowrap` (шапка 102px). Новый `ScrollAids` в `LeakLpClient.tsx`: справа точки по секциям (lg+, активная — красная полоса, подпись на ховере, клик → переход к месту прилипания секции; позиции считаются по потоку, т.к. секции sticky) и внизу первого экрана пилюля «Листайте вниз» с мышкой (скрывается после 40px прокрутки, клик → ко 2-му блоку). На мобайле точек нет.
- **Правка 23:** единая ширина контента во всех секциях — `.lk-stack > * { width: 100% }` (в flex-колонке `mx-auto` сжимал контейнеры: FAQ был 996px, «Измеряем» 880px), финальная секция — отступы перенесены внутрь контейнера; везде контент 144…1296 при 1440. Заголовки на lg по левому краю на одной линии (финальный — внутри чёрной карточки, с красной линией `lk-bar`, контент карточки на lg слева). Красные линии везде одна и та же `.lk-bar` (border 2px). Верхний отступ секций `pt-14` / `lg:pt-16` (64px), у героя убран лишний `lg:pt-6`. «Что проверяем» влезает: плашки в тёмной карточке в одну строку (`whitespace-nowrap`, 13px) и короче, текст карточки короче. Точки/пилюля заменены на элемент как на основном сайте (`ScrollSideButton`): справа на lg «Наверх · 01 | 1px-трек с красным маяком | 06 · Вниз» (9px, `useBackdropContrast` — светлый над тёмным блоком); на мобайле внизу первого экрана «Вниз» + короткий трек. Баг: у `data-tall` секций оставался `top: var(--lk-head)` при `position: relative` → секция съезжала на высоту шапки (пустая полоса на мобайле); добавлен `top: auto`.
- **Правка 24:** заголовки секций без `max-w` (на всю ширину блока), подзаголовок финала без `max-w`/`text-balance` — одна строка. Два заголовка не влезали даже на всю ширину (1358 и 1499px при 1152) — укорочены (ru/en/he): «Измеряем инструментами Google и AI-поиска», «От сайта до плана исправлений за 5 минут.». FAQ — одна колонка (заголовок сверху на всю ширину, вопросы ниже), раньше заголовок сидел в узкой левой колонке и переносился. При 1440 все h2 в одну строку на ru/en/he, все секции в экран.
- **Правка 25:** подзаголовки блоков на lg с отступом слева 30px (`lg:ps-[30px]` в `SectionHead` и в финальном блоке); зазор красная линия → текст заголовка `.lk-bar` 20 → 28px, чтобы текст заголовка и подзаголовок стояли на одной линии (+29/+30 от линии).
- **Правка 26:** финальный блок разделён: слева текст, легенда и кнопка (колонка 1.5fr, заголовок `text-balance` — 2 строки, подзаголовок в 1 строку на ru/en/he), справа (1fr) `NetCanvas` — живой фон из графов на canvas (дрейфующие узлы, связи по расстоянию, красные «горячие» узлы с пульсом; пауза вне экрана, статичный кадр при reduced motion) + 5 плавающих карточек запросов (`.lk-float`), маска-переход к тексту (RTL учтён). Бегущие ленты запросов убраны. FAQ: плавное раскрытие (`.lk-acc`, grid-rows 0fr→1fr + fade), после вопросов кнопка «Написать инженеру в WhatsApp» (`.lk-btn-outline`: белая, чёрная обводка, ховер — чёрная), ссылка wa.me с готовым текстом (`faqWaText`). «Что проверяем»: подзаголовок без `max-w` — одна строка; бенто-сетка на 6 колонок (4+2 / 3+3) — «Формы заявок» и «AI-видимость» одной ширины. Верхняя плашка и футер — угольные (`--lk-dark`), обе высотой 32px, светлый текст; в футере заметка обрезается многоточием на узких экранах.
- **Правка 27:** финальный чёрный блок выше: левая колонка `lg:min-h-[640px]`, `lg:py-24`, `lg:px-12`, контент по центру по вертикали, `gap-5`; мобайл `py-14`/`sm:py-16`. При 1440×900 блок 640px (было ~500), секция по-прежнему в экран, подзаголовок в 1 строку на ru/en/he.
- **Правка 28:** H1 шире «заявок» (у части сайтов нет форм): «Узнайте, что мешает вашему сайту расти — и что исправить в первую очередь» / «See what holds your website back — and what to fix first» / «גלו מה מעכב את האתר שלכם — ומה לתקן קודם» (неразрывный пробел перед тире). Подзаголовок «Что проверяем» — «по влиянию на бизнес»; title — «скорость, конверсия, видимость в AI».
- **Правка 29:** ссылки меню («Что проверяем», «Как это работает», «Вопросы») больше не используют нативный якорный переход (он брал текущую, «прилипшую» позицию секции и `scroll-mt-20` при шапке 105px — блок не доезжал). Новый `scrollToStack()` в `LeakLpClient.tsx`: точка прилипания по потоку (верх `main` + высоты и `margin-bottom` предыдущих секций) − `--lk-head`, плавно, хеш в адресе обновляется. Открытие страницы с `#checks/#how/#faq` докручивает так же. Проверено: после клика секция ровно от 105 до 900px при 1440×900.
- **Правка 30 (дизайн утверждён):** экран результата/ожидания в стиле «аудит»: в `CalcReport.tsx` добавлен `CalcCopyProvider` (React-контекст, по умолчанию `auditCalcCopy` — калькулятор `/lp/audit/calc` не изменился), 14 компонентов берут тексты через `useCalcCopy()`. Лендинг оборачивает себя в провайдер с `src/lib/leakResultCopy.ts` — 25 ключей без «потерь/утечек» («Потенциал роста», «Оценка эффекта», «Главный приоритет», «Где точки роста»…), en/ru/he. Экран результата глазами не проверен (нужен реальный готовый аудит). Хвосты: удалён `LeakShowcase.tsx` и 28 неиспользуемых ключей, исправлена ошибка типов `motion.tsx` (Reveal через `createElement`). Счётчик `COUNTER_BASE` оставлен заглушкой (решение пользователя).
- **Git:** ветка `feat/leak-lp-audit`, коммит `addf76e` (только файлы лендинга + `CalcReport.tsx`), git push в `origin` сделан. GitHub PR не открывался (создаёт пользователь). Не в коммите: `NOW.md` (чужие правки RLS/EMBER рядом), `tsconfig.json` (`jsx` сменил сам Next), прочие untracked.
- **Известное:** в dev после серии правок Turbopack держал старый SSR-чанк `/lp/audit/calc` (500 «baseCopy is not defined») — лечится перезапуском dev-сервера.
- **Прод (2026-11-18):** GitHub PR #422 смержен в `main` (`746932a`), Vercel site deploy прошёл — `erythro.ai/lp/audit/leak/{ru,en,he}` отдают 200, новый H1/title, `noindex, nofollow`, 6 секций, консоль чистая; `/lp/audit/calc/ru` — 200, без изменений. PR не трогал `services/audit-agent` → VPS worker redeploy не нужен.
- **Проход по шагам на проде (2026-11-18):** шаги 1–2 формы ок; отправка тестовой заявки из автоматизированного браузера отклонена антиботом (`POST /api/contact` 403, «Не удалось пройти проверку») — не обходили. Экран результата смотрели через `?report=271&k=…` (пример отчёта), ожидание — локально `?preview=waiting`.
- **Правка 31 (в коммите «result-screen»):** экран результата в стилистике лендинга. `CalcReport.tsx`: второй контекст `CalcPaletteProvider` (по умолчанию LILAC/CORAL; 6 компонентов затеняют `LILAC`/`CORAL` значением из контекста). Лендинг передаёт `LK_REPORT_PALETTE` (ink/stone + красный). В `leakLp.css` (только под `.lk-root`): тёмные панели `calc-loss-flow`/`calc-fix-flow` → угольный градиент лендинга без «жидких» пятен, `calc-tech-flow` → `--lk-bg`, заголовки без капса/black, `font-mono` → Inter, скругления 16/14/12 → 10px, лиловые утилиты → ink/stone, индиго-«стекло» в оффере → нейтральное. Скан: 0 лиловых цветов на экране результата; калькулятор `/lp/audit/calc` — прежний фиолетовый. В `leakResultCopy` добавлен `step4Stage3IssueScore` (было «около 1% потерь»). Осталось на выбор: минусы у «потенциала» (−10%, «Всего потенциал −16%»), мятный акцент «3–5 дней».
- **Правка 32 (в коммите «result-screen»):** без тёмных блоков в результате. `calc-loss-flow`/`calc-fix-flow` под `.lk-root` → фон `--lk-bg`, белые утилиты инвертированы через `[class~=…]` (белый текст остаётся только на красных кнопках/бейджах), «стекло» оффера → белые карточки, inline-белые цифры → ink, мятный → `#1d7a12`, полоса «Итого» → белая карточка. Скан: крупных тёмных блоков нет (только кнопка «Открыть отчёт Free»), текст с контрастом < 3 — только старые цветные бейджи статусов («Хорошо/Внимание/Риск») и серое «/ 100» (так же и в калькуляторе). Калькулятор — по-прежнему тёмный. Урок: в `leakLp.css` селекторы классов Tailwind с `[#…]`/`/` писать через `[class~='…']` — неэкранированные ломают сборку (500).
- **Правка 33 (в коммите «result-screen») — экран результата в стиле `erythro.ai/samples/audit/free-ru.html`, без чёрных плашек, красный только у 2 главных кнопок:** контейнер результата `main.lk-result`; на `<html>` пока открыт лендинг — `data-lk` (для плавающей кнопки «вниз», она порталится в `body`, там токены `--lk-*` не определены → цвета литералами). Все блоки = карточки отчёта (`#f8f8f8`, 0.75px `#e0e0e0`, 10px, 60px, без full-bleed), заголовки 26px/400, цифры 400, без text-shadow. Красные/тёмные плашки (бейджи, кружки шагов, иконки, «−10%», фильтр, «Открыть отчёт Free») → stone/белые с тёмным текстом; красные цифры/«Критично»/«Верните заявки» → ink; KPI-бейджи — контурные (зелёный/янтарный только текст); прогресс-бары — `--lk-faint`; кольцо — тонкое, доля «доходят» зелёная, остальное серое. Скан: тёмных плашек 0, красного текста 0, низкого контраста 0, красный фон — только «Получить план исправлений» и «Запустить спринт». Калькулятор не затронут (фиолетовый, красная кнопка, `data-lk` нет). Правило пользователя записано в память: `no-black-plates-red-sparingly`.
- **Правка 34 (в коммите «result-screen») — цвета как в `free-ru.html`:** статусы цветом, цифры ink. KPI-плитки — белые карточки с полоской 3px сверху (зелёная `#10b981` / золотая `#c99839` / коралл `#e07a5f` / красная `#e52421`), бейджи: «Прирост» — зелёная пилюля `#d6f5d2/#0e5a06`, остальные — оранжевый тег `#ffe6cf/#8f3f00/#ff7900`. Кольцо = индикатор отчёта: серая дорожка 3px `#b3b3b3` + оранжевая дуга 7px. Бары потенциала — оранжевые. «Главный приоритет» — оранжевый тег, прочие доли — контурные. Карточки «Почему это происходит» — полоска 3px (первая красная, остальные `#6b6b6b`), номера шагов — белые с красной обводкой. Шкалы техотчёта снова цветные (красные сегменты → оранжевые), теги «Хорошо/Отлично» — зелёные, «Критично» — оранжевый. Красные CTA без свечения. Скан: тёмных плашек 0, красного текста 0, красный фон только у 2 CTA.
- **Git (2026-11-19):** правки 31–34 + этот `NOW.md` закоммичены в ветку `feat/leak-lp-result-style` (от `feat/leak-lp-audit`, уже смерженной в `main` через GitHub PR #422). git push не делался, GitHub PR не открывался. Не в коммите: `AGENTS.md`, `docs/PLAN-deferred.md`, `.cursor/rules/deferred-hardening.mdc`, `src/payload-types.ts`, `tsconfig.json` (`jsx` сменил сам Next), прочие untracked. `tsc`: ошибок в файлах лендинга/`CalcReport` нет (есть старые в `getSiteContent.ts`, `richTextConverters.tsx`, `tests/int`).
- **Правка 35 (2026-11-19):** `data-zone` + кольцо как в `free-ru.html` (дорожка `#c9c9c9` 3px `1.5 6`); зоны сначала красили цифры (потом перекрыто правкой 36).
- **Правка 36 (2026-11-19):** токен `--lk-coral` `#ff4542`; крупная цифра hero — coral; палитра `LK_REPORT_PALETTE.coral` → `#ff4542`.
- **Правка 37 (2026-11-19):** диаграммы и плашки по `zoneOf` (%): green / orange / coral.
- **Правка 38:** пробовали тёмный full-bleed как leak-en (уголь вместо lilac) — пользователь: «тёмный тяжёлый, не нужно».
- **Правка 39 (2026-11-19):** снова светлые карточки `#f8f8f8` (hero + offer + mid), без full-bleed dark; blobs скрыты. Остаются coral-цифра и zoneOf для диаграмм/плашек. Как на лендинге: тёмный только точечно (на результате — не используем).
- **Правка 40 (2026-11-19):** ориентир [searchable.com/solutions/agencies](https://www.searchable.com/solutions/agencies) — мало цвета, большие отступы. Только `.lk-result` в `leakLp.css`: gap секций 56/80px, padding карточек hero/offer 56–88px, KPI-бейджи без заливки (цвет только в слове + тонкая полоска 2px), суммы этапов — ink (зону несёт бар), строка «Итого» — белая карточка, цифра coral. Крупная цифра hero и CTA по-прежнему `#ff4542`. Калькулятор не тронут.
- **Правка 41 (2026-11-19):** экран результата полностью ч/б. `LK_REPORT_PALETTE` — ink/серый (без coral и розовых soft/wash/ring). В `.lk-result` токен `--lk-coral` = `#1e1e1e`; зоны, кольцо, бары, бейджи, полоски заголовков, кнопки CTA, «Итого» — чёрный/белый/серый. Отступы правки 40 сохранены. Цвет возвращаем по одному акценту. Калькулятор не тронут.
- **Правка 42 (2026-11-19):** карточка «Кто доходит до заявки» (`.calc-insight-card`) — лёгкая тень, `overflow: hidden` + `min-w-0`, glow у SVG снят; высота компактная (padding как раньше, `align-self: start`, без увеличения кольца), чтобы 4 KPI снова влезали на первый экран. Минусы у этапов/итога убраны на leak-LP (`signedLoss: false`) — «потенциал», не «потери»; бары = доля от суммы. Калькулятор по-прежнему с `−`.
- **Правка 43 (2026-11-19):** на экране результата — чёрная полоска в шапке (как на форме): домен + «Отчёт об аудите · 230+ проверок»; строка `.calc-hero-meta` в герое скрыта, H1 без верхнего отступа → ниже по высоте.
- **Правка 44 (2026-11-19):** цвет только у дуги кольца (4 зоны `zoneOf`: ≥95 green / ≥85 yellow / ≥76 orange / else red). Пунктирный трек кольца 1.25px, дуга 4px. Полосы этапов — тонкие 2px, заливка ink (не зона). Цифра в центре кольца и цифры этапов — ink. Легенда по левому краю. Калькулятор не тронут.
- **Правка 45 (2026-11-19):** блок справа: `Прогнозируемый прирост`; `Прирост* +{lostPct}%` = сумма этапов; сноска под «Прирост»; без линии перед ним. H1 % и `+N%` — coral `#ff4542`. CTA красная + красная тень; «Смотреть разбор» белая → hover чёрная. WhatsApp в шапке (`Получить консультацию в WhatsApp`, radius 3px). Итог карточки: «Потенциал роста». Внутренний padding Hero: 40px сверху и снизу; боковые 72px (хвост `padding: 88px 72px`) убраны — снова отступы контейнера. Отдельная кнопка-скролл убрана. «Смотреть разбор» — чёрная обводка, стрелка качается. Серый текст KPI: курсор pointer; на плашке цифра и заголовок 14px в одну строку; цветная линия 14px; у плашек padding сверху и снизу 10px, «?» по центру. Кикер — «По результатам аудита»: 24px, weight 600, uppercase. Калькулятор без изменений.
- **Правка 46 (2026-11-19) — блоки ниже героя:** герой результата утверждён, не трогать. В `CalcReport.tsx` только хуки-классы и `data-top` (у главного приоритета): `calc-br-row/num/track/fill/go/total`, `calc-stage-tag`, `calc-why`, `calc-why-line/num/card/plate/act/ico/issue/ico-issue/arrow`, `calc-fix-bonus/list/num/gain/check/tile`, `calc-cta-total`. Стили — новый блок в конце `leakLp.css`, селекторы `:is(.hook, #lk-boost#lk-boost)` (специфичность 2 id, чтобы перебить старые оверрайды с `#loss-breakdown`). Палитра: оранжевый `--lk-ind` (как дуга кольца) — полосы долей (главная — градиент, прочие светлые), тег/плашка главного приоритета, иконка «Где спотыкается» (панель тёплая `#fffaf5`); красный — только 2px край главной строки/карточки; чёрный — только угольный градиент на «Итого» и на плашке суммы/срока в финальном CTA; зелёный мягкий — «+N% возвращаем» и галочки оффера; бонус Pro — золото `--lk-gold`. Номера — белые кружки (главный с ink-обводкой), линия таймлайна пунктир. Проверено RU 1440, HE 375: без горизонтального скролла, консоль чистая; `/lp/audit/calc` — прежний лиловый.
- **Правка 47 (2026-11-19):** (1) все 2px-линии у h2 на экране результата снова красные (`CardTitle`, `ReportH2`). (2) Этапы окрашены по зоне `zoneOf(s.score)` (≥95 зелёный / ≥85 жёлтый / ≥76 оранжевый / иначе красный): `data-zone` добавлен на строку «Где уходят», номер/карточку/плашку «Почему», номер в списке оффера; CSS-переменные `--z/--z-soft/--z-line/--z-ink/--z-on` под `.lk-result [data-zone]`. Номера — залитые кружки цвета зоны с мягким ореолом; боковых цветных полос у строк/карточек нет (ровная рамка, в т.ч. убрана красная 2px у главного приоритета); полоса доли и плашка % — цвет зоны; тег «Главный приоритет» — ink-контур. На демо-данных (35/72/62/45) все 4 этапа красные — открытый вопрос: зона по баллу или по доле «доходят» (100 − уходят%). (3) 4 KPI в герое — чёрные карточки 10px (сетка: крупная цифра + «?» сверху, подпись снизу, цветная 2px-риска сверху по тону, мягкое свечение тона в углу, подъём на ховере); старые бегущая точка и вертикальная риска скрыты. CTA героя при 1440×900 ещё на первом экране (низ 880px). Проверено RU 1440, HE 375, консоль чистая.
- **Правка 48 (2026-11-19):** меньше цвета. Зона этапа теперь только тонко: белый номер с обводкой 1px цвета зоны (без заливки и ореола), полоса доли 2px цвета зоны, в «Почему» короткая риска 32×2px сверху карточки; плашка %, панель «Где спотыкается» и её иконка — нейтральные (серый/белый). Номера в оффере — так же обводкой. KPI героя: «?» скрыт, текст бывшего поп-апа — третьей строкой в карточке (под тонким разделителем, 12.5px, белый 62%). Из-за этого при 1440×900 кнопки героя ушли ниже первого экрана (низ 957px). Проверено RU 1440, HE 375, консоль чистая.
- **Правка 49 (2026-11-19):** номера этапов («Где уходят», «Почему», оффер) — белые с ink-обводкой 1px; номер главного приоритета (#1) — сплошной красный, белая цифра; тег «Главный приоритет · N%» — красный с белым текстом. KPI героя: строка «цифра | вертикальная 2px линия цвета тона | заголовок», ниже описание (бывший поп-ап); верхняя риска убрана; до 639px заголовок переносится под цифру (линия слева от него). При 1440×900 кнопки героя всё ещё ниже первого экрана (низ 935px). Известное (не наше): на RU 375 кнопка WhatsApp в шапке обрезается «Wha…».
- **Правка 50 (2026-11-19):** KPI ниже: цифра 22–28px, заголовок 15px, описание 12px, padding 14/18; отступы ряда KPI 16px, кнопок 20px, верх героя 8px — при 1440×900 кнопки героя в экране (низ 889px). «Где уходят»: заливка полос у этапов с чёрным кружком — ink, у №1 (красный кружок) — красная. У всех номеров убрана унаследованная 1px ink-рамка (кольцо только inset-тенью, у красного №1 обводки нет). «Почему»: плашки % снова цветные (тон зоны), панель «Действие посетителя» — холодная серая, «Выявленная проблема» — тёплая янтарная с янтарной иконкой. Тексты колонок в `leakResultCopy.ts`: «Действие посетителя / Выявленная проблема» (en: Visitor action / Issue found, he: פעולת המבקר / הבעיה שאותרה) — вместо «Что делает клиент / Где клиент спотыкается»; калькулятор не тронут. Проверено RU 1440, HE 375.
- **Правка 51 (2026-11-19) — второй акцент фиолетовый** (лиловая палитра калькулятора, как в отчёте `leak-en …?report=271`): токены `--lk-violet` #54408a / `-deep` #3d2c66 / `-mid` #8b74c7 / `-soft` #f1edfa / `-wash` #f9f7fd / `-ring` #d6cfe6 под `.lk-result`. Применено: номера этапов 2–4 («Где уходят», «Почему», оффер) — фиолетовая заливка, белая цифра; их полосы — `-mid` на лиловом треке; теги долей и стрелки — лиловые; линия таймлайна «Почему» 2px `-ring`, риска сверху карточки фиолетовая; плашки % этапов 2–4 лиловые; панель «Действие посетителя» — лиловая с фиолетовой иконкой («Выявленная проблема» остаётся янтарной); у тёмных «Итого» и суммы в CTA свечение фиолетовое вместо оранжевого. Красный — только этап №1 (кружок, полоса, тег, стрелка, риска). Герой не тронут. Проверено RU 1440, HE 375, консоль чистая.
- **Правка 52 (2026-11-19):** второй акцент: фиолетовый → тёмно-серый по просьбе. Токены переименованы `--lk-violet*` → `--lk-acc2*` (+ `--lk-acc2-glow` для свечения тёмных «Итого»/CTA): #4a4a4a / deep #2e2e2e / mid #7a7a7a / soft #eeeeee / wash #f7f7f7 / ring #d9d9d9. Бронзовый вариант записан комментарием рядом (#8c6a3f / #5e4526 / #b08d5e / #f6efe5 / #fbf8f3 / #e6d7c2, glow rgba(176,141,94,.3)) — переключается заменой 7 значений. Проверено RU 1440.
- **Правка 53 (2026-11-19):** второй акцент → бронзовый (#8c6a3f / deep #5e4526 / mid #b08d5e / soft #f6efe5 / wash #fbf8f3 / ring #e6d7c2, glow rgba(176,141,94,.3)); тёмно-серый набор оставлен комментарием. Панель «Выявленная проблема» стала нейтральной светло-серой (#f5f5f5), чтобы не сливаться с бронзовой «Действие посетителя»; иконка проблемы — янтарная. Проверено RU 1440, HE 375, консоль чистая.
- **Правка 54 (2026-11-19):** второй акцент → чёрный (ink #1e1e1e: номера 2–4 залиты чёрным, полосы чёрные, трек #eeeeee, теги/плашки светло-серые, ring #d6d6d6, свечение тёмных «Итого» — слабое золотое). Бронзовый и тёмно-серый наборы — комментариями в блоке правки 51/52. «Действие посетителя» — светло-серая с чёрной иконкой, «Выявленная проблема» снова тёплая янтарная (#fff8ef). Проверено RU 1440, HE 375, консоль чистая.
- **Правка 55 (2026-11-19):** номера 2–4 («Где уходят», «Почему», оффер) — как бейджи долей: светло-серая заливка #eeeeee, обводка 0.75px #d6d6d6, ink-цифра (по макету пользователя). №1 — сплошной красный. Полосы 2–4 пока чёрные.
- **Правка 56 (2026-11-19):** номера 2–4 (везде) — белые, обводка 1px #d6d6d6, цифра 400 (по референсу пользователя); №1 — сплошной красный. Полосы 2–4 чёрные.
- **Правка 57 (2026-11-19):** ореол 5px вокруг номеров на линии шагов «Почему» — белый (#fff) у всех, включая красный №1 (было #f3f3f3).
- **Правка 58 (2026-11-19):** панели «Почему» по референсу пользователя: «Действие посетителя» — белая, рамка 1px ink, иконка — чёрная плитка 6px с белым значком; «Выявленная проблема» — #f7f7f7, рамка 0.75px #e3e3e3, иконка — коралловая плитка #ff4542 с белым значком; стрелка #9a9a9a. Для всех 4 карточек. Проверено RU 1440, HE 375.
- **Правка 59 (2026-11-19):** главный приоритет в коралловом #ff4542: кружки №1 («Где уходят», «Почему», оффер) и плашка % в «Почему» (белый текст, без обводки). Тег «Главный приоритет», полоса и стрелка №1 — по-прежнему красный #e52421.
- **Правка 60 (2026-11-19):** «Где уходят клиенты»: суммы этапов и «Итого» всегда со знаком минус (−13% … −22%) — в `LossBreakdown` знак больше не зависит от `signedLoss` (калькулятор и так был со знаком; плашки % в «Почему» и герой — без знака, как были). Строка №1 — левый (inline-start) бордер 3px коралловый #ff4542 — по прямой просьбе пользователя, несмотря на подсказку impeccable про side-tab.
- **Правка 61 (2026-11-19) — проценты этапов как потери:** знак минус у этапов и итога везде, кроме KPI-плашек: карточка «Результаты аудита» в герое (−13 … −2, «Суммарные потери −22%»), «Где уходят» (правка 60), плашки «Почему» (`stageLoss(…, true)` в `LossHero`/`StageTimeline`, итог героя `−${lostPct}%`). Тексты `leakResultCopy.ts` (en/ru/he): «Прогнозируемый прирост» → «Потери по этапам» (Drop-off by stage / נשירה לפי שלב); «Потенциал роста» → «Суммарные потери» (Total drop-off / סך הנשירה); подпись → «Доля посетителей, которые уходят без заявки»; тег → «{s}% всех потерь»; подзаголовок «Где уходят» → «Потери посетителей по этапам воронки — от наибольших к меньшим.». Не менялись: KPI «+22% Прирост» и абзац героя «…в этом и потенциал роста» (про возврат доли). Калькулятор не затронут (там знак был всегда). Проверено RU/EN 1440, HE 375.
- **Правка 62 (2026-11-19):** 4 KPI в герое — вместо чёрных плашек светлые карточки отчёта: белый фон, рамка 0.75px #e0e0e0, без градиента/тени/подъёма; цифра 20px/500, вертикальная цветная линия 16px по тону, заголовок 14px/600 ink, описание 12px серое под тонким разделителем. Ряд KPI 110px (было ~150), кнопки героя при 1440×900 в экране (низ 875px). Проверено RU 1440/375, HE 375.
- **Правка 63 (2026-11-19):** KPI-карточки героя — боковой (inline-start) бордер 3px в цвете тона (`--kpi-tone`: зелёный/оранжевый/красный), как вертикальная черта внутри. По просьбе пользователя. Проверено RU 1440, HE 375 (в RTL бордер справа).
- **Правка 64 (2026-11-19):** абзац героя «Из каждых 100 посетителей…» (`.calc-hero-sub`) — на белой карточке (рамка 0.75px, 10px, padding 14/20), шрифт 15–18px, отступы 28/16. При 1440×900 кнопки героя в экране (низ 843px). Проверено RU 1440, HE 375.
- **Правка 65 (2026-11-19):** у карточки «Из каждых 100 посетителей…» иконка «посетители» (lucide users, белая на чёрной плитке 32px/8px) в начале строки через `::before` (data-URI SVG), отступ текста 64px, RTL — справа; шрифт 15–17px — на 1440 текст в одну строку (карточка 56px, кнопки героя низ 842px). На мобайле иконка прижата к верху. Проверено RU 1440, HE 375.
- **Правка 66 (2026-11-19):** иконка карточки «Из каждых 100…» заменена на информационную (lucide info: «i» в круге, белая на чёрной плитке) — по просьбе пользователя.
- **Правка 67 (2026-11-19):** иконка «i» у карточки «Из каждых 100…» — на коралловой плитке #ff4542. KPI-карточки героя кликабельны: в `CalcReport.tsx` (ветка `!signedLoss`, только лендинг) добавлена ссылка-оверлей `a.calc-kpi-go` → `#loss-breakdown` (`scrollToId`, aria-label en/ru/he); при ховере/фокусе карточка затемняется (rgba(30,30,30,.62)), по центру белая круглая кнопка 44px со стрелкой вниз (покачивается; reduced-motion — без анимации). Баг по ходу: описание (бывший поп-ап) — grid-item с z-index 9 перекрывало оверлей → `z-index:auto`. `#loss-breakdown` под `.lk-result` получил `scroll-margin-top: var(--lk-head)+24px` — переход (и «Смотреть разбор») больше не прячет заголовок блока под липкой шапкой. Проверка: при скрытой панели браузера плавная прокрутка не анимируется (так же у старой кнопки «Смотреть разбор»), переход проверен подменой на мгновенную — блок встаёт на 129px под шапкой 105px. Глазами плавный переход не смотрели.
- **Правка 68 (2026-11-19):** эффект затемнения KPI-карточек убран. Та же ссылка `a.calc-kpi-go` теперь — маленькая круглая кнопка 28px (белая, обводка #d6d6d6, ink-стрелка вниз с покачиванием; ховер/фокус — чёрная с белой стрелкой) справа от заголовка в строке «цифра | черта | заголовок | кнопка»; на мобайле — справа от цифры. Клик — к «Где уходят клиенты». Цвет стрелки пришлось задать с `!important` (старое правило красит все span в карточке белым). Проверено RU 1440, HE 375.
- **Правка 69 (2026-11-19):** кнопки со стрелкой в KPI-карточках меньше: 22px, стрелка 11px.
- **Правка 70 (2026-11-19):** кнопки KPI без серой обводки, фон #f1f1f1 (чтобы были видны на белом); смена цвета при ховере плавнее — 0.45s.
- **Правка 71 (2026-11-19):** фон кнопок KPI — белый (без серой подложки и обводки); на ховере — чёрная.
- **Правка 72 (2026-11-19) — оффер и техотчёт:** бонус «Глубокий аудит Pro в подарке» — зелёный (#eef9ec, рамка #cfeccb, плитка иконки и тег #22bf16 с белым, «₪0» #1d7a12). Плитки под оффером («3–5 дней», «2 400 ₪», «+28%», «230+») — цифры были белыми на белом, теперь ink (прирост — зелёный), подписи серые. Аккордеон «Технические подробности» — по ширине остальных блоков (у `.calc-tech-flow > div` сняты max-w и боковые отступы; на 1440 левый край 48px, на 375 — 16px, как у остальных). Шкалы «Результаты диагностики по 5 направлениям» снова цветные (зелёный/оранжевый/красный по уровню) — старые ч/б-правила перебиты `:is(i, #lk-boost#lk-boost)`. Бейджи «Критично/Внимание» оставлены контурными ч/б. Проверено RU 1440/375.
- **Правка 73 (2026-11-19):** бейджи статусов в техотчёте («Хорошо/Внимание/Критично» — у 5 направлений и в «Все шкалы проверки») снова цветные, как в leak-en: зелёный #eef9ec/#1d7a12, оранжевый #fff6ec/#9a4a00, красный #fff1f0/#b91c1c. Проверено RU 1440.
- **Правка 74 (2026-11-19) — «Как мы это решим»:** хуки `calc-fix-kicker`, `calc-fix-days`, `calc-fix-sum` в `FixSprintHero`. Кикер «Как мы это решим» — чёрная плашка, белый текст, зелёная точка; «3–5 дней» — weight 900, ink (как 22% в герое по жирности); номера в «Что исправим» (все 4) — зелёные #22bf16 с белой цифрой; «Сумма исправлений 2 400 ₪» — зелёная #1d7a12. Проверено RU 1440, HE 375.
- **Правка 75 (2026-11-19):** карточка «Что исправим» — как «Результаты аудита» в герое: белая, тень, `overflow:hidden`, сверху чёрная шапка (`calc-insight-badge calc-fix-list-head` в `FixSprintHero`, белый текст, пульсирующая зелёная точка `calc-fix-list-dot` — в калькуляторе скрыта классом `hidden`, показывается только на лендинге). Номера — белые с чёрной обводкой 1px, чёрная цифра (сначала была зелёная, пользователь попросил чёрную). Текст шапки белый. Проверено RU 1440, HE 375.
- **Правка 76 (2026-11-19):** кикер героя `calc-hero-label` — маленькая чёрная плашка (12px/600 uppercase, белый текст, зелёная точка `calc-hero-label-dot`, в калькуляторе скрыта `hidden`), как «Как мы это решим». Текст `step4HeroLabel` в `leakResultCopy.ts`: «Что мы выяснили» / What we found / מה גילינו (было «По результатам аудита»).
- **Правка 77 (2026-11-19):** «3–5 дней» в оффере — коралловый #ff4542. В карточке «Что исправим» (хук `calc-fix-totals`) «Срок исправления» скрыт, «Сумма исправлений» и сноска — по концу строки (справа в LTR, слева в RTL). Проверено RU 1440, HE 375.
- **Правка 78 (2026-11-19):** «Из каждых 100 посетителей…» перенесён из отдельной карточки под H1 героя как подзаголовок: в `LossHero` абзац после `</h1>` рендерится всегда (на лендинге с классом `calc-hero-lede`), отдельный `p.calc-hero-sub` после сетки удалён (его стили карточки/иконки «i» больше ни к чему не применяются). Подзаголовок 15–17px, серый, max 34rem. При 1440×900 левая колонка 175–555px ≈ карточка «Результаты аудита» 170–560px. Ряд KPI свободнее: отступ сверху 40px, gap 16px, padding 16/20; кнопки героя низ 818px. Калькулятор — тот же абзац под H1, как был. Проверено RU 1440, HE 375.
- **Правка 79 (2026-11-19):** заголовки KPI-плашек («Прирост», «Под риском»…) 14 → 16px, вертикальная черта 18px.
- **Правка 80 (2026-11-19):** уточнение в заголовке KPI («· Скорость» у «Узкое место») — мелкой подписью 12px отдельной строкой под заголовком; заголовок «Узкое место» на десктопе в одну строку. В одну строку с заголовком при 16px не влезает (пробовали `nowrap` — на 375 вылезало за карточку). Текст не переименовывали.
- **Правка 81 (2026-11-19):** KPI «Узкое место» → «Уязвимость» (`step4StatBadgeLeak` в `leakResultCopy.ts`: Weak spot / נקודת תורפה). Уточнение этапа (`s.detail`, «Скорость») — без разделителя «·», маленькая красная плашка #e52421 с белым текстом 11px/600 (`span.calc-kpi-detail` в `CalcReport.tsx`, ветка `!signedLoss`, только лендинг). Чтобы влезло в одну строку: `column-gap` карточки 9px, у плашки без разрядки. При 1440 все 4 заголовка в одну строку (ru/en), на 375 плашка переносится под заголовок без вылезания. Кнопки героя низ 800px.
- **Правка 82 (2026-11-19) — последние 2 блока как в отчёте leak-en (без лилового):** аккордеон «Технические подробности» — иконка-плитка и круглая кнопка-стрелка чёрные. Финальный CTA: без карточки (на фоне страницы), заголовок 96px/600/-0.045em, «Устраните узкие места.» ink + «Верните заявки.» красный #e52421; плашка суммы/срока — тёмный градиент главной (`.dark-gradient-bg`), цифры белые 900, «3–5 дней», «₪0» и галочка — мятные #86efac; кнопка WhatsApp — белая с ink-обводкой, ховер чёрный. До 639px первая строка заголовка переносится (в разметке она `nowrap` и на RU 375 обрезалась), шрифт 32–44px. Проверено RU 1440/375, HE 375.
- **Правка 83 (2026-11-19):** шапка аккордеона «Технические подробности» — отдельная белая карточка (рамка, тень, ховер — тень сильнее), иконка-плитка коралловая #ff4542, кнопка раскрытия — белая с серой обводкой, на ховере чёрная. Финальный CTA: плашка суммы/срока — градиент лендинга `.lk-grad-dark` (как в «Что проверяем»: золотой свет слева сверху, красный справа снизу); «3–5 дней» — коралловый #ff4542 («₪0» оставлен мятным). Проверено RU 1440.
- **Правка 84 (2026-11-19):** аккордеон «Технические подробности» — одна белая карточка без тени (`.calc-tech-flow > div`: белый фон, рамка, 10px, padding 24/28–32), шапка-кнопка без своей карточки, содержимое раскрывается внутри (закрыт — 117px). Внутри как в leak-en: активный фильтр в «Все шкалы» залит (Все — ink, остальные — цвет статуса), у плиток протокола снова цветная верхняя граница 2px, маркеры списка протокола — красные точки. Финальный заголовок: отступы секции 64–140px, межстрочный 1.12, отступ под заголовком +16px. Отличия от leak-en, которые зависят от данных (в `?preview=ready` их нет): таблица «Скорость и Core Web Vitals» и кнопка «Открыть отчёт Free». Проверено RU 1440/375.
- **Правка 85 (2026-11-19):** фон карточки аккордеона «Технические подробности» — #f0f0f0. Плашка суммы/срока в финальном CTA — как финальный блок лендинга: слева цифры и текст, справа живой граф `NetCanvas` с плавающими карточками исправлений (Speed/CSS/Form/AI/Trust, зелёная точка). В `CalcReport.tsx` новый слот `CalcCtaVisualProvider` (по умолчанию null → обёртка `display: contents`, калькулятор без изменений); лендинг передаёт `<LeakFixVisual locale>` (новый экспорт в `LeakFinalCta.tsx`, пауза вне экрана, reduced-motion — статичный кадр). Плашка `.calc-cta-split` шире колонки заголовка: min(1120px, 100vw−32px), сетка 1.25fr/1fr, фон `.lk-grad-dark`; <1024px — граф под цифрами, <640px цифры в столбик. Проверено RU 1440, HE 375; калькулятор: обёртки нет.
- **Правка 86 (2026-11-19):** в тёмной плашке CTA — заголовок «Исправим всё, что нашёл аудит» / We fix everything the audit found / נתקן את כל מה שהביקורת מצאה (белый, 26–36px/400, красная 2px-линия слева как на лендинге). Слот `CalcCtaVisualProvider` теперь принимает `{ visual, title }` (`h3.calc-cta-title`); текст — `leakFixTitle()` в `LeakFinalCta.tsx`. Калькулятор без заголовка. Проверено RU 1440, HE 375.
- **Правка 87 (2026-11-19):** тёмная плашка CTA: весь текст по левому краю (start), блок по вертикали по центру; отступы плотнее (gap 6px), под заголовком — 24px (по просьбе). Ряд цифр получал лишние 40px сверху/снизу от старого правила `.calc-fix-flow > div` (у плашки класс `calc-fix-flow`) — сброшено (`padding-block: 0`). Высота плашки 360px (была 437). Проверено RU 1440/375.
- **Git (2026-11-19, вечер):** правки 35–87 закоммичены в `feat/leak-lp-result-style` и запушены в origin. GitHub PR не открывался (создаёт пользователь). Не в коммите: `AGENTS.md`, `docs/PLAN-deferred.md`, `.cursor/rules/deferred-hardening.mdc`, `src/payload-types.ts`, `tsconfig.json`, `.impeccable/` (там ignore side-tab для `leakLp.css`), прочие untracked.
- **Прод (2026-11-19, вечер):** GitHub PR #423 смержен в `main` (`fe0f63e`), Vercel site deploy — `erythro.ai/lp/audit/leak/{ru,en,he}?report=271&k=…` отдаёт новый экран результата (все правки 46–87 на месте, `noindex, nofollow`, консоль чистая, без горизонтального скролла на 1440/375, RTL ок). Лендинг без `report` — 6 секций, форма есть; `/lp/audit/calc/ru` открывается. На реальных данных видно то, чего нет в демо: таблица Core Web Vitals — ок; **кнопка «Открыть отчёт Free» — серая с тёмным текстом** (старое правило «спокойных плашек» гасит `bg-[#1e1e1e]`), в leak-en она чёрная — не исправлено. **Воркер/сервер новый лендинг не различают:** `leadChannel` берётся по хосту (`auditLeadChannelFromHost`), `erythro.ai/lp/audit/leak` → `organic` → письмо ведёт на `/audit/report/…` и включён Pro-допродаж; ссылки воркера `LEAK_CALC_HOSTS` → `leak-*.erythro.ai`. Не исправлено, ждёт решения пользователя.
- **Субдомены AI-аудит лендинга (2026-11-19, коммит `6c37a22` в `feat/ai-audit-subdomains`, git push сделан, GitHub PR не открывался):** `ai-audit-{en,ru,he}.erythro.ai` → `/lp/audit/leak/{locale}` (`LEAK_LP_HOST_BY_LOCALE`, `leakLpLocaleFromHost`, `leakLpInternalPath` в `auditLp.ts`; rewrite в `src/proxy.ts`, noindex, прочие пути 308 на erythro.ai). `isAuditLpHost`/`auditLpLocaleFromHost` включают новые хосты (сплэш, eager-аналитика, Turnstile), `AnalyticsBootstrap` regex `^(ai-)?audit-`, `LOCALE_BOOTSTRAP_SCRIPT` лочит язык по `ai-audit-*`. Заявки: `leadChannel=leak_calc` + `auditSummary.lp='ai-audit'` (`api/contact/route.ts`). Воркер: `AI_AUDIT_LP_HOSTS` + `aiAuditLp` в `runAudit.js` → ссылка на `ai-audit-*`, письмо в формулировках аудита (`mail.js`). Переключатель языка на субдомене → sibling-хост. Проверено curl с `Host:` на dev: 200, верный title/язык, noindex, `/about` → 308. Дока: `docs/architecture/audit-ads-landing.md` (+ Obsidian). **DNS и Vercel сделаны (2026-11-19):** Cloudflare CNAME `ai-audit-{en,ru,he}` → `cname.vercel-dns.com` (Proxied, через дашборд в браузере), Vercel проект `erythro-ai` → Domains: три домена на Production (статус «Proxy Detected», как у `leak-*`). Сейчас субдомены отдают 200, но **главную erythro.ai** — код роутинга ещё не в `main`. **Не сделано:** GitHub PR + merge; Vercel site deploy; VPS worker redeploy + md5-проверка.
- **Прод субдоменов (2026-11-19):** GitHub PR #424 смержен в `main` (`55e28dd`), Vercel site deploy — `ai-audit-{ru,en,he}.erythro.ai` отдают лендинг (200, верный title, `X-Robots-Tag: noindex, nofollow`), `html lang/dir` залочены по хосту (he → rtl), сплэша нет, переключатель языка ведёт на sibling-хосты, `/about` → 308 на erythro.ai, экран результата `?report=271&k=…` работает, консоль чистая, без горизонтального скролла (1440 / 375). **Исправлено (ветка `fix/ai-audit-sample-link`, локально):** «Смотреть пример отчёта» вёл на старый `leak-ru.erythro.ai`; новый `buildLeakLpSampleReportUrl(locale)` → `https://ai-audit-{locale}.erythro.ai/?report=271&k=…`, используется в `LeakLpClient`; калькулятор (`AuditCalcFlow`) по-прежнему на `leak-*`. Проверено на dev (ru/he). GitHub PR #425 (ссылка на пример) смержен (`9f22420`), на проде ссылка ведёт на `ai-audit-{ru,en,he}`. **VPS worker redeploy (2026-11-19) сделан** из `git -c core.autocrlf=false archive origin/main` (`9f22420`, 0 CRLF), `VPS_PASSWORD` из основного `.env.local`; md5 `src/runAudit.js` и `src/mail.js` в контейнере = `origin/main`, `audit_agent_worker` Up, `listening on :8080`. **Живая заявка #272 (erythro.ai, RU, с `ai-audit-ru`):** воркер `ok score=87`, письмо клиенту ушло, `reportUrl=https://ai-audit-ru.erythro.ai/?report=272&k=…` (маркер `lp=ai-audit` сработал); в логе нет `render-v2-reports.mjs завершился с кодом` (только штатные «free/en|he: no Java HTML with check-card»). Экран результата на субдомене отрисован целиком (герой, «Где уходят» 2 этапа, «Почему», оффер 1 200 ₪, техотчёт с CWV, финальный CTA с графом), консоль чистая. Мелочи: KPI «88/100» при score воркера 87 (разные расчёты); кнопка «Открыть отчёт Free» по-прежнему серая (#eee). Текст самого письма глазами не смотрели.
- **Правка 88 (2026-11-19, ветка `feat/leak-lp-result-polish`, не закоммичено):** «Потери по этапам» в карточке героя — полоски коралловые #ff4542 (были ink); жёлтая зона кольца (`--lk-zone-good`, 85–94) #e6b400 → #ffb800; кнопка «Открыть отчёт Free» в техотчёте — чёрная #1e1e1e с белым текстом и тенью, ховер красный (как в leak-en; старое правило «спокойных плашек» красило её #eee). Проверено на dev (`?preview=ready`, зона и кнопка — подстановкой в DOM; локальная база не содержит отчёт #272).
- **Правка 89 (2026-11-19, та же ветка, не закоммичено):** переключатель языков EN/RU/HE в шапке лендинга убран (у каждого языка свой субдомен `ai-audit-*`); вместе с ним удалены состояние `onLpHost` и лишние импорты в `LeakLpClient.tsx`. Проверено на dev RU 1440, HE 375.
- **Прод правок 88–89 (2026-11-20):** PR #426 смержен в `main` (`81228e0`), Vercel site deploy. На `ai-audit-ru` с демо #271: полоски «Потери по этапам» #ff4542, кнопка «Открыть отчёт Free» чёрная/белый текст, переключателя языков нет, `--lk-zone-good` = #ffb800 (само жёлтое кольцо на проде не видели: у #271 зона warn, а отчёт #272 теперь отдаёт 404 в `/api/audit/report/272` — похоже, тестовую заявку удалили из CMS). Консоль чистая.
- **Правка 90 (2026-11-20, ветка `feat/leak-lp-waiting-green`, не закоммичено):** экран ожидания аудита — полоса прогресса зелёная #22bf16 (была лиловая #8b74c7 из палитры калькулятора; CSS-оверрайд по inline-style под `.lk-root`, калькулятор не затронут). Проверено на dev `?preview=waiting`.
- **Правка 91 (2026-11-20, та же ветка, не закоммичено):** экран ожидания — слайдер промо-видео 16:9 (`src/components/leak-lp/LeakPromoSlider.tsx`, CSS «правка 91» в `leakLp.css`). Показывается в левой колонке героя на стадиях `waiting`/`opening` вместо подзаголовка; H1 на этих стадиях меньше (30/36/40px). Автоплей без звука, по окончании — следующее видео; стрелки (видны при hover, на тач всегда) и точки. Видео в `public/videos/promo/` (`ora60a-1920x1080-he.mp4` 21.7MB, `ember-1920x1080-he.mp4` 10.8MB, не сжаты — ffmpeg нет). Карта по локалям `LEAK_PROMO_VIDEOS` в том же файле; пока HE-ролики для всех локалей — заменить, когда будут свои. Проверено RU 1440 (переключение стрелкой, autoplay), HE 375 (без переполнения, 344×193).
  - Доработка: на lg левая колонка тянется до карточки прогресса (`lg:self-stretch` + `.lk-promo-wrap`), видео заполняет остаток высоты (object-cover), низ видео = низ карточки (1440: 712=712, 1100: 704=704); на мобайле 16:9. Точки перенесены внутрь видео (снизу по центру). Звук: по умолчанию со звуком (после отправки формы у страницы есть user activation); если браузер запрещает — откат в muted; кнопка звука в правом нижнем углу, выбор сохраняется между роликами.
- **Правка 92 (2026-11-20, та же ветка, не закоммичено):** в отчёте лендинга один зелёный — #22BF16. В `leakLp.css` значения #1d7a12, #0e5a06, #0e7a1e, #86efac (суммы, бонус, плитки, статус «Хорошо», `--z-ink` зоны excellent, `--lk-gain`, суммы на чёрной плашке) → #22bf16; светлые зелёные подложки (#eef9ec, #e8f6e6 и т.п.) оставлены. Проверка на `?preview=ready`: все зелёные на странице = rgb(34,191,22), кроме кнопки WhatsApp в шапке (фирменный #25D366).
- **Правка 93 (2026-11-20, та же ветка, не закоммичено):** OG + снят noindex для `ai-audit-*`. `page.tsx` лендинга: robots index/follow, canonical на субдомен, hreflang, openGraph/twitter (`leakLpCopy.ogTitle`/`ogDescription` en/ru/he, картинка `public/images/og/ai-audit-lp-en.jpg` через `ogImageForLeakLp`). `proxy.ts`: `X-Robots-Tag: noindex` не ставится на страницу лендинга (остальные ads LP и редиректы — как были). Проверено curl с Host ai-audit-en/ru на dev. Картинка на erythro.ai станет доступна после деплоя сайта; после деплоя — проверить в Facebook Sharing Debugger.
- **Правка 94 (2026-11-20, та же ветка, не закоммичено):** GA4-события лендинга — `src/lib/leakLpAnalytics.ts` (`trackLeakLp`, `bindLeakLpClickTracking`), подключено в `LeakLpClient.tsx` (lp_step, form_start, клики) и `LeakPromoSlider.tsx` (promo_video). `qualify_lead` с лендинга → `lead_source=ai_audit` (`adsConversion.ts`). Список событий/параметров — в `docs/architecture/audit-ads-landing.md`. Проверено на dev подменой gtag (в dev gtag выключен): form_start, whatsapp_click header, lp_cta_click nav, promo_video. lp_step и qualify_lead на dev не прогонялись (нужна реальная отправка формы). TODO в GA4 Admin: custom dimensions lp, lp_locale, step, cta, placement, action, video, report_id.
- **Правка 95 (2026-11-20, та же ветка, коммит):** мобильная версия лендинга `ai-audit-*` (форма + экран результата). Лендинг: на <640px WhatsApp из шапки → круглая плавающая кнопка справа внизу (`lk-wa-fab`, над плашкой куки через `html:has([data-cookie-consent])`; атрибут добавлен в общий `CookieConsent`); заголовки/текст по началу строки (hero, разделы, финальный CTA); hero на мобиле pt-9; счётчик «Проверок проведено» на мобиле — HTML-строка на всю ширину под плашками PageSpeed (`LeakToolsGraph`); убраны анимация появления блоков (`Reveal` → обычная обёртка) и sticky-наезд секций со scroll-snap (`.lk-stack` в потоке, спейсер 40svh удалён); отступ FAQ → финальный блок на мобиле 48px. Отчёт (только `.lk-result`, `@media (max-width: 639px)` в конце `leakLp.css`, общий `CalcReport` не тронут): KPI-плашки и плитки протокола в столбик, текст hero/оффера/CTA слева, полоса «Где уходят» по ширине текста (`grid-column: 2 / 4`), бейдж приоритета переносится, «Все шкалы» — название/статус/балл столбиком как во Free-отчёте, финальный CTA без боковых отступов, сверху 64px. Проверено RU/HE 375 и RU 1440, консоль чистая; tsc не запускался. Коммит `cb6b36a`, git push сделан. Vercel site deploy сделал пользователь (2026-11-20): на `ai-audit-ru` (375) плавающая кнопка WhatsApp, секции без sticky, нет `.lk-reveal`, счётчик HTML, hero pt 36px — правка на проде. Кнопка «Открыть отчёт Free» на #271 — чёрная (серая у пользователя была из кеша).
- **Правка 96 (2026-11-20, та же ветка, коммит):** на проде пропал sticky-наезд секций на десктопе — в `cb6b36a` стек удалили на всех ширинах, а не только на телефонах. Возвращён от 640px: `.lk-stack` sticky / min-height / тень / `data-tall` / hold 40svh / snap футера — в `@media (min-width: 640px)` (`leakLp.css`); в `LeakLpClient.tsx` снова расчёт `data-tall` и `scroll-snap-type: y proximity` (только при `matchMedia('(min-width: 640px)')`), спейсер `h-[40svh]` в конце `main` — `hidden sm:block`. <640px — обычный поток, как в правке 95. Анимация `Reveal` не возвращалась. Проверено локально RU 1440×900 (все 6 секций sticky под шапкой 105px) и 375 (relative, без snap и спейсера, без гориз. скролла), консоль чистая; tsc не запускался. Коммит `d341951`, git push сделан; нужен Vercel site deploy.
- **Правка 97 (2026-11-20, та же ветка, коммит):** форма в окне героя (`LeakCalcPanel.tsx`): заголовок шага («Бесплатный AI-аудит сайта» / «Параметры бизнеса») — с красной линией `lk-bar`, зазор от линии 20px (`!gap-5`), подзаголовок `ps-[22px]` — заголовок, подзаголовок и текст пунктов «План исправлений…» (иконка 16 + зазор 6) начинаются на одной линии (RU 1440: x=855, HE 375: x=312); «Экспресс-аудит · Free» — чёрная плашка `lk-badge-dark` с красной точкой, как «AI-аудит сайта» над H1 (по просьбе пользователя, исключение из «без чёрных плашек»). Проверено RU 1440 (заголовок и подзаголовок с x=863) и HE 375 (RTL, оба до x=305, без гориз. скролла), консоль чистая.
- **Правка 98 (2026-11-20, та же ветка, коммит):** красная линия заголовка формы — высотой с заглавную букву первой строки: модификатор `.lk-bar-cap` в `leakLp.css` (`::before` 0.727em, сдвиг 0.236em — метрики Inter при line-height 1.2; замер: линия 18.9px при заглавной 19px на 26px). Плавающая WhatsApp-кнопка на телефоне (`lk-wa-fab`) исчезает (opacity 0, scale .85, без кликов), пока её прямоугольник (+8px) пересекается с любой `.lk-btn-red` — проверка в `LeakLpClient.tsx` на scroll/resize/MutationObserver, атрибут `data-away`; `transition-opacity` с кнопки снят (переходы в CSS). Проверено Playwright RU/HE 375 (скрыта только при наложении) и RU 1440.
- **Правка 99 (2026-11-22):** слайдер ожидания — 4 EN-ролика вместо 2 HE. `LEAK_PROMO_VIDEOS` → Coffee / Rosso Garage / EMBER / ORA 60A (`public/videos/promo/{coffee,rosso,ember,ora60a}-…`). Старые `*-he.mp4` удалены. Пока одни и те же EN-файлы для en/ru/he.
- **Правка 100 (2026-11-22):** слайдер ожидания — жёсткое 16:9; `scale(1)` на `<video>` (zoom убран — пользователь подправит сами ролики). Порядок: Ember → ORA → Rosso → Coffee.
- **Правка 101 (2026-11-22):** заменён `public/videos/promo/coffee-1920x1080-en.mp4` из AE `Coffee/Video/en/1920x1080_en.mp4` (новый рендер 20:06).
- **Следующий шаг:** hard-refresh `?preview=waiting` → остальные ролики при необходимости → коммит/деплой по команде.

## 0. Deferred — Supabase RLS / grants (2026-11-17)
- **Запрос:** проверить примечание Security Advisor (RLS off на 120 таблицах / «доступ через anon»).
- **Проверено на** `txyykmjocvbaqgkxlotu`: RLS off **120/120**, но `anon`/`authenticated` SELECT **0**, schema USAGE нет; revoke-миграции на проде есть. Не открытая утечка; Payload через `postgres` + `bypassrls`.
- **Запись:** `docs/PLAN-deferred.md` (+ Obsidian) — priority `later`, PIT-110; `.cursor/rules/deferred-hardening.mdc` п.8.
- **Следующий шаг:** когда будет окно на security — optional `ENABLE RLS` без клиентских политик + revoke SQL в `src/migrations/`. Не включать PostgREST `public`.

## −1. Портфолио — EMBER Steakhouse (2026-11-17)
- **Запрос:** новый кейс по https://ember.erythro.ai/
- **Сделано:** `pnpm import:project -- content/imports/ember --create` → CMS `portfolio-projects` **#11**, slug `ember`, категория `websites`. Live https://ember.erythro.ai/. Медиа #207–#216.
- Источники: `C:\dev\Steak house` (AI Smart Card fork → scroll-film). `brief.yaml` + `body.ts` (6 секций EN/RU/HE), highlights (EN/RU/HE/AR RTL, ScrollSmoother, 211-frame fixed film + portrait 540, static ≤900px), без выдуманных PSI. `solutionPlan` → `ai-smart-card` (#2).
- Код: кэш `portfolio-projects-v30-ember` + cards `v7-ember`; OG `public/images/og/ember.jpg` + `ogImageForPortfolioProject('ember')`.
- Админ: https://erythro.ai/admin/collections/portfolio-projects/11 · страница: `/portfolio/ember` (после деплоя + Save).
- **Следующий шаг:** визуально `/portfolio/ember` после commit/deploy → Soft-save Ember в Production admin (ISR 1h). Revalidate prod 401 (нет `REVALIDATION_TOKEN`).

## −1. Calc LP — sample report = dedicated #271 (2026-11-16)
- **Запрос:** не ссылаться на личный отчёт; завести отдельный demo в БД.
- **Сделано:** `POST leak-en.erythro.ai/api/contact` → заявка **#271** (`leadChannel=leak_calc`, name `Leak Calc Public Sample`, website `https://mustang.erythro.ai`). Worker → `report_sent`, score **69**, pillars OK.
- **Ссылка EN:** https://leak-en.erythro.ai/?report=271&k=nSfEylk0oFVPAXynYE_o8YVUA4HOT0z1 (RU/HE — тот же id/k на leak-ru / leak-he).
- **Код:** `LEAK_CALC_SAMPLE_REPORT` = `{271, token}` + `buildLeakCalcSampleReportUrl`; шаг 1 не ведёт на Free HTML.
- **Не удалять** в админке submission #271 (публичный sample).
- **Следующий шаг:** commit/PR/deploy по команде → клик на leak-* → step 4 #271. Личный #270 пользователь удалит сам.

## −1. OG refresh — Leak Calc (2026-11-15)
- **Источник:** `Desktop/Erythro.ai/Og/Leak.jpg` (1200×630, 198271 bytes).
- **Сайт:** скопирован в `public/images/og/leak-calc-{en,ru,he}.jpg` (1200×630, 198271 bytes; код `src/lib/ogImages.ts` без изменений).
- **Следующий шаг:** merge в `main` / деплой → проверить Content-Length на прод и «Scrape again» в Meta Sharing Debugger / LinkedIn Post Inspector для `leak-{en,ru,he}`.

## −1. OG refresh — Mustang / Rosso / La Scala (2026-11-15)
- **Источник:** `Desktop/Erythro.ai/Og/{Mustang,Rosso,LaScala}.jpg` (1200×630).
- **Сайт:** `public/images/og/{mustang-6663rt,rosso-garage,la-scala}.jpg` → prod `dpl_3E1Jr…` + promote; Content-Length совпал (122414 / 112665 / 197093).
- **Демо:** те же файлы в Mustang / rosso-garage / LaScala `main` — уже отдают новые размеры.
- **Git:** коммит на `revert/calc-lp-step2-mobile` (`036cd34`); в `main` ещё не смержен (protected push).
- **Следующий шаг:** merge в `main` по желанию; Scrape again при старом превью.

## −1. Demo sites — og:image на субдоменах (2026-11-15)
- **Сделано:** `app/opengraph-image.jpg` + `twitter-image.jpg` (1200×630) + `metadataBase` в Mustang / rosso-garage / LaScala redesign; пуш в `main`.
- **Прод:** все три READY; `og:image` → `/opengraph-image.jpg` на mustang / rosso-garage / la-scala `.erythro.ai`.
- **Следующий шаг:** Scrape again в мессенджерах при старом превью.

## −1. ISR — кэш 60s → 1h (2026-11-15)
- **Зачем:** Vercel weekly usage — ISR Writes 1.44M (~$5.8) при `revalidate=60` + много билдов.
- **Сделано:** `revalidate = 3600` на layout, home, portfolio list, about/contacts/legal, services, LP audit/calc/diagnostic/pro. Свежесть после CMS — Save в админке (hooks) или `/api/revalidate` + токен.
- **Прод (проверено):** merge #413 `069831b` содержит `c7042a7`; в `main` `revalidate=3600`. `/` и `/portfolio`: `x-vercel-cache: HIT`, `Age` ~33–40 мин (раньше TTL был 60s). Browser `Cache-Control` остаётся `max-age=0` (норма Next/Vercel); `s-maxage` в ответе не светится. about/contacts/leak-ru — `PRERENDER` после деплоя.
- **Напоминание:** после правок CMS — Save в админке (час кэш).
- **Следующий шаг:** смотреть ISR Writes в следующем weekly summary.

## −1. CMS — Visit/SEO/body на *.erythro.ai (2026-11-15)
- **Прод-БД + деплой:** PR #412 / `dpl_6aABY…` READY. `/portfolio/{mustang-6663rt,la-scala,rosso-garage}` отдают Visit → `https://{mustang,la-scala,rosso-garage}.erythro.ai/` (старых vercel.app нет). Демо-хосты HTTP 200.
- Import sources + кэш `v29` / cards `v6`.
- **Следующий шаг:** нет (закрыто), кроме опц. Scrape OG если Visit менял шаринг.

## −1. og:image — dedicated cards для кейсов (2026-11-15)
- **Сделано:** присланные OG (чат 1024×537) → `public/images/og/{rosso-garage,mustang-6663rt,la-scala}.jpg` 1200×630. `ogImageForPortfolioProject(slug)` на `/portfolio/[slug]`; без карты — hero.
- **Прод (проверено после деплоя):** `/portfolio` + `/about` → `Og.jpg` (лого на красном); три кейса → свои JPG (200 OK).
- **Следующий шаг:** Scrape again в Meta/LinkedIn для старых превью; ora-60a и новые кейсы — когда будут картинки.

## −1. Демо-сайты портфолио — субдомены erythro.ai (2026-11-15)
- Vercel + Cloudflare Proxied `cname.vercel-dns.com`: mustang / la-scala / rosso-garage `.erythro.ai`.
- ПК: DNS → Cloudflare `1.1.1.1` (IPv4+IPv6); сайты открываются. CMS links — см. §0.

## −1. Портфолио — видео в описании (Lexical) (2026-11-14)
- **Проблема:** в body/subtitle/summary можно вставить Media-видео, но на странице кейса оно не играло (дефолт Payload → ссылка на filename; галерея `images` всегда через `next/image`).
- **Сделано:** `src/lib/richTextConverters.tsx` — upload video → `<video controls playsInline>` + `mediaDocUrl` (PIT-003). Подключено в `ProjectBody` / `ProjectHero`. Галерея секции детектит video по расширению. PIT-167 (+ Obsidian).
- **Следующий шаг:** вставить видео в абзац кейса в админке → визуально `/portfolio/[slug]` → коммит/деплой по команде.

## −1. n8n security upgrade → 2.47.6 (2026-11-13)
- **Причина:** bi-weekly advisories (High: GHSA-m7qq, GHSA-q8rc; Medium: GHSA-h59h, GHSA-g333, GHSA-c772). Stable floor: `2.47.6`.
- **Сделано:** pin `infra/n8n/docker-compose.yml` `2.41.7` → `2.47.6`; docs `vps-n8n.md` + `ai-audit-architecture.md` (+ Obsidian); скрипт `scripts/upgrade_n8n_image.py`.
- **Live:** было `2.45.5` → стало `2.47.6`. Backup `/root/n8n/backups/20261113T122956Z-image-2.47.6`. healthz OK. Active: Email Autoresponder, Marketing Digest, Telegram Bot, Meta CAPI.
- **Следующий шаг:** коммит репо по команде; опционально быстрый smoke IMAP/Telegram/CAPI.

## −1. Splash — full logo draw video (2026-11-13)
- **Сделано:** coal → `splash-logo-draw-coal.webm` / `.mp4` (~140 KB). **e**: белый stroke → белая заливка → отъезд; красная заливка **e** синхронно с заливкой плашки `.ai`.
- Скрипты: `export-splash-logo-video.mjs --theme=coal`, `splash-logo-export-coal.html`.
- **Следующий шаг:** открыть coal MP4; коммит по команде.

## −1. Портфолио — MUSTANG 6663 RT (2026-11-13)
- **Сделано:** `pnpm import:project -- content/imports/mustang-6663rt --create` → CMS `portfolio-projects` **#10**, slug `mustang-6663rt`, категория `websites`. Live https://mustang-ashy.vercel.app/. Медиа #189–#195.
- Источники: `C:\dev\Mustang_6663RT` (product-scroll-landing / Vanta car). `brief.yaml` + `body.ts` (6 секций EN/RU/HE), highlights (EN/RU/HE/AR RTL, ScrollSmoother, 121-frame sheet-lift, static ≤900px), без выдуманных PSI. `solutionPlan` → `ai-smart-card` (#2). Кэш `portfolio-projects-v28-mustang-6663rt` + cards `v5-mustang-6663rt`.
- **Следующий шаг:** визуально `/portfolio/mustang-6663rt` (локально или после деплоя) → коммит/деплой по команде. Revalidate prod 401 (нет `REVALIDATION_TOKEN`).

## −1. Портфолио — Hero: сильнее затемнение фона (2026-11-13)
- **Сделано:** поверх фото сплошная вуаль `bg-coal-900/55` на всё изображение + градиент снизу `from-coal-900 via-coal-900/50 to-transparent` (не только градиент). Мобайл-плашка текста: `via-coal-900/90`.
- **Следующий шаг:** визуально кейс → коммит/деплой по команде.

## −1. Портфолио — La Scala (2026-11-13)
- **Сделано:** `pnpm import:project -- content/imports/la-scala --create` → CMS `portfolio-projects` **#9**, slug `la-scala`, категория `websites`. Live https://la-scala-one.vercel.app/. Медиа #182–#188.
- Схема как ORA / Rosso: `brief.yaml` + `body.ts` (6 секций EN/RU/HE), highlights (языки **только RU/EN**, Lenis без ScrollSmoother, static ≤900px), без выдуманных PSI (API 429). `solutionPlan` → `ai-smart-card` (#2). Кэш `portfolio-projects-v27-la-scala`.
- Учтены правки сегодняшних кейсов: честный счёт языков, честные метрики, плашка пакета, списки с жирными лидами, demo-stub брони без claim конверсии.
- **Следующий шаг:** визуально `/portfolio/la-scala` (локально или после деплоя) → коммит/деплой по команде. Revalidate prod 401 (нет `REVALIDATION_TOKEN`).

## −1. Портфолио — Rosso Garage описание как ORA 60A (2026-11-12)
- **Сделано:** `body.ts` / `brief.yaml` — 6 секций + highlights + PSI; **#7**; `solutionPlan` → `ai-smart-card`. **2026-11-13:** везде EN/RU/HE/AR (иврит + арабский RTL) в body, summary, highlights; кэш `portfolio-projects-v26-rosso-ar`.
- **Следующий шаг:** визуально `/portfolio/rosso-garage` → коммит/деплой по команде.

## −1. Портфолио — низ кейса: Visit ↗ + WhatsApp (2026-11-12)
- **Сделано:** столбец по центру: «Открыть проект» ↗ → ряд Назад / «Все проекты» / Далее → зелёная «Обсудить в WhatsApp» (`#25D366`, EN/RU/HE); вертикальные отступы `gap-6`/`sm:gap-8`. Prefill с названием; номер из `siteSettings.phone`. Только portfolio (`discussWhatsApp`); order без WA.
- **Следующий шаг:** визуально light/dark + мобайл → коммит/деплой по команде.

## −1. Портфолио — плашка пакета рядом с H1 (2026-11-12)
- **Сделано:** у Portfolio Projects поле `solutionPlan` → Plans (`kind=solution`). На `/portfolio/[slug]` H1 слева (start), плашка пакета справа (end), `justify-between`; светлая тема — обводка/текст `coal-900`, тёмная — `gold-500`; ссылка на `/order/[slug]`.
- Миграция `20261112_210000_portfolio_project_solution_plan` применена (+ сид `ora-60a` → `ai-smart-card`).
- **Фикс 404 на DevServer (PIT-166):** до migrate страница закэшировала seed-fallback без `ora-60a`; ключ кэша → `portfolio-projects-v23-package-badge`. Локально `/portfolio/ora-60a` → 200.
- UI: `ProjectBody.tsx`. Маппинг: `cmsPages.mapPortfolioDoc` → `packageLabel` / `packageHref`.
- Док: `docs/cases/CMS_FIELD_MAP.md` (+ копия в Obsidian `cases/`); PIT-166 доп. кейс в `docs/PITFALLS.md`.
- **Следующий шаг:** визуально плашка → коммит/деплой по команде.

## −1. Calc + Audit LP — meta / index / JSON-LD (2026-11-12)
- **Calc (`leak-*`):** `noindex` снят → `index,follow`. Title: «Аудит потерь сайта» / Website Loss Audit / ביקורת אובדן הכנסות מהאתר. Отдельные `metaDescription` + длинный `aiDescription` в `auditCalcCopy`; H1 sr-only = metaTitle. OG/Twitter на тех же текстах. hreflang через `auditLpLanguageAlternates('calc')`. `WebApplication` JSON-LD с featureList под leak-калькулятор.
- **Free audit (`audit-*`):** тоже `index,follow`; title «Бесплатный AI-аудит сайта» (EN/HE аналоги); description: CMS `metaDescription` → fallback `metaDescription`/`subhead` в `auditLpCopy`; `aiDescription` + JSON-LD. UI H1 (`sectionTitle` «AI Аудит Free») не трогали.
- **Pro/Diagnostic LP:** `noindex` оставлен.
- Файлы: `auditCalcCopy.ts`, `auditLp.ts`, `brandSchema.ts`, `WebApplicationJsonLd.tsx`, `lp/audit/calc/[locale]/page.tsx`, `lp/audit/[locale]/page.tsx`, `AuditCalcClient.tsx`.
- **Следующий шаг:** коммит/PR/деплой по команде → проверить `curl` head на leak-ru / audit-ru (title, description, robots, ld+json, hreflang).

## −1. Портфолио — ORA 60A highlights (2026-11-11)
- **Сделано:** под H1 на `/portfolio/ora-60a` — таблица в 2 колонки (вид см. «Переделано» ниже). Короткие пункты (языки, стек) — мелкие теги с иконками (`HighlightIcon.tsx`: языки — флаги RU/UK/IL, арабский — флаг ОАЭ; стек — inline SVG Next.js/React/GSAP/TS, сопоставление по тексту); у языков и технологий обводки нет (иконка + текст); длинные — главная фраза + приглушённое уточнение через «—». Строки: мультиязычность (RU/AR/EN/HE), адаптивность, производительность, стек `Next.js · React · GSAP · TypeScript`, CI, ИИ-консультант.
- В строке производительности — цифры Lighthouse 12 по живому `ora60a.erythro.ai` (замер 2026-11-11, локальный CLI; PSI API дал 429): mobile 96, desktop 89, FCP 1.0 s, LCP mobile 2.6 s (desktop 1.5 s), TBT 10 ms, CLS 0. Поля `metrics` / `metricsNote` у `PortfolioHighlight`.
- Источник: `PROJECT_HIGHLIGHTS` в `portfolioProjects.ts`; `<dl>` в `ProjectBody.tsx`; кэш `portfolio-projects-v15-highlight-ci-copy` (строка CI переписана простыми словами: «Готовый шаблон для следующего товара — меняются бренд, тексты и кадры, выкладка на поддомен erythro.ai»).
- CMS-поле пока нет. Subtitle под списком остаётся.
- **Переделано (2026-11-11, по выбору пользователя — «редакционная таблица»):** плашки убраны. Строки разделены тонкими линиями; subgrid; без обводок у языков/стека; цифры без рамок, `border-s`, `<bdi>`. Пробовали и отклонили: плашки, сетку карточек.
- **Построчно (2026-11-12):** как «Пакеты и цены» / референс Stack: `border-t/b`, мелкий label слева + описание крупнее справа. Без номеров/иконок. Subtitle под списком — на всю ширину (`max-w-none`). Языки: иврит и арабский оба с RTL. CI: GitHub · автотесты · деплой на Vercel. Метрики Lighthouse как раньше. Кэш `v18-highlight-ci-rtl`. В hero «Visit project» — кнопка gold-outline (EN/RU/HE), не текстовая ссылка. Локально.
- **Highlights в CMS (2026-11-12):** поле `highlights` у Portfolio Projects (label, detail, metrics[value, label], metricsNote; всё кроме value — по локалям). Миграция `20261112_180000_portfolio_project_highlights` **уже применена к общей Supabase (прод-БД)**: 4 таблицы + сид 6 строк ORA 60A (#8). Сид в коде (`PROJECT_HIGHLIGHTS`) и `wide` удалены; `cmsPages` читает только CMS. Кэш `v20-highlights-cms` (PIT-166). Страница локально рендерит строки из БД; админку не смотрел (локальный логин). У «Visit project» в hero — стрелка ↗ + sr-only «(откроется в новой вкладке)».
- Прод-сайт пока на старом коде (сид в коде) — новые таблицы ему не мешают. После деплоя правки строк — только в админке.
- **Описание по образцу pro-interior (2026-11-12, записано в общую БД):** body ORA 60A заменён на 6 секций: Обзор проекта · Вызовы и задачи · Инженерное решение и архитектура (картинки #155/#156 сюда) · Ключевые возможности · Результаты аудита и метрики (таблица Lighthouse mobile/desktop от 2026-11-11 + инженерные заметки) · Результаты и бизнес-эффект. Списки с жирными лидами, `code`, таблица. Источник: `content/imports/ora-60a/body.ts`, скрипт `scripts/import-project/apply-rich-body.ts` (EN/RU/HE, одинаковая структура, id строк общие). Бэкап старого body: `content/imports/ora-60a/body-backup-2026-11-12.json`. Кэш `v21-ora-body`. Противоречие «балл не приводится» ушло вместе со старыми секциями.
- **Внимание:** в репо Watch и templates нет GitHub workflows и тестов. Строка CI в highlights («автотесты») этим не подтверждается; в body написано только «GitHub → Vercel, сборка на каждый push».
- **Import script → та же схема (2026-11-12):** `import:project` пишет 6 rich Lexical секций (overview→results), списки с `**лидом**`, опц. таблицу метрик, `highlights` только если заданы в brief (иначе CMS не трогает). `body.ts` в папке импорта подхватывается автоматически. Общие билдеры: `lib/rich-lexical.ts`. Пример/README/case-study-template/CMS_FIELD_MAP обновлены; копии в Obsidian `cases/`. Dry-run example + ora-60a (body.ts) OK.
- **Следующий шаг:** коммит/PR/деплой по команде; визуально EN/RU/HE.

## −1. Портфолио — ORA 60A (2026-11-10)
- **Сделано:** `pnpm import:project -- content/imports/ora-60a --create`. CMS `portfolio-projects` **#8**, slug `ora-60a`, категория `websites`. EN/RU/HE. Ссылка https://ora60a.erythro.ai. Медиа #152–#156.
- Кэш пользователь сбросил сам. Страница открывается (проверено: иврит, заголовок и пять секций на месте).
- Заодно: в `scripts/import-project/lib/load-env.ts` снова подставляются секреты из `.env` вместо `[SENSITIVE]` (PIT-111). На проде `REVALIDATION_TOKEN` нет, поэтому локальный `/api/revalidate` отвечает 401.

---

Обновлено ранее: 2026-11-09 (Header nav Href per locale)  
Статус: Stage 1–3 на VPS; ротация токенов отложена

---

## −11. Header nav — Href по локалям (2026-11-09, локально)
- **Проблема:** в админке Href пункта меню / субменю был общий на все языки; Аудит → технический / коммерческий дублировал первую ссылку (PIT-161).
- **Сделано:** `href` у `navItems` и `children` → `localized: true`; миграция `20261109_180000_header_nav_href_localized` (колонки в `*_locales`, бэкап значений на EN/RU/HE); `getSiteContent` / Navbar / seed / copyHygiene читают `{en,ru,he}`.
- **Не сделано:** миграция на проде / деплой; в админке ещё нужно проставить разные URL для RU/HE у субменю Аудит.
- **Следующий шаг:** коммит/PR → migrate на prod → в Header переключить локаль EN/RU/HE и задать Href для technical/commercial; проверить бургер-меню.

## −10. Calc LP — шаг 2 моб: отступ submit от «клиентов в месяц» (2026-11-09, локально)
- **Ниже `sm`:** когда открыт доход (`!skipToPercent`), у блока submit `pt-5`, чтобы кнопка не липла к chips клиентов.
- Плюс ранее: ползунки скрыты до opt-in. Файл: `AuditCalcFlow.tsx`. Не собрано / не проверено.
- **Следующий шаг:** коммит/PR/деплой по команде.

### −11. Calc LP (leak-en / leak-he / leak-ru) — AI Audit / CRO / GEO copy alignment, dynamic UTM headline, visible H1 & WhatsApp button position (2026-11-15, commit + push)
- **Причина:** на `leak-en` и `leak-he` в первом экране доминировал абстрактный «How much money does your site lose?» и упоминание `checkout flow` (`תהליך ההזמנה`), из-за чего реклама под AI-аудит, GEO и CRO проигрывала в Message Match; также `<h1>` был только `sr-only`, а плавающая кнопка WhatsApp на мобильном и десктопе перекрывала нижнюю часть экрана.
- **Сделано:**
  - `src/lib/auditCalcCopy.ts`: обновлены `metaTitle` (без повторного `| Erythro.ai`, т.к. его добавляет `page.tsx`), `heroKicker`, `heroL1`–`heroL3` (вариант 2: `AI, CRO & GEO audit: where you lose leads in Google & AI search`, без упоминания `money`/`денег` в дефолтном H1 и мобайл-подзаголовке), `heroSubForm*`, `step1Heading`, `step1Sub`, `nextStepCalc`, `mobile.*` под оффер **AI Website Audit (CRO & GEO) + Revenue Leak** (`checkout flow` → `lead forms (CRO)`, `תהליך ההזמנה` → `טפסי לידים (CRO)`), добавлен словарь `heroVariants` (`ai_geo`, `cro`), а `step4TechSpoilerSub` переписан без «Разверните / Expand» (под изначально открытый аккордеон).
  - `src/components/audit/AuditCalcFlow.tsx`: добавлен клиентский разбор `utm_content` (`197400968130` / `204838307449` / `ai_geo` → `ai_geo`, `205134464874` / `202376409095` / `cro` → `cro`) и `utm_term` / `keyword` сразу под все 3 языка (EN / HE / RU кириллица; хуки размещены строго выше `if (stage.name === 'failed')` по PIT-160); видимый Hero-заголовок на шагах 1–3 переведён с `<h2>` на `<h1>`, для `failed` добавлен `sr-only` `<h1>` (на `ready` лишний `sr-only` `<h1>` убран, т.к. у `LossHero` есть собственный `<h1>`); трекер шагов 1–3 (`Step 1 of 4 / 25%`) над формой скрыт и на десктопе (`sm+`), как и на мобильных; переключатель языков в `<header>` показывается только на шаге 1 (`currentStep === 1`), чтобы на шагах 2–4 не сбрасывалось состояние; под формой на шаге 1 добавлена ссылка на пример HTML-отчёта (`auditSampleReportHref('audit-free', locale)` → `View sample HTML report ↗`). Сохранены `overflow-clip` (PIT-157) и `onSubmitted` revenue/clients (PIT-158).
  - `src/components/audit/CalcReport.tsx`: аккордеон `Technical Details & Audit Protocol` (`techOpen`) открыт по умолчанию (`useState(true)` — сворачивается только по клику), чтобы сразу были видны все 5 шкал диагностики (включая SEO/AI Visibility), таблица CWV и ссылка `Open Free report`.
  - `src/components/audit/AuditCalcClient.tsx`: убран дублирующий `<h1 className="sr-only">`; `WhatsAppButton` перемещён в правый/RTL-левый угол (`bottom-3 sm:bottom-4 end-3 sm:end-5`, `44px`/`48px`).
- **Git:** commit и push на `origin/revert/calc-lp-step2-mobile` (по команде пользователя).
- **Следующий шаг:** merge в `main` / Vercel deploy по желанию, затем проверить живые `leak-en` / `leak-he` с `?utm_content=197400968130` и `?utm_content=205134464874` и без UTM.

## −10c. Calc LP — шаг 3 на мобе как 1–2 (2026-11-09)
- **Мобайл:** трекер и три бейджа скрыты; большой заголовок остаётся.

## −10b. Calc LP — шаг 2 как шаг 1 + доход выкл. по умолчанию (2026-11-09, прод: PR #394, `dpl_8akonxd…`)
- **Мобайл:** трекер и бейджи скрыты; короче тексты в карточке; «Пропустить» только с `sm`.
- **Все ширины:** `skipToPercent=true` по умолчанию; switch → opt-in «Указать доход…».
- **Прод:** `1e64622`; aliases через `request_promote` на `dpl_8akonxd…`.

## −10b. Calc LP — шаг 2 откачен (2026-11-09, прод: PR #393, `dpl_7Ki3cS…`)
- **Было:** #392 откатили; aliases сначала залипли на #392, после `request_promote` домены на откате.
- **Проверено на проде (#391, до #392):** откат GA4 работает; кнопка шага 1 на 375×812 выше cookie-баннера. На 320×640 кнопка ниже первого экрана (773 px).

## −9. Calc LP — откат теста GA4 и текст под кнопкой (2026-11-09, PR #391 в main)
- **Откат:** тест воронки в GA4 до согласия из PR #390 удалён по решению пользователя (`calcFunnelTest.ts`, вызовы, `onSubmitFailed`). **Пока откат не выложен, на проде тест работает и ставит `_ga` до согласия.**
- **Форма, шаг 1 (все ширины, EN/RU/HE):** политика и «Обязательное поле» перенесены под кнопку (`legalTargetId` в `AuditLpForm`), текст с галочками убран.
- Не собрано и не проверено в браузере. **Следующий шаг:** ветка `fix/calc-lp-legal-note-remove-ga4-test`: GitHub PR, merge, Vercel site deploy по команде; затем проверить на leak-* отсутствие `calc_*` и `_ga` до согласия.

## −8. Calc LP — первый экран на телефоне (2026-11-09, прод: PR #390; leak-ru 375×812 проверен, кнопку перекрывает cookie-баннер)
- **Сделано (только ниже `sm`, EN/RU/HE):** на шаге 1 скрыты три пункта под текстом и блок «Шаг 1 из 4»; короче подзаголовок, заголовок и описание формы, кнопка «Проверить сайт бесплатно» (`copy.mobile`). `sm` и шире не менялись.
- **Заодно (PIT-160):** экран «Не удалось завершить аудит» возвращался раньше двух хуков и ронял React; `return` перенесён ниже всех хуков. Ошибка найдена по коду, вживую не воспроизводилась.
- Файлы: `AuditCalcFlow.tsx`, `AuditLpForm.tsx` (`submitLabelMobile`), `auditCalcCopy.ts`. Не собрано и не проверено в браузере (проверки только по команде).
- **Осталось проверить:** 320 px и EN/HE.

## −7. n8n Stage 3 — IF/HTTP typeVersion (2026-11-08)
- **Сделано:** HTTP Request `4.2→4.3`; IF legacy `1→2.2` (миграции schema). Скрипт `deploy_n8n_stage3_typeversions.py`. Бэкапы `/root/n8n/backups/*stage3*`.
- Active: Meta CAPI, Marketing Digest, Telegram Bot, Email Autoresponder. Inactive reconcile/walker — только import.
- Repo: `infra/n8n/workflows/email-autoresponder.json` IF тоже 2.2.
- **Smoke:** CAPI #403 success; digest #404 success; TG `/start` #405 success; order@/team@ автоответы (`SMOKE-*-20261108-1238`) executions #406/#407 success.
- **Следующий шаг:** ротация Meta/Gemini/Telegram credentials (по желанию). UI warnings typeVersion закрыты.

## −6. n8n Stage 2 — secrets → Credentials (2026-11-08)
- **Сделано:** Meta Graph + Gemini → `httpQueryAuth`; Telegram → native `telegram` + `telegramApi` (HTTP URL/`$env`/`$credentials` → 404, PIT-159).
- Active: Marketing Digest, Telegram Bot, Meta CAPI — plaintext токенов в node params нет.
- **Smoke:** digest execution **success** (#400); meta-lead **success** (#401).
- Скрипты: `deploy_n8n_marketing_credentials.py`, `repair_n8n_stage2h2.py`. Бэкапы `/root/n8n/backups/*stage2*`.
- **Ротация токенов не сделана** (значения перенесены as-is; пользователь оставил as-is).

## −5. Calc LP — разная сумма на экране и в письме (2026-11-08, не задеплоено)
- **Симптом:** отчёт 264: в базе выручка 18 000 ₪, в письме 1 000 ₪/мес, на экране сразу после проверки 56 000 ₪ (это результат для 1 000 000 ₪, максимум ползунка). PIT-158.
- **Причина:** экран брал живое значение ползунка, письмо — сохранённое. Как именно сдвинулся ползунок, не установлено.
- **Сделано:** `AuditLpForm` возвращает отправленные значения в `onSubmitted`, `AuditCalcFlow` считает отчёт по ним. Не собрано и не проверено в браузере: здесь нет `node_modules`, проверка на проде создала бы заявку.
- **Следующий шаг:** запушено в `hotfix/calc-report-saved-revenue` (`c1a103b`). Осталось: GitHub PR, merge, Vercel site deploy, затем тестовая заявка.

## −4. Calc LP — страница «застревала» на форме (2026-11-08, прод: PR #387, проверено на leak-ru: `overflow: clip`, скрытой прокрутки нет)
- **Симптом:** переход из Facebook на мобильном — страница начинается с полей формы, вверх не скроллится (PIT-157).
- **Причина:** пятно `.calc-loss-a` давало `<main overflow-hidden>` скрытые 630 px прокрутки; браузер мог прокрутить их сам, пользователь обратно — нет.
- **Сделано:** `overflow-clip` на панели + `overflow-hidden` на слое пятен: `AuditCalcFlow.tsx` и два блока в `CalcReport.tsx`.
- **Проверено:** баг воспроизведён на проде (375×812); те же CSS-значения, применённые к живой странице, его убирают. Сборка не запускалась; в настоящем браузере Facebook не проверено; что именно запускает автоскролл в FB, не установлено.
- **Следующий шаг:** открыть объявление на телефоне. Запись PIT-157 в `docs/PITFALLS.md` пока только локально, в main не закоммичена.

## −3. n8n warnings — Stage 1 Email Autoresponder (2026-11-08)
- **Сделано:** бэкап `/root/n8n/backups/20261108T083053Z` (+ scrubbed local under `infra/n8n/backups/`, gitignored). Live vs repo: SMTP-цепочка идентична; на live висела мёртвая ветка `Process out[1] → Is Audit Lead? → Meta CAPI` (Code имеет 1 выход — PIT-156).
- Задеплоен repo JSON через `deploy_n8n_email_autoresponder.py` (credentials сохранены). Убраны мёртвые CAPI-ноды. `active=true`, `publish` + `docker compose restart n8n`, healthz 200. Marketing / Meta CAPI webhook / reconcile не трогали.
- Скрипт обновлён: `publish:workflow` вместо deprecated `update:workflow --active`.
- **Smoke (2026-11-08):** с `webmechanik@gmail.com` → `order@` и `team@` (маркер `SMOKE-*-20261108-1055`). Оба автоответа за ~1 мин: `Erythro.ai Orders <order@…>` / `Erythro.ai Support <team@…>`, subject `Re: …`, branded body OK.
- Stage 2 credentials — см. −6.

## −2. Calc LP — og:image (2026-11-07, не задеплоено)
- `leak-{en,ru,he}` отдавали OG без картинки (PIT-079, повтор). Теперь `openGraph.images` + `twitter.images` через `ogImageForLeakCalc(locale)` → `public/images/og/leak-calc-{en,ru,he}.jpg` (1200×630, ~62 КБ).
- Файлы апскейлены из присланных 1024×537 (чат пережал). Если есть оригиналы 1200×630 — просто перезаписать те же файлы, код не трогать.
- **Следующий шаг:** деплой по команде → Meta Sharing Debugger / LinkedIn Post Inspector, «Scrape again» для всех трёх `leak-*`.

## −1. Calc LP — «Бесплатно» на первом экране (2026-11-07, не задеплоено)
- Шаг 1 hero: зелёный бейдж `heroFreeBadge` («Бесплатно · 0 ₪» / Free / חינם) перед кикером; заголовок формы `step1Heading` → «Бесплатный расчёт финансовых утечек» (EN/HE тоже).
- Файлы: `src/lib/auditCalcCopy.ts`, `src/components/audit/AuditCalcFlow.tsx`. Проверки не запускались.
- **Следующий шаг:** визуально проверить leak-{ru,en,he} (RTL, мобайл), затем коммит/деплой по команде.

## 0. Калькулятор отдельно от аудита + Meta CAPI (2026-11-06, прод: PR #383, dpl_21aR…)
- **Статус: CAPI работает.** Заявка 263 (leak-he, 00:41): Test Events — Lead браузер + Lead сервер, оба `event_id=263`, `content_name: leak_calc`; сервер: email, IP, UA. (262 не видна — вкладка Test Events была закрыта.)
- **Закрыто:** `META_CAPI_TEST_EVENT_CODE` удалён; логирование в main (PR #384), прод redeploy `dpl_BUTj…` (2026-11-07 00:46).
- **Осталось:** через сутки — Обзор пикселя: «Лид» без удвоения. Опционально: передавать `_fbp` с клиента (EMQ); выяснить внешний серверный источник Lead до #383.
- В пикселе «Лид» уже был «Браузер • Сервер» до PR #383 (70 событий, EMQ 0.0) — внешний источник серверных событий не из этого репо (Make / интеграция Meta?), выяснить.
- **Split:** `AuditCalcFlow` → `AuditLpForm leadChannel="leak_calc"` → `trackFreeAuditLead(id, 'leak_calc')`: Meta `content_name: leak_calc`, GA4 `qualify_lead.lead_source: leak_calc`. Аудит без изменений (`free_audit` / `audit`). Google Ads conversion общая.
- **CAPI:** `src/lib/metaCapi.ts` + `/api/contact` (`after()`), `event_id` = submissionId (dedup с Pixel), общий `metaLeadContentName` (`src/lib/metaLead.ts`). Пропуск при `cookie_consent=declined` или без `META_CAPI_ACCESS_TOKEN`.
- `generate_lead` сознательно не добавлен (Ads уже считает через AW send_to; риск двойного счёта).
- **Следующий шаг:** токен в Vercel Production (`META_CAPI_ACCESS_TOKEN`, временно `META_CAPI_TEST_EVENT_CODE`) → деплой → тестовая заявка → Test Events «Браузер и сервер» → убрать test code. Док: `docs/architecture/meta-pixel.md`.

## 1. Calc LP — сумма исправлений (из main / #380)
- **Прод:** #380 задеплоен; фикс ₪2200 ушёл.
- **Баг:** `computeLeak` брал сырой `leakBreakdown` (visibility 0.3% считалась зоной) → ₪1800 при двух пунктах в «Что исправим».
- **Фикс:** `sprintPrice` / окупаемость от integer `losses` (те же зоны, что на экране). Для report=258 → 2×₪600 = ₪1200.
- **Следующий шаг:** закоммитить/смержить follow-up.

## 2. Vercel misconfigured domains — закрыто
- Письмо Vercel: `audit-calc-{en,ru,he}.erythro.ai` misconfigured.
- Старые имена; канон — `leak-{en,ru,he}.erythro.ai` (DNS + Vercel OK). У `audit-calc-*` NXDOMAIN.
- **Сделано:** 3 домена удалены из Vercel Project Domains. `leak-*` / audit / diag / pro на месте.

## 3. og:image audit LP — PIT-079
- После деплоя: scrape again / `?v=2` для мессенджеров.
