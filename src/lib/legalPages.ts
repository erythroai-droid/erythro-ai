/**
 * Localized legal pages — Israeli law oriented (he/en/ru).
 *
 * Static defaults live here (client-safe). Server fetch/cache lives in
 * `legalPages.server.ts` so client components never import `next/cache`.
 */

export type LegalLocale = 'en' | 'ru' | 'he'
export type LegalPageId = 'privacy' | 'terms' | 'accessibility'

export type LocalizedString = Record<LegalLocale, string>
export type LocalizedParagraphs = Record<LegalLocale, string[]>

export interface LegalSection {
  heading: LocalizedString
  paragraphs: LocalizedParagraphs
  bullets?: LocalizedParagraphs
}

export interface LegalPage {
  id: LegalPageId
  slug: string
  title: LocalizedString
  metaDescription: LocalizedString
  updatedLabel: LocalizedString
  /** ISO date shown as last update */
  updatedAt: string
  intro: LocalizedString
  sections: LegalSection[]
  closing?: LocalizedString
}

const CONTACT_LINE: LocalizedString = {
  en: 'Contact: erythro.ai@gmail.com · +972 50 530 83 05 · Eilat, Israel',
  ru: 'Контакты: erythro.ai@gmail.com · +972 50 530 83 05 · Эйлат, Израиль',
  he: 'יצירת קשר: erythro.ai@gmail.com · +972 50 530 83 05 · אילת, ישראל',
}

/** Legal identity line (Privacy Data controller, Terms, footer). */
export const LEGAL_OPERATOR_LINE: LocalizedString = {
  en: 'Kovalenko Vadym (קובלנקו ודים), Osek Patur · Eilat, Israel',
  ru: 'Коваленко Вадим (קובלנקו ודים), Osek Patur · Эйлат, Израиль',
  he: 'קובלנקו ודים (Kovalenko Vadym), עוסק פטור · אילת, ישראל',
}

