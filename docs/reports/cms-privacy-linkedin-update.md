# CMS: cookie-баннер и Privacy Policy — LinkedIn Insight Tag + Meta Pixel (2026-12-04)

Живой текст баннера и политики берётся из CMS и перекрывает значения из кода. Код уже обновлён (`src/translations/index.ts`, `src/lib/legalPages.ts`). Ниже точные тексты для админки. Язык переключается в правом верхнем углу редактора. После каждого сохранения сайт обновляется сам.

## 1. Site Settings → Cookie message

### English

```text
We use essential cookies for language and site preferences. If you accept, we also load Google Analytics, Google Ads, Meta Pixel, LinkedIn Insight Tag, and Vercel Web Analytics to measure site usage and ad performance.
```

### Русский

```text
Мы используем необходимые cookie для языка и настроек сайта. Если вы согласитесь, мы также подключим Google Analytics, Google Ads, Meta Pixel, LinkedIn Insight Tag и Vercel Web Analytics для измерения использования сайта и рекламы.
```

### עברית

```text
אנו משתמשים ב־Cookie חיוניים לשפה ולהעדפות האתר. אם תאשרו, נטען גם את Google Analytics, Google Ads, Meta Pixel, LinkedIn Insight Tag ו־Vercel Web Analytics כדי למדוד שימוש באתר וביצועי פרסום.
```

## 2. Legal Privacy → Statement date

```text
2026-12-04
```

Дата одна на все языки.

## 3. Legal Privacy → Sections → «4. Cookies and analytics» → Paragraphs

Заменить весь абзац целиком.

### English

```text
Necessary cookies support basic site functions such as language preference (en/ru/he), accessibility settings, theme, and storing your cookie consent choice. The Google tag and Meta Pixel base code are present site-wide with consent denied / revoked by default. The LinkedIn Insight Tag is not loaded at all until you accept. Measurement cookies for Google Analytics / Google Ads, Meta Pixel, LinkedIn Insight Tag, and Vercel Web Analytics activate only after you press Accept. If you Decline, non-essential measurement cookies should not be set; necessary cookies may still be set. You can reopen cookie settings from the site footer at any time.
```

### Русский

```text
Обязательные cookie обеспечивают базовую работу сайта: язык (en/ru/he), настройки доступности, тему и сохранение выбора согласия на cookie. Google-тег и базовый код Meta Pixel присутствуют на сайте с согласием по умолчанию denied / revoke. LinkedIn Insight Tag до согласия не загружается вовсе. Измерительные cookie Google Analytics / Google Ads, Meta Pixel, LinkedIn Insight Tag и Vercel Web Analytics включаются только после «Accept». При отказе необязательные измерительные cookie не должны устанавливаться; обязательные cookie могут сохраняться. Настройки cookie можно снова открыть из футера сайта.
```

### עברית

```text
Cookie חיוניים תומכים בתפקוד בסיסי של האתר: העדפת שפה (en/ru/he), הגדרות נגישות, ערכת נושא ושמירת בחירת ההסכמה ל־Cookie. תג Google וקוד הבסיס של Meta Pixel קיימים באתר עם הסכמה חסומה / revoked כברירת מחדל. LinkedIn Insight Tag אינו נטען כלל לפני האישור. Cookie למדידה של Google Analytics / Google Ads, Meta Pixel, LinkedIn Insight Tag ו־Vercel Web Analytics מופעלים רק לאחר Accept. אם תבחרו Decline, Cookie מדידה שאינם חיוניים לא אמורים להישמר; Cookie חיוניים עשויים להישמר. ניתן לפתוח מחדש את הגדרות ה־Cookie מכותרת התחתונה של האתר בכל עת.
```

## 4. Legal Privacy → Sections → «5. Sharing and subprocessors» → Bullets

Заменить список целиком. Изменились последние строки: Google (добавлен Google Ads), новые Meta и LinkedIn.

### English