export const legalPages: Record<LegalPageId, LegalPage> = {
  privacy: {
    id: 'privacy',
    slug: 'privacy',
    title: {
      en: 'Privacy Policy',
      ru: 'Политика конфиденциальности',
      he: 'מדיניות פרטיות',
    },
    metaDescription: {
      en: 'How Erythro.ai collects, uses, and protects personal data under Israeli Privacy Protection Law.',
      ru: 'Как Erythro.ai собирает, использует и защищает персональные данные в соответствии с законодательством Израиля о защите конфиденциальности.',
      he: 'כיצד Erythro.ai אוסף, משתמש ומגן על מידע אישי בהתאם לחוק הגנת הפרטיות הישראלי.',
    },
    updatedLabel: {
      en: 'Last updated',
      ru: 'Последнее обновление',
      he: 'עודכן לאחרונה',
    },
    updatedAt: '2026-12-17',
    intro: {
      en: 'This Privacy Policy explains how Erythro.ai (“we”, “us”) processes personal information when you visit erythro.ai, contact us, or use our services. We process data in accordance with the Israeli Privacy Protection Law, 5741-1981 (including Amendment 13), the Privacy Protection Regulations (Data Security), 5777-2017, and other applicable rules.',
      ru: 'Настоящая Политика конфиденциальности объясняет, как Erythro.ai («мы») обрабатывает персональные данные при посещении сайта erythro.ai, обращении к нам или использовании наших услуг. Мы обрабатываем данные в соответствии с Законом Израиля о защите частной жизни 5741-1981 (включая Поправку 13), Правилами защиты частной жизни (информационная безопасность) 5777-2017 и иными применимыми нормами.',
      he: 'מדיניות פרטיות זו מסבירה כיצד Erythro.ai (“אנחנו”) מעבדים מידע אישי כאשר אתם מבקרים באתר erythro.ai, יוצרים עמנו קשר או משתמשים בשירותינו. אנו מעבדים מידע בהתאם לחוק הגנת הפרטיות, התשמ״א-1981 (לרבות תיקון 13), תקנות הגנת הפרטיות (אבטחת מידע), התשע״ז-2017, ולהוראות הדין החלות.',
    },
    sections: [
      {
        heading: {
          en: '1. Data controller',
          ru: '1. Оператор данных',
          he: '1. בעל השליטה במידע',
        },
        paragraphs: {
          en: [
            'The data controller (database owner) is Erythro.ai, based in Eilat, Israel. The contact person for privacy matters is reachable at erythro.ai@gmail.com or +972 50 530 83 05.',
            LEGAL_OPERATOR_LINE.en,
          ],
          ru: [
            'Владелец базы данных / оператор — Erythro.ai, Эйлат, Израиль. Ответственный контакт по вопросам конфиденциальности: erythro.ai@gmail.com или +972 50 530 83 05.',
            LEGAL_OPERATOR_LINE.ru,
          ],
          he: [
            'בעל מאגר המידע / בעל השליטה הוא Erythro.ai, אילת, ישראל. איש הקשר לנושאי פרטיות: erythro.ai@gmail.com או +972 50 530 83 05.',
            LEGAL_OPERATOR_LINE.he,
          ],
        },
      },
      {
        heading: {
          en: '2. What we collect',
          ru: '2. Какие данные мы собираем',
          he: '2. אילו נתונים אנו אוספים',
        },
        paragraphs: {
          en: [
            'Depending on how you interact with us, we may process:',
          ],
          ru: [
            'В зависимости от взаимодействия с нами мы можем обрабатывать:',
          ],
          he: [
            'בהתאם לאופן השימוש באתר ובשירותים, אנו עשויים לעבד:',
          ],
        },
        bullets: {
          en: [
            'Identity and contact details you submit (name, email, phone, company, message content).',
            'Technical data such as IP address, browser type, device, pages viewed, and approximate location derived from IP.',
            'Cookie and similar technology data (see Cookies below), including analytics identifiers when you accept cookies.',
            'Project and billing details needed to deliver contracted services.',
          ],
          ru: [
            'Идентификационные и контактные данные, которые вы указываете (имя, email, телефон, компания, текст сообщения).',
            'Технические данные: IP-адрес, тип браузера, устройство, просмотренные страницы и приблизительное местоположение по IP.',
            'Данные cookie и аналогичных технологий (см. раздел Cookie), включая идентификаторы аналитики при согласии.',
            'Сведения о проекте и оплате, необходимые для оказания услуг по договору.',
          ],
          he: [
            'פרטי זיהוי ויצירת קשר שתספקו (שם, דוא״ל, טלפון, חברה, תוכן פנייה).',
            'מידע טכני כגון כתובת IP, סוג דפדפן, מכשיר, עמודים שנצפו ומיקום משוער על בסיס IP.',
            'מידע מקובצי Cookie וטכנולוגיות דומות (ראו להלן), כולל מזהי אנליטיקה אם אישרתם Cookie.',
            'פרטי פרויקט וחיוב הנחוצים למתן השירותים לפי הסכם.',
          ],
        },
      },
      {
        heading: {
          en: '3. Purposes and legal bases',
          ru: '3. Цели и основания обработки',
          he: '3. מטרות ועילות לעיבוד',
        },
        paragraphs: {
          en: [
            'Contact-form data is provided voluntarily and is used to handle your inquiry, prepare a commercial proposal, and communicate about a potential or ongoing project. We also use personal data to operate and secure the website, measure traffic (with consent where required), comply with Israeli law, and establish or defend legal claims. Where consent is required (for example, non-essential cookies or marketing analytics), you may withdraw it at any time without affecting processing based on other lawful grounds.',
            'After a free AI website audit we send the report to the email you entered and then, from team@erythro.ai, up to 3 follow-up emails over 7 days: tips on your report and our offers (a free report review, the Pro audit, fixes or a new website). The audit form has a “Don’t email me tips and offers” checkbox; if you tick it, you only get the report. Every follow-up email has a one-click unsubscribe link, and you can also reply “unsubscribe”. We store your choice in the form, the time and the wording you were shown, so that we can honour it; the series stops as soon as you reply, ask for a review, order, or unsubscribe.',
          ],
          ru: [
            'Данные из контактной формы предоставляются добровольно и используются для обработки обращения, подготовки коммерческого предложения и связи по потенциальному или текущему проекту. Мы также используем персональные данные для работы и защиты сайта, измерения трафика (при согласии, где требуется), соблюдения израильского законодательства и защиты законных интересов. Если требуется согласие (например, на необязательные cookie или маркетинговую аналитику), вы можете отозвать его в любой момент, не затрагивая обработку на иных законных основаниях.',
            'После бесплатного AI-аудита сайта мы отправляем отчёт на указанный email, а затем с team@erythro.ai — до 3 писем за 7 дней: советы по вашему отчёту и наши предложения (бесплатный разбор отчёта, аудит Pro, правки или новый сайт). В форме аудита есть отметка «Не присылать советы и предложения на email»; если её поставить, придёт только отчёт. В каждом письме есть ссылка для отписки в один клик, также можно ответить «отписаться». Мы храним ваш выбор в форме, время и показанный текст, чтобы его соблюдать; цепочка прекращается, как только вы ответите, попросите разбор, сделаете заказ или отпишетесь.',
          ],
          he: [
            'מידע מטופס יצירת הקשר נמסר באופן וולונטרי ומשמש לטיפול בפנייה, להכנת הצעה מסחרית וליצירת קשר בנוגע לפרויקט פוטנציאלי או קיים. אנו משתמשים גם במידע אישי להפעלה ואבטחה של האתר, למדידת תנועה (בהסכמה כנדרש), לעמידה בדין הישראלי ולקיום או הגנה על תביעות משפטיות. כאשר נדרשת הסכמה (למשל ל־Cookie שאינם חיוניים או אנליטיקה שיווקית), ניתן לבטלה בכל עת מבלי לפגוע בעיבוד המבוסס על עילות חוקיות אחרות.',
            'אחרי ביקורת AI חינמית לאתר אנו שולחים את הדוח לכתובת המייל שהזנתם, ולאחר מכן, מ־team@erythro.ai, עד 3 מיילים במשך 7 ימים: טיפים לפי הדוח שלכם וההצעות שלנו (סקירת דוח חינמית, ביקורת Pro, תיקונים או אתר חדש). בטופס הביקורת יש תיבה „לא לשלוח לי טיפים והצעות במייל”; אם תסמנו אותה, תקבלו רק את הדוח. בכל מייל יש קישור להסרה בלחיצה אחת, ואפשר גם להשיב „הסרה”. אנו שומרים את הבחירה שלכם בטופס, את מועדה ואת הנוסח שהוצג לכם כדי לכבד אותה; הסדרה נעצרת ברגע שתשיבו, תבקשו סקירה, תזמינו או תבטלו את ההרשמה.',
          ],
        },
      },
      {
        heading: {
          en: '4. Cookies and analytics',
          ru: '4. Cookie и аналитика',
          he: '4. Cookie ואנליטיקה',
        },
        paragraphs: {
          en: [
            'Necessary cookies support basic site functions such as language preference (en/ru/he), accessibility settings, theme, and storing your cookie consent choice. The Google tag, Meta Pixel and LinkedIn Insight Tag are not loaded at all until you accept. Measurement cookies for Google Analytics / Google Ads, Meta Pixel, LinkedIn Insight Tag, and Vercel Web Analytics activate only after you press Accept. If you Decline, non-essential measurement cookies should not be set; necessary cookies may still be set. You can reopen cookie settings from the site footer at any time.',
            'On our free AI audit landing pages (ai-audit-en / ai-audit-ru / ai-audit-he.erythro.ai) we also keep a first-party visit log that works without cookies, including when you Decline. For each page load it records the steps taken (page opened, form step reached, audit submitted, WhatsApp or other button clicked, cookie banner shown and your choice in it, video controls, time on page and how far the page was scrolled), the campaign tags in the link (utm_*), the referring website domain, country and device type. It uses no cookies or device storage, does not store your IP address, and the visit code is random and not linked to you unless you submit the audit form. These records are kept for 12 months and are used only to measure our own pages and ads.',
            'When you submit a form (audit, contact or order), we save with your request the campaign tags from the link you came by (utm_*) and the domain of the referring website, so we know which ad or page brought it. This uses no cookies and works whatever you choose in the cookie banner. Submitting a form does not count as accepting cookies.',
            'Our free AI audit landing pages (ai-audit-en / ai-audit-ru / ai-audit-he.erythro.ai) have no cookie banner: the Google tag, Meta Pixel, LinkedIn Insight Tag and Vercel Web Analytics load when the page opens and may set the measurement cookies described above, without waiting for Accept. A Decline given earlier on these pages is not applied there. The cookie banner and this policy remain on erythro.ai. If you do not want measurement cookies, block them in your browser settings or do not use these landing pages.',
            'When you submit a form (audit, contact or order), our server also sends Meta Platforms a “Lead” event through the Meta Conversions API, to measure and optimise our Meta ads: your email address and phone number in hashed form (SHA-256), your IP address, browser user agent, the page address and the Meta ad click identifier (fbclid, and the _fbc / _fbp cookies if you accepted them). Meta uses this to match the request to an ad click. Your name, website and message are not sent. This server-side transfer sets no cookies on your device and happens whatever you choose in the cookie banner.',
          ],
          ru: [
            'Обязательные cookie обеспечивают базовую работу сайта: язык (en/ru/he), настройки доступности, тему и сохранение выбора согласия на cookie. Google-тег, Meta Pixel и LinkedIn Insight Tag до согласия не загружаются вовсе. Измерительные cookie Google Analytics / Google Ads, Meta Pixel, LinkedIn Insight Tag и Vercel Web Analytics включаются только после «Accept». При отказе необязательные измерительные cookie не должны устанавливаться; обязательные cookie могут сохраняться. Настройки cookie можно снова открыть из футера сайта.',
            'На лендингах бесплатного AI-аудита (ai-audit-en / ai-audit-ru / ai-audit-he.erythro.ai) мы также ведём собственный журнал визитов, который работает без cookie, в том числе при отказе. Для каждого открытия страницы он записывает пройденные шаги (страница открыта, шаг формы, отправка аудита, клик по WhatsApp или другой кнопке, показ cookie-баннера и ваш выбор в нём, управление видео, время на странице и глубину прокрутки), метки кампании в ссылке (utm_*), домен сайта, с которого вы пришли, страну и тип устройства. Журнал не использует cookie и хранилище устройства, не сохраняет ваш IP-адрес, а код визита случайный и не связан с вами, пока вы не отправите форму аудита. Записи хранятся 12 месяцев и используются только для оценки наших страниц и рекламы.',
            'Когда вы отправляете форму (аудит, контакт или заказ), мы сохраняем вместе с заявкой метки кампании из ссылки, по которой вы пришли (utm_*), и домен сайта, с которого вы пришли, чтобы понимать, какая реклама или страница её принесла. Для этого не нужны cookie, и это не зависит от выбора в cookie-баннере. Отправка формы не считается согласием на cookie.',
            'На лендингах бесплатного AI-аудита (ai-audit-en / ai-audit-ru / ai-audit-he.erythro.ai) нет cookie-баннера: Google-тег, Meta Pixel, LinkedIn Insight Tag и Vercel Web Analytics загружаются при открытии страницы и могут устанавливать описанные выше измерительные cookie, не дожидаясь «Accept». Отказ, данный на этих страницах раньше, там не применяется. Cookie-баннер и эта политика остаются на erythro.ai. Если вы не хотите измерительных cookie, заблокируйте их в настройках браузера или не пользуйтесь этими лендингами.',
            'Когда вы отправляете форму (аудит, контакт или заказ), наш сервер также передаёт Meta Platforms событие «Lead» через Meta Conversions API, чтобы измерять и оптимизировать нашу рекламу в Meta: ваш email и телефон в хешированном виде (SHA-256), IP-адрес, данные браузера (user agent), адрес страницы и идентификатор клика по рекламе Meta (fbclid, а также cookie _fbc / _fbp, если вы их приняли). Meta использует это, чтобы связать заявку с кликом по объявлению. Имя, сайт и текст сообщения не передаются. Эта передача идёт с сервера, не ставит cookie на ваше устройство и не зависит от выбора в cookie-баннере.',
          ],
          he: [
            'Cookie חיוניים תומכים בתפקוד בסיסי של האתר: העדפת שפה (en/ru/he), הגדרות נגישות, ערכת נושא ושמירת בחירת ההסכמה ל־Cookie. תג Google,‏ Meta Pixel ו־LinkedIn Insight Tag אינם נטענים כלל לפני האישור. Cookie למדידה של Google Analytics / Google Ads, Meta Pixel, LinkedIn Insight Tag ו־Vercel Web Analytics מופעלים רק לאחר Accept. אם תבחרו Decline, Cookie מדידה שאינם חיוניים לא אמורים להישמר; Cookie חיוניים עשויים להישמר. ניתן לפתוח מחדש את הגדרות ה־Cookie מכותרת התחתונה של האתר בכל עת.',
            'בדפי הנחיתה של ביקורת ה־AI החינמית (ai-audit-en / ai-audit-ru / ai-audit-he.erythro.ai) אנו מנהלים גם יומן ביקורים משלנו שפועל ללא Cookie, גם אם בחרתם Decline. עבור כל טעינת דף הוא רושם את השלבים שבוצעו (פתיחת הדף, שלב בטופס, שליחת הביקורת, לחיצה על WhatsApp או על כפתור אחר, הצגת באנר ה־Cookie והבחירה שלכם בו, שליטה בסרטון, זמן בדף ועומק הגלילה), את תגי הקמפיין בקישור (utm_*), את דומיין האתר שממנו הגעתם, מדינה וסוג מכשיר. היומן אינו משתמש ב־Cookie או באחסון במכשיר, אינו שומר את כתובת ה־IP שלכם, וקוד הביקור אקראי ואינו מקושר אליכם אלא אם תשלחו את טופס הביקורת. הרשומות נשמרות 12 חודשים ומשמשות רק למדידת הדפים והפרסום שלנו.',
            'כאשר אתם שולחים טופס (ביקורת, יצירת קשר או הזמנה), אנו שומרים יחד עם הפנייה את תגי הקמפיין מהקישור שדרכו הגעתם (utm_*) ואת דומיין האתר שממנו הגעתם, כדי לדעת איזו מודעה או איזה עמוד הביאו אותה. הדבר נעשה ללא Cookie ואינו תלוי בבחירה שלכם בבאנר ה־Cookie. שליחת טופס אינה נחשבת להסכמה ל־Cookie.',
            'בדפי הנחיתה של ביקורת ה־AI החינמית (ai-audit-en / ai-audit-ru / ai-audit-he.erythro.ai) אין באנר Cookie: תג Google, ‏Meta Pixel, ‏LinkedIn Insight Tag ו־Vercel Web Analytics נטענים עם פתיחת הדף ועשויים לשמור את קובצי ה־Cookie למדידה שתוארו לעיל, בלי להמתין ל־Accept. סירוב שניתן בעבר בדפים אלה אינו חל שם. באנר ה־Cookie ומדיניות זו נשארים ב־erythro.ai. אם אינכם רוצים Cookie למדידה, חסמו אותם בהגדרות הדפדפן או אל תשתמשו בדפי נחיתה אלה.',
            'כאשר אתם שולחים טופס (ביקורת, יצירת קשר או הזמנה), השרת שלנו שולח גם ל־Meta Platforms אירוע „Lead” באמצעות Meta Conversions API, כדי למדוד ולשפר את הפרסום שלנו ב־Meta: כתובת הדוא״ל ומספר הטלפון שלכם בצורה מגובבת (SHA-256), כתובת ה־IP, נתוני הדפדפן (user agent), כתובת העמוד ומזהה הלחיצה על מודעת Meta (fbclid, וכן קובצי ה־Cookie ‏_fbc / _fbp אם אישרתם אותם). Meta משתמשת בכך כדי לקשר את הפנייה ללחיצה על מודעה. השם, האתר ותוכן ההודעה אינם נשלחים. העברה זו נעשית מהשרת, אינה שומרת Cookie במכשיר שלכם ואינה תלויה בבחירה שלכם בבאנר ה־Cookie.',
          ],
        },
      },
      {
        heading: {
          en: '5. Sharing and subprocessors',
          ru: '5. Передача данных и субпроцессоры',
          he: '5. העברת מידע וספקי משנה',
        },
        paragraphs: {
          en: [
            'We do not sell personal data and do not share it with unrelated third parties for their own marketing. We use technical service providers (subprocessors) solely to operate the site and handle inquiries, under confidentiality and security obligations:',
          ],
          ru: [
            'Мы не продаём персональные данные и не передаём их сторонним третьим лицам для их собственного маркетинга. Мы привлекаем технических провайдеров (субпроцессоров) только для работы сайта и обработки обращений, при обязательствах конфиденциальности и безопасности:',
          ],
          he: [
            'איננו מוכרים מידע אישי ואיננו משתפים אותו עם צדדים שלישיים שאינם קשורים לצורכי שיווק שלהם. אנו נעזרים בספקי שירות טכניים (מעבדי משנה) אך ורק לתפעול האתר וטיפול בפניות, בכפוף להתחייבויות סודיות ואבטחה:',
          ],
        },
        bullets: {
          en: [
            'Vercel Inc. — website hosting, CDN, serverless functions, and Vercel Web Analytics (on erythro.ai only after you accept analytics cookies; on the AI audit landing pages, without a banner — see section 4).',
            'Hostinger — hosting / infrastructure services where used for deployment or related systems.',
            'Supabase / managed PostgreSQL — database storage for CMS content and contact submissions.',
            'Payload CMS — content management and storage of form submissions.',
            'n8n — workflow automation that may receive inquiry data to notify our team.',
            'Google LLC — Google Analytics and Google Ads measurement, on erythro.ai only after you accept analytics cookies (on the AI audit landing pages, without a banner — see section 4).',
            'Meta Platforms, Inc. — Meta Pixel for ad measurement and conversion tracking (Lead on free-audit submit), on erythro.ai only after you accept analytics cookies (on the AI audit landing pages, without a banner — see section 4); and the server-side Meta Conversions API (a Lead event with hashed email and phone, IP address, user agent and ad click identifier) on every form submission, whatever your cookie choice — see section 4.',
            'LinkedIn Ireland Unlimited Company — LinkedIn Insight Tag for ad measurement and conversion tracking (free-audit submit, WhatsApp click), loaded on erythro.ai only after you accept analytics cookies (on the AI audit landing pages, without a banner — see section 4).',
          ],
          ru: [
            'Vercel Inc. — хостинг сайта, CDN, serverless-функции и Vercel Web Analytics (на erythro.ai только после согласия на аналитические cookie; на лендингах AI-аудита — без баннера, см. раздел 4).',
            'Hostinger — хостинг / инфраструктура, если используется для деплоя или связанных систем.',
            'Supabase / управляемый PostgreSQL — хранение данных CMS и заявок из форм.',
            'Payload CMS — управление контентом и хранение заявок.',
            'n8n — автоматизация процессов, которая может получать данные обращений для уведомления команды.',
            'Google LLC — Google Analytics и измерение Google Ads на erythro.ai только после согласия на аналитические cookie (на лендингах AI-аудита — без баннера, см. раздел 4).',
            'Meta Platforms, Inc. — Meta Pixel для измерения рекламы и конверсий (Lead при отправке бесплатного аудита), на erythro.ai только после согласия на аналитические cookie (на лендингах AI-аудита — без баннера, см. раздел 4); а также серверный Meta Conversions API (событие Lead с хешем email и телефона, IP-адресом, user agent и идентификатором клика по рекламе) при каждой отправке формы, независимо от выбора по cookie — см. раздел 4.',
            'LinkedIn Ireland Unlimited Company — LinkedIn Insight Tag для измерения рекламы и конверсий (отправка бесплатного аудита, клик в WhatsApp), загружается на erythro.ai только после согласия на аналитические cookie (на лендингах AI-аудита — без баннера, см. раздел 4).',
          ],
          he: [
            'Vercel Inc. — אחסון האתר, CDN, פונקציות serverless ו־Vercel Web Analytics (ב־erythro.ai רק לאחר אישור Cookie אנליטיים; בדפי הנחיתה של ביקורת ה־AI — ללא באנר, ראו סעיף 4).',
            'Hostinger — שירותי אחסון / תשתית כאשר נעשה בהם שימוש לפריסה או מערכות קשורות.',
            'Supabase / PostgreSQL מנוהל — אחסון מסד נתונים לתוכן ה־CMS ולפניות מטפסים.',
            'Payload CMS — ניהול תוכן ושמירת פניות.',
            'n8n — אוטומציה של תהליכים שעשויה לקבל נתוני פנייה כדי לעדכן את הצוות.',
            'Google LLC — Google Analytics ומדידת Google Ads, ב־erythro.ai רק לאחר אישור Cookie אנליטיים (בדפי הנחיתה של ביקורת ה־AI — ללא באנר, ראו סעיף 4).',
            'Meta Platforms, Inc. — Meta Pixel למדידת פרסום ומעקב המרות (Lead בשליחת ביקורת חינם), ב־erythro.ai רק לאחר אישור Cookie אנליטיים (בדפי הנחיתה של ביקורת ה־AI — ללא באנר, ראו סעיף 4); וכן Meta Conversions API מצד השרת (אירוע Lead עם דוא״ל וטלפון מגובבים, כתובת IP, user agent ומזהה לחיצה על מודעה) בכל שליחת טופס, ללא תלות בבחירה לגבי Cookie — ראו סעיף 4.',
            'LinkedIn Ireland Unlimited Company — LinkedIn Insight Tag למדידת פרסום ומעקב המרות (שליחת ביקורת חינם, לחיצה על WhatsApp), נטען ב־erythro.ai רק לאחר אישור Cookie אנליטיים (בדפי הנחיתה של ביקורת ה־AI — ללא באנר, ראו סעיף 4).',
          ],
        },
      },
      {
        heading: {
          en: '6. Retention and security level',
          ru: '6. Срок хранения и уровень безопасности',
          he: '6. תקופת שמירה ורמת אבטחה',
        },
        paragraphs: {
          en: [
            'Processing and storage of contact and related operational data are carried out in line with the Basic security level (רמה בסיסית) under the Privacy Protection Regulations (Data Security), 5777-2017, for a database of ordinary contact details with a limited number of authorised accessors.',
            'Contact-form submissions are retained for up to 24 months from receipt, or until you request deletion / withdraw consent where applicable, unless a longer period is required for legal, accounting, or dispute-resolution purposes. Analytics and ad-measurement data follow the retention set by Google, Meta, LinkedIn, and Vercel Web Analytics. Necessary cookies expire according to their functional purpose (for example, language and consent preferences).',
            'The AI chat consultant stores the wording of general questions without a name or email, so the team can see what visitors ask. A short visitor code groups questions from the same connection; it is not an account. If you ask us to prepare a project brief or to escalate a technical question, we confirm your email with a one-time code and — for a brief — also ask for a phone number; the full chat transcript is then stored as well. Question notes and transcripts are kept for up to 12 months. You are told this in the chat before contact details are requested, and you may ask us to delete them earlier.',
            'We apply technical and organisational measures appropriate to the risk, including HTTPS in transit and provider-side encryption at rest where available. No method of transmission or storage is completely secure.',
          ],
          ru: [
            'Обработка и хранение контактных и связанных операционных данных осуществляются в соответствии с Базовым уровнем безопасности (רמה בסיסית / Basic Level) Правил защиты частной жизни (информационная безопасность) 5777-2017 — для базы обычных контактных данных с ограниченным кругом лиц, имеющих доступ.',
            'Заявки из контактных форм хранятся до 24 месяцев с момента получения либо до вашего запроса на удаление / отзыва согласия (где применимо), если более длительный срок не требуется для юридических, бухгалтерских целей или разрешения споров. Данные аналитики и измерения рекламы хранятся по правилам Google, Meta, LinkedIn и Vercel Web Analytics. Срок жизни обязательных cookie определяется их функцией (например, язык и выбор согласия).',
            'ИИ-консультант сохраняет формулировки общих вопросов без имени и email, чтобы команда видела, о чём спрашивают. Короткий код посетителя объединяет вопросы с одного подключения и не является аккаунтом. Если вы просите составить ТЗ на проект или передать технический вопрос специалисту, мы подтверждаем ваш email одноразовым кодом, а для ТЗ дополнительно запрашиваем телефон; после этого сохраняется и полная переписка. Записи вопросов и переписка хранятся до 12 месяцев. Об этом сообщается в чате до запроса контактов, и вы можете попросить удалить их раньше.',
            'Мы применяем технические и организационные меры, соразмерные риску, включая HTTPS при передаче и шифрование хранилища на стороне провайдера, где оно доступно. Ни один способ передачи или хранения не является полностью безопасным.',
          ],
          he: [
            'עיבוד ושמירה של מידע ליצירת קשר ומידע תפעולי קשור מתבצעים בהתאם לרמה הבסיסית (Basic Level) שבתקנות הגנת הפרטיות (אבטחת מידע), התשע״ז-2017, למאגר של פרטי קשר רגילים עם מספר מוגבל של בעלי הרשאה.',
            'פניות מטפסי יצירת קשר נשמרות עד 24 חודשים ממועד הקבלה, או עד לבקשת מחיקה / ביטול הסכמה ככל שרלוונטי, אלא אם נדרשת תקופה ארוכה יותר לצרכים משפטיים, חשבונאיים או ליישוב מחלוקות. נתוני אנליטיקה ומדידת פרסום נשמרים לפי הכללים של Google, Meta, LinkedIn ו־Vercel Web Analytics. Cookie חיוניים פוקעים בהתאם לייעודם (למשל שפה והעדפת הסכמה).',
            'עוזר ה-AI שומר את ניסוח השאלות הכלליות בלי שם ובלי אימייל, כדי שהצוות יראה על מה שואלים. קוד מבקר קצר מקבץ שאלות מאותו חיבור ואינו חשבון. אם תבקשו לבנות מסמך אפיון לפרויקט או להעביר שאלה טכנית למומחה, נאמת את כתובת האימייל בקוד חד-פעמי, ולצורך אפיון נבקש גם מספר טלפון; לאחר מכן נשמרת גם השיחה המלאה. רישומי שאלות והשיחה נשמרים עד 12 חודשים. הדבר נמסר בצ׳אט לפני בקשת פרטי הקשר, ואפשר לבקש למחוק אותם מוקדם יותר.',
            'אנו מיישמים אמצעים טכניים וארגוניים התואמים את הסיכון, לרבות HTTPS בתעבורה והצפנה במנוחה אצל הספק ככל שזמינה. אין שיטת העברה או אחסון בטוחה לחלוטין.',
          ],
        },
      },
      {
        heading: {
          en: '7. Your rights (access and correction)',
          ru: '7. Ваши права (ознакомление и исправление)',
          he: '7. זכויותיכם (עיון ותיקון)',
        },
        paragraphs: {
          en: [
            'Under sections 13–14 of the Israeli Privacy Protection Law, you may request access to personal data we hold about you, and request correction or deletion where appropriate. You may also object to certain processing and withdraw consent where processing is consent-based.',
            'How to submit a request: email erythro.ai@gmail.com with the subject “Privacy request”, state whether you seek access, correction, or deletion, and include the email/phone you used when contacting us so we can locate your record. We may ask for reasonable identity verification. We aim to respond within 30 days. You may also lodge a complaint with the Israeli Privacy Protection Authority (PPA).',
          ],
          ru: [
            'Согласно ст. 13–14 Закона о защите частной жизни вы можете запросить ознакомление с персональными данными, которые мы о вас храним, а также исправление или удаление, где это уместно. Также можно возразить против определённой обработки и отозвать согласие, если обработка основана на согласии.',
            'Как подать запрос: напишите на erythro.ai@gmail.com с темой «Privacy request», укажите, нужен ли доступ, исправление или удаление, и приложите email/телефон, которые вы использовали при обращении, чтобы мы могли найти запись. Мы можем запросить разумное подтверждение личности. Стремимся ответить в течение 30 дней. Также можно подать жалобу в Управление по защите конфиденциальности Израиля (PPA).',
          ],
          he: [
            'לפי סעיפים 13–14 לחוק הגנת הפרטיות ניתן לבקש עיון במידע האישי השמור אצלנו, וכן תיקון או מחיקה ככל שמתאים. ניתן גם להתנגד לעיבוד מסוים ולבטל הסכמה כאשר העיבוד מבוסס על הסכמה.',
            'אופן הגשת בקשה: שלחו דוא״ל אל erythro.ai@gmail.com עם נושא “Privacy request”, ציינו אם מדובר בבקשת עיון, תיקון או מחיקה, וצרפו את כתובת הדוא״ל/הטלפון שבהם השתמשתם בפנייה אלינו כדי שנוכל לאתר את הרשומה. ייתכן שנבקש אימות זהות סביר. אנו שואפים להשיב תוך 30 יום. ניתן גם להגיש תלונה לרשות להגנת הפרטיות.',
          ],
        },
      },
      {
        heading: {
          en: '8. Children',
          ru: '8. Дети',
          he: '8. קטינים',
        },
        paragraphs: {
          en: [
            'Our services are directed to businesses and adults. We do not knowingly collect personal data from children under 18. If you believe a child provided data, contact us and we will take appropriate steps.',
          ],
          ru: [
            'Наши услуги предназначены для бизнеса и совершеннолетних. Мы сознательно не собираем данные лиц младше 18 лет. Если вы считаете, что ребёнок передал нам данные, свяжитесь с нами — мы примем меры.',
          ],
          he: [
            'שירותינו מיועדים לעסקים ולבוגרים. איננו אוספים ביודעין מידע אישי מקטינים מתחת לגיל 18. אם לדעתכם קטין מסר מידע, פנו אלינו ונפעל בהתאם.',
          ],
        },
      },
      {
        heading: {
          en: '9. Changes',
          ru: '9. Изменения',
          he: '9. שינויים',
        },
        paragraphs: {
          en: [
            'We may update this Policy from time to time. The “Last updated” date will change accordingly. Continued use of the site after updates constitutes awareness of the revised Policy where permitted by law.',
          ],
          ru: [
            'Мы можем обновлять Политику. Дата «Последнее обновление» будет изменена. Продолжение использования сайта после обновлений означает ознакомление с новой редакцией, где это допускается законом.',
          ],
          he: [
            'אנו עשויים לעדכן מדיניות זו מעת לעת. תאריך “עודכן לאחרונה” ישתנה בהתאם. המשך שימוש באתר לאחר עדכון מהווה מודעות למדיניות המעודכנת ככל שהדין מאפשר.',
          ],
        },
      },
    ],
    closing: CONTACT_LINE,
  },

  terms: {
    id: 'terms',
    slug: 'terms',
    title: {
      en: 'Terms of Use',
      ru: 'Условия использования',
      he: 'תנאי שימוש',
    },
    metaDescription: {
      en: 'Terms governing use of the Erythro.ai website and services under Israeli law.',
      ru: 'Условия использования сайта и услуг Erythro.ai в соответствии с законодательством Израиля.',
      he: 'תנאים החלים על השימוש באתר ובשירותי Erythro.ai לפי הדין הישראלי.',
    },
    updatedLabel: {
      en: 'Last updated',
      ru: 'Последнее обновление',
      he: 'עודכן לאחרונה',
    },
    updatedAt: '2026-12-19',
    intro: {
      en: 'These Terms of Use (“Terms”) govern access to and use of the erythro.ai website and related online materials. By using the site you agree to these Terms. If you do not agree, please do not use the site. Separate written agreements apply to paid projects and retainers.',
      ru: 'Настоящие Условия использования («Условия») регулируют доступ к сайту erythro.ai и связанным материалам. Используя сайт, вы соглашаетесь с Условиями. Если вы не согласны — не используйте сайт. На платные проекты и сопровождение действуют отдельные письменные договоры.',
      he: 'תנאי שימוש אלה (“התנאים”) חלים על הגישה לאתר erythro.ai ולחומרים המקוונים הקשורים אליו. השימוש באתר מהווה הסכמה לתנאים. אם אינכם מסכימים — אין להשתמש באתר. לפרויקטים בתשלום ולריטיינרים יחולו הסכמים בכתב נפרדים.',
    },
    sections: [
      {
        heading: {
          en: '1. Who we are',
          ru: '1. Кто мы',
          he: '1. מי אנחנו',
        },
        paragraphs: {
          en: [
            'The site is operated by Erythro.ai, Eilat, Israel. Contact: erythro.ai@gmail.com, +972 50 530 83 05.',
            LEGAL_OPERATOR_LINE.en,
          ],
          ru: [
            'Сайт управляется Erythro.ai, Эйлат, Израиль. Контакты: erythro.ai@gmail.com, +972 50 530 83 05.',
            LEGAL_OPERATOR_LINE.ru,
          ],
          he: [
            'האתר מופעל על ידי Erythro.ai, אילת, ישראל. יצירת קשר: erythro.ai@gmail.com, +972 50 530 83 05.',
            LEGAL_OPERATOR_LINE.he,
          ],
        },
      },
      {
        heading: {
          en: '2. Informational nature of the site',
          ru: '2. Информационный характер сайта',
          he: '2. אופי האתר',
        },
        paragraphs: {
          en: [
            'Content on the site (including service descriptions, portfolios, prices, and timelines) is for general information and marketing. It is not a binding offer unless expressly confirmed in a signed proposal, order, or contract. We may update or remove content without notice.',
          ],
          ru: [
            'Материалы сайта (описания услуг, портфолио, цены и сроки) носят общий информационный и маркетинговый характер и не являются офертой, пока прямо не подтверждены в подписанном предложении, заказе или договоре. Мы можем обновлять или удалять контент без предварительного уведомления.',
          ],
          he: [
            'התכנים באתר (לרבות תיאורי שירותים, פורטפוליו, מחירים ולוחות זמנים) הם מידע כללי ושיווקי ואינם הצעה מחייבת אלא אם אושרו במפורש בהצעה, הזמנה או הסכם חתומים. אנו רשאים לעדכן או להסיר תכנים ללא הודעה מוקדמת.',
          ],
        },
      },
      {
        heading: {
          en: '3. Acceptable use',
          ru: '3. Допустимое использование',
          he: '3. שימוש מותר',
        },
        paragraphs: {
          en: ['You agree not to:'],
          ru: ['Вы обязуетесь не:'],
          he: ['אתם מתחייבים שלא:'],
        },
        bullets: {
          en: [
            'Use the site in any unlawful way or in violation of Israeli or other applicable law.',
            'Attempt to gain unauthorised access to systems, scrape content aggressively, or disrupt the site.',
            'Upload malware or harmful code, or misuse contact forms for spam.',
            'Misrepresent your identity or affiliation when contacting us.',
          ],
          ru: [
            'Использовать сайт незаконно или в нарушение израильского или иного применимого права.',
            'Пытаться получить несанкционированный доступ, агрессивно парсить контент или нарушать работу сайта.',
            'Загружать вредоносный код или использовать формы связи для спама.',
            'Указывать ложные сведения о себе при обращении к нам.',
          ],
          he: [
            'להשתמש באתר באופן בלתי חוקי או בניגוד לדין הישראלי או דין אחר החל.',
            'לנסות לגשת למערכות ללא הרשאה, לבצע scraping אגרסיבי או לשבש את האתר.',
            'להעלות קוד זדוני או לנצל טפסי יצירת קשר לספאם.',
            'למסור מצג שווא לגבי זהותכם או זיקתכם בעת פנייה אלינו.',
          ],
        },
      },
      {
        heading: {
          en: '4. Intellectual property',
          ru: '4. Интеллектуальная собственность',
          he: '4. קניין רוחני',
        },
        paragraphs: {
          en: [
            'Unless otherwise stated, the site design, text, graphics, logos, videos, and other materials are owned by Erythro.ai or its licensors and are protected by Israeli and international IP laws. You may view and share links for personal, non-commercial use. You may not copy, modify, or commercially exploit site materials without prior written permission. Client project IP is governed by the relevant client agreement.',
          ],
          ru: [
            'Если не указано иное, дизайн, тексты, графика, логотипы, видео и иные материалы сайта принадлежат Erythro.ai или лицензиарам и защищены израильским и международным правом ИС. Допускается просмотр и распространение ссылок для личного некоммерческого использования. Копирование, изменение или коммерческое использование без письменного разрешения запрещены. ИС клиентских проектов регулируется соответствующим договором.',
          ],
          he: [
            'אלא אם צוין אחרת, עיצוב האתר, טקסטים, גרפיקה, לוגו, סרטונים וחומרים אחרים הם בבעלות Erythro.ai או מעניקי רישיון ומוגנים בדיני קניין רוחני ישראליים ובינלאומיים. מותר לצפות ולשתף קישורים לשימוש אישי שאינו מסחרי. אין להעתיק, לשנות או לנצל מסחרית חומרי אתר ללא אישור בכתב מראש. קניין רוחני בפרויקטי לקוחות יוסדר בהסכם הלקוח הרלוונטי.',
          ],
        },
      },
      {
        heading: {
          en: '5. Third-party links and tools',
          ru: '5. Сторонние ссылки и инструменты',
          he: '5. קישורים וכלים של צדדים שלישיים',
        },
        paragraphs: {
          en: [
            'The site may link to third-party websites or embed third-party tools (for example, analytics or messaging). We are not responsible for their content, policies, or availability. Your use of third-party services is at your own risk and subject to their terms.',
          ],
          ru: [
            'Сайт может содержать ссылки на сторонние ресурсы или встраивать сторонние инструменты (аналитика, мессенджеры и т.п.). Мы не отвечаем за их содержание, политики и доступность. Использование сторонних сервисов — на ваш риск и на их условиях.',
          ],
          he: [
            'האתר עשוי לכלול קישורים לאתרים של צדדים שלישיים או להטמיע כלים חיצוניים (למשל אנליטיקה או מסרים). איננו אחראים לתכנים, למדיניות או לזמינות שלהם. השימוש בשירותי צד שלישי הוא באחריותכם ובהתאם לתנאיהם.',
          ],
        },
      },
      {
        heading: {
          en: '6. Disclaimers and limitation of liability',
          ru: '6. Отказ от гарантий и ограничение ответственности',
          he: '6. הצהרת פטור והגבלת אחריות',
        },
        paragraphs: {
          en: [
            'The site is provided “as is” and “as available”. To the fullest extent permitted by Israeli law, we disclaim warranties of merchantability, fitness for a particular purpose, and non-infringement regarding the site. We do not warrant uninterrupted or error-free operation. Our aggregate liability arising from use of the site (excluding liability that cannot be limited by law, such as for willful misconduct or fraud where applicable) is limited to NIS 500. Nothing in these Terms excludes liability that Israeli mandatory law does not allow to be limited.',
          ],
          ru: [
            'Сайт предоставляется «как есть» и «как доступен». В максимальной степени, допускаемой израильским правом, мы отказываемся от гарантий товарной пригодности, соответствия конкретной цели и ненарушения прав в отношении сайта. Мы не гарантируем бесперебойную работу без ошибок. Совокупная ответственность, связанная с использованием сайта (кроме ответственности, которую нельзя ограничить по закону, например за умышленные действия или мошенничество, где применимо), ограничена суммой 500 ₪. Ничто в Условиях не исключает ответственность, которую обязательные нормы израильского права не позволяют ограничивать.',
          ],
          he: [
            'האתר מסופק “כמות שהוא” ו“כפי שהוא זמין”. במידה המרבית המותרת לפי הדין הישראלי, אנו פוטרים עצמנו מאחריות בגין אחריות משתמעת לסחירות, התאמה למטרה מסוימת ואי־הפרה ביחס לאתר. איננו מתחייבים לפעילות רציפה או נטולת שגיאות. אחריותנו המצטברת הנובעת משימוש באתר (למעט אחריות שאין להגבילה על פי דין, כגון בגין זדון או מרמה ככל שחל) מוגבלת לסכום של 500 ₪. אין בתנאים אלה כדי לשלול אחריות שהדין הישראלי הקוגנטי אינו מתיר להגביל.',
          ],
        },
      },
      {
        heading: {
          en: '7. Orders and paid services',
          ru: '7. Заказы и платные услуги',
          he: '7. הזמנות ושירותים בתשלום',
        },
        paragraphs: {
          en: [
            'Requests submitted through the site or contact forms do not create a contract until we confirm scope, price, and terms in writing. Payment, delivery, refunds, and IP ownership for projects are defined in the applicable proposal or agreement. Published package prices may change. Prices are final; no VAT is added.',
            'A paid audit ordered on this site is a digital service for customers aged 18 or older. After the payment provider confirms the charge, we prepare the report and send it to the email address you entered. Delivery is electronic only, usually within a few business days; nothing is shipped. You may cancel before the report is sent by writing to the contact address on this page. After the report has been sent, cancellation and any refund follow the Consumer Protection Law where it applies, and a captured charge is refunded through the payment provider when the law or our written confirmation requires it. Personal data from the order is handled as described in the Privacy Policy on this site. Erythro.ai and its representatives are not liable for direct or indirect damage from use of a report or other product bought on this site, except liability that Israeli law does not allow to be excluded.',
          ],
          ru: [
            'Заявки через сайт или формы не создают договор, пока мы письменно не подтвердим объём, цену и условия. Оплата, сроки, возвраты и ИС по проектам определяются в предложении или договоре. Указанные пакетные цены могут меняться. Цены окончательные, НДС не начисляется.',
            'Платный аудит, заказанный на этом сайте, — цифровая услуга для покупателей от 18 лет. После подтверждения списания платёжным провайдером мы готовим отчёт и отправляем его на указанный email. Доставка только электронная, обычно в течение нескольких рабочих дней; ничего не отправляется по почте. Отменить заказ можно до отправки отчёта, написав на контактный адрес на этой странице. После отправки отчёта отмена и возврат идут по Закону о защите прав потребителей, где он применяется, а уже проведённое списание возвращается через платёжного провайдера, если этого требует закон или наше письменное подтверждение. Персональные данные заказа обрабатываются, как описано в Политике конфиденциальности на этом сайте. Erythro.ai и его представители не отвечают за прямой или косвенный ущерб от использования отчёта или другого продукта, купленного на сайте, кроме ответственности, которую израильское право не позволяет исключить.',
          ],
          he: [
            'פניות דרך האתר או טפסים אינן יוצרות חוזה עד לאישור בכתב של היקף, מחיר ותנאים. תשלום, אספקה, החזרים ובעלות בקניין רוחני בפרויקטים יוסדרו בהצעה או בהסכם. מחירי חבילות עשויים להשתנות. המחירים סופיים ולא מתווסף להם מע״מ.',
            'ביקורת בתשלום שמוזמנת באתר זה היא שירות דיגיטלי ללקוחות בני 18 ומעלה. לאחר שהסולק מאשר את החיוב, אנו מכינים את הדוח ושולחים אותו לכתובת הדוא״ל שהוזנה. האספקה אלקטרונית בלבד, בדרך כלל בתוך כמה ימי עסקים; אין משלוח פיזי. ניתן לבטל לפני שליחת הדוח באמצעות פנייה לכתובת הקשר בעמוד זה. לאחר שליחת הדוח, ביטול והחזר כפופים לחוק הגנת הצרכן ככל שהוא חל, וחיוב שכבר נסלק יוחזר דרך סולק התשלומים כאשר הדין או אישורנו בכתב מחייבים זאת. מידע אישי מההזמנה מטופל כמתואר במדיניות הפרטיות באתר. Erythro.ai ונציגיו אינם אחראים לנזק ישיר או עקיף הנובע משימוש בדוח או במוצר אחר שנרכש באתר, למעט אחריות שהדין הישראלי אינו מתיר לשלול.',
          ],
        },
      },
      {
        heading: {
          en: '8. Governing law and jurisdiction',
          ru: '8. Применимое право и юрисдикция',
          he: '8. דין חל וסמכות שיפוט',
        },
        paragraphs: {
          en: [
            'These Terms are governed by the laws of the State of Israel, without regard to conflict-of-law rules. Exclusive jurisdiction lies with the competent courts in Israel (Eilat / Southern District, as applicable), subject to mandatory consumer protections where they apply.',
          ],
          ru: [
            'Условия регулируются законодательством Государства Израиль без учёта коллизионных норм. Исключительная подсудность — компетентным судам Израиля (Эйлат / Южный округ, по применимости), с учётом императивных норм о защите потребителей, где они применяются.',
          ],
          he: [
            'על תנאים אלה יחולו דיני מדינת ישראל, ללא כללי ברירת הדין. סמכות השיפוט הבלעדית נתונה לבתי המשפט המוסמכים בישראל (אילת / מחוז הדרום, לפי העניין), בכפוף להגנות צרכניות קוגנטיות ככל שחלות.',
          ],
        },
      },
      {
        heading: {
          en: '9. Changes',
          ru: '9. Изменения',
          he: '9. שינויים',
        },
        paragraphs: {
          en: [
            'We may revise these Terms by posting an updated version on this page. The “Last updated” date will reflect the change. Continued use after the update constitutes acceptance where permitted by law.',
          ],
          ru: [
            'Мы можем обновлять Условия, публикуя новую редакцию на этой странице. Дата «Последнее обновление» отразит изменение. Продолжение использования после обновления означает согласие, где это допускается законом.',
          ],
          he: [
            'אנו רשאים לעדכן תנאים אלה על ידי פרסום גרסה מעודכנת בעמוד זה. תאריך “עודכן לאחרונה” ישקף את השינוי. המשך שימוש לאחר העדכון מהווה הסכמה ככל שהדין מאפשר.',
          ],
        },
      },
    ],
    closing: CONTACT_LINE,
  },

  accessibility: {
    id: 'accessibility',
    slug: 'accessibility',
    title: {
      en: 'Accessibility Statement',
      ru: 'Заявление о доступности',
      he: 'הצהרת נגישות',
    },
    metaDescription: {
      en: 'Erythro.ai accessibility statement (Israeli Standard 5568 / WCAG alignment).',
      ru: 'Заявление Erythro.ai о доступности (стандарт Израиля 5568 / соответствие WCAG).',
      he: 'הצהרת הנגישות של Erythro.ai (ת״י 5568 / התאמה ל־WCAG).',
    },
    updatedLabel: {
      en: 'Statement date',
      ru: 'Дата заявления',
      he: 'תאריך ההצהרה',
    },
    updatedAt: '2026-07-29',
    intro: {
      en: 'Erythro.ai is committed to making this website accessible in line with Israeli accessibility requirements and Israeli Standard 5568 (WCAG 2.0 Level AA principles). This statement describes implemented measures, known technical limitations, and how to request assistance or an alternative format.',
      ru: 'Erythro.ai стремится сделать сайт доступным в соответствии с требованиями Израиля по доступности и стандартом Израиля 5568 (принципы WCAG 2.0 уровня AA). В заявлении описаны реализованные меры, известные технические ограничения и способ запросить помощь или альтернативный формат.',
      he: 'Erythro.ai מחויבת להנגשת האתר בהתאם לדרישות הנגישות בישראל ולתקן ישראלי ת״י 5568 (עקרונות WCAG 2.0 ברמת AA). הצהרה זו מתארת אמצעים שיושמו, מגבלות טכניות ידועות, וכיצד ניתן לבקש סיוע או פורמט חלופי.',
    },
    sections: [
      {
        heading: {
          en: '1. Scope',
          ru: '1. Область применения',
          he: '1. היקף',
        },
        paragraphs: {
          en: [
            'This statement applies to the public website at erythro.ai, including the home page, services, portfolio, contact flows, and legal pages. Third-party embeds (for example, analytics or messaging widgets) may have their own accessibility characteristics outside our full control.',
          ],
          ru: [
            'Заявление относится к публичному сайту erythro.ai, включая главную, услуги, портфолио, формы связи и юридические страницы. Сторонние встраивания (аналитика, виджеты сообщений) могут иметь собственные характеристики доступности вне полного нашего контроля.',
          ],
          he: [
            'הצהרה זו חלה על האתר הציבורי בכתובת erythro.ai, לרבות דף הבית, שירותים, פורטפוליו, תהליכי יצירת קשר ועמודי מדיניות. רכיבים של צדדים שלישיים (למשל אנליטיקה או ווידג׳טים) עשויים להיות בעלי מאפייני נגישות שאינם בשליטתנו המלאה.',
          ],
        },
      },
      {
        heading: {
          en: '2. Accessibility measures',
          ru: '2. Меры доступности',
          he: '2. אמצעי נגישות',
        },
        paragraphs: {
          en: ['Among other steps, we aim to provide:'],
          ru: ['Среди прочего мы стремимся обеспечить:'],
          he: ['בין היתר אנו שואפים לספק:'],
        },
        bullets: {
          en: [
            'Document language attributes and right-to-left (RTL) layout for Hebrew.',
            'Skip link to main content and a clear page landmark structure.',
            'Labeled contact form fields with accessible error messages.',
            'Visible keyboard focus indicators on interactive controls.',
            'An on-site accessibility panel (text size, contrast, motion preferences, and related aids).',
            'Descriptive alternative text for key images when provided in the content management system.',
            'This accessibility statement with coordinator contact details.',
          ],
          ru: [
            'Языковые атрибуты документа и раскладка RTL для иврита.',
            'Ссылка «перейти к содержимому» и понятная структура ориентиров страницы.',
            'Подписанные поля форм связи и доступные сообщения об ошибках.',
            'Видимый фокус клавиатуры на интерактивных элементах.',
            'Панель доступности на сайте (размер текста, контраст, анимация и связанные настройки).',
            'Альтернативный текст для ключевых изображений, если он задан в CMS.',
            'Настоящее заявление о доступности с контактами координатора.',
          ],
          he: [
            'מאפייני שפה במסמך ותמיכה ב־RTL לעברית.',
            'קישור «דלג לתוכן» ומבנה ציוני דרך ברור בעמוד.',
            'שדות טופס יצירת קשר עם תוויות והודעות שגיאה נגישות.',
            'סימון מיקוד מקלדת גלוי ברכיבים אינטראקטיביים.',
            'חלונית נגישות באתר (גודל טקסט, ניגודיות, העדפות תנועה ועזרים נוספים).',
            'טקסט חלופי לתמונות מפתח ככל שסופק במערכת התוכן.',
            'הצהרת נגישות זו עם פרטי יצירת קשר לרכז/ת הנגישות.',
          ],
        },
      },
      {
        heading: {
          en: '3. Compatibility',
          ru: '3. Совместимость',
          he: '3. תאימות',
        },
        paragraphs: {
          en: [
            'The site is designed to work with current major browsers (Chrome, Firefox, Safari, Edge) on common desktop and mobile devices. We recommend keeping your browser and assistive technology up to date.',
          ],
          ru: [
            'Сайт рассчитан на актуальные версии основных браузеров (Chrome, Firefox, Safari, Edge) на типичных компьютерах и мобильных устройствах. Рекомендуем обновлять браузер и вспомогательные технологии.',
          ],
          he: [
            'האתר מיועד לעבוד עם דפדפנים עיקריים עדכניים (Chrome, Firefox, Safari, Edge) במחשבים ובמכשירים ניידים נפוצים. מומלץ לעדכן את הדפדפן ואת טכנולוגיות העזר.',
          ],
        },
      },
      {
        heading: {
          en: '4. Known limitations',
          ru: '4. Известные ограничения',
          he: '4. מגבלות ידועות',
        },
        paragraphs: {
          en: [
            'We do not claim full WCAG 2.0 AA conformance for every page and interaction. Some experiences use rich scroll animation (including GSAP-pinned sections), decorative looping background video without captions, and complex overlays (mobile menu / dialogs) that may not yet meet every success criterion for all assistive technologies.',
            'CMS-driven media may occasionally lack complete alternative text until editors update it. The on-site accessibility panel helps many users but does not replace a standards-compliant page by itself.',
            'If you encounter a barrier, contact us. We will try to provide the information in an accessible format (for example by email, phone, or an alternative document) within a reasonable time.',
          ],
          ru: [
            'Мы не заявляем полное соответствие WCAG 2.0 AA для каждой страницы и каждого сценария. На части экранов используются сложная scroll-анимация (в том числе закреплённые GSAP-секции), декоративное зацикленное фоновое видео без субтитров и сложные оверлеи (мобильное меню / диалоги), которые могут пока не полностью удовлетворять всем критериям для всех вспомогательных технологий.',
            'В материалах из CMS иногда может не хватать полного альтернативного текста до обновления редактором. Панель доступности на сайте помогает многим пользователям, но сама по себе не заменяет соответствие стандарту.',
            'Если вы столкнулись с барьером — свяжитесь с нами. Мы постараемся предоставить информацию в доступном формате (например по email, телефону или альтернативным документом) в разумный срок.',
          ],
          he: [
            'איננו טוענים לעמידה מלאה ב־WCAG 2.0 AA בכל עמוד ובכל אינטראקציה. בחלק מהחוויות יש אנימציית גלילה מורכבת (כולל מקטעים נעוצים ב־GSAP), וידאו רקע דקורטיבי בלולאה ללא כתוביות, ושכבות מורכבות (תפריט נייד / דיאלוגים) שעדיין עשויות שלא לעמוד בכל קריטריוני ההצלחה לכל טכנולוגיות העזר.',
            'מדיה ממערכת התוכן עלולה לעיתים לחסור בטקסט חלופי מלא עד לעדכון על ידי העורכים. חלונית הנגישות באתר מסייעת למשתמשים רבים אך אינה מחליפה כשלעצמה עמידה בתקן.',
            'אם נתקלתם במחסום — פנו אלינו. נשתדל לספק את המידע בפורמט נגיש (למשל בדוא״ל, בטלפון או במסמך חלופי) בזמן סביר.',
          ],
        },
      },
      {
        heading: {
          en: '5. Accessibility contact',
          ru: '5. Контакт по вопросам доступности',
          he: '5. רכז/ת נגישות ויצירת קשר',
        },
        paragraphs: {
          en: [
            'For accessibility requests, feedback, or to report a problem on the site, contact our accessibility coordinator:',
            'Email: erythro.ai@gmail.com',
            'Phone: +972 50 530 83 05',
            'Location: Eilat, Israel',
            'We aim to respond within a reasonable time and to offer a practical solution (for example, sending content in another format).',
          ],
          ru: [
            'По вопросам доступности, отзывам или сообщениям о проблемах на сайте обращайтесь к координатору по доступности:',
            'Email: erythro.ai@gmail.com',
            'Телефон: +972 50 530 83 05',
            'Адрес: Эйлат, Израиль',
            'Мы стремимся ответить в разумный срок и предложить практическое решение (например, предоставить материалы в другом формате).',
          ],
          he: [
            'לבקשות נגישות, משוב או דיווח על תקלה באתר, פנו לרכז/ת הנגישות:',
            'דוא״ל: erythro.ai@gmail.com',
            'טלפון: +972 50 530 83 05',
            'מיקום: אילת, ישראל',
            'אנו שואפים להשיב בזמן סביר ולהציע פתרון מעשי (למשל מסירת תוכן בפורמט אחר).',
          ],
        },
      },
      {
        heading: {
          en: '6. Enforcement',
          ru: '6. Надзор',
          he: '6. אכיפה',
        },
        paragraphs: {
          en: [
            'If you believe accessibility obligations were not met, you may contact us first. You may also contact the Commission for Equal Rights of Persons with Disabilities and other Israeli authorities responsible for accessibility enforcement according to applicable regulations.',
          ],
          ru: [
            'Если вы считаете, что обязательства по доступности не выполнены, сначала свяжитесь с нами. Также можно обратиться в Комиссию по равным правам людей с ограниченными возможностями и в другие уполномоченные израильские органы по надзору за доступностью согласно применимым нормам.',
          ],
          he: [
            'אם לדעתכם לא עמדנו בחובות הנגישות, ניתן לפנות אלינו תחילה. ניתן גם לפנות לנציבות שוויון זכויות לאנשים עם מוגבלות ולגורמי אכיפה נוספים בישראל המוסמכים בנושא נגישות בהתאם לתקנות החלות.',
          ],
        },
      },
    ],
    closing: {
      en: 'This statement was prepared for erythro.ai. We will update it when significant accessibility changes are made.',
      ru: 'Заявление подготовлено для erythro.ai. Мы обновим его при существенных изменениях доступности.',
      he: 'הצהרה זו הוכנה עבור erythro.ai. נעדכן אותה בעת שינויי נגישות משמעותיים.',
    },
  },
}

export function getLegalPage(id: LegalPageId): LegalPage {
  return legalPages[id]
}

export function tLegal(field: LocalizedString, locale: string): string {
  const key = (locale === 'ru' || locale === 'he' ? locale : 'en') as LegalLocale
  return field[key] || field.en
}

export function tLegalList(field: LocalizedParagraphs, locale: string): string[] {
  const key = (locale === 'ru' || locale === 'he' ? locale : 'en') as LegalLocale
  return field[key] || field.en
}

/** Swap hardcoded / placeholder legal contact emails for the CMS display address. */
export function withLegalDisplayEmail(text: string, email: string): string {
  const next = email.trim()
  if (!next) return text
  return text.replaceAll('{{email}}', next).replaceAll('erythro.ai@gmail.com', next)
}