```text
Vercel Inc. — website hosting, CDN, serverless functions, and Vercel Web Analytics (only after you accept analytics cookies).
Hostinger — hosting / infrastructure services where used for deployment or related systems.
Supabase / managed PostgreSQL — database storage for CMS content and contact submissions.
Payload CMS — content management and storage of form submissions.
n8n — workflow automation that may receive inquiry data to notify our team.
Google LLC — Google Analytics and Google Ads measurement, only after you accept analytics cookies.
Meta Platforms, Inc. — Meta Pixel for ad measurement and conversion tracking (Lead on free-audit submit), only after you accept analytics cookies.
LinkedIn Ireland Unlimited Company — LinkedIn Insight Tag for ad measurement and conversion tracking (free-audit submit, WhatsApp click), loaded only after you accept analytics cookies.
```

### Русский

```text
Vercel Inc. — хостинг сайта, CDN, serverless-функции и Vercel Web Analytics (только после согласия на аналитические cookie).
Hostinger — хостинг / инфраструктура, если используется для деплоя или связанных систем.
Supabase / управляемый PostgreSQL — хранение данных CMS и заявок из форм.
Payload CMS — управление контентом и хранение заявок.
n8n — автоматизация процессов, которая может получать данные обращений для уведомления команды.
Google LLC — Google Analytics и измерение Google Ads только после согласия на аналитические cookie.
Meta Platforms, Inc. — Meta Pixel для измерения рекламы и конверсий (Lead при отправке бесплатного аудита), только после согласия на аналитические cookie.
LinkedIn Ireland Unlimited Company — LinkedIn Insight Tag для измерения рекламы и конверсий (отправка бесплатного аудита, клик в WhatsApp), загружается только после согласия на аналитические cookie.
```

### עברית

```text
Vercel Inc. — אחסון האתר, CDN, פונקציות serverless ו־Vercel Web Analytics (רק לאחר אישור Cookie אנליטיים).
Hostinger — שירותי אחסון / תשתית כאשר נעשה בהם שימוש לפריסה או מערכות קשורות.
Supabase / PostgreSQL מנוהל — אחסון מסד נתונים לתוכן ה־CMS ולפניות מטפסים.
Payload CMS — ניהול תוכן ושמירת פניות.
n8n — אוטומציה של תהליכים שעשויה לקבל נתוני פנייה כדי לעדכן את הצוות.
Google LLC — Google Analytics ומדידת Google Ads, רק לאחר אישור Cookie אנליטיים.
Meta Platforms, Inc. — Meta Pixel למדידת פרסום ומעקב המרות (Lead בשליחת ביקורת חינם), רק לאחר אישור Cookie אנליטיים.
LinkedIn Ireland Unlimited Company — LinkedIn Insight Tag למדידת פרסום ומעקב המרות (שליחת ביקורת חינם, לחיצה על WhatsApp), נטען רק לאחר אישור Cookie אנליטיים.
```

## 5. Legal Privacy → Sections → «6. Retention and security level» → Paragraphs

Заменить одно предложение во втором абзаце, остальное не трогать.

### English

Было:

```text
Analytics data follows the retention configured in Google Analytics and Vercel Web Analytics.
```

Стало:

```text
Analytics and ad-measurement data follow the retention set by Google, Meta, LinkedIn, and Vercel Web Analytics.
```

### Русский

Было:

```text
Данные аналитики хранятся согласно настройкам Google Analytics и Vercel Web Analytics.
```

Стало:

```text
Данные аналитики и измерения рекламы хранятся по правилам Google, Meta, LinkedIn и Vercel Web Analytics.
```

### עברית

Было:

```text
נתוני אנליטיקה נשמרים לפי הגדרות Google Analytics ו־Vercel Web Analytics.
```

Стало:

```text
נתוני אנליטיקה ומדידת פרסום נשמרים לפי הכללים של Google, Meta, LinkedIn ו־Vercel Web Analytics.
```

