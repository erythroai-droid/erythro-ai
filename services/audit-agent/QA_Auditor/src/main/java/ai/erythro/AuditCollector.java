package ai.erythro;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.annotation.JsonProperty;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.SerializationFeature;
import com.microsoft.playwright.*;
import com.microsoft.playwright.options.LoadState;
import com.microsoft.playwright.options.Margin;
import org.languagetool.JLanguageTool;
import org.languagetool.language.AmericanEnglish;
import org.languagetool.language.Russian;
import org.languagetool.rules.Rule;
import org.languagetool.rules.RuleMatch;
import org.languagetool.rules.spelling.SpellingCheckRule;

import java.io.File;
import java.io.IOException;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.time.Duration;
import java.text.SimpleDateFormat;
import java.util.*;
import java.util.concurrent.CopyOnWriteArrayList;

public class AuditCollector {

    private static final String DEFAULT_TARGET_URL = "https://erythro.ai/";
    private static final List<String> DEFAULT_LOCALES = List.of("en", "ru", "he");
    private static final List<String> IGNORED_WORDS = List.of(
            "Erythro", "AI", "Erythro-auditor", "i18next", "Playwright", "LanguageTool"
    );
    private static final String EXCEPTIONS_FILE = "config/audit_exceptions.json";
    private static final String AXE_CORE_URL = "https://cdnjs.cloudflare.com/ajax/libs/axe-core/4.10.2/axe.min.js";
    private static final String OUTPUT_FILE = "reports/audit_data.json";
    private static final String MD_REPORT_FILE = "reports/audit-report.md";
    private static final String HTML_REPORT_FILE = "reports/audit-report.html";
    private static final String PDF_REPORT_FILE = "reports/audit-report.pdf";
    /** Used when PDF_REPORT_FILE is locked by a viewer; fixed name so it never accumulates. */
    private static final String PDF_REPORT_FALLBACK = "reports/audit-report.locked.pdf";
    private static final int MOBILE_VIEWPORT_WIDTH = 375;
    private static final int MOBILE_VIEWPORT_HEIGHT = 667;
    /** Wix, Tilda and similar builders serve a separate mobile layout by user agent, so a resized
     *  desktop browser would report a phantom horizontal scroll. Emulate a real iPhone instead. */
    private static final String MOBILE_USER_AGENT =
            "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 "
            + "(KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1";
    /** How many pages the agent browses beyond the homepage (homepage always included). */
    private static final int DEFAULT_AGENT_BROWSE_MAX_PAGES = A44Tier.PRO.pageCap;
    private static final String GEMINI_MODEL = "gemini-3.6-flash";

    /** HTTP header -> human readable name, in the order shown in the report. */
    private static final Map<String, String> SECURITY_HEADERS;

    /** Path / label hints that mark commercially important pages for the agent crawl. */
    private static final List<String> AGENT_PAGE_PRIORITY_HINTS = List.of(
            "contact", "contacts", "צור-קשר", "צור_קשר", "контакт", "связ",
            "about", "אודות", "о-нас", "о_нас",
            "service", "services", "שירות", "услуг",
            "price", "pricing", "тариф", "מחיר", "תעריף",
            "menu", "תפריט", "меню",
            "portfolio", "project", "work", "case", "תיק", "портфолио",
            "book", "booking", "order", "заказ", "הזמנ",
            "shop", "store", "product", "חנות"
    );

    static {
        Map<String, String> headers = new LinkedHashMap<>();
        headers.put("strict-transport-security", "HSTS");
        headers.put("content-security-policy", "CSP");
        headers.put("x-frame-options", "X-Frame-Options");
        headers.put("x-content-type-options", "X-Content-Type-Options");
        headers.put("referrer-policy", "Referrer-Policy");
        headers.put("permissions-policy", "Permissions-Policy");
        SECURITY_HEADERS = Collections.unmodifiableMap(headers);
    }

    /**
     * A "check your site" form (one visible URL field + submit) starts the funnel: the contact is
     * asked on the next step (sign-up), so it is neither a lead form nor one without anti-spam (AUD-231).
     * Shared by the locale lead probe, the agent snapshot and the start-form submit.
     */
    private static final String IS_ENTRY_FORM_JS = """
            const isEntryForm = (form) => {
                if (form.querySelector('input[type="password"], input[type="email"], input[type="tel"], textarea, select')) return false;
                const visible = Array.from(form.querySelectorAll(
                    'input:not([type="hidden"]):not([type="submit"]):not([type="button"]):not([type="checkbox"]):not([type="radio"])'))
                    .filter(f => {
                        const r = f.getBoundingClientRect();
                        const st = getComputedStyle(f);
                        return r.width > 0 && r.height > 0 && st.display !== 'none' && st.visibility !== 'hidden';
                    });
                if (visible.length !== 1) return false;
                const bag = [
                    visible[0].getAttribute('name'), visible[0].getAttribute('id'), visible[0].getAttribute('type'),
                    visible[0].getAttribute('placeholder'), visible[0].getAttribute('aria-label'), visible[0].getAttribute('autocomplete')
                ].filter(Boolean).join(' ').toLowerCase();
                if (/mail|phone|почт|телефон|טלפון/.test(bag)) return false;
                return (visible[0].getAttribute('type') || '').toLowerCase() === 'url'
                    || /url|site|domain|сайт|домен|אתר|https?:|www[.]/.test(bag);
            };
        """;

    /**
     * WhatsApp buttons drawn by a widget script. The wa.me link appears only once the widget has
     * loaded (or on click), often after the audit reads the page, so a link scan misses it
     * (GetButton.io on nautilusredsea.club, report 291). Found by the widget's config or markup.
     * Returns up to 3 labels like "WhatsApp (GetButton.io)". Shared by the locale lead probe,
     * the agent snapshot and the technology fingerprint.
     */
    private static final String MESSENGER_WIDGETS_JS = """
            const findMessengerWidgets = () => {
                const inlineJs = Array.from(document.querySelectorAll('script:not([src])'))
                    .map(s => s.textContent || '').join('\\n').toLowerCase();
                const srcJs = Array.from(document.querySelectorAll('script[src]'))
                    .map(s => (s.getAttribute('src') || '').toLowerCase()).join(' ');
                const q = (selector) => {
                    try { return !!document.querySelector(selector); } catch (e) { return false; }
                };
                // Share buttons ("send this page via WhatsApp") are not a contact channel
                const notShare = (selector) => {
                    try {
                        return Array.from(document.querySelectorAll(selector))
                            .some(el => !el.closest('[class*="share" i], [id*="share" i]'));
                    } catch (e) { return false; }
                };
                // GetButton.io / WhatsHelp config: whatsapp: "+972549705545"
                const waConfig = /whatsapp["']?\\s*:\\s*["']\\+?[0-9][0-9\\s()-]{6,}/;
                const rules = [
                    ['GetButton.io', () => q('#getbutton-whatsapp')
                        || ((srcJs + ' ' + inlineJs).includes('getbutton.io') || inlineJs.includes('whatshelp.io'))
                            && waConfig.test(inlineJs)],
                    ['Joinchat', () => q('.joinchat, #joinchat, [class*="joinchat__button"]')],
                    ['Click to Chat', () => q('#ht-ctc-chat, .ht-ctc-chat, .ht_ctc_chat_style')],
                    ['NinjaTeam WhatsApp', () => q('.wa__btn_popup, .wa__widget_container, .nta_wa_button, .nta-wa-gdpr')],
                    ['Chaty', () => q('.chaty-channel-whatsapp, [id^="chaty"] [class*="whatsapp" i], .chaty-widget [class*="whatsapp" i]')],
                    ['Elfsight', () => q('[class*="eapps-whatsapp" i]')],
                ];
                const found = [];
                for (const [name, test] of rules) {
                    try { if (test()) found.push('WhatsApp (' + name + ')'); } catch (e) { /* ignore rule errors */ }
                }
                // Unknown widget: a click handler or a floating button named after WhatsApp
                if (found.length === 0 && (
                    q('[onclick*="wa.me" i], [onclick*="api.whatsapp.com" i], [data-href*="wa.me" i], [data-url*="wa.me" i]')
                    || notShare('[class*="whatsapp-button" i], [id*="whatsapp-button" i], [class*="whatsapp-widget" i], '
                        + '[id*="whatsapp-widget" i], [class*="whatsapp-chat" i], [class*="floating-whatsapp" i], '
                        + '[class*="whatsapp-float" i]'))) {
                    found.push('WhatsApp (widget)');
                }
                return found.slice(0, 3);
            };
        """;

    /**
     * Paid tiers: fills the homepage start form with the audited site's own origin and submits it once,
     * so the agent can look at the contact step behind it. Returns false when there is no start form.
     * Only the URL field is filled: no credentials, no account (the next page is only observed).
     */
    private static final String ENTRY_FORM_SUBMIT_SCRIPT = """
        (origin) => {
            /*IS_ENTRY_FORM*/
            const form = Array.from(document.querySelectorAll('form')).find(isEntryForm);
            if (!form) return false;
            const field = Array.from(form.querySelectorAll(
                'input:not([type="hidden"]):not([type="submit"]):not([type="button"]):not([type="checkbox"]):not([type="radio"])'))
                .find(f => f.getBoundingClientRect().width > 0);
            if (!field) return false;
            // Native setter + input event: React / Vue keep the value in state, not in the DOM attribute
            const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
            setter.call(field, origin);
            field.dispatchEvent(new Event('input', { bubbles: true }));
            field.dispatchEvent(new Event('change', { bubbles: true }));
            const submit = form.querySelector('button[type="submit"], input[type="submit"], button:not([type])');
            if (typeof form.requestSubmit === 'function') form.requestSubmit(submit || undefined);
            else if (submit) submit.click();
            else form.submit();
            return true;
        }
        """.replace("/*IS_ENTRY_FORM*/", IS_ENTRY_FORM_JS);

    /**
     * What opens after the start form: a sign-up / sign-in / contact form (its fields and anti-spam),
     * OAuth buttons (Google / Apple), or the service running without asking for a contact.
     */
    private static final String ENTRY_STEP_SCRIPT = """
        () => {
            const shown = (el) => {
                const r = el.getBoundingClientRect();
                const st = getComputedStyle(el);
                return r.width > 0 && r.height > 0 && st.display !== 'none' && st.visibility !== 'hidden';
            };
            const bagOf = (el) => [
                el.getAttribute('name'), el.getAttribute('id'), el.getAttribute('placeholder'),
                el.getAttribute('aria-label'), el.getAttribute('autocomplete'),
                el.id ? (document.querySelector('label[for="' + CSS.escape(el.id) + '"]') || {}).textContent : ''
            ].filter(Boolean).join(' ').toLowerCase();
            const fields = Array.from(document.querySelectorAll('input, textarea')).filter(f =>
                !['hidden', 'submit', 'button', 'checkbox', 'radio'].includes((f.getAttribute('type') || '').toLowerCase()) && shown(f));
            const typeOf = (f) => (f.getAttribute('type') || '').toLowerCase();
            const email = fields.some(f => typeOf(f) === 'email' || /mail|почт|דוא"ל|מייל/.test(bagOf(f)));
            const phone = fields.some(f => typeOf(f) === 'tel' || /phone|телефон|טלפון/.test(bagOf(f)));
            const password = fields.some(f => typeOf(f) === 'password');
            const name = fields.some(f => typeOf(f) !== 'email' && /(^|[^a-z])(full_?name|first_?name|last_?name|name)([^a-z]|$)|имя|фио|שם/.test(bagOf(f))
                && !/user_?name|domain|site|company/.test(bagOf(f)));
            const markup = (document.documentElement.outerHTML || '').toLowerCase();
            const providers = [];
            if (markup.includes('turnstile') || typeof window.turnstile !== 'undefined') providers.push('Cloudflare Turnstile');
            if (markup.includes('recaptcha') || typeof window.grecaptcha !== 'undefined') providers.push('reCAPTCHA');
            if (markup.includes('hcaptcha') || typeof window.hcaptcha !== 'undefined') providers.push('hCaptcha');
            const trap = Array.from(document.querySelectorAll('form input')).some(f => {
                const n = (f.getAttribute('name') || '').toLowerCase();
                return /honeypot|_gotcha|hp_/.test(n)
                    || (typeOf(f) !== 'hidden' && !shown(f) && /website|url|company|fax/.test(n));
            });
            if (trap) providers.push('honeypot');
            // OAuth: "Continue with Google", "Sign in with Apple", or a link to the provider's auth host
            const oauthRe = /(google|apple|github|microsoft|facebook|linkedin)/i;
            const oauth = new Set();
            Array.from(document.querySelectorAll('a, button, [role="button"]')).filter(shown).forEach(el => {
                const text = [el.innerText, el.getAttribute('aria-label'), el.getAttribute('title')].filter(Boolean).join(' ');
                const href = el.getAttribute('href') || '';
                const m = text.match(oauthRe) || href.match(oauthRe);
                const authish = /continue|sign|log ?in|войти|вход|продолж|регистр|המשך|התחבר|הרשמ/i.test(text)
                    || /oauth|accounts[.]google[.]com|appleid[.]apple[.]com|\\/auth\\/|provider=/i.test(href);
                if (m && authish) oauth.add(m[1].charAt(0).toUpperCase() + m[1].slice(1).toLowerCase());
            });
            const text = (document.body ? document.body.innerText : '') || '';
            const signupText = /sign ?up|create (an )?account|register|регистрац|создать (аккаунт|учётную)|зарегистр|הרשמה|צור חשבון/i.test(text);
            const signinText = /sign ?in|log ?in|войти|вход в|התחבר/i.test(text);
            const startedText = /analy[sz]ing|scanning|in progress|audit(ing)? (is )?running|your (report|results)|анализир|проверяем|идёт проверка|ваш отч[её]т|результат|מנתח|סורק|הדוח שלך/i.test(text);
            let kind = 'unknown';
            if ((email || name || phone) && password) kind = signupText || name ? 'signup' : 'signin';
            else if (email || phone) kind = signupText ? 'signup' : signinText ? 'signin' : 'contact';
            else if (oauth.size > 0) kind = 'oauth';
            else if (startedText) kind = 'started';
            return {
                url: location.href,
                kind: kind,
                hasNameField: name,
                hasEmailField: email,
                hasPhoneField: phone,
                hasPasswordField: password,
                providers: providers,
                oauth: Array.from(oauth),
                isProtected: providers.length > 0 || oauth.size > 0
            };
        }
        """;

    private static final String LEAD_AND_RTL_SCRIPT = """
        () => {
            const markup = (document.documentElement.outerHTML || '').toLowerCase();
            const attrBag = (el) => [
                el.getAttribute('name'), el.getAttribute('id'), el.getAttribute('type'),
                el.getAttribute('placeholder'), el.getAttribute('aria-label'), el.getAttribute('autocomplete')
            ].filter(Boolean).join(' ').toLowerCase();

            const isHoneypotField = (f) => {
                const style = getComputedStyle(f);
                const rect = f.getBoundingClientRect();
                const offScreen = rect.width === 0 || rect.height === 0
                    || rect.left < -500 || rect.top < -500;
                const hidden = style.display === 'none' || style.visibility === 'hidden'
                    || parseFloat(style.opacity || '1') === 0;
                const ariaHidden = f.closest('[aria-hidden="true"]') !== null;
                const name = (f.getAttribute('name') || '').toLowerCase();
                const trapName = /company_website|website|url|honeypot|hp_/;
                return hidden || offScreen || ariaHidden || trapName.test(name);
            };

            // A site search box or a widget field is not a lead form: counting it gave AUD-222 "form OK" and a fake
            // honeypot, AUD-295 a "form without contact fields" that was the online dictionary of an accessibility widget
            const isSearchForm = (form) => {
                const hint = /search|dictionary|lookup|חיפוש|חפש|поиск|найти/i;
                const bag = (el) => [el.getAttribute('id'), el.getAttribute('class'), el.getAttribute('name'),
                    el.getAttribute('placeholder'), el.getAttribute('aria-label'), el.getAttribute('action')]
                    .filter(Boolean).join(' ');
                const inputs = Array.from(form.querySelectorAll(
                    'input:not([type="hidden"]):not([type="submit"]):not([type="button"])'));
                const marked = form.getAttribute('role') === 'search'
                    || form.querySelector('input[type="search"], input[name="s"], input[name="q"], input[name="search"]')
                    || hint.test(bag(form)) || inputs.some(f => hint.test(bag(f)));
                const contact = form.querySelector('input[type="email"], input[type="tel"], textarea');
                const textFields = form.querySelectorAll(
                    'input:not([type="hidden"]):not([type="submit"]):not([type="button"]), textarea').length;
                return !!marked && !contact && textFields <= 2;
            };
            /*IS_ENTRY_FORM*/
            /*MESSENGER_WIDGETS*/
            const allForms = Array.from(document.querySelectorAll('form')).filter(f => !isSearchForm(f));
            const entryFormsCount = allForms.filter(isEntryForm).length;
            const forms = allForms.filter(f => !isEntryForm(f));
            let hasHiddenTrap = false;
            const formDetails = forms.map(form => {
                const fields = Array.from(form.querySelectorAll('input, textarea, select'));
                const bag = fields.map(attrBag).join(' ');
                const types = fields.map(f => (f.getAttribute('type') || '').toLowerCase());
                const trapped = fields.filter(isHoneypotField);
                if (trapped.length > 0) hasHiddenTrap = true;
                return {
                    action: form.getAttribute('action') || null,
                    method: (form.getAttribute('method') || 'get').toLowerCase(),
                    fieldsCount: fields.length,
                    hasEmailField: types.includes('email') || bag.includes('email') || bag.includes('mail') || bag.includes('почт'),
                    hasPhoneField: types.includes('tel') || bag.includes('phone') || bag.includes('телефон') || bag.includes('טלפון'),
                    hasNameField: bag.includes('name') || bag.includes('имя') || bag.includes('שם'),
                    hasSubmitButton: !!form.querySelector('button[type="submit"], input[type="submit"], button:not([type])'),
                    hasHiddenTrap: trapped.length > 0
                };
            });

            const providers = [];
            if (markup.includes('recaptcha') || typeof window.grecaptcha !== 'undefined') providers.push('Google reCAPTCHA');
            if (markup.includes('turnstile') || typeof window.turnstile !== 'undefined') providers.push('Cloudflare Turnstile');
            if (markup.includes('hcaptcha') || typeof window.hcaptcha !== 'undefined') providers.push('hCaptcha');
            if (hasHiddenTrap) providers.push('Honeypot');
            // Built-in image CAPTCHA (OpenCart, Bitrix, Joomla): a "captcha" field inside a form
            if (forms.some(form => form.querySelector('input[name*="captcha" i], img[src*="captcha" i]'))) providers.push('Image CAPTCHA');

            const chatSelectors = [
                'iframe[src*="tawk"]', 'iframe[src*="crisp"]', 'iframe[src*="intercom"]',
                'iframe[src*="zendesk"]', 'iframe[src*="jivosite"]', 'iframe[src*="livechat"]',
                '[class*="chat-widget"]', '[id*="chat-widget"]', '[class*="chatbot"]', '[id*="chatbot"]'
            ];
            const chatGlobals = ['Tawk_API', '$crisp', 'Intercom', 'zE', 'jivo_api', 'LiveChatWidget', 'Chatra'];
            const chatSelectorHit = chatSelectors.find(sel => document.querySelector(sel)) || null;
            const chatGlobalHit = chatGlobals.find(name => typeof window[name] !== 'undefined') || null;
            const hasChatWidget = !!(chatSelectorHit || chatGlobalHit);

            // wa.link/… is a common WhatsApp short link (craft-and-cast.com, report 286); whatsapp:// opens the app
            const messengerMarkers = ['wa.me', 'wa.link/', 'whatsapp.com', 'whatsapp://', 't.me', 'tg://', 'viber:', 'm.me'];
            const allHrefs = Array.from(document.querySelectorAll('a[href]'))
                .map(a => (a.getAttribute('href') || '').trim());
            const messengerLinks = allHrefs
                .filter(href => href && messengerMarkers.some(marker => href.toLowerCase().includes(marker)))
                .slice(0, 5);
            // WhatsApp buttons drawn by a widget script, before its wa.me link exists (report 291)
            const messengerWidgets = findMessengerWidgets();
            // Phone and e-mail links are lead channels too, though not instant messengers
            const hasPhoneLink = allHrefs.some(href => href.toLowerCase().startsWith('tel:'));
            const hasEmailLink = allHrefs.some(href => href.toLowerCase().startsWith('mailto:'));

            const htmlDir = document.documentElement.getAttribute('dir');
            const bodyDir = document.body ? document.body.getAttribute('dir') : null;
            const computedDirection = getComputedStyle(document.documentElement).direction;
            const h1 = document.querySelector('h1');

            const linkHref = (selector) => {
                const el = document.querySelector(selector);
                return el ? el.getAttribute('href') : null;
            };
            const viewportMeta = document.querySelector('meta[name="viewport"]');

            // Languages the site itself serves: html lang + hreflang + language-switcher links on this
            // host (/en/, ?lang=en, en.site, hreflang/lang on <a>, "English"/"EN" text). The requested
            // audit locales are not the site's languages: hreflang matters only for a multilingual site.
            const langCode = (v) => {
                const c = String(v || '').trim().toLowerCase().split(/[-_]/)[0];
                return c === 'iw' ? 'he' : c;
            };
            const knownLangs = ['en', 'ru', 'he', 'ar', 'fr', 'de', 'es', 'it', 'pt', 'uk', 'tr', 'pl', 'nl', 'ro', 'am', 'zh', 'ja'];
            const langNames = {
                'english': 'en', 'русский': 'ru', 'עברית': 'he', 'العربية': 'ar', 'français': 'fr',
                'deutsch': 'de', 'español': 'es', 'українська': 'uk', 'italiano': 'it', 'português': 'pt'
            };
            const bareHost = (h) => String(h || '').replace(/^www[.]/, '');
            const myHost = bareHost(location.hostname);
            const pageLang = langCode(document.documentElement.getAttribute('lang'));
            const siteLangs = new Set(pageLang && knownLangs.includes(pageLang) ? [pageLang] : []);
            Array.from(document.querySelectorAll('link[rel="alternate"][hreflang]')).forEach(l => {
                const c = langCode(l.getAttribute('hreflang'));
                if (knownLangs.includes(c)) siteLangs.add(c);
            });
            const switcherLangs = new Set();
            Array.from(document.querySelectorAll('a[href]')).forEach(a => {
                let u;
                try { u = new URL(a.getAttribute('href'), location.href); } catch (e) { return; }
                const h = bareHost(u.hostname);
                const sub = u.hostname.split('.')[0].toLowerCase();
                const sameSite = h === myHost || h.endsWith('.' + myHost) || myHost.endsWith('.' + h);
                if (!sameSite) return;
                const segs = u.pathname.split('/');
                const seg = (segs[1] || '').toLowerCase();
                // Country + language paths: /il/he/, /us/en/
                const seg2 = seg.length === 2 ? (segs[2] || '').toLowerCase() : '';
                const text = (a.textContent || '').trim().toLowerCase();
                const candidates = [
                    a.getAttribute('hreflang'), a.getAttribute('lang'),
                    seg.length <= 5 ? seg : '',
                    seg2.length <= 5 ? seg2 : '',
                    u.searchParams.get('lang') || u.searchParams.get('locale') || u.searchParams.get('hl'),
                    knownLangs.includes(sub) && h !== myHost ? sub : '',
                    langNames[text] || (text.length === 2 ? text : '')
                ];
                for (const raw of candidates) {
                    const c = langCode(raw);
                    if (c && knownLangs.includes(c)) { switcherLangs.add(c); break; }
                }
            });
            // Button switchers (cookie / JS, no links): two or more controls labelled with a language
            const buttonLangs = new Set();
            Array.from(document.querySelectorAll('button, [role="button"], [role="menuitem"], [role="option"], option, [data-lang], [data-locale]')).forEach(el => {
                const attr = el.getAttribute('data-lang') || el.getAttribute('data-locale') || el.getAttribute('lang') || '';
                const text = (el.textContent || '').trim().toLowerCase();
                const c = langCode(attr) || langCode(langNames[text] || (text.length === 2 ? text : ''));
                if (c && knownLangs.includes(c)) buttonLangs.add(c);
            });
            if (buttonLangs.size > 1) buttonLangs.forEach(c => switcherLangs.add(c));
            // One link to the language the page is already in is not a switcher
            const otherLangs = Array.from(switcherLangs).filter(c => c !== pageLang);
            otherLangs.forEach(c => siteLangs.add(c));

            return {
                lead_capture: {
                    formsCount: forms.length,
                    entryFormsCount: entryFormsCount,
                    forms: formDetails,
                    antiSpam: { isProtected: providers.length > 0, providers: providers },
                    hasChatWidget: hasChatWidget,
                    chatWidgetSignature: chatGlobalHit || chatSelectorHit,
                    messengerLinks: messengerLinks,
                    messengerWidgets: messengerWidgets,
                    hasPhoneLink: hasPhoneLink,
                    hasEmailLink: hasEmailLink,
                    hasInstantContactChannel: hasChatWidget || messengerLinks.length > 0 || messengerWidgets.length > 0
                },
                rtl_audit: {
                    htmlDir: htmlDir,
                    bodyDir: bodyDir,
                    computedDirection: computedDirection,
                    isRtlDeclared: htmlDir === 'rtl' || bodyDir === 'rtl' || computedDirection === 'rtl',
                    h1TextAlign: h1 ? getComputedStyle(h1).textAlign : null
                },
                seo_assets: {
                    favicon: linkHref('link[rel="icon"], link[rel="shortcut icon"]'),
                    appleTouchIcon: linkHref('link[rel="apple-touch-icon"]'),
                    hreflangs: Array.from(document.querySelectorAll('link[rel="alternate"][hreflang]')).map(l => l.getAttribute('hreflang')),
                    siteLanguages: Array.from(siteLangs),
                    languageSwitcher: otherLangs.length > 0,
                    viewportMeta: viewportMeta ? viewportMeta.getAttribute('content') : null
                }
            };
        }
        """.replace("/*IS_ENTRY_FORM*/", IS_ENTRY_FORM_JS).replace("/*MESSENGER_WIDGETS*/", MESSENGER_WIDGETS_JS);

    // Bots that fetch pages for answers and AI search. Blocking them hides the site from ChatGPT
    // and Perplexity answers: that alone is a severe block.
    private static final List<String> AI_ANSWER_BOTS = List.of("ChatGPT-User", "PerplexityBot");

    // Training crawlers. Cloudflare Managed robots.txt blocks them by default; that is the owner's
    // choice about training, not invisibility in answers (report 243, fast-taxi.co.il, PIT-148).
    private static final List<String> AI_TRAINING_BOTS = List.of(
            "GPTBot", "ClaudeBot", "anthropic-ai", "CCBot", "Google-Extended", "Applebot-Extended"
    );

    private static final List<String> AI_CRAWLER_BOTS = java.util.stream.Stream
            .concat(AI_ANSWER_BOTS.stream(), AI_TRAINING_BOTS.stream()).toList();

    /** JSON-LD, llms link, GA4 consent stub — homepage AI visibility signals. */
    private static final String AI_VISIBILITY_SCRIPT = """
        () => {
            const scripts = Array.from(document.querySelectorAll('script[type="application/ld+json"]'));
            let organizationSchema = false;
            let faqSchema = false;
            const orgDetails = { hasName: false, hasUrl: false, hasSameAs: false, hasContactPoint: false };

            const inspectOrgNode = (node) => {
                if (!node || typeof node !== 'object') return;
                const type = node['@type'];
                const types = Array.isArray(type) ? type : (type ? [type] : []);
                if (types.some(t => t === 'Organization' || t === 'LocalBusiness')) {
                    organizationSchema = true;
                    orgDetails.hasName = orgDetails.hasName || !!node.name;
                    orgDetails.hasUrl = orgDetails.hasUrl || !!node.url;
                    orgDetails.hasSameAs = orgDetails.hasSameAs || !!(node.sameAs && (Array.isArray(node.sameAs) ? node.sameAs.length : true));
                    orgDetails.hasContactPoint = orgDetails.hasContactPoint || !!node.contactPoint;
                }
                if (Array.isArray(node['@graph'])) node['@graph'].forEach(inspectOrgNode);
            };

            const inspectFaqNode = (node) => {
                if (!node || typeof node !== 'object') return;
                const type = node['@type'];
                const types = Array.isArray(type) ? type : (type ? [type] : []);
                if (types.includes('FAQPage') && Array.isArray(node.mainEntity) && node.mainEntity.length > 0) {
                    faqSchema = true;
                }
                if (Array.isArray(node['@graph'])) node['@graph'].forEach(inspectFaqNode);
            };

            for (const s of scripts) {
                try {
                    const json = JSON.parse(s.textContent || '{}');
                    inspectOrgNode(json);
                    inspectFaqNode(json);
                } catch (e) { /* skip malformed JSON-LD */ }
            }

            const llmsLink = document.querySelector('link[rel="describedby"]');
            const llmsHref = llmsLink ? (llmsLink.getAttribute('href') || '') : '';
            const llmsDescribedby = llmsHref.endsWith('/llms.txt') || llmsHref.endsWith('llms.txt');

            const inlineScripts = Array.from(document.querySelectorAll('script:not([src])'))
                .map(s => s.textContent || '').join('\\n');
            const externalScripts = Array.from(document.querySelectorAll('script[src]'))
                .map(s => s.getAttribute('src') || '').join(' ');
            const allScriptText = inlineScripts + ' ' + externalScripts;

            const dataLayerPresent = typeof window.dataLayer !== 'undefined' || inlineScripts.includes('dataLayer');
            // A bundled app sets consent from its JS, not an inline script (AUD-231: Vite SPA got
            // "consent stub incomplete"), so the dataLayer entry gtag('consent', 'default', …) counts too
            const consentDefaultQueued = Array.isArray(window.dataLayer) && window.dataLayer.some(e => {
                try { const a = Array.from(e || []); return a[0] === 'consent' && a[1] === 'default'; } catch (_) { return false; }
            });
            const gtagConsentStub = consentDefaultQueued
                || ((inlineScripts.includes('consent') || inlineScripts.includes('Consent'))
                && (inlineScripts.includes('gtag') || inlineScripts.includes('dataLayer')));
            const ga4IdPresent = /G-[A-Z0-9]+/.test(allScriptText)
                || allScriptText.includes('googletagmanager.com/gtag/js');

            const markdownAlternate = !!document.querySelector(
                'link[rel="alternate"][type="text/markdown"], link[rel="alternate"][type="text/x-markdown"]'
            );

            return {
                organization_schema: organizationSchema && orgDetails.hasName && orgDetails.hasUrl,
                organization_details: orgDetails,
                faq_schema: faqSchema,
                llms_describedby: llmsDescribedby,
                data_layer_present: dataLayerPresent,
                gtag_consent_stub: gtagConsentStub,
                ga4_id_present: ga4IdPresent,
                markdown_alternate: markdownAlternate
            };
        }
        """;

    /**
     * Homepage technology fingerprints (DOM / scripts / cookies / meta).
     * Returns { technologies: string[] } — display names in stable priority order.
     * Header-based signals (Cloudflare, Vercel, …) are merged in Java from infrastructure.
     */
    private static final String TECH_FINGERPRINT_SCRIPT = """
        () => {
            const html = document.documentElement ? document.documentElement.outerHTML : '';
            const htmlLow = html.toLowerCase();
            const scripts = Array.from(document.querySelectorAll('script[src]'))
                .map(s => s.getAttribute('src') || '').join(' ');
            const scriptsLow = scripts.toLowerCase();
            const inline = Array.from(document.querySelectorAll('script:not([src])'))
                .map(s => s.textContent || '').join('\\n');
            const inlineLow = inline.toLowerCase();
            const allJs = (scriptsLow + ' ' + inlineLow);
            const cookies = document.cookie || '';
            const generator = (document.querySelector('meta[name="generator"]')?.getAttribute('content') || '').toLowerCase();
            /*MESSENGER_WIDGETS*/
            const links = Array.from(document.querySelectorAll('a[href]'))
                .map(a => a.getAttribute('href') || '').join(' ').toLowerCase();
            const stylesheets = Array.from(document.querySelectorAll('link[rel="stylesheet"]'))
                .map(l => l.getAttribute('href') || '').join(' ').toLowerCase();

            const has = (s) => htmlLow.includes(s) || allJs.includes(s);
            const win = (name) => {
                try { return typeof window[name] !== 'undefined' && window[name] != null; }
                catch (e) { return false; }
            };

            const sel = (q) => {
                try { return !!document.querySelector(q); }
                catch (e) { return false; }
            };
            const gen = (s) => generator.includes(s);
            // Paths served by this site itself (relative or same host): "/wp-content/" in a hotlinked
            // image from another site says nothing about this one
            const host = location.hostname.replace(/^www[.]/, '');
            const ownPaths = Array.from(document.querySelectorAll('script[src], link[href], img[src]'))
                .map(el => {
                    try { return new URL(el.getAttribute('src') || el.getAttribute('href') || '', location.href); }
                    catch (e) { return null; }
                })
                .filter(u => {
                    if (!u) return false;
                    const h = u.hostname.replace(/^www[.]/, '');
                    return h === host || h.endsWith('.' + host);
                })
                .map(u => (u.pathname + u.search).toLowerCase());
            const ownAsset = (s) => ownPaths.some(p => p.includes(s));
            // A platform CDN host in a script, stylesheet or other src/href
            const assetHost = (h) => scriptsLow.includes(h) || stylesheets.includes(h) || htmlLow.includes('//' + h);

            // CMS, site builders and shop engines: a site runs exactly one. Never the bare product name
            // (Font Awesome ships .fa-shopify / .fa-webflow, AUD-226). Score: 4 meta generator,
            // 3 runtime object or platform-only markup, 2 own asset path or platform CDN.
            // Java keeps the single best score and drops them all on a tie.
            const platformRules = [
                ['WordPress', () => gen('wordpress') ? 4 : sel('link[rel="https://api.w.org/"]') ? 3
                    : (ownAsset('/wp-content/') || ownAsset('/wp-includes/')) ? 2 : 0],
                ['Shopify', () => gen('shopify') ? 4
                    : (win('ShopifyAnalytics') || (win('Shopify') && assetHost('cdn.shopify.com'))) ? 3
                    : (assetHost('cdn.shopify.com') || assetHost('.myshopify.com')) ? 2 : 0],
                ['Wix', () => gen('wix') ? 4 : win('wixBiSession') ? 3
                    : (assetHost('static.wixstatic.com') || assetHost('static.parastorage.com')) ? 2 : 0],
                ['Squarespace', () => gen('squarespace') ? 4
                    : (htmlLow.includes('<!-- this is squarespace. -->') || win('Squarespace')) ? 3
                    : (assetHost('static1.squarespace.com') || assetHost('assets.squarespace.com')
                        || assetHost('sqsp.net')) ? 2 : 0],
                ['Webflow', () => gen('webflow') ? 4 : (sel('html[data-wf-site]') || win('Webflow')) ? 3
                    : assetHost('website-files.com') ? 2 : 0],
                ['Tilda', () => gen('tilda') ? 4 : sel('[data-tilda-page-id]') ? 3
                    : assetHost('tildacdn.') ? 2 : 0],
                ['Drupal', () => gen('drupal') ? 4 : (win('Drupal') || win('drupalSettings')) ? 3
                    : (ownAsset('/sites/default/files/') || ownAsset('/core/misc/drupal')) ? 2 : 0],
                ['Joomla', () => gen('joomla') ? 4 : win('Joomla') ? 3
                    : (ownAsset('/media/jui/') || ownAsset('/media/system/js/')) ? 2 : 0],
                ['Ghost', () => gen('ghost') ? 4 : assetHost('.ghost.io') ? 2 : 0],
                ['Bitrix', () => gen('bitrix') ? 4 : (win('BX') && ownAsset('/bitrix/')) ? 3
                    : ownAsset('/bitrix/') ? 2 : 0],
                ['OpenCart', () => gen('opencart') ? 4
                    : (ownAsset('/catalog/view/') && links.includes('route=')) ? 3
                    : (ownAsset('/catalog/view/') || links.includes('index.php?route=')) ? 2 : 0],
                ['Magento', () => gen('magento') ? 4 : sel('script[type="text/x-magento-init"]') ? 3
                    : (ownAsset('/static/frontend/') || ownAsset('/static/version')) ? 2 : 0],
                ['PrestaShop', () => gen('prestashop') ? 4 : win('prestashop') ? 3
                    : ownAsset('/modules/ps_') ? 2 : 0],
                ['Payload CMS', () => (has('@payloadcms') || has('payloadcms')) ? 2 : 0],
            ];
            const platformScores = {};
            for (const [name, score] of platformRules) {
                try {
                    const s = score();
                    if (s > 0) platformScores[name] = s;
                } catch (e) { /* ignore rule errors */ }
            }
            // WordPress plugins: shown only when Java settles on WordPress
            const wpPlugins = [];
            if (ownAsset('/plugins/woocommerce/') || sel('body.woocommerce, body.woocommerce-page')) wpPlugins.push('WooCommerce');
            if (ownAsset('/plugins/elementor/') || sel('body.elementor-default, body.elementor-page')) wpPlugins.push('Elementor');

            // [name, test] — first match wins; order = report display order
            const rules = [
                ['Next.js', () => win('__NEXT_DATA__') || !!document.getElementById('__NEXT_DATA__')
                    || has('/_next/static') || has('__next_f') || !!document.querySelector('[data-next-mark]')],
                ['Nuxt.js', () => win('__NUXT__') || has('__nuxt') || has('/_nuxt/')],
                ['Gatsby', () => win('___gatsby') || has('___gatsby') || !!document.getElementById('___gatsby')],
                ['Astro', () => sel('[data-astro-cid], astro-island') || ownAsset('/_astro/')
                    || generator.includes('astro')],
                ['Remix', () => has('__remixcontext') || has('@remix-run')],
                ['React', () => win('React') || win('ReactDOM') || has('react-dom')
                    || !!document.querySelector('[data-reactroot], [data-reactid]')
                    || !!document.querySelector('#root [data-reactroot]')],
                ['Vue.js', () => win('Vue') || win('__VUE__') || has('vue.runtime') || has('vue.min.js')
                    || !!document.querySelector('[data-v-app], [data-v-]')],
                ['Angular', () => !!document.querySelector('[ng-version]')
                    || has('angular.js') || has('@angular/')],
                ['Svelte', () => sel('[class*="svelte-"]') || ownAsset('/_app/immutable/')],
                ['jQuery', () => win('jQuery') || has('jquery.min') || has('/jquery.') || has('jquery-')],
                ['GSAP', () => win('gsap') || win('GreenSock') || scriptsLow.includes('gsap')
                    || scriptsLow.includes('greensock')],
                ['Tailwind CSS', () => stylesheets.includes('tailwind') || has('tailwindcss')],
                ['Bootstrap', () => win('bootstrap') || stylesheets.includes('bootstrap')
                    || has('bootstrap.min')],
                // gtag.js (GA4 / Google Ads) also creates window.google_tag_manager, keyed by G-/AW- ids,
                // so the object alone is not a GTM container: only a GTM-... key is (MI-004, PIT-204).
                ['Google Tag Manager', () => has('googletagmanager.com/gtm.js') || /GTM-[A-Z0-9]+/.test(html)
                    || Object.keys(window.google_tag_manager || {}).some(k => k.startsWith('GTM-'))],
                ['Google Analytics 4', () => /G-[A-Z0-9]{6,}/.test(html + allJs)
                    || has('googletagmanager.com/gtag/js') || (win('gtag') && has('G-'))],
                ['Meta Pixel', () => has('fbevents.js') || has('connect.facebook.net') || win('fbq')],
                ['Yandex Metrica', () => has('mc.yandex.ru') || has('metrika/tag.js') || win('ym')],
                ['Hotjar', () => has('static.hotjar.com') || win('hjSiteSettings')],
                ['Microsoft Clarity', () => has('clarity.ms') || win('clarity')],
                ['Cloudflare Turnstile', () => has('challenges.cloudflare.com/turnstile')
                    || has('cf-turnstile') || win('turnstile')],
                ['Google reCAPTCHA', () => has('recaptcha') || win('grecaptcha')],
                ['hCaptcha', () => has('hcaptcha') || win('hcaptcha')],
                ['WhatsApp', () => links.includes('wa.me') || links.includes('wa.link/')
                    || links.includes('whatsapp.com') || links.includes('whatsapp://')
                    || findMessengerWidgets().length > 0],
                ['Telegram', () => links.includes('t.me/') || links.includes('tg://')
                    || links.includes('telegram.me')],
                ['Viber', () => links.includes('viber:') || links.includes('viber.com')],
                ['Facebook Messenger', () => links.includes('m.me/') || links.includes('messenger.com')],
                ['JSON-LD', () => document.querySelectorAll('script[type="application/ld+json"]').length > 0],
                ['Open Graph', () => !!document.querySelector('meta[property^="og:"]')],
            ];

            // Prefer framework over bare React when both match
            const suppress = new Set();
            const found = [];
            for (const [name, test] of rules) {
                try {
                    if (test()) found.push(name);
                } catch (e) { /* ignore rule errors */ }
            }
            if (found.includes('Next.js') || found.includes('Gatsby') || found.includes('Remix')) {
                suppress.add('React');
            }
            if (found.includes('Nuxt.js')) suppress.add('Vue.js');
            if (found.includes('Google Tag Manager') && found.includes('Google Analytics 4')) {
                // keep both — GTM often loads GA4
            }

            return {
                technologies: found.filter(n => !suppress.has(n)),
                platformScores,
                wpPlugins,
                generator: generator || null,
                cookieHints: [
                    cookies.includes('__cf') || cookies.includes('cf_') ? 'cloudflare-cookie' : null,
                    cookies.includes('vercel') ? 'vercel-cookie' : null,
                ].filter(Boolean)
            };
        }
        """.replace("/*MESSENGER_WIDGETS*/", MESSENGER_WIDGETS_JS);

    /** Marks a button that most likely opens a modal contact form and returns its label. */
    private static final String CONTACT_TRIGGER_SCRIPT = """
        () => {
            const keywords = [
                'contact', 'get in touch', 'let us talk', 'lets talk', "let's talk",
                'request a quote', 'send request', 'get started', 'start now', 'discuss',
                'связаться', 'свяжитесь', 'контакт', 'заявк', 'обсудить', 'написать', 'начать',
                'צור קשר', 'צרו קשר', 'יצירת קשר', 'טופס', 'נדבר', 'להתחיל'
            ];
            const skip = (el) => {
                if (!el || el.getAttribute('aria-haspopup') === 'menu') return true;
                const host = el.closest('[id*="cookie" i], [class*="cookie" i], [class*="consent" i], [id*="consent" i]');
                return !!host;
            };
            // Buttons only: following a link would navigate away from the audited page
            for (const el of document.querySelectorAll('button, [role="button"]')) {
                if (skip(el)) continue;
                const label = [el.innerText, el.getAttribute('aria-label'), el.getAttribute('title')]
                    .filter(Boolean).join(' ').toLowerCase();
                if (!label.trim()) continue;
                if (keywords.some(keyword => label.includes(keyword))) {
                    el.setAttribute('data-erythro-audit-trigger', '1');
                    return label.trim().slice(0, 60);
                }
            }
            return null;
        }
        """;

    private static final String MOBILE_OVERFLOW_SCRIPT = """
        () => {
            const root = document.scrollingElement || document.documentElement;
            const viewportWidth = root.clientWidth || window.innerWidth;
            const isRtl = getComputedStyle(document.documentElement).direction === 'rtl';

            // scrollWidth alone lies: off-canvas panels inflate it even when clipped by overflow-x hidden,
            // and in RTL the overflow grows to the left. Probing the real scroll range is direction-safe.
            const initialScroll = root.scrollLeft;
            root.scrollLeft = isRtl ? -100000 : 100000;
            const reachablePx = Math.round(Math.abs(root.scrollLeft - initialScroll));
            root.scrollLeft = initialScroll;
            const hasHorizontalOverflow = reachablePx > 1;

            const offenders = [];
            let clippedOffscreen = 0;
            const seen = new Set();
            for (const el of document.querySelectorAll('body *')) {
                const box = el.getBoundingClientRect();
                if (box.width === 0 || box.height === 0) continue;
                const over = Math.round(isRtl ? -box.left : box.right - viewportWidth);
                if (over <= 2) continue;
                if (!hasHorizontalOverflow) {
                    clippedOffscreen++;
                    continue;
                }
                const classes = typeof el.className === 'string' ? el.className.trim() : '';
                const shortClass = classes ? '.' + classes.split(' ').filter(Boolean).slice(0, 2).join('.') : '';
                const selector = el.tagName.toLowerCase() + shortClass;
                if (seen.has(selector)) continue;
                seen.add(selector);
                offenders.push({ selector: selector, overflowPx: over, widthPx: Math.round(box.width) });
                if (offenders.length >= 8) break;
            }

            return {
                viewport: viewportWidth + 'x' + window.innerHeight,
                direction: isRtl ? 'rtl' : 'ltr',
                documentScrollWidth: Math.round(Math.max(root.scrollWidth, document.body ? document.body.scrollWidth : 0)),
                overflowPx: reachablePx,
                hasHorizontalOverflow: hasHorizontalOverflow,
                clippedOffscreenElements: clippedOffscreen,
                offenders: offenders
            };
        }
        """;

    /** Lightweight commercial signals collected on every page the agent opens. */
    private static final String AGENT_PAGE_SNAPSHOT_SCRIPT = """
        () => {
            const title = (document.title || '').trim();
            const h1 = Array.from(document.querySelectorAll('h1'))
                .map(h => h.innerText.trim()).filter(Boolean);
            // Same rule as the homepage probe: search boxes and widget fields (dictionary, lookup) are not forms
            const formList = Array.from(document.querySelectorAll('form')).filter(form => {
                const hint = /search|dictionary|lookup|חיפוש|חפש|поиск|найти/i;
                const bag = (el) => [el.getAttribute('id'), el.getAttribute('class'), el.getAttribute('name'),
                    el.getAttribute('placeholder'), el.getAttribute('aria-label'), el.getAttribute('action')]
                    .filter(Boolean).join(' ');
                const inputs = Array.from(form.querySelectorAll(
                    'input:not([type="hidden"]):not([type="submit"]):not([type="button"])'));
                const marked = form.getAttribute('role') === 'search'
                    || form.querySelector('input[type="search"], input[name="s"], input[name="q"], input[name="search"]')
                    || hint.test(bag(form)) || inputs.some(f => hint.test(bag(f)));
                const contact = form.querySelector('input[type="email"], input[type="tel"], textarea');
                const textFields = form.querySelectorAll(
                    'input:not([type="hidden"]):not([type="submit"]):not([type="button"]), textarea').length;
                return !(marked && !contact && textFields <= 2);
            });
            const forms = formList.length;
            /*IS_ENTRY_FORM*/
            /*MESSENGER_WIDGETS*/
            const entryFormsCount = formList.filter(isEntryForm).length;
            // A lead form takes a contact (email / phone / name / message) and is not a login form
            const leadForms = formList.filter(form => !isEntryForm(form) && !form.querySelector('input[type="password"]')
                && form.querySelector('input[type="email"], input[type="tel"], textarea, '
                    + 'input[name*="mail" i], input[name*="phone" i], input[name*="tel" i], input[name*="name" i]'));
            const pageMarkup = (document.documentElement.outerHTML || '').toLowerCase();
            const leadFormsProtected = leadForms.length > 0 && (pageMarkup.includes('recaptcha')
                || pageMarkup.includes('turnstile') || pageMarkup.includes('hcaptcha')
                || typeof window.grecaptcha !== 'undefined' || typeof window.turnstile !== 'undefined'
                || leadForms.some(form => form.querySelector('input[name*="honeypot" i], input[name="_gotcha"]'))
                // Built-in image CAPTCHA (OpenCart, Bitrix, Joomla): a "captcha" field in the form
                || leadForms.some(form => form.querySelector('input[name*="captcha" i], img[src*="captcha" i]')));
            const text = (document.body ? document.body.innerText : '') || '';
            const words = text.split(/\\s+/).filter(Boolean).length;
            const ctaRe = /(contact|связ|контакт|обсуд|начать|צור|קשר|whatsapp|wa\\.me|wa\\.link|וואטסאפ|ווטסאפ|telegram|заявк|order|book|הזמנ|оставьте|let'?s talk|get started|start now|discuss)/i;
            const hasCta = Array.from(document.querySelectorAll('a, button')).some(el => ctaRe.test(
                [el.innerText, el.getAttribute('aria-label'), el.getAttribute('href')].filter(Boolean).join(' ')
            ));
            const chatSelectors = [
                'iframe[src*="tawk"]', 'iframe[src*="crisp"]', 'iframe[src*="intercom"]',
                'iframe[src*="zendesk"]', 'iframe[src*="jivosite"]', 'iframe[src*="livechat"]',
                '[class*="chat-widget"]', '[id*="chat-widget"]', '[class*="chatbot"]', '[id*="chatbot"]'
            ];
            const chatGlobals = ['Tawk_API', '$crisp', 'Intercom', 'zE', 'jivo_api', 'LiveChatWidget', 'Chatra'];
            const hasChatWidget = !!(chatSelectors.find(sel => document.querySelector(sel))
                || chatGlobals.find(name => typeof window[name] !== 'undefined'));
            // Same markers as the homepage lead_capture: wa.link/… short links included (report 286)
            const messengerMarkers = ['wa.me', 'wa.link/', 'whatsapp.com', 'whatsapp://', 't.me', 'tg://', 'viber:', 'm.me'];
            const allHrefs = Array.from(document.querySelectorAll('a[href]'))
                .map(a => (a.getAttribute('href') || '').trim());
            const messengerLinks = allHrefs
                .filter(href => href && messengerMarkers.some(marker => href.toLowerCase().includes(marker)))
                .slice(0, 5);
            // WhatsApp buttons drawn by a widget script, before its wa.me link exists (report 291)
            const messengerWidgets = findMessengerWidgets();
            const hasPhoneLink = allHrefs.some(href => href.toLowerCase().startsWith('tel:'));
            const hasEmailLink = allHrefs.some(href => href.toLowerCase().startsWith('mailto:'));
            const soft404 = /404|not found|page not found|הדף לא נמצא|страница не найдена/i.test(title + ' ' + text.slice(0, 800));
            return {
                title: title.slice(0, 160),
                h1: h1.slice(0, 3),
                formsCount: forms,
                leadFormsCount: leadForms.length,
                leadFormsProtected: leadFormsProtected,
                entryFormsCount: entryFormsCount,
                formViaCta: false,
                wordCount: words,
                hasCta: hasCta,
                hasChatWidget: hasChatWidget,
                messengerLinks: messengerLinks,
                messengerWidgets: messengerWidgets,
                hasPhoneLink: hasPhoneLink,
                hasEmailLink: hasEmailLink,
                hasInstantContactChannel: hasChatWidget || messengerLinks.length > 0 || messengerWidgets.length > 0,
                soft404: soft404,
                htmlLang: document.documentElement.getAttribute('lang'),
                dir: document.documentElement.getAttribute('dir')
                    || getComputedStyle(document.documentElement).direction
            };
        }
        """.replace("/*IS_ENTRY_FORM*/", IS_ENTRY_FORM_JS).replace("/*MESSENGER_WIDGETS*/", MESSENGER_WIDGETS_JS);

    private static final String HOMEPAGE_LINK_DISCOVERY_SCRIPT = """
        () => {
            const origin = location.origin;
            const out = [];
            const seen = new Set();
            for (const a of document.querySelectorAll('a[href]')) {
                try {
                    const url = new URL(a.href, location.href);
                    if (url.origin !== origin) continue;
                    if (url.protocol !== 'http:' && url.protocol !== 'https:') continue;
                    url.hash = '';
                    // Drop asset / admin noise early
                    if (/\\.(pdf|jpg|jpeg|png|gif|svg|webp|zip|mp4|css|js|xml)$/i.test(url.pathname)) continue;
                    if (/sitemap/i.test(url.pathname)) continue;
                    if (/\\/(wp-admin|cdn-cgi|cart|checkout)\\/?/i.test(url.pathname)) continue;
                    const key = url.origin + url.pathname.replace(/\\/$/, '') + (url.search || '');
                    if (seen.has(key)) continue;
                    seen.add(key);
                    out.push({
                        url: url.toString(),
                        path: url.pathname,
                        text: (a.innerText || a.getAttribute('aria-label') || '').trim().slice(0, 80)
                    });
                    if (out.length >= 80) break;
                } catch (e) {}
            }
            return out;
        }
        """;

    static Page.PdfOptions pdfOptions(Path target) {
        return new Page.PdfOptions()
                .setPath(target)
                .setFormat("A4")
                .setPrintBackground(true)
                .setPreferCSSPageSize(true)
                .setMargin(new Margin().setTop("0mm").setBottom("0mm").setLeft("0mm").setRight("0mm"));
    }

    private static String getTargetUrl() {
        String url = System.getenv("TARGET_URL");
        if (url != null && !url.isBlank()) {
            return url.trim();
        }
        url = System.getProperty("TARGET_URL");
        if (url != null && !url.isBlank()) {
            return url.trim();
        }
        for (File envFile : List.of(new File(".env"), new File("../.env"))) {
            if (envFile.exists()) {
                try {
                    List<String> lines = Files.readAllLines(envFile.toPath());
                    for (String line : lines) {
                        if (line.startsWith("TARGET_URL=")) {
                            String val = line.substring("TARGET_URL=".length()).trim();
                            if (!val.isBlank()) return val;
                        }
                    }
                } catch (Exception ignored) {}
            }
        }
        return DEFAULT_TARGET_URL;
    }

    private static List<String> getLocales() {
        String locs = System.getenv("LOCALES");
        if (locs == null || locs.isBlank()) {
            locs = System.getProperty("LOCALES");
        }
        if (locs == null || locs.isBlank()) {
            for (File envFile : List.of(new File(".env"), new File("../.env"))) {
                if (envFile.exists()) {
                    try {
                        List<String> lines = Files.readAllLines(envFile.toPath());
                        for (String line : lines) {
                            if (line.startsWith("LOCALES=")) {
                                locs = line.substring("LOCALES=".length()).trim();
                                break;
                            }
                        }
                    } catch (Exception ignored) {}
                }
            }
        }
        if (locs != null && !locs.isBlank()) {
            String[] parts = locs.split(",");
            List<String> result = new ArrayList<>();
            for (String p : parts) {
                if (!p.trim().isEmpty()) {
                    result.add(p.trim().toLowerCase());
                }
            }
            if (!result.isEmpty()) {
                return result;
            }
        }
        return DEFAULT_LOCALES;
    }

    /** Язык PDF/HTML-отчёта: ru (по умолчанию), en, he. Не путать с LOCALES аудита сайта. */
    private static String getReportLanguage() {
        String lang = System.getenv("REPORT_LANG");
        if (lang != null && !lang.isBlank()) {
            return AuditReportI18n.normalizeLang(lang);
        }
        lang = System.getProperty("REPORT_LANG");
        if (lang != null && !lang.isBlank()) {
            return AuditReportI18n.normalizeLang(lang);
        }
        for (File envFile : List.of(new File(".env"), new File("../.env"))) {
            if (envFile.exists()) {
                try {
                    for (String line : Files.readAllLines(envFile.toPath())) {
                        if (line.startsWith("REPORT_LANG=")) {
                            String val = line.substring("REPORT_LANG=".length()).trim();
                            if (!val.isBlank()) return AuditReportI18n.normalizeLang(val);
                        }
                    }
                } catch (Exception ignored) {}
            }
        }
        return "ru";
    }

    /** Env REPORT_LANG wins over stored report_lang in JSON (for multi-language PDF export). */
    private static String resolveReportLang(Map<String, Object> finalReport) {
        String fromEnv = System.getenv("REPORT_LANG");
        if (fromEnv != null && !fromEnv.isBlank()) {
            return AuditReportI18n.normalizeLang(fromEnv);
        }
        fromEnv = System.getProperty("REPORT_LANG");
        if (fromEnv != null && !fromEnv.isBlank()) {
            return AuditReportI18n.normalizeLang(fromEnv);
        }
        Object stored = finalReport.get("report_lang");
        if (stored != null && !String.valueOf(stored).isBlank()) {
            return AuditReportI18n.normalizeLang(String.valueOf(stored));
        }
        return getReportLanguage();
    }

    private static String getGeminiApiKey() {
        String key = System.getenv("GEMINI_API_KEY");
        if (key != null && !key.isBlank()) {
            return key;
        }
        key = System.getProperty("GEMINI_API_KEY");
        if (key != null && !key.isBlank()) {
            return key;
        }
        for (File envFile : List.of(new File(".env"), new File("../.env"))) {
            if (envFile.exists()) {
                try {
                    List<String> lines = Files.readAllLines(envFile.toPath());
                    for (String line : lines) {
                        if (line.startsWith("GEMINI_API_KEY=")) {
                            return line.substring("GEMINI_API_KEY=".length()).trim();
                        }
                    }
                } catch (Exception ignored) {}
            }
        }
        return null;
    }

    private static String getPageSpeedApiKey() {
        String key = System.getenv("PAGESPEED_API_KEY");
        if (key != null && !key.isBlank()) {
            return key;
        }
        key = System.getProperty("PAGESPEED_API_KEY");
        if (key != null && !key.isBlank()) {
            return key;
        }
        for (File envFile : List.of(new File(".env"), new File("../.env"))) {
            if (envFile.exists()) {
                try {
                    List<String> lines = Files.readAllLines(envFile.toPath());
                    for (String line : lines) {
                        if (line.startsWith("PAGESPEED_API_KEY=")) {
                            return line.substring("PAGESPEED_API_KEY=".length()).trim();
                        }
                    }
                } catch (Exception ignored) {}
            }
        }
        String geminiKey = getGeminiApiKey();
        if (geminiKey != null && !geminiKey.isBlank()) {
            return geminiKey;
        }
        return null;
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    public static class AuditExceptions {
        public String description;
        @JsonProperty("ignored_spelling_terms")
        public List<String> ignoredSpellingTerms = new ArrayList<>();
        @JsonProperty("allowed_text_exceptions")
        public List<AllowedTextException> allowedTextExceptions = new ArrayList<>();

        @JsonIgnoreProperties(ignoreUnknown = true)
        public static class AllowedTextException {
            public String id;
            public String locale;
            public String context;
            public String snippet;
            public String reason;
        }
    }

    /**
     * The target page as the server sends it, with no language choice: no locale cookies, neutral
     * Accept-Language, scripts off — a script may switch the language to the visitor's (erythro.ai does).
     * The locale probes force the report language, so they cannot tell the site's own one. A page that is
     * empty without scripts is read again with them. null = the page did not open.
     */
    private static Map<String, Object> readSitePage(Browser browser, String targetUrl) {
        Map<String, Object> served = readSitePage(browser, targetUrl, false);
        return SearchVisibility.hasPageText(served) ? served : readSitePage(browser, targetUrl, true);
    }

    @SuppressWarnings("unchecked")
    private static Map<String, Object> readSitePage(Browser browser, String targetUrl, boolean scripts) {
        try (BrowserContext ctx = browser.newContext(new Browser.NewContextOptions()
                .setJavaScriptEnabled(scripts)
                .setExtraHTTPHeaders(Map.of("Accept-Language", "*")))) {
            Page p = ctx.newPage();
            Response res = p.navigate(targetUrl, new Page.NavigateOptions()
                    .setWaitUntil(com.microsoft.playwright.options.WaitUntilState.DOMCONTENTLOADED).setTimeout(45000));
            if (res != null && res.status() >= 400) {
                System.out.println("  [!] Язык сайта: страница ответила " + res.status());
                return null;
            }
            if (scripts) p.waitForTimeout(2500);
            return (Map<String, Object>) p.evaluate("""
                () => {
                    const meta = (n) => document.querySelector(`meta[name="${n}"], meta[property="${n}"]`)?.getAttribute('content') || '';
                    return {
                        seo: {
                            title: document.title || '',
                            description: meta('description'),
                            ogTitle: meta('og:title'),
                            ogDescription: meta('og:description'),
                            h1_list: Array.from(document.querySelectorAll('h1')).map(h => h.innerText.trim()).filter(Boolean),
                            htmlLang: document.documentElement.getAttribute('lang') || ''
                        },
                        extracted_texts: (document.body ? document.body.innerText : '').split('\\n')
                            .map(t => t.trim()).filter(t => t.length > 2).slice(0, 80)
                    };
                }
            """);
        } catch (Exception e) {
            System.out.println("  [!] Язык сайта не определён: " + e.getMessage());
            return null;
        }
    }

    public static void main(String[] args) throws IOException {
        String targetUrl = getTargetUrl();
        List<String> locales = getLocales();
        String reportLang = getReportLanguage();

        System.out.println("[+] Запуск глубокого аудита сайта на Java...");
        System.out.println("[+] Целевой URL: " + targetUrl);
        System.out.println("[+] Список локалей: " + String.join(", ", locales));
        System.out.println("[+] Язык отчёта (PDF): " + reportLang);
        
        String apiKey = getGeminiApiKey();
        if (apiKey != null && !apiKey.isBlank()) {
            System.out.println("[+] GEMINI_API_KEY успешно загружен в агента.");
        } else {
            System.out.println("[!] GEMINI_API_KEY не обнаружен. Запуск в автобазовом режиме.");
        }
        
        String psApiKey = getPageSpeedApiKey();
        if (psApiKey != null && !psApiKey.isBlank()) {
            System.out.println("[+] PAGESPEED_API_KEY успешно загружен в агента.");
        } else {
            System.out.println("[!] PAGESPEED_API_KEY не обнаружен. Используется анонимный режим.");
        }
        
        Map<String, Object> finalReport = new HashMap<>();
        List<Map<String, Object>> failedRequests = new CopyOnWriteArrayList<>();
        List<Map<String, Object>> consoleLogs = new CopyOnWriteArrayList<>();
        List<Map<String, Object>> uncaughtPageErrors = new CopyOnWriteArrayList<>();
        Map<String, Object> localeAudits = new LinkedHashMap<>();

        // 1. Инициализация LanguageTool + Загрузка исключений
        JLanguageTool toolEn = new JLanguageTool(new AmericanEnglish());
        JLanguageTool toolRu = new JLanguageTool(new Russian());

        // Считываем внешние исключения из json
        ObjectMapper objectMapper = new ObjectMapper();
        objectMapper.enable(SerializationFeature.INDENT_OUTPUT);

        AuditExceptions exceptionsConfig = null;
        File exceptionsFile = new File(EXCEPTIONS_FILE);
        if (exceptionsFile.exists()) {
            try {
                exceptionsConfig = objectMapper.readValue(exceptionsFile, AuditExceptions.class);
                System.out.println("[+] Конфигурация исключений загружена успешно.");
            } catch (IOException e) {
                System.err.println("[-] Ошибка при чтении файла исключений: " + e.getMessage());
            }
        }

        if (exceptionsConfig == null) {
            exceptionsConfig = new AuditExceptions();
        }

        // Объединяем встроенные игнорируемые слова и внешние
        Set<String> allIgnoredWords = new HashSet<>(IGNORED_WORDS);
        if (exceptionsConfig.ignoredSpellingTerms != null) {
            allIgnoredWords.addAll(exceptionsConfig.ignoredSpellingTerms);
        }

        List<String> ignoredList = new ArrayList<>(allIgnoredWords);
        for (JLanguageTool tool : List.of(toolEn, toolRu)) {
            for (Rule rule : tool.getAllActiveRules()) {
                if (rule instanceof SpellingCheckRule) {
                    ((SpellingCheckRule) rule).addIgnoreTokens(ignoredList);
                }
            }
        }

        // 2. Старт Playwright
        try (Playwright playwright = Playwright.create()) {
            Browser browser = playwright.chromium().launch(
                    new BrowserType.LaunchOptions().setHeadless(true)
            );
            BrowserContext context = browser.newContext();
            Page page = context.newPage();

            // Separate phone context: builders like Wix pick the mobile layout by user agent
            BrowserContext mobileContext = browser.newContext(new Browser.NewContextOptions()
                    .setViewportSize(MOBILE_VIEWPORT_WIDTH, MOBILE_VIEWPORT_HEIGHT)
                    .setDeviceScaleFactor(2)
                    .setIsMobile(true)
                    .setHasTouch(true)
                    .setUserAgent(MOBILE_USER_AGENT));
            Page mobilePage = mobileContext.newPage();

            Map<String, Object> aiVisibilityDom = null;
            Map<String, Object> techFingerprintDom = null;

            final String[] currentLocaleRef = new String[]{"unknown"};

            // 4xx/5xx: unique URL+status (Chromium re-requests /favicon.ico on every navigate)
            page.onResponse(response -> recordFailedNetwork(failedRequests, response, currentLocaleRef[0]));

            // 1. Перехват Dev Console (console.error и console.warn)
            page.onConsoleMessage(msg -> {
                String type = msg.type();
                if ("error".equalsIgnoreCase(type) || "warning".equalsIgnoreCase(type) || "warn".equalsIgnoreCase(type)) {
                    Map<String, Object> log = new LinkedHashMap<>();
                    log.put("type", type.toLowerCase());
                    log.put("text", msg.text());
                    log.put("location", msg.location());
                    log.put("locale", currentLocaleRef[0]);
                    consoleLogs.add(log);
                }
            });

            // 2. Перехват PageError (Uncaught Exceptions)
            page.onPageError(error -> {
                Map<String, Object> err = new LinkedHashMap<>();
                err.put("error", error);
                err.put("locale", currentLocaleRef[0]);
                uncaughtPageErrors.add(err);
            });

            for (String loc : locales) {
                currentLocaleRef[0] = loc;
                System.out.println("\n[+] Запуск глубокого аудита локали: " + loc);
                Map<String, Object> localeResult = new LinkedHashMap<>();

                // Each locale probe is a fresh visitor: the previous probe's site cookies / storage
                // (erythro.ai keeps "erythro-locale" in localStorage) otherwise pin every later probe
                // to the first language (2026-10-27: en/ru/he probes all got the English page)
                context.clearCookies();
                // Переход и настройка локали через localStorage и Cookie (для Next.js SSR метатегов)
                context.addCookies(List.of(
                        new com.microsoft.playwright.options.Cookie("NEXT_LOCALE", loc).setUrl(targetUrl),
                        new com.microsoft.playwright.options.Cookie("i18nextLng", loc).setUrl(targetUrl),
                        new com.microsoft.playwright.options.Cookie("locale", loc).setUrl(targetUrl)
                ));
                try {
                    page.navigate(targetUrl, new Page.NavigateOptions().setWaitUntil(com.microsoft.playwright.options.WaitUntilState.DOMCONTENTLOADED).setTimeout(60000));
                } catch (Exception e) {
                    System.out.println("  [!] Предупреждение при переходе на " + targetUrl + ": " + e.getMessage());
                }
                try {
                    page.evaluate(String.format("""
                        () => {
                            try { localStorage.clear(); sessionStorage.clear(); } catch (e) {}
                            localStorage.setItem('i18nextLng', '%s');
                            localStorage.setItem('locale', '%s');
                            localStorage.setItem('lang', '%s');
                            document.cookie = 'NEXT_LOCALE=%s; path=/; max-age=31536000';
                            document.cookie = 'i18nextLng=%s; path=/; max-age=31536000';
                        }
                    """, loc, loc, loc, loc, loc));
                } catch (Exception ignored) {}
                try {
                    page.reload(new Page.ReloadOptions().setWaitUntil(com.microsoft.playwright.options.WaitUntilState.DOMCONTENTLOADED).setTimeout(60000));
                } catch (Exception e) {
                    System.out.println("  [!] Предупреждение при перезагрузке: " + e.getMessage());
                }
                try {
                    page.waitForLoadState(LoadState.DOMCONTENTLOADED);
                } catch (Exception ignored) {}

                // Резервный UI-переключатель, если localStorage не обновил локаль (например, при первом запуске)
                String htmlLang = (String) page.evaluate("document.documentElement.getAttribute('lang')");
                if (htmlLang == null || (!htmlLang.startsWith(loc) && !htmlLang.equals(loc))) {
                    System.out.println("  [!] Переключение через LocalStorage не обновило html lang (" + htmlLang + "). Запуск резервного кликера...");
                    try {
                        Locator menuBtn = page.locator("button:text-is('MENU'), button:text-is('МЕНЮ'), button:text-is('תפריט')").first();
                        if (menuBtn.count() > 0 && menuBtn.isVisible()) {
                            menuBtn.click(new Locator.ClickOptions().setTimeout(4000).setForce(true));
                            page.waitForTimeout(500);
                        }
                        Locator btn = page.locator(String.format("button:text-is('%s'), a:text-is('%s')", loc.toUpperCase(), loc.toUpperCase())).first();
                        if (btn.count() > 0 && btn.isVisible()) {
                            btn.click(new Locator.ClickOptions().setTimeout(4000).setForce(true));
                            page.waitForTimeout(2000);
                        }
                    } catch (Exception e) {
                        System.out.println("  [!] UI-переключатель локали недоступен, продолжаем с lang=" + htmlLang);
                    }
                }

                // Обновляем локаль в перехваченных событиях, возникших на текущем шаге
                for (Map<String, Object> reqError : failedRequests) {
                    if ("unknown".equals(reqError.get("locale"))) {
                        reqError.put("locale", loc);
                    }
                }
                for (Map<String, Object> logItem : consoleLogs) {
                    if ("unknown".equals(logItem.get("locale"))) {
                        logItem.put("locale", loc);
                    }
                }
                for (Map<String, Object> errItem : uncaughtPageErrors) {
                    if ("unknown".equals(errItem.get("locale"))) {
                        errItem.put("locale", loc);
                    }
                }

                // А. SEO и мета-анализ страницы
                Map<String, Object> domData = (Map<String, Object>) page.evaluate("""
                    () => {
                        const getMeta = (name) => {
                            const el = document.querySelector(`meta[name="${name}"], meta[property="${name}"]`);
                            return el ? el.getAttribute('content') : null;
                        };

                        const h1s = Array.from(document.querySelectorAll('h1')).map(h => h.innerText.trim()).filter(t => t.length > 0);
                        const h2s = Array.from(document.querySelectorAll('h2')).map(h => h.innerText.trim()).filter(t => t.length > 0);
                        const h3s = Array.from(document.querySelectorAll('h3')).map(h => h.innerText.trim()).filter(t => t.length > 0);

                        // Проверка иерархии заголовков
                        const headingIssues = [];
                        if (h1s.length === 0) {
                            headingIssues.push("Отсутствует тег <h1> на странице");
                        } else if (h1s.length > 1) {
                            headingIssues.push(`Обнаружено несколько тегов <h1> (${h1s.length} шт.)`);
                        }
                        if (h2s.length === 0 && h3s.length > 0) {
                            headingIssues.push("Нарушена иерархия: присутствуют <h3>, но отсутствуют <h2>");
                        }

                        // Проверка доступности элементов (A11y DOM checks)
                        const a11yIssues = [];
                        const imgsWithoutAlt = Array.from(document.querySelectorAll('img')).filter(img => !img.hasAttribute('alt') || img.getAttribute('alt').trim() === '');
                        if (imgsWithoutAlt.length > 0) {
                            a11yIssues.push(`Обнаружено ${imgsWithoutAlt.length} изображений без атрибута alt`);
                        }

                        const buttonsWithoutAriaOrText = Array.from(document.querySelectorAll('button')).filter(btn => {
                            const text = btn.innerText.trim();
                            const aria = btn.getAttribute('aria-label') || btn.getAttribute('aria-labelledby');
                            return !text && !aria;
                        });
                        if (buttonsWithoutAriaOrText.length > 0) {
                            a11yIssues.push(`Обнаружено ${buttonsWithoutAriaOrText.length} кнопок без текста и без aria-label`);
                        }

                        // Сбор всех текстовых блоков для проверки орфографии
                        const walker = document.createTreeWalker(
                            document.body,
                            NodeFilter.SHOW_TEXT,
                            {
                                acceptNode: function(node) {
                                    const parent = node.parentElement;
                                    if (!parent) return NodeFilter.FILTER_REJECT;
                                    const tag = parent.tagName.toLowerCase();
                                    if (['script', 'style', 'noscript', 'svg', 'code'].includes(tag)) {
                                        return NodeFilter.FILTER_REJECT;
                                    }
                                    const text = node.nodeValue.trim();
                                    if (text.length < 3 || /^[^a-zA-Z\u0400-\u04FF\u0590-\u05FF]+$/.test(text)) {
                                        return NodeFilter.FILTER_REJECT;
                                    }
                                    return NodeFilter.FILTER_ACCEPT;
                                }
                            }
                        );

                        const extractedTexts = [];
                        while (walker.nextNode()) {
                            extractedTexts.push(walker.currentNode.nodeValue.trim());
                        }

                        return {
                            seo: {
                                title: document.title,
                                description: getMeta('description'),
                                ogTitle: getMeta('og:title'),
                                ogDescription: getMeta('og:description'),
                                ogImage: getMeta('og:image'),
                                canonical: document.querySelector('link[rel="canonical"]')?.getAttribute('href') || null,
                                htmlLang: document.documentElement.getAttribute('lang'),
                                dir: document.documentElement.getAttribute('dir'),
                                h1_count: h1s.length,
                                h1_list: h1s,
                                h2_count: h2s.length,
                                h3_count: h3s.length
                            },
                            heading_hierarchy_issues: headingIssues,
                            dom_a11y_issues: a11yIssues,
                            extracted_texts: Array.from(new Set(extractedTexts))
                        };
                    }
                """);

                localeResult.put("seo", domData.get("seo"));
                localeResult.put("heading_hierarchy_issues", domData.get("heading_hierarchy_issues"));
                localeResult.put("dom_a11y_issues", domData.get("dom_a11y_issues"));

                // Б. Глубокий аудит доступности через axe-core (WCAG 2.1 AA)
                try {
                    page.addScriptTag(new Page.AddScriptTagOptions().setUrl(AXE_CORE_URL));
                    Object axeViolations = page.evaluate("""
                        async () => {
                            if (typeof axe === 'undefined') return [];
                            const results = await axe.run(document, {
                                runOnly: {
                                    type: 'tag',
                                    values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']
                                }
                            });
                            return results.violations.map(v => ({
                                id: v.id,
                                impact: v.impact,
                                description: v.description,
                                helpUrl: v.helpUrl,
                                nodesCount: v.nodes.length,
                                elements: v.nodes.map(n => n.html).slice(0, 3)
                            }));
                        }
                    """);
                    localeResult.put("axe_wcag_violations", axeViolations);
                } catch (Exception e) {
                    System.err.println("  [!] Не удалось запустить axe-core для локали " + loc + ": " + e.getMessage());
                    localeResult.put("axe_wcag_violations", List.of());
                }

                // В. Проверка орфографии LanguageTool
                @SuppressWarnings("unchecked")
                List<String> uniqueTexts = (List<String>) domData.get("extracted_texts");
                localeResult.put("extracted_texts", uniqueTexts);

                JLanguageTool currentTool = switch (loc) {
                    case "en" -> toolEn;
                    case "ru" -> toolRu;
                    default -> null;
                };

                if (currentTool != null) {
                    System.out.printf("  Проверка орфографии (%d строк)...%n", uniqueTexts.size());
                    List<Map<String, Object>> spellingIssues = new ArrayList<>();

                    for (String text : uniqueTexts) {
                        try {
                            List<RuleMatch> matches = currentTool.check(text);
                            for (RuleMatch match : matches) {
                                int start = Math.max(0, match.getFromPos());
                                int end = Math.min(text.length(), match.getToPos());
                                String matchedStr = text.substring(start, end);

                                // Резервная фильтрация игнорируемых терминов
                                if (!matchedStr.isEmpty() && allIgnoredWords.contains(matchedStr.trim())) {
                                    continue;
                                }

                                Map<String, Object> issue = new LinkedHashMap<>();
                                issue.put("text_snippet", text);
                                issue.put("message", match.getMessage());
                                issue.put("matched_string", matchedStr);
                                issue.put("replacements", match.getSuggestedReplacements().stream().limit(3).toList());
                                spellingIssues.add(issue);
                            }
                        } catch (Exception e) {
                            System.err.println("  [!] Ошибка проверки орфографии в строке: " + text + ": " + e.getMessage());
                        }
                    }
                    localeResult.put("spelling_issues", spellingIssues);
                } else {
                    localeResult.put("spelling_issues", List.of());
                }

                // Г. Логи Dev Console и PageErrors для данной локали
                final String currentLoc = loc;
                List<Map<String, Object>> currentLocaleConsole = consoleLogs.stream()
                        .filter(l -> currentLoc.equals(l.get("locale")))
                        .toList();
                List<Map<String, Object>> currentLocalePageErrors = uncaughtPageErrors.stream()
                        .filter(e -> currentLoc.equals(e.get("locale")))
                        .toList();
                localeResult.put("console_logs", currentLocaleConsole);
                localeResult.put("uncaught_page_errors", currentLocalePageErrors);

                // Д. Лид-формы, антиспам, каналы мгновенного ответа, RTL и служебные иконки
                @SuppressWarnings("unchecked")
                Map<String, Object> pageSignals = (Map<String, Object>) page.evaluate(LEAD_AND_RTL_SCRIPT);
                localeResult.put("rtl_audit", pageSignals.get("rtl_audit"));
                localeResult.put("seo_assets", pageSignals.get("seo_assets"));

                Map<String, Object> leadCapture = new LinkedHashMap<>((Map<String, Object>) pageSignals.get("lead_capture"));
                if (asLong(leadCapture.get("formsCount"), 0) == 0) {
                    leadCapture = probeModalLeadForm(page, leadCapture);
                }
                localeResult.put("lead_capture", leadCapture);
                LocalePresence.annotate(loc, localeResult);
                if (!Boolean.TRUE.equals(localeResult.get("locale_present"))) {
                    if (LocalePresence.isRtlLocale(loc)) {
                        System.out.println("  [!] Локаль " + loc + " не найдена на сайте (html lang="
                                + htmlLang + ") — RTL-проверки исключены из отчёта.");
                    } else {
                        System.out.println("  [!] Переключение на локаль " + loc
                                + " не подтверждено (html lang=" + htmlLang + ").");
                    }
                }
                System.out.printf("  Лид-захват: форм %s, антиспам %s, мгновенный канал %s%n",
                        leadCapture.get("formsCount"),
                        ((Map<String, Object>) leadCapture.get("antiSpam")).get("isProtected"),
                        leadCapture.get("hasInstantContactChannel"));

                if (aiVisibilityDom == null) {
                    try {
                        @SuppressWarnings("unchecked")
                        Map<String, Object> domAi = (Map<String, Object>) page.evaluate(AI_VISIBILITY_SCRIPT);
                        aiVisibilityDom = domAi;
                        System.out.printf("  AI Visibility (DOM): Organization schema %s, llms link %s, dataLayer %s%n",
                                domAi.get("organization_schema"),
                                domAi.get("llms_describedby"),
                                domAi.get("data_layer_present"));
                    } catch (Exception e) {
                        System.err.println("  [!] AI Visibility DOM-проверки: " + e.getMessage());
                    }
                }

                if (techFingerprintDom == null) {
                    try {
                        @SuppressWarnings("unchecked")
                        Map<String, Object> techDom = (Map<String, Object>) page.evaluate(TECH_FINGERPRINT_SCRIPT);
                        techFingerprintDom = techDom;
                        Object techs = techDom.get("technologies");
                        System.out.printf("  Technologies (DOM): %s%n",
                                techs instanceof List && !((List<?>) techs).isEmpty()
                                        ? String.join(", ", ((List<?>) techs).stream().map(String::valueOf).toList())
                                        : "(none yet — headers merged later)");
                    } catch (Exception e) {
                        System.err.println("  [!] Technology fingerprint: " + e.getMessage());
                    }
                }


                // Е. Мобильная верстка: паразитный горизонтальный скролл на эмулированном iPhone SE
                Map<String, Object> localeMobileLayout = auditMobileLayout(mobilePage, targetUrl, loc);
                localeResult.put("mobile_layout_audit", localeMobileLayout);
                System.out.printf("  Мобильный экран 375px: перелив %s px%n", localeMobileLayout.getOrDefault("overflowPx", "n/a"));

                localeAudits.put(loc, localeResult);
            }

            // 3. Инфраструктура: TTFB, security headers, robots.txt / sitemap.xml
            Map<String, Object> infrastructure = auditInfrastructure(targetUrl);

            // 3b. AI Visibility: llms.txt, MCP, Organization schema, robots AI rules
            // Where the homepage lands (www → apex): robots.txt, sitemap and llms.txt live there, so
            // AI Visibility and Agent Readiness L1 agree with the infra block (AUD-230 L1: "sitemap 0")
            String origin = String.valueOf(infrastructure.getOrDefault("site_origin",
                    infrastructure.getOrDefault("origin", originOf(targetUrl))));
            Map<String, Object> aiVisibility = collectAiVisibility(origin, aiVisibilityDom);
            finalReport.put("ai_visibility", aiVisibility);

            // 4. Агентный просмотр: обход ключевых внутренних страниц (не только главная)
            Map<String, Object> agentBrowse = runAgentBrowse(page, targetUrl, infrastructure, apiKey, reportLang);

            // 5. Проверка производительности через PageSpeed Insights API
            Map<String, Object> pageSpeedData = fetchPageSpeedInsights(targetUrl, getPageSpeedApiKey());

            // 6. Формирование и сохранение итогового JSON
            finalReport.put("target_url", targetUrl);
            finalReport.put("locales", locales);
            List<String> reportLocales = LocalePresence.forReport(locales, Map.of("audits_by_locale", localeAudits));
            finalReport.put("locales_audited", reportLocales);
            if (!reportLocales.equals(locales)) {
                System.out.println("[!] В отчёт включены только живые локали сайта: "
                        + String.join(", ", reportLocales)
                        + " (запрошено: " + String.join(", ", locales) + ")");
            }

            // 5b. Видимость в поиске: типовые запросы ниши → выдача Google (SerpApi). В оценку не входит.
            // Без AUDIT_TIER (локальный полный пакет) — бюджет Free, чтобы не тратить поиски.
            try {
                String svTier = System.getenv("AUDIT_TIER");
                finalReport.put("search_visibility", SearchVisibility.collect(targetUrl,
                        svTier == null || svTier.isBlank() ? "FREE" : svTier, reportLang,
                        localeAudits, reportLocales, agentBrowse, readSitePage(browser, targetUrl),
                        apiKey, GEMINI_MODEL));
            } catch (Exception svExc) {
                System.err.println("[!] Видимость в поиске: " + svExc.getMessage());
                finalReport.put("search_visibility", Map.of("status", "ERROR",
                        "reason", String.valueOf(svExc.getMessage())));
            }
            finalReport.put("timestamp", System.currentTimeMillis());
            finalReport.put("failed_network_requests", new ArrayList<>(failedRequests));
            finalReport.put("console_logs", new ArrayList<>(consoleLogs));
            finalReport.put("uncaught_page_errors", new ArrayList<>(uncaughtPageErrors));
            finalReport.put("audits_by_locale", localeAudits);
            finalReport.put("infrastructure_and_security", infrastructure);
            finalReport.put("agent_browse", agentBrowse);
            finalReport.put("mobile_layout_audit", worstMobileLayout(localeAudits));
            finalReport.put("pagespeed_insights", pageSpeedData);
            List<String> detectedTechnologies = mergeDetectedTechnologies(
                    techFingerprintDom, infrastructure, localeAudits);
            finalReport.put("detected_technologies", detectedTechnologies);
            System.out.println("[+] Detected technologies: "
                    + (detectedTechnologies.isEmpty() ? "(none)" : String.join(", ", detectedTechnologies)));
            // Scorecard is computed before the JSON dump so audit_data.json carries the same verdict as the PDF
            finalReport.put("report_lang", reportLang);
            finalReport.put("executive_scorecard", calculateExecutiveScorecard(finalReport, targetUrl, reportLocales, reportLang));
            finalReport.put("allowed_exceptions", exceptionsConfig.allowedTextExceptions);

            File reportsDir = new File("reports");
            if (!reportsDir.exists()) {
                reportsDir.mkdirs();
            }

            objectMapper.writeValue(Paths.get(OUTPUT_FILE).toFile(), finalReport);
            System.out.println("\n[✓] Глубокий аудит завершен. Данные сохранены в `" + OUTPUT_FILE + "`.");

            // 7. Генерация Markdown-отчета
            String markdownReport = generateMarkdownReport(finalReport, targetUrl, reportLocales);
            Files.writeString(Paths.get(MD_REPORT_FILE), markdownReport);
            System.out.println("[✓] Markdown-отчет сгенерирован в `" + MD_REPORT_FILE + "`.");

            // 8. Генерация PDF-отчета через Playwright
            try {
                String htmlReport = generateHtmlReport(finalReport, targetUrl, reportLocales, false);
                Files.writeString(Paths.get(HTML_REPORT_FILE), htmlReport);
                System.out.println("[✓] HTML-отчет сохранен в `" + HTML_REPORT_FILE + "`.");
                Page pdfPage = context.newPage();
                pdfPage.setContent(htmlReport);
                pdfPage.emulateMedia(new Page.EmulateMediaOptions().setMedia(com.microsoft.playwright.options.Media.PRINT));
                pdfPage.evaluate("document.fonts.ready");

                Path pdfPath = Paths.get(PDF_REPORT_FILE).toAbsolutePath();
                try {
                    pdfPage.pdf(pdfOptions(pdfPath));
                    System.out.println("[✓] PDF-отчет сгенерирован в `" + pdfPath + "`.");
                } catch (Exception fileLockedExc) {
                    Path fallbackPath = Paths.get(PDF_REPORT_FALLBACK).toAbsolutePath();
                    pdfPage.pdf(pdfOptions(fallbackPath));
                    System.out.println("[!] Основной PDF-файл заблокирован открытым просмотрщиком. Отчет сохранен в `" + fallbackPath.getFileName() + "`.");
                }
                pdfPage.close();
            } catch (Exception e) {
                System.err.println("[-] Ошибка при генерации PDF-отчета: " + e.getMessage());
            }

            try {
                System.out.println("\n[+] Пакеты отчётов Free / Diagnostic / Pro...");
                String onlyTier = System.getenv("AUDIT_TIER");
                if (onlyTier == null || onlyTier.isBlank()) {
                    onlyTier = System.getProperty("AUDIT_TIER", "");
                }
                String onlyLang = System.getenv("REPORT_LANG");
                if (onlyLang == null || onlyLang.isBlank()) {
                    onlyLang = reportLang;
                }
                if (onlyTier != null && !onlyTier.isBlank()) {
                    A44Tier tier = A44Tier.valueOf(onlyTier.trim().toUpperCase());
                    List<String> langs = List.of(AuditReportI18n.normalizeLang(onlyLang));
                    System.out.println("[+] ONLY tier=" + tier.folder + " lang=" + langs.get(0));
                    RegenerateA44ReportsFromData.exportAll(
                            finalReport, targetUrl, reportLocales, langs, new A44Tier[]{tier}, browser);
                } else {
                    RegenerateA44ReportsFromData.exportAll(finalReport, targetUrl, reportLocales, browser);
                }
            } catch (Exception e) {
                System.err.println("[-] Ошибка при генерации пакетов Free/Diagnostic/Pro: " + e.getMessage());
            }

            // Modern v2 HTML+PDF (reads a44-audit-report_* for PRO, writes audit-report_*)
            generateV2Reports(browser, reportLang);

            browser.close();
        }
    }

    public static void generateV2Reports(Browser browser, String reportLang) {
        try {
            System.out.println("\n[+] Генерация v2 отчетов для всех локалей (RU, EN, HE)...");
            Path scriptPath = Paths.get("scripts/render-v2-reports.mjs");
            if (!Files.exists(scriptPath)) {
                scriptPath = Paths.get("QA_Auditor/scripts/render-v2-reports.mjs");
            }
            ProcessBuilder pb = new ProcessBuilder("node", scriptPath.toString());
            pb.inheritIO();
            Process p = pb.start();
            int exitCode = p.waitFor();
            if (exitCode == 0) {
                RenderV2Pdf.renderAll(browser, reportLang);
                System.out.println("[✓] Все v2 отчёты успешно применены к основному аудиту (HTML + PDF).");
            } else {
                System.err.println("[-] render-v2-reports.mjs завершился с кодом: " + exitCode);
            }
        } catch (Exception e) {
            System.err.println("[-] Ошибка генерации v2 отчетов: " + e.getMessage());
        }
    }

    private static Map<String, Object> fetchPageSpeedInsights(String targetUrl, String apiKey) {
        System.out.println("\n[+] Запуск проверки скорости и метрик производительности (PageSpeed Insights API)...");
        Map<String, Object> pageSpeedData = new LinkedHashMap<>();

        HttpClient client = HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(20))
                .build();

        for (String strategy : List.of("mobile", "desktop")) {
            Map<String, Object> strategyResult = new LinkedHashMap<>();
            int maxAttempts = 3;
            for (int attempt = 1; attempt <= maxAttempts; attempt++) {
                System.out.println("  Запрос PageSpeed Insights (" + strategy + ")" + (attempt > 1 ? " [повтор " + attempt + "]" : "") + "...");
                try {
                    StringBuilder urlBuilder = new StringBuilder("https://www.googleapis.com/pagespeedonline/v5/runPagespeed?url=");
                    urlBuilder.append(URLEncoder.encode(targetUrl, StandardCharsets.UTF_8));
                    urlBuilder.append("&strategy=").append(strategy);
                    urlBuilder.append("&category=performance&category=accessibility&category=best-practices&category=seo");
                    if (apiKey != null && !apiKey.isBlank()) {
                        urlBuilder.append("&key=").append(apiKey);
                    }

                    HttpRequest request = HttpRequest.newBuilder()
                            .uri(URI.create(urlBuilder.toString()))
                            .timeout(Duration.ofSeconds(60))
                            .GET()
                            .build();

                    HttpResponse<String> response = client.send(request, HttpResponse.BodyHandlers.ofString());

                    if (response.statusCode() == 200) {
                        ObjectMapper mapper = new ObjectMapper();
                        JsonNode root = mapper.readTree(response.body());
                        JsonNode lighthouse = root.path("lighthouseResult");
                        JsonNode categories = lighthouse.path("categories");

                        Map<String, Object> scores = new LinkedHashMap<>();
                        if (categories.has("performance") && categories.path("performance").has("score")) {
                            scores.put("performance", Math.round(categories.path("performance").path("score").asDouble() * 100));
                        }
                        if (categories.has("accessibility") && categories.path("accessibility").has("score")) {
                            scores.put("accessibility", Math.round(categories.path("accessibility").path("score").asDouble() * 100));
                        }
                        if (categories.has("best-practices") && categories.path("best-practices").has("score")) {
                            scores.put("best_practices", Math.round(categories.path("best-practices").path("score").asDouble() * 100));
                        }
                        if (categories.has("seo") && categories.path("seo").has("score")) {
                            scores.put("seo", Math.round(categories.path("seo").path("score").asDouble() * 100));
                        }
                        strategyResult.put("scores", scores);

                        JsonNode audits = lighthouse.path("audits");
                        Map<String, Object> metrics = new LinkedHashMap<>();
                        extractAuditMetric(audits, "first-contentful-paint", "FCP", metrics);
                        extractAuditMetric(audits, "largest-contentful-paint", "LCP", metrics);
                        extractAuditMetric(audits, "cumulative-layout-shift", "CLS", metrics);
                        extractAuditMetric(audits, "total-blocking-time", "TBT", metrics);
                        extractAuditMetric(audits, "speed-index", "Speed Index", metrics);
                        extractAuditMetric(audits, "interactive", "TTI", metrics);
                        strategyResult.put("metrics", metrics);
                        strategyResult.put("status", "SUCCESS");
                        break; // Успешно получено
                    } else {
                        System.err.println("  [!] PageSpeed Insights API (" + strategy + ") вернул статус " + response.statusCode());
                        strategyResult.put("status", "ERROR");
                        strategyResult.put("statusCode", response.statusCode());
                        strategyResult.put("errorResponse", response.body().length() > 300 ? response.body().substring(0, 300) : response.body());
                    }
                } catch (Exception e) {
                    System.err.println("  [!] Ошибка при запросе PageSpeed Insights (" + strategy + "): " + e.getMessage());
                    strategyResult.put("status", "FAILED");
                    strategyResult.put("errorMessage", e.getMessage());
                }

                if (attempt < maxAttempts) {
                    try { Thread.sleep(5000); } catch (InterruptedException ignored) {}
                }
            }
            pageSpeedData.put(strategy, strategyResult);
            if ("mobile".equals(strategy)) {
                try {
                    Thread.sleep(5000);
                } catch (InterruptedException ignored) {}
            }
        }
        return pageSpeedData;
    }

    private static void extractAuditMetric(JsonNode audits, String auditKey, String metricName, Map<String, Object> metrics) {
        if (audits.has(auditKey)) {
            JsonNode audit = audits.path(auditKey);
            Map<String, Object> metricInfo = new LinkedHashMap<>();
            if (audit.has("displayValue")) {
                metricInfo.put("displayValue", audit.path("displayValue").asText());
            }
            if (audit.has("numericValue")) {
                metricInfo.put("numericValue", audit.path("numericValue").asDouble());
            }
            if (audit.has("score")) {
                metricInfo.put("score", audit.path("score").asDouble());
            }
            metrics.put(metricName, metricInfo);
        }
    }

    @SuppressWarnings("unchecked")
    private static String generateMarkdownReport(Map<String, Object> finalReport, String targetUrl, List<String> locales) {
        locales = LocalePresence.forReport(locales, finalReport);
        StringBuilder sb = new StringBuilder();
        SimpleDateFormat sdf = new SimpleDateFormat("yyyy-MM-dd HH:mm:ss (z)");
        String dateStr = sdf.format(new Date());

        sb.append("# 📊 QA Audit Report: ").append(targetUrl).append("\n");
        sb.append("**Дата проверки:** ").append(dateStr).append("  \n");
        sb.append("**Проверяемые локали:** ").append(String.join(", ", locales)).append("\n\n");

        List<Map<String, Object>> failedNetwork = (List<Map<String, Object>>) finalReport.getOrDefault("failed_network_requests", List.of());
        List<Map<String, Object>> consoleLogs = (List<Map<String, Object>>) finalReport.getOrDefault("console_logs", List.of());
        List<Map<String, Object>> uncaughtErrors = (List<Map<String, Object>>) finalReport.getOrDefault("uncaught_page_errors", List.of());

        sb.append("## EXECUTIVE SUMMARY\n");
        int totalDevErrors = consoleLogs.size() + uncaughtErrors.size();
        String status = (failedNetwork.isEmpty() && uncaughtErrors.isEmpty()) ? "PASS" : "CONDITIONAL PASS";
        sb.append("- **Общий статус:** `").append(status).append("`\n");
        sb.append("- **Ошибок сетевых запросов (уникальных HTTP 4xx/5xx):** ").append(failedNetwork.size()).append("\n");
        sb.append("- **Сообщений Dev Console / JS Ошибок:** ").append(totalDevErrors).append("\n\n");

        sb.append("## 1. 🖥️ DEV CONSOLE & UNCAUGHT JS ERRORS\n");
        if (consoleLogs.isEmpty() && uncaughtErrors.isEmpty()) {
            sb.append("Ошибок JS и предупреждений в консоли браузера не обнаружено.\n\n");
        } else {
            sb.append("| Error Type | Message / Exception | Source Location | Active Locale |\n");
            sb.append("| :--- | :--- | :--- | :--- |\n");
            for (Map<String, Object> err : uncaughtErrors) {
                sb.append("| `PageError (Uncaught)` | ").append(cleanMd(String.valueOf(err.get("error"))))
                        .append(" | N/A | ").append(err.get("locale")).append(" |\n");
            }
            for (Map<String, Object> log : consoleLogs) {
                sb.append("| `").append(log.get("type")).append("` | ")
                        .append(cleanMd(String.valueOf(log.get("text"))))
                        .append(" | `").append(cleanMd(String.valueOf(log.get("location")))).append("` | ")
                        .append(log.get("locale")).append(" |\n");
            }
            sb.append("\n");
        }

        sb.append("## 2. ⚡ SPEED TEST & PERFORMANCE METRICS (PAGESPEED INSIGHTS)\n");
        Map<String, Object> psData = (Map<String, Object>) finalReport.get("pagespeed_insights");
        if (psData != null && !psData.isEmpty()) {
            sb.append("| Strategy | Status | Performance | Accessibility | Best Practices | SEO | FCP | LCP | CLS |\n");
            sb.append("| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |\n");
            for (String strat : List.of("mobile", "desktop")) {
                Map<String, Object> st = (Map<String, Object>) psData.get(strat);
                if (st != null) {
                    String stStatus = String.valueOf(st.get("status"));
                    Map<String, Object> scores = (Map<String, Object>) st.get("scores");
                    Map<String, Object> metrics = (Map<String, Object>) st.get("metrics");
                    if ("SUCCESS".equals(stStatus) && scores != null) {
                        sb.append("| `").append(strat).append("` | `SUCCESS` | ")
                                .append(scores.getOrDefault("performance", "-")).append(" | ")
                                .append(scores.getOrDefault("accessibility", "-")).append(" | ")
                                .append(scores.getOrDefault("best_practices", "-")).append(" | ")
                                .append(scores.getOrDefault("seo", "-")).append(" | ")
                                .append(getMetricDisplay(metrics, "FCP")).append(" | ")
                                .append(getMetricDisplay(metrics, "LCP")).append(" | ")
                                .append(getMetricDisplay(metrics, "CLS")).append(" |\n");
                    } else {
                        sb.append("| `").append(strat).append("` | `").append(stStatus).append("` | - | - | - | - | - | - | - |\n");
                    }
                }
            }
            sb.append("\n");
        } else {
            sb.append("Данные PageSpeed Insights отсутствуют.\n\n");
        }

        sb.append("## 3. 🌐 NETWORK & RESOURCE ERRORS\n");
        if (failedNetwork.isEmpty()) {
            sb.append("Сетевых ошибок HTTP 4xx/5xx не обнаружено.\n\n");
        } else {
            sb.append("| Target URL | Status Code | Hits | Error Description | Active Locale |\n");
            sb.append("| :--- | :--- | :--- | :--- | :--- |\n");
            for (Map<String, Object> req : failedNetwork) {
                sb.append("| ").append(req.get("url")).append(" | ").append(req.get("status"))
                        .append(" | ").append(req.getOrDefault("hits", 1))
                        .append(" | ").append(req.get("statusText")).append(" | ")
                        .append(req.get("locale")).append(" |\n");
            }
            sb.append("\n");
        }

        Map<String, Object> localeAudits = (Map<String, Object>) finalReport.getOrDefault("audits_by_locale", Map.of());

        sb.append("## 4. 📱 MOBILE UX (375x667)\n");
        sb.append("| Locale | Overflow-X | Document Width | RTL Declared | Offenders |\n");
        sb.append("| :--- | :--- | :--- | :--- | :--- |\n");
        for (String loc : locales) {
            if (!(localeAudits.get(loc) instanceof Map)) continue;
            Map<String, Object> localeAudit = (Map<String, Object>) localeAudits.get(loc);
            Map<String, Object> layout = (Map<String, Object>) localeAudit.get("mobile_layout_audit");
            Map<String, Object> rtl = (Map<String, Object>) localeAudit.get("rtl_audit");
            List<Map<String, Object>> offenders = layout == null
                    ? List.of()
                    : (List<Map<String, Object>>) layout.getOrDefault("offenders", List.of());
            String offenderNames = offenders.stream()
                    .map(o -> String.valueOf(o.get("selector")))
                    .limit(3)
                    .collect(java.util.stream.Collectors.joining(", "));
            sb.append("| `").append(loc).append("` | ")
                    .append(layout == null ? "-" : layout.getOrDefault("overflowPx", "-") + " px").append(" | ")
                    .append(layout == null ? "-" : String.valueOf(layout.getOrDefault("documentScrollWidth", "-"))).append(" | ")
                    .append(!LocalePresence.isRtlLocale(loc) || rtl == null
                            ? "-"
                            : String.valueOf(rtl.get("isRtlDeclared"))).append(" | ")
                    .append(offenderNames.isEmpty() ? "-" : cleanMd(offenderNames)).append(" |\n");
        }
        sb.append("\n");

        sb.append("## 5. 🎯 LEAD CAPTURE & ANTI-SPAM\n");
        Map<String, Object> lead = aggregateLeadCapture(localeAudits);
        if (lead == null) {
            sb.append("Данные о лид-формах не собраны.\n\n");
        } else {
            sb.append("- **Форм на странице:** ").append(lead.get("formsCount")).append("\n");
            sb.append("- **Поля контакта:** email — ").append(yesNo(Boolean.TRUE.equals(lead.get("hasEmailField"))))
                    .append(", телефон — ").append(yesNo(Boolean.TRUE.equals(lead.get("hasPhoneField"))))
                    .append(", имя — ").append(yesNo(Boolean.TRUE.equals(lead.get("hasNameField")))).append("\n");
            sb.append("- **Кнопка отправки:** ").append(yesNo(Boolean.TRUE.equals(lead.get("hasSubmitButton")))).append("\n");
            List<String> providers = (List<String>) lead.getOrDefault("providers", List.of());
            sb.append("- **Защита от спама:** ").append(providers.isEmpty() ? "не обнаружена" : String.join(", ", providers)).append("\n");
            sb.append("- **Чат-виджет:** ").append(yesNo(Boolean.TRUE.equals(lead.get("hasChatWidget"))))
                    .append(notBlank(lead.get("chatWidgetSignature")) ? " (" + lead.get("chatWidgetSignature") + ")" : "").append("\n");
            List<String> messengers = (List<String>) lead.getOrDefault("messengerLinks", List.of());
            sb.append("- **Ссылки в мессенджеры:** ").append(messengers.isEmpty() ? "нет" : cleanMd(String.join(", ", messengers))).append("\n");
            List<String> widgets = (List<String>) lead.getOrDefault("messengerWidgets", List.of());
            sb.append("- **Виджеты мессенджеров:** ").append(widgets.isEmpty() ? "нет" : cleanMd(String.join(", ", widgets))).append("\n\n");
        }

        sb.append("## 6. 🔐 INFRASTRUCTURE & SECURITY HEADERS\n");
        Map<String, Object> infra = (Map<String, Object>) finalReport.get("infrastructure_and_security");
        if (infra == null) {
            sb.append("Данные инфраструктуры не собраны.\n\n");
        } else {
            sb.append("- **HTTPS:** ").append(infra.get("is_https"))
                    .append(" | **HTTP-статус:** ").append(infra.getOrDefault("http_status", "-"))
                    .append(" | **TTFB:** ").append(infra.getOrDefault("ttfb_ms", "-")).append(" ms\n");
            sb.append("- **robots.txt:** ").append(infra.getOrDefault("robots_txt_status", "-"))
                    .append(" | **sitemap.xml:** ").append(infra.getOrDefault("sitemap_xml_status", "-"))
                    .append(" (URL в карте: ").append(infra.getOrDefault("sitemap_urls_count", 0)).append(")\n\n");
            sb.append("| Security Header | Value |\n");
            sb.append("| :--- | :--- |\n");
            Map<String, Object> headers = (Map<String, Object>) infra.getOrDefault("security_headers", Map.of());
            for (Map.Entry<String, String> header : SECURITY_HEADERS.entrySet()) {
                Object value = headers.get(header.getKey());
                sb.append("| `").append(header.getValue()).append("` | ")
                        .append(notBlank(value) ? cleanMd(String.valueOf(value)) : "❌ отсутствует").append(" |\n");
            }
            sb.append("\n");
        }

        sb.append(SearchVisibility.toMarkdown((Map<String, Object>) finalReport.get("search_visibility")));
        sb.append("\n## 7. 🤖 AI VISIBILITY & BRAND DISCOVERY\n");
        Map<String, Object> aiVisibility = (Map<String, Object>) finalReport.get("ai_visibility");
        if (aiVisibility == null) {
            sb.append("Данные AI Visibility не собраны.\n\n");
        } else {
            sb.append("- **AI Visibility score:** ").append(aiVisibility.getOrDefault("score", "-"))
                    .append("/100 (").append(aiVisibility.getOrDefault("checks_passed", 0))
                    .append("/").append(aiVisibility.getOrDefault("checks_total", 0)).append(" checks, вес scorecard без изменений)\n");
            Map<String, Object> l1Intro = nestedMap(aiVisibility, "vercel_level1");
            if (!l1Intro.isEmpty()) {
                sb.append("- **Agent Readiness L1:** ").append(l1Intro.getOrDefault("checks_passed", 0))
                        .append("/").append(l1Intro.getOrDefault("checks_total", 5))
                        .append(" (").append(l1Intro.getOrDefault("score", 0)).append("%) — отчёт, без веса в overall\n");
            }
            sb.append("\n");
            sb.append("| Check | Status | Details | Fix hint |\n");
            sb.append("| :--- | :--- | :--- | :--- |\n");

            Map<String, Object> llms = aiVisibility.get("llms_txt") instanceof Map
                    ? (Map<String, Object>) aiVisibility.get("llms_txt") : Map.of();
            boolean llmsOk = Boolean.TRUE.equals(llms.get("ok"));
            sb.append("| llms.txt | ").append(llmsOk ? "✅" : "⚠️").append(" | ")
                    .append(llmsOk ? "HTTP 200, markdown OK" : "Код " + llms.getOrDefault("status", "err"))
                    .append(" | ").append(llmsOk ? "—" : "Создайте /llms.txt по спецификации llmstxt.org").append(" |\n");

            Map<String, Object> mcp = aiVisibility.get("mcp_manifest") instanceof Map
                    ? (Map<String, Object>) aiVisibility.get("mcp_manifest") : Map.of();
            boolean mcpOk = Boolean.TRUE.equals(mcp.get("ok"));
            sb.append("| MCP manifest | ").append(mcpOk ? "✅" : "⚠️").append(" | ")
                    .append(mcpOk ? "JSON mcp_version + endpoints" : "Код " + mcp.getOrDefault("status", "404"))
                    .append(" | ").append(mcpOk ? "—" : "Добавьте GET /.well-known/mcp (JSON manifest)").append(" |\n");

            Map<String, Object> dom = aiVisibility.get("dom") instanceof Map
                    ? (Map<String, Object>) aiVisibility.get("dom") : Map.of();
            boolean orgOk = Boolean.TRUE.equals(dom.get("organization_schema"));
            sb.append("| Organization schema | ").append(orgOk ? "✅" : "❌").append(" | ")
                    .append(orgOk ? "JSON-LD Organization на главной" : "Schema не найден")
                    .append(" | ").append(orgOk ? "—" : "JSON-LD Organization в layout с name, url, logo, sameAs, contactPoint").append(" |\n");

            Map<String, Object> about = aiVisibility.get("about_page") instanceof Map
                    ? (Map<String, Object>) aiVisibility.get("about_page") : Map.of();
            boolean aboutOk = Boolean.TRUE.equals(about.get("ok"));
            sb.append("| Brand Facts /about | ").append(aboutOk ? "✅" : "⚠️").append(" | ")
                    .append(aboutOk ? "HTTP 200" : "Страница недоступна")
                    .append(" | ").append(aboutOk ? "—" : "Опубликуйте /about с фактами бренда и контактами").append(" |\n");

            Map<String, Object> robotsAi = aiVisibility.get("robots_ai") instanceof Map
                    ? (Map<String, Object>) aiVisibility.get("robots_ai") : Map.of();
            boolean severe = Boolean.TRUE.equals(robotsAi.get("severe_block"));
            sb.append("| Robots AI bots | ").append(severe ? "❌" : "✅").append(" | ")
                    .append(severe ? "Disallow / для " + robotsAi.getOrDefault("blocked_bots", List.of()) : "Allow для AI-ботов")
                    .append(" | ").append(severe ? "Отключите Cloudflare Managed robots.txt или Allow AI crawlers" : "—").append(" |\n");

            boolean gaOk = gaSignal(dom) && Boolean.TRUE.equals(dom.get("gtag_consent_stub"));
            sb.append("| GA4 / dataLayer | ").append(gaOk ? "✅" : "⚠️").append(" | ")
                    .append(gaOk ? "dataLayer + consent stub" : "Неполный bootstrap")
                    .append(" | ").append(gaOk ? "—" : "Добавьте GA4 Consent Mode stub в head до cookie banner").append(" |\n");

            if (Boolean.TRUE.equals(dom.get("faq_schema"))) {
                sb.append("| FAQ schema | ✅ | FAQPage mainEntity найден | — |\n");
            } else {
                sb.append("| FAQ schema | ⚠️ | FAQPage не найден | Добавьте FAQPage JSON-LD для AI-сниппетов |\n");
            }

            appendVercelLevel1Markdown(sb, aiVisibility);
            sb.append("\n");
        }

        sb.append("## 8. 🧭 AGENT BROWSE (КЛЮЧЕВЫЕ СТРАНИЦЫ)\n");
        Map<String, Object> agentBrowse = (Map<String, Object>) finalReport.get("agent_browse");
        if (agentBrowse == null) {
            sb.append("Агентный просмотр не выполнялся.\n\n");
        } else {
            sb.append("- **Просмотрено страниц:** ").append(agentBrowse.getOrDefault("pages_visited", 0))
                    .append(" / лимит ").append(agentBrowse.getOrDefault("max_pages", "-"))
                    .append(" (кандидатов: ").append(agentBrowse.getOrDefault("candidates_total", 0)).append(")\n");
            sb.append("- **Успешно открыто:** ").append(agentBrowse.getOrDefault("pages_ok", 0))
                    .append(" | битых/soft-404: ").append(agentBrowse.getOrDefault("pages_broken", 0)).append("\n");
            sb.append("- **CTA на внутренних:** ").append(agentBrowse.getOrDefault("inner_pages_with_cta", 0))
                    .append(" | форм на внутренних: ").append(agentBrowse.getOrDefault("inner_pages_forms_total", 0)).append("\n");
            sb.append("- **Как считаем лид:** встроенная форма, форма после клика по CTA, чат и WhatsApp/Telegram.\n\n");
            sb.append("| URL | HTTP | Title | Forms | via CTA | CTA | Instant | OK |\n");
            sb.append("| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |\n");
            for (Object pageObj : (List<Object>) agentBrowse.getOrDefault("pages", List.of())) {
                if (!(pageObj instanceof Map)) continue;
                Map<String, Object> p = (Map<String, Object>) pageObj;
                sb.append("| ").append(cleanMd(String.valueOf(p.get("url"))))
                        .append(" | ").append(p.getOrDefault("http_status", "-"))
                        .append(" | ").append(cleanMd(String.valueOf(p.getOrDefault("title", ""))))
                        .append(" | ").append(p.getOrDefault("formsCount", 0))
                        .append(" | ").append(p.getOrDefault("formViaCta", false))
                        .append(" | ").append(p.getOrDefault("hasCta", false))
                        .append(" | ").append(p.getOrDefault("hasInstantContactChannel", false))
                        .append(" | ").append(p.getOrDefault("ok", false))
                        .append(" |\n");
            }
            sb.append("\n");
            Map<String, Object> gemini = (Map<String, Object>) agentBrowse.get("gemini_review");
            if (gemini != null && "SUCCESS".equals(gemini.get("status"))) {
                sb.append("**Gemini-вердикт:** ").append(cleanMd(String.valueOf(gemini.getOrDefault("verdict", "")))).append("\n");
                List<String> gaps = (List<String>) gemini.getOrDefault("gaps", List.of());
                if (!gaps.isEmpty()) {
                    sb.append("- Пробелы воронки: ").append(cleanMd(String.join("; ", gaps))).append("\n");
                }
                if (notBlank(gemini.get("priority_fix"))) {
                    sb.append("- Приоритет: ").append(cleanMd(String.valueOf(gemini.get("priority_fix")))).append("\n");
                }
                Map<String, Object> usage = (Map<String, Object>) gemini.get("usage_metadata");
                if (usage != null && usage.containsKey("total_tokens")) {
                    sb.append("- Токены Gemini: ").append(usage.get("total_tokens"))
                            .append(" (prompt: ").append(usage.get("prompt_tokens"))
                            .append(", response: ").append(usage.get("candidates_tokens")).append(")\n");
                }
                sb.append("\n");
            }
        }

        sb.append(ReportScopeOfWork.markdown("ru", finalReport, locales,
                ReportTemplateGenerator.displayHost(targetUrl)));
        return sb.toString();
    }

    @SuppressWarnings("unchecked")
    private static void appendVercelLevel1Markdown(StringBuilder sb, Map<String, Object> aiVisibility) {
        Map<String, Object> l1 = aiVisibility.get("vercel_level1") instanceof Map
                ? (Map<String, Object>) aiVisibility.get("vercel_level1") : null;
        if (l1 == null || l1.isEmpty()) {
            return;
        }
        sb.append("\n#### Agent Readiness — Level 1\n\n");
        sb.append("| Check | Status | Details | Fix hint |\n");
        sb.append("| :--- | :--- | :--- | :--- |\n");

        Map<String, Object> robotsTxt = nestedMap(l1, "robots_txt");
        boolean robotsOk = Boolean.TRUE.equals(robotsTxt.get("ok"));
        sb.append("| robots.txt (house rules) | ").append(l1Mark(robotsOk))
                .append(" | HTTP ").append(robotsTxt.getOrDefault("status", "-"))
                .append(Boolean.TRUE.equals(robotsTxt.get("cloudflare_managed")) ? "; Cloudflare Managed" : "")
                .append(Boolean.TRUE.equals(robotsTxt.get("star_blocks_root")) ? "; Disallow: / у *" : "")
                .append(" | ").append(robotsOk ? "—" : "Опубликуйте валидный /robots.txt с User-agent и Allow/Disallow")
                .append(" |\n");

        Map<String, Object> sitemap = nestedMap(l1, "sitemap");
        boolean sitemapOk = Boolean.TRUE.equals(sitemap.get("ok"));
        sb.append("| Sitemap для агентов | ").append(l1Mark(sitemapOk))
                .append(" | ").append(Boolean.TRUE.equals(sitemap.get("robots_sitemap_directive"))
                        ? "Sitemap: " + sitemap.getOrDefault("sitemap_url", "")
                        : "нет директивы Sitemap:")
                .append("; loc=").append(sitemap.getOrDefault("loc_count", 0))
                .append("; lastmod=").append(sitemap.getOrDefault("lastmod_ratio", 0))
                .append(" | ").append(sitemapOk ? "—" : "Добавьте Sitemap: в robots.txt и XML с <loc>")
                .append(" |\n");

        Map<String, Object> crawler = nestedMap(l1, "ai_crawler_rules");
        boolean crawlerOk = Boolean.TRUE.equals(crawler.get("ok"));
        boolean severe = Boolean.TRUE.equals(crawler.get("severe_block"));
        sb.append("| AI Crawler Rules | ").append(severe ? "❌" : l1Mark(crawlerOk))
                .append(" | ").append(severe
                        ? "Disallow: / для " + crawler.getOrDefault("blocked_bots", List.of())
                        : "Allow: " + crawler.getOrDefault("allowed_bots", List.of()))
                .append(" | ").append(crawlerOk ? "—" : "Allow: / для GPTBot/ClaudeBot; выключите Cloudflare Managed robots.txt")
                .append(" |\n");

        Map<String, Object> signals = nestedMap(l1, "content_signals");
        boolean signalsOk = Boolean.TRUE.equals(signals.get("ok"));
        sb.append("| Content Signals | ").append(l1Mark(signalsOk))
                .append(" | ").append(signalsOk
                        ? String.valueOf(signals.getOrDefault("signals", Map.of()))
                        : "нет директивы Content-Signal:")
                .append(" | ").append(signalsOk ? "—" : "Content-Signal: search=yes, ai-input=yes, ai-train=no (политика сайта)")
                .append(" |\n");

        Map<String, Object> md = nestedMap(l1, "markdown_negotiation");
        boolean mdOk = Boolean.TRUE.equals(md.get("ok"));
        boolean browserBroken = Boolean.TRUE.equals(md.get("browser_broken"));
        sb.append("| Markdown Negotiation | ").append(browserBroken ? "❌" : l1Mark(mdOk))
                .append(" | ").append(mdOk
                        ? md.getOrDefault("content_type", "text/markdown")
                          + (Boolean.TRUE.equals(md.get("dom_alternate_link")) ? "; rel=alternate" : "")
                          + (Boolean.TRUE.equals(md.get("vary_accept")) ? "; Vary: Accept" : "; нет Vary: Accept")
                        : (browserBroken
                                ? "браузерный Accept: text/html отдаёт markdown"
                                : "код " + md.getOrDefault("status", "err")
                                  + "; " + md.getOrDefault("content_type", "n/a")))
                .append(" | ").append(mdOk ? "—" : "Отдавайте text/markdown по Accept: text/markdown с той же URL")
                .append(" |\n");
    }

    @SuppressWarnings("unchecked")
    private static Map<String, Object> nestedMap(Map<String, Object> parent, String key) {
        Object raw = parent == null ? null : parent.get(key);
        return raw instanceof Map ? (Map<String, Object>) raw : Map.of();
    }

    private static String l1Mark(boolean ok) {
        return ok ? "✅" : "⚠️";
    }

    /** Rebuild HTML from a saved audit_data.json payload (no live crawl). */
    public static String rebuildHtmlFromReport(Map<String, Object> finalReport, String targetUrl, List<String> locales) {
        return generateHtmlReport(finalReport, targetUrl, locales, false);
    }

    public static String rebuildMarkdownFromReport(Map<String, Object> finalReport, String targetUrl, List<String> locales) {
        return generateMarkdownReport(finalReport, targetUrl, locales);
    }

    /** Commercial proposal: first 3 check rows visible, rest are visual placeholders (no audit text in DOM). */
    public static String rebuildProposalHtmlFromReport(Map<String, Object> finalReport, String targetUrl, List<String> locales) {
        return generateHtmlReport(finalReport, targetUrl, locales, true);
    }

    public static AuditReportView buildReportView(Map<String, Object> finalReport, String targetUrl, List<String> locales) {
        return buildReportView(finalReport, targetUrl, locales, resolveReportLang(finalReport));
    }

    @SuppressWarnings("unchecked")
    public static AuditReportView buildReportView(
            Map<String, Object> finalReport, String targetUrl, List<String> locales, String reportLangOverride) {
        SimpleDateFormat sdf = new SimpleDateFormat("dd.MM.yyyy HH:mm");
        String dateStr = sdf.format(new Date());
        Object ts = finalReport.get("timestamp");
        if (ts instanceof Number) {
            dateStr = sdf.format(new Date(((Number) ts).longValue()));
        }

        // Always recomputed from raw data so regenerating the PDF from audit_data.json cannot show a stale verdict
        String reportLang = reportLangOverride != null && !reportLangOverride.isBlank()
                ? reportLangOverride
                : resolveReportLang(finalReport);
        AuditReportI18n i18n = AuditReportI18n.resolve(reportLang);
        locales = LocalePresence.forReport(locales, finalReport);
        Map<String, Object> scorecard = calculateExecutiveScorecard(finalReport, targetUrl, locales, reportLang);
        finalReport.put("executive_scorecard", scorecard);

        int overallScore = (int) scorecard.get("overall_score");
        String grade = String.valueOf(scorecard.get("grade"));
        int speedScore = (int) scorecard.get("speed_mobile_ux");
        int leadScore = (int) scorecard.get("lead_gen_forms");
        int seoScore = (int) scorecard.get("seo_visibility");
        int secScore = (int) scorecard.get("security_stability");
        int aiVisScore = (int) scorecard.getOrDefault("ai_visibility", 50);
        List<Map<String, String>> topV = (List<Map<String, String>>) scorecard.get("top_vulnerabilities");

        Map<String, Object> psData = (Map<String, Object>) finalReport.get("pagespeed_insights");
        Map<String, Object> infra = (Map<String, Object>) finalReport.get("infrastructure_and_security");
        Map<String, Object> aiVisibility = (Map<String, Object>) finalReport.get("ai_visibility");
        Map<String, Object> mobileLayout = (Map<String, Object>) finalReport.get("mobile_layout_audit");
        Map<String, Object> localeAudits = (Map<String, Object>) finalReport.getOrDefault("audits_by_locale", Map.of());
        // Fall back to per-locale payloads when top-level aggregates are absent
        if (mobileLayout == null || infra == null) {
            for (Object locObj : localeAudits.values()) {
                if (!(locObj instanceof Map)) continue;
                Map<String, Object> lMap = (Map<String, Object>) locObj;
                if (mobileLayout == null && lMap.get("mobile_layout_audit") instanceof Map) {
                    mobileLayout = (Map<String, Object>) lMap.get("mobile_layout_audit");
                }
                if (infra == null && lMap.get("infrastructure_and_security") instanceof Map) {
                    infra = (Map<String, Object>) lMap.get("infrastructure_and_security");
                }
            }
        }

        List<Map<String, String>> lighthouseRows = new ArrayList<>();
        if (psData != null && !psData.isEmpty()) {
            for (String strat : List.of("mobile", "desktop")) {
                Map<String, Object> st = (Map<String, Object>) psData.get(strat);
                if (st != null && "SUCCESS".equals(st.get("status"))) {
                    Map<String, Object> sc = (Map<String, Object>) st.get("scores");
                    Map<String, Object> m = (Map<String, Object>) st.get("metrics");
                    String device = "mobile".equals(strat) ? i18n.deviceMobile : i18n.deviceDesktop;
                    lighthouseRows.add(ReportTemplateGenerator.lighthouseRow(
                            device,
                            String.valueOf(((Number) sc.getOrDefault("performance", 0)).intValue()),
                            String.valueOf(((Number) sc.getOrDefault("accessibility", 0)).intValue()),
                            String.valueOf(((Number) sc.getOrDefault("best_practices", 0)).intValue()),
                            String.valueOf(((Number) sc.getOrDefault("seo", 0)).intValue()),
                            getMetricDisplay(m, "FCP"),
                            getMetricDisplay(m, "LCP"),
                            getMetricDisplay(m, "CLS")
                    ));
                }
            }
        }

        Map<String, Object> lead = aggregateLeadCapture(localeAudits);
        List<Map<String, Object>> uncaughtErrors = (List<Map<String, Object>>) finalReport.getOrDefault("uncaught_page_errors", List.of());
        List<Map<String, Object>> failedNetwork = (List<Map<String, Object>>) finalReport.getOrDefault("failed_network_requests", List.of());

        List<Map<String, String>> checkRows = new ArrayList<>();
        boolean hasOverflow = mobileLayout != null && Boolean.TRUE.equals(mobileLayout.get("hasHorizontalOverflow"));
        if (mobileLayout != null) {
            long overflowPx = asLong(mobileLayout.get("overflowPx"), 0);
            List<Map<String, Object>> offenders = (List<Map<String, Object>>) mobileLayout.getOrDefault("offenders", List.of());
            String offenderHint = offenders.isEmpty() ? "" : ReportFindingsCatalog.tr(i18n.lang,
                    " Первый источник: " + offenders.get(0).get("selector") + ".",
                    " First source: " + offenders.get(0).get("selector") + ".",
                    " מקור ראשון: " + offenders.get(0).get("selector") + ".");
            checkRows.add(ReportTemplateGenerator.checkRow(
                    i18n.checkOverflow,
                    hasOverflow
                            ? ReportFindingsCatalog.tr(i18n.lang,
                            "Контент выходит за границы экрана на " + overflowPx + "px." + offenderHint,
                            "Content overflows by " + overflowPx + "px." + offenderHint,
                            "תוכן חורג ב-" + overflowPx + "px." + offenderHint)
                            : ReportFindingsCatalog.tr(i18n.lang,
                            "Идеально подогнано под экран смартфона (0px перелива)",
                            "Fits smartphone viewport (0px overflow)",
                            "מותאם למסך סמארטפון (0px חריגה)"),
                    hasOverflow ? "bad" : "good",
                    hasOverflow ? i18n.statusCritical : i18n.statusExcellent,
                    "overflow"
            ));
        }
        if (LocalePresence.hebrewActive(finalReport)) {
            Map<String, Object> heAudit = localeAudits.get("he") instanceof Map
                    ? (Map<String, Object>) localeAudits.get("he")
                    : (Map<String, Object>) localeAudits.get("iw");
            Map<String, Object> rtl = heAudit == null ? null : (Map<String, Object>) heAudit.get("rtl_audit");
            if (rtl != null) {
                boolean isRtl = Boolean.TRUE.equals(rtl.get("isRtlDeclared"));
                checkRows.add(ReportTemplateGenerator.checkRow(
                        i18n.checkRtl,
                        isRtl
                                ? ReportFindingsCatalog.tr(i18n.lang,
                                "Направление rtl активно, заголовки выровнены справа (text-align: "
                                        + rtl.getOrDefault("h1TextAlign", "n/a") + ")",
                                "RTL active, headings aligned right (text-align: "
                                        + rtl.getOrDefault("h1TextAlign", "n/a") + ")",
                                "RTL פעיל, כותרות מימין (text-align: "
                                        + rtl.getOrDefault("h1TextAlign", "n/a") + ")")
                                : ReportFindingsCatalog.tr(i18n.lang,
                                "Отсутствует dir=\"rtl\": иврит выводится в левостороннем макете",
                                "Missing dir=\"rtl\": Hebrew in LTR layout",
                                "חסר dir=\"rtl\": עברית בממשק LTR"),
                        isRtl ? "good" : "bad",
                        isRtl ? i18n.statusNorm : i18n.statusCritical,
                        "rtl"
                ));
            }
        }
        if (lead != null) {
            int formsCount = (int) asLong(lead.get("formsCount"), 0);
            boolean hasEmail = Boolean.TRUE.equals(lead.get("hasEmailField"));
            boolean hasPhone = Boolean.TRUE.equals(lead.get("hasPhoneField"));
            boolean hasSubmit = Boolean.TRUE.equals(lead.get("hasSubmitButton"));
            boolean formsOk = formsCount > 0 && hasSubmit && (hasEmail || hasPhone);
            boolean isProtected = Boolean.TRUE.equals(lead.get("isProtected"));
            boolean homeProtected = isProtected;
            List<String> providers = (List<String>) lead.getOrDefault("providers", List.of());
            boolean instantChannel = Boolean.TRUE.equals(lead.get("hasInstantContactChannel"));
            boolean hasChat = Boolean.TRUE.equals(lead.get("hasChatWidget"));
            List<String> messengers = (List<String>) lead.getOrDefault("messengerLinks", List.of());
            List<String> messengerWidgets = (List<String>) lead.getOrDefault("messengerWidgets", List.of());
            // A widget without a link yet is named by its label: "WhatsApp (GetButton.io)" (report 291)
            String messengerLabel = messengers.isEmpty() && !messengerWidgets.isEmpty()
                    ? String.join(", ", messengerWidgets)
                    : "WhatsApp/Telegram (" + messengers.size() + ")";
            // Diagnostic/Pro: no form on the homepage but lead forms on funnel pages is a working path,
            // not "no forms found" (same rule as the scale and the "Путь к заявке" block)
            Map<String, Object> funnelLead = funnelLeadForms(finalReport.get("agent_browse") instanceof Map
                    ? (Map<String, Object>) finalReport.get("agent_browse") : null);
            boolean formsOnFunnelOnly = formsCount == 0 && (int) funnelLead.get("forms") > 0;
            if (formsOnFunnelOnly) {
                formsOk = true;
                isProtected = Boolean.TRUE.equals(funnelLead.get("allProtected"));
            }
            if (Boolean.TRUE.equals(funnelLead.get("instant"))) instantChannel = true;
            int effectiveForms = formsCount + (formsOnFunnelOnly ? (int) funnelLead.get("forms") : 0);
            // Only a "check your site" form: the contact and its anti-spam sit on the next step.
            // Free does not open it ("not checked", AUD-231); Diagnostic/Pro submit the form once and
            // judge the step that opens (entry_step), "not checked" only when it was not recognised
            boolean hasEntryForm = asLong(lead.get("entryFormsCount"), 0) > 0;
            boolean entryOnly = effectiveForms == 0 && hasEntryForm;
            // The step behind the start form is judged even when funnel pages have other lead forms:
            // myblindspot.eu Pro hid its open sign-up behind the /whitepaper form
            Map<String, Object> entryStep = hasEntryForm ? entryStep(finalReport) : null;
            String entryStatus = entryOnly ? entryStepStatus(entryStep, isProtected)
                    : entryStep != null ? entryStepStatus(entryStep, homeProtected) : null;

            StringBuilder leadDetail = new StringBuilder();
            int homeForms = (int) funnelLead.get("homeForms");
            List<String> funnelPages = (List<String>) funnelLead.get("pages");
            if (formsOnFunnelOnly && homeForms > 0) {
                String trigger = String.valueOf(funnelLead.get("homeTrigger")).trim();
                leadDetail.append(trigger.isEmpty()
                        ? ReportFindingsCatalog.tr(i18n.lang, "Форма на главной: ", "Homepage form: ", "טופס בעמוד הבית: ") + homeForms
                        : ReportFindingsCatalog.tr(i18n.lang,
                        "Форма на главной открывается по кнопке «" + trigger + "»",
                        "The homepage form opens from the «" + trigger + "» button",
                        "הטופס בעמוד הבית נפתח מהכפתור «" + trigger + "»"));
                if (!funnelPages.isEmpty()) {
                    leadDetail.append(ReportFindingsCatalog.tr(i18n.lang, "; на страницах воронки: ",
                            "; on funnel pages: ", "; בדפי המשפך: ")).append(String.join(", ", funnelPages));
                }
            } else if (formsOnFunnelOnly) {
                leadDetail.append(hasEntryForm
                        ? ReportFindingsCatalog.tr(i18n.lang,
                        "На главной лид-формы нет (только форма запуска); лид-формы на страницах воронки: ",
                        "No lead form on the homepage (only the start form); lead forms on funnel pages: ",
                        "אין טופס ליד בעמוד הבית (רק טופס ההפעלה); טפסי ליד בדפי המשפך: ")
                        : ReportFindingsCatalog.tr(i18n.lang,
                        "На главной форм нет; лид-формы на страницах воронки: ",
                        "No form on the homepage; lead forms on funnel pages: ",
                        "אין טופס בעמוד הבית; טפסי ליד בדפי המשפך: "))
                        .append(String.join(", ", funnelPages));
            } else if (entryOnly && entryStep != null) {
                leadDetail.append(entryStepDetail(entryStep, providers, i18n.lang));
            } else if (entryOnly) {
                leadDetail.append(ReportFindingsCatalog.tr(i18n.lang,
                        "Форма запуска на главной (поле адреса сайта) — вход в воронку, контакт запрашивается на следующем шаге (регистрация или вход)",
                        "Homepage start form (site address field) is the funnel entry; the contact is asked on the next step (sign-up or sign-in)",
                        "טופס הפעלה בעמוד הבית (שדה כתובת אתר) — כניסה למשפך; פרטי הקשר נדרשים בשלב הבא (הרשמה או התחברות)"));
            } else if (formsCount == 0) {
                leadDetail.append(ReportFindingsCatalog.tr(i18n.lang, "Формы не найдены", "No forms found", "לא נמצאו טפסים"));
            } else {
                leadDetail.append(ReportFindingsCatalog.tr(i18n.lang, "Форм: ", "Forms: ", "טפסים: ")).append(formsCount);
                if (Boolean.TRUE.equals(lead.get("openedFromTrigger"))) {
                    leadDetail.append(ReportFindingsCatalog.tr(i18n.lang, " (по кнопке)", " (via button)", " (בכפתור)"));
                }
                leadDetail.append(ReportFindingsCatalog.tr(i18n.lang, ". Email: ", ". Email: ", ". Email: "))
                        .append(yesNo(hasEmail, i18n))
                        .append(ReportFindingsCatalog.tr(i18n.lang, ", телефон: ", ", phone: ", ", טלפון: "))
                        .append(yesNo(hasPhone, i18n))
                        .append(ReportFindingsCatalog.tr(i18n.lang, ", submit: ", ", submit: ", ", submit: "))
                        .append(yesNo(hasSubmit, i18n));
            }
            // The step detail already names its anti-spam
            if (!entryOnly || entryStep == null) leadDetail.append(ReportFindingsCatalog.tr(i18n.lang, ". Антиспам: ", ". Anti-spam: ", ". אנטי-ספאם: "))
                    .append(entryOnly
                            ? ReportFindingsCatalog.tr(i18n.lang, "не проверен — он нужен на шаге с контактом",
                            "not checked — it belongs on the contact step", "לא נבדק — הוא נדרש בשלב פרטי הקשר")
                            : isProtected
                            ? (formsOnFunnelOnly
                            ? ReportFindingsCatalog.tr(i18n.lang, "есть на страницах с формами", "present on the form pages", "קיים בדפים עם טפסים")
                            : String.join(", ", providers))
                            : ReportFindingsCatalog.tr(i18n.lang, "не обнаружен", "not detected", "לא זוהה"));
            if (!entryOnly && entryStep != null) {
                leadDetail.append(". ").append(entryStepDetail(entryStep, providers, i18n.lang));
            }
            if (instantChannel) {
                leadDetail.append(hasChat
                        ? ReportFindingsCatalog.tr(i18n.lang,
                        ". Мгновенный канал: чат " + lead.getOrDefault("chatWidgetSignature", "widget"),
                        ". Instant channel: chat " + lead.getOrDefault("chatWidgetSignature", "widget"),
                        ". ערוץ מיידי: צ'אט " + lead.getOrDefault("chatWidgetSignature", "widget"))
                        : ReportFindingsCatalog.tr(i18n.lang,
                        ". Мгновенный канал: " + messengerLabel,
                        ". Instant channel: " + messengerLabel,
                        ". ערוץ מיידי: " + messengerLabel));
            } else {
                leadDetail.append(ReportFindingsCatalog.tr(i18n.lang, ". Мгновенный канал: нет",
                        ". Instant channel: none", ". ערוץ מיידי: אין"));
            }

            // No form but a messenger or chat still takes leads: needs attention, not critical
            // (matches the "Lead path" block and ReportFindingsCatalog, AUD-226)
            String formsStatus = formsOk && isProtected ? "good"
                    : effectiveForms == 0 ? (instantChannel ? "warn" : "bad")
                    : (isProtected ? "warn" : "bad");
            // Lead forms and a start form together: the worse of the two decides
            boolean entryWorse = !entryOnly && entryStatus != null && statusRank(entryStatus) > statusRank(formsStatus);
            String leadStatus = entryOnly ? entryStatus : entryWorse ? entryStatus : formsStatus;
            String leadLabel = "na".equals(leadStatus)
                    ? ReportFindingsCatalog.tr(i18n.lang, "Не проверено", "Not checked", "לא נבדק")
                    : "good".equals(leadStatus) ? i18n.statusWorks
                    : "warn".equals(leadStatus) ? i18n.statusNeedsAttention : i18n.statusCritical;
            Map<String, String> leadRow = ReportTemplateGenerator.checkRow(
                    i18n.checkLead,
                    leadDetail.toString(),
                    leadStatus,
                    leadLabel,
                    "lead"
            );
            // Picks the recommendation text: one case, not "if no form … / if a form …"
            leadRow.put("rec_variant", entryOnly || entryWorse ? entryRecVariant(entryStep, entryStatus)
                    : effectiveForms == 0 ? "no_form" : (isProtected ? "form_fields" : "unprotected"));
            checkRows.add(leadRow);
        }
        appendAiVisibilityCheckRows(checkRows, aiVisibility, infra, i18n);
        if (infra != null) {
            boolean hasHttps = Boolean.TRUE.equals(infra.get("is_https"));
            int headersPresent = (int) asLong(infra.get("security_headers_present"), 0);
            List<String> missingHeaders = (List<String>) infra.getOrDefault("security_headers_missing", List.of());
            String headerStatus = hasHttps && headersPresent >= 5 ? "good"
                    : (hasHttps ? "warn" : "bad");
            String secDetail = hasHttps
                    ? ReportFindingsCatalog.tr(i18n.lang, "HTTPS активен", "HTTPS active", "HTTPS פעיל")
                    : ReportFindingsCatalog.tr(i18n.lang, "Незащищённое HTTP", "Insecure HTTP", "HTTP לא מאובטח");
            secDetail += ReportFindingsCatalog.tr(i18n.lang, "; заголовки ", "; headers ", "; כותרות ")
                    + headersPresent + "/" + SECURITY_HEADERS.size();
            if (!missingHeaders.isEmpty()) {
                secDetail += ReportFindingsCatalog.tr(i18n.lang, " (нет: ", " (missing: ", " (חסר: ")
                        + String.join(", ", missingHeaders) + ")";
            }
            Map<String, String> httpsRow = ReportTemplateGenerator.checkRow(
                    i18n.checkHttps,
                    secDetail,
                    headerStatus,
                    headersPresent >= 5 && hasHttps ? i18n.statusSecured
                            : (hasHttps ? i18n.statusNeedsAttention : i18n.statusDanger),
                    "https"
            );
            // The recommendation lists exactly the missing headers (AUD-227 offered X-Frame-Options
            // the site had and skipped the missing HSTS)
            httpsRow.put("rec_variant", String.join(",", missingHeaders));
            checkRows.add(httpsRow);
        } else if (targetUrl != null && targetUrl.startsWith("https://")) {
            checkRows.add(ReportTemplateGenerator.checkRow(
                    i18n.checkHttps,
                    ReportFindingsCatalog.tr(i18n.lang,
                            "Целевой URL использует HTTPS",
                            "Target URL uses HTTPS",
                            "כתובת היעד משתמשת ב-HTTPS"),
                    "good",
                    i18n.statusSecured,
                    "https"
            ));
        }
        boolean runtimeClean = uncaughtErrors.isEmpty() && failedNetwork.isEmpty();
        // Diagnostic/Pro name what failed (status + full URL, host included: AUD-229 was a third-party
        // CDN 403); Free keeps the counts only (product decision 2026-10-27)
        List<String> failedSamples = new ArrayList<>();
        for (Map<String, Object> req : failedNetwork) {
            if (failedSamples.size() == 3) break;
            String url = String.valueOf(req.getOrDefault("url", ""));
            if (url.length() > 120) url = url.substring(0, 117) + "…";
            int hits = (int) asLong(req.get("hits"), 1);
            failedSamples.add(req.get("status") + " " + url + (hits > 1 ? " ×" + hits : ""));
        }
        List<String> jsSamples = new ArrayList<>();
        for (Map<String, Object> err : uncaughtErrors) {
            if (jsSamples.size() == 2) break;
            String msg = String.valueOf(err.getOrDefault("error", "")).split("\\R", 2)[0];
            if (msg.length() > 120) msg = msg.substring(0, 117) + "…";
            if (!msg.isBlank()) jsSamples.add(msg);
        }
        Map<String, String> runtimeRow = ReportTemplateGenerator.checkRow(
                i18n.checkRuntime,
                runtimeClean
                        ? ReportFindingsCatalog.tr(i18n.lang,
                        "Падений JavaScript и ответов 4xx/5xx не зафиксировано",
                        "No JS crashes or 4xx/5xx responses recorded",
                        "לא נרשמו קריסות JS או תגובות 4xx/5xx")
                        : ReportFindingsCatalog.tr(i18n.lang,
                        "JS-исключений: " + uncaughtErrors.size() + ", уникальных 4xx/5xx: " + failedNetwork.size(),
                        "JS exceptions: " + uncaughtErrors.size() + ", unique 4xx/5xx: " + failedNetwork.size(),
                        "שגיאות JS: " + uncaughtErrors.size() + ", 4xx/5xx ייחודיים: " + failedNetwork.size()),
                runtimeClean ? "good" : (uncaughtErrors.isEmpty() ? "warn" : "bad"),
                runtimeClean ? i18n.statusStable
                        : (uncaughtErrors.isEmpty() ? i18n.statusNeedsAttention : i18n.statusCritical),
                "runtime"
        );
        if (!runtimeClean) {
            StringBuilder paid = new StringBuilder(runtimeRow.get("result"));
            if (!failedSamples.isEmpty()) {
                paid.append(ReportFindingsCatalog.tr(i18n.lang, ". Запросы: ", ". Requests: ", ". בקשות: "))
                        .append(String.join("; ", failedSamples));
            }
            if (!jsSamples.isEmpty()) {
                paid.append(ReportFindingsCatalog.tr(i18n.lang, ". JS: ", ". JS: ", ". JS: "))
                        .append(String.join("; ", jsSamples));
            }
            runtimeRow.put("result_paid", paid.toString());
            runtimeRow.put("rec_variant_paid", String.join("\n", failedSamples));
        }
        checkRows.add(runtimeRow);

        Map<String, Object> agentBrowse = (Map<String, Object>) finalReport.get("agent_browse");
        int pagesVisited = agentBrowse == null ? 0 : (int) asLong(agentBrowse.get("pages_visited"), 0);
        int pagesOk = agentBrowse == null ? 0 : (int) asLong(agentBrowse.get("pages_ok"), pagesVisited);
        int pagesBroken = agentBrowse == null ? 0 : (int) asLong(agentBrowse.get("pages_broken"), 0);

        List<Map<String, String>> fullSignals = ReportFullSignals.expand(
                checkRows, finalReport, i18n, locales, A44Tier.PRO.pageCap);
        ReportScopeOfWork.Stats scope = ReportScopeOfWork.Stats.from(
                finalReport, locales, ReportTemplateGenerator.displayHost(targetUrl));
        if (checkRows != null && !checkRows.isEmpty()) {
            scope = scope.withCounts(checkRows.size(), fullSignals.size());
        }

        return new AuditReportView(
                i18n,
                targetUrl,
                ReportTemplateGenerator.displayHost(targetUrl),
                dateStr,
                String.join(", ", locales).toUpperCase(),
                overallScore,
                grade,
                speedScore,
                seoScore,
                leadScore,
                secScore,
                aiVisScore,
                pagesVisited,
                pagesOk,
                pagesBroken,
                topV,
                lighthouseRows,
                checkRows,
                fullSignals,
                scope,
                parseGeminiFunnel(finalReport)
        );
    }

    private static String generateHtmlReport(Map<String, Object> finalReport, String targetUrl, List<String> locales, boolean commercialProposal) {
        AuditReportView view = buildReportView(finalReport, targetUrl, locales);
        return ReportTemplateGenerator.buildAuditHtml(
                view.targetUrl,
                view.dateStr,
                view.localesStr,
                view.overallScore,
                view.grade,
                view.speedScore,
                view.seoScore,
                view.leadScore,
                view.secScore,
                view.aiVisScore,
                view.topVulnerabilities,
                view.lighthouseRows,
                view.checkRows,
                view.i18n,
                commercialProposal,
                view.scope
        );
    }

    /** AI Visibility rows — condensed; indexing folded into robots line when infra present. */
    @SuppressWarnings("unchecked")
    private static void appendAiVisibilityCheckRows(
            List<Map<String, String>> checkRows,
            Map<String, Object> aiVisibility,
            Map<String, Object> infra,
            AuditReportI18n i18n) {
        if (aiVisibility == null) return;

        Map<String, Object> llms = aiVisibility.get("llms_txt") instanceof Map
                ? (Map<String, Object>) aiVisibility.get("llms_txt") : Map.of();
        Map<String, Object> mcp = aiVisibility.get("mcp_manifest") instanceof Map
                ? (Map<String, Object>) aiVisibility.get("mcp_manifest") : Map.of();
        Map<String, Object> about = aiVisibility.get("about_page") instanceof Map
                ? (Map<String, Object>) aiVisibility.get("about_page") : Map.of();
        Map<String, Object> robotsAi = aiVisibility.get("robots_ai") instanceof Map
                ? (Map<String, Object>) aiVisibility.get("robots_ai") : Map.of();
        Map<String, Object> dom = aiVisibility.get("dom") instanceof Map
                ? (Map<String, Object>) aiVisibility.get("dom") : Map.of();

        boolean llmsOk = Boolean.TRUE.equals(llms.get("ok"));
        boolean mcpOk = Boolean.TRUE.equals(mcp.get("ok"));
        boolean discoveryOk = llmsOk && mcpOk;
        checkRows.add(ReportTemplateGenerator.checkRow(
                i18n.checkLlmsMcp,
                discoveryOk
                        ? "/llms.txt HTTP " + llms.getOrDefault("status", 200)
                          + "; /.well-known/mcp JSON OK"
                        : "llms: " + (llmsOk ? "OK" : llms.getOrDefault("status", "fail"))
                          + "; MCP: " + (mcpOk ? "OK" : mcp.getOrDefault("status", "fail")),
                discoveryOk ? "good" : "warn",
                discoveryOk ? i18n.statusOk : i18n.statusNeedsAttention,
                "llms"
        ));

        boolean orgOk = Boolean.TRUE.equals(dom.get("organization_schema"));
        boolean aboutOk = Boolean.TRUE.equals(about.get("ok"));
        boolean brandOk = orgOk && aboutOk;
        checkRows.add(ReportTemplateGenerator.checkRow(
                i18n.checkBrand,
                brandOk
                        ? ReportFindingsCatalog.tr(i18n.lang,
                        "Organization schema на главной; /about HTTP " + about.getOrDefault("status", 200),
                        "Organization schema on homepage; /about HTTP " + about.getOrDefault("status", 200),
                        "Organization schema בעמוד הראשי; /about HTTP " + about.getOrDefault("status", 200))
                        : ReportFindingsCatalog.tr(i18n.lang,
                        "Отсутствует: " + missingList(orgOk ? null : "Organization schema", aboutOk ? null : "/about"),
                        "Missing: " + missingList(orgOk ? null : "Organization schema", aboutOk ? null : "/about"),
                        "חסר: " + missingList(orgOk ? null : "Organization schema", aboutOk ? null : "/about")),
                brandOk ? "good" : (orgOk || aboutOk ? "warn" : "bad"),
                brandOk ? i18n.statusOk : (orgOk || aboutOk ? i18n.statusPartial : i18n.statusCritical),
                "brand"
        ));

        boolean severeBlock = Boolean.TRUE.equals(robotsAi.get("severe_block"));
        List<String> allowed = robotsAi.get("allowed_bots") instanceof List
                ? (List<String>) robotsAi.get("allowed_bots") : List.of();
        boolean hasRobots = infra != null && Boolean.TRUE.equals(infra.get("has_robots_txt"));
        boolean hasSitemap = infra != null && Boolean.TRUE.equals(infra.get("has_sitemap_xml"));
        String robotsDetail;
        if (severeBlock) {
            Object blockedBots = robotsAi.getOrDefault("answer_blocked_bots", List.of());
            robotsDetail = ReportFindingsCatalog.tr(i18n.lang,
                    "Disallow: / для ботов AI-поиска и ответов: " + blockedBots,
                    "Disallow: / for AI search and answer bots: " + blockedBots,
                    "Disallow: / לבוטי חיפוש ותשובות AI: " + blockedBots);
        } else {
            String allowSuffix = allowed.isEmpty() ? "" : ": " + String.join(", ", allowed);
            robotsDetail = ReportFindingsCatalog.tr(i18n.lang,
                    "Allow для AI-ботов" + allowSuffix,
                    "Allow for AI bots" + allowSuffix,
                    "Allow לבוטי AI" + allowSuffix);
        }
        robotsDetail += trainingBlockNote(robotsAi, i18n.lang);
        if (infra != null) {
            // 200 with HTML (a redirect to the homepage) is no robots.txt, not "robots.txt: 200" (AUD-230)
            Object robotsStatus = infra.getOrDefault("robots_txt_status", "err");
            robotsDetail += "; robots.txt: " + (hasRobots ? "200 OK"
                    : "200".equals(String.valueOf(robotsStatus))
                    ? ReportFindingsCatalog.tr(i18n.lang, "нет (вместо файла отдаётся HTML-страница)",
                    "missing (an HTML page is served instead)", "חסר (מוגש דף HTML במקום הקובץ)")
                    : robotsStatus);
            robotsDetail += "; sitemap: " + (hasSitemap
                    ? "200 OK, " + infra.getOrDefault("sitemap_urls_count", 0) + " URL"
                    : infra.getOrDefault("sitemap_xml_status", "err"));
        }
        boolean robotsOk = !severeBlock && (infra == null || (hasRobots && hasSitemap));
        Map<String, Object> vercelL1 = nestedMap(aiVisibility, "vercel_level1");
        Map<String, Object> l1Signals = nestedMap(vercelL1, "content_signals");
        if (Boolean.TRUE.equals(l1Signals.get("present")) && l1Signals.get("signals") != null) {
            robotsDetail += "; Content-Signal: " + l1Signals.get("signals");
        }
        checkRows.add(ReportTemplateGenerator.checkRow(
                i18n.checkRobotsAi,
                robotsDetail,
                severeBlock ? "bad" : (robotsOk ? "good" : "warn"),
                severeBlock ? i18n.statusCritical : (robotsOk ? i18n.statusOk : i18n.statusNeedsAttention),
                "robots"
        ));

        boolean dataLayer = gaSignal(dom);
        boolean consentStub = Boolean.TRUE.equals(dom.get("gtag_consent_stub"));
        boolean gaOk = dataLayer && consentStub;
        checkRows.add(ReportTemplateGenerator.checkRow(
                i18n.checkGa4,
                gaOk
                        ? ReportFindingsCatalog.tr(i18n.lang,
                        // The default may come from an app bundle, not <head> (AUD-231), so no "in head" claim;
                        // no English "stub" inside RU/HE text (MI-003)
                        "dataLayer + Consent Mode по умолчанию (GA4: "
                                + (Boolean.TRUE.equals(dom.get("ga4_id_present")) ? "найден G- ID" : "G- ID не найден") + ")",
                        "dataLayer + Consent Mode default (GA4: "
                                + (Boolean.TRUE.equals(dom.get("ga4_id_present")) ? "G- ID found" : "no G- ID") + ")",
                        "dataLayer + Consent Mode כברירת מחדל (GA4: "
                                + (Boolean.TRUE.equals(dom.get("ga4_id_present")) ? "נמצא G- ID" : "לא נמצא G- ID") + ")")
                        : dataLayer
                                ? ReportFindingsCatalog.tr(i18n.lang,
                                "GA4 / dataLayer есть, Consent Mode по умолчанию задан не полностью",
                                "GA4 / dataLayer present, Consent Mode default incomplete",
                                "GA4 / dataLayer קיים, ברירת המחדל של Consent Mode חלקית")
                                : ReportFindingsCatalog.tr(i18n.lang,
                                "Нет сигналов dataLayer / gtag consent",
                                "No dataLayer / gtag consent signals",
                                "אין אותות dataLayer / gtag consent"),
                gaOk ? "good" : (dataLayer ? "warn" : "bad"),
                gaOk ? i18n.statusOk : (dataLayer ? i18n.statusPartial : i18n.statusCritical),
                "ga4"
        ));

        if (!vercelL1.isEmpty()) {
            Map<String, Object> l1Crawler = nestedMap(vercelL1, "ai_crawler_rules");
            Map<String, Object> l1Markdown = nestedMap(vercelL1, "markdown_negotiation");
            Map<String, Object> l1Sitemap = nestedMap(vercelL1, "sitemap");
            boolean crawlerOk = Boolean.TRUE.equals(l1Crawler.get("ok"));
            boolean signalsOk = Boolean.TRUE.equals(l1Signals.get("ok"));
            boolean l1Severe = Boolean.TRUE.equals(l1Crawler.get("severe_block"));
            String signalsStatus = l1Severe ? "bad" : (crawlerOk && signalsOk ? "good" : "warn");
            String signalsLabel = l1Severe ? i18n.statusCritical
                    : (crawlerOk && signalsOk ? i18n.statusOk : i18n.statusNeedsAttention);
            String signalsDetail;
            if (l1Severe) {
                Object answerBlocked = robotsAi.getOrDefault("answer_blocked_bots", List.of());
                signalsDetail = ReportFindingsCatalog.tr(i18n.lang,
                        "Disallow: / для ботов AI-поиска и ответов: " + answerBlocked,
                        "Disallow: / for AI search and answer bots: " + answerBlocked,
                        "Disallow: / לבוטי חיפוש ותשובות AI: " + answerBlocked);
            } else if (signalsOk) {
                signalsDetail = ReportFindingsCatalog.tr(i18n.lang,
                        "Content-Signal: " + l1Signals.getOrDefault("signals", Map.of()) + "; AI-поиск: Allow",
                        "Content-Signal: " + l1Signals.getOrDefault("signals", Map.of()) + "; AI search: Allow",
                        "Content-Signal: " + l1Signals.getOrDefault("signals", Map.of()) + "; חיפוש AI: Allow")
                        + trainingBlockNote(robotsAi, i18n.lang);
            } else {
                signalsDetail = ReportFindingsCatalog.tr(i18n.lang,
                        "Нет Content-Signal в robots.txt (агенты не знают, можно ли цитировать / обучать)",
                        "No Content-Signal in robots.txt (agents cannot tell cite vs train)",
                        "אין Content-Signal ב-robots.txt (סוכנים לא יודעים אם לצטט או לאמן)");
            }
            checkRows.add(ReportTemplateGenerator.checkRow(
                    ReportFindingsCatalog.tr(i18n.lang,
                            "Content Signals и правила AI-ботов",
                            "Content Signals + AI crawler rules",
                            "Content Signals וכללי בוטי AI"),
                    signalsDetail,
                    signalsStatus,
                    signalsLabel,
                    "content_signals"
            ));

            boolean sitemapOk = Boolean.TRUE.equals(l1Sitemap.get("ok"));
            boolean mdOk = Boolean.TRUE.equals(l1Markdown.get("ok"));
            boolean browserBroken = Boolean.TRUE.equals(l1Markdown.get("browser_broken"));
            String mdStatus = (sitemapOk && mdOk) ? "good"
                    : ((!sitemapOk && !mdOk) || browserBroken ? "bad" : "warn");
            String mdLabel = "good".equals(mdStatus) ? i18n.statusOk
                    : ("bad".equals(mdStatus) ? i18n.statusCritical : i18n.statusNeedsAttention);
            String mdDetail;
            if (browserBroken) {
                mdDetail = ReportFindingsCatalog.tr(i18n.lang,
                        "Критично: Accept: text/html отдаёт markdown — сломан браузерный просмотр",
                        "Critical: Accept: text/html serves markdown — browsers are broken",
                        "קריטי: Accept: text/html מחזיר markdown — הדפדפן נשבר");
            } else if (sitemapOk && mdOk) {
                mdDetail = ReportFindingsCatalog.tr(i18n.lang,
                        "text/markdown по Accept + sitemap для агентов ("
                                + l1Sitemap.getOrDefault("loc_count", 0) + " URL)",
                        "text/markdown on Accept + agent sitemap ("
                                + l1Sitemap.getOrDefault("loc_count", 0) + " URLs)",
                        "text/markdown לפי Accept + sitemap לסוכנים ("
                                + l1Sitemap.getOrDefault("loc_count", 0) + " URL)");
            } else {
                List<String> missing = new ArrayList<>();
                if (!mdOk) {
                    missing.add(ReportFindingsCatalog.tr(i18n.lang,
                            "нет markdown negotiation",
                            "no markdown negotiation",
                            "אין markdown negotiation"));
                }
                if (!sitemapOk) {
                    missing.add(ReportFindingsCatalog.tr(i18n.lang,
                            "нет Sitemap: для агентов",
                            "no agent Sitemap:",
                            "אין Sitemap: לסוכנים"));
                }
                mdDetail = String.join("; ", missing);
            }
            checkRows.add(ReportTemplateGenerator.checkRow(
                    ReportFindingsCatalog.tr(i18n.lang,
                            "Markdown negotiation и sitemap для агентов",
                            "Markdown negotiation + agent sitemap",
                            "Markdown negotiation ו-sitemap לסוכנים"),
                    mdDetail,
                    mdStatus,
                    mdLabel,
                    "markdown_neg"
            ));
        }
    }

    @SuppressWarnings("unchecked")
    private static Map<String, Object> calculateExecutiveScorecard(
            Map<String, Object> report, String targetUrl, List<String> locales, String reportLang) {
        Map<String, Object> scorecard = new LinkedHashMap<>();
        locales = LocalePresence.forReport(locales, report);

        Map<String, Object> psData = (Map<String, Object>) report.get("pagespeed_insights");
        Map<String, Object> mobilePs = psData != null ? (Map<String, Object>) psData.get("mobile") : null;
        Map<String, Object> desktopPs = psData != null ? (Map<String, Object>) psData.get("desktop") : null;
        Map<String, Object> mobileScores = mobilePs != null ? (Map<String, Object>) mobilePs.get("scores") : null;
        if (mobileScores == null && desktopPs != null) {
            mobileScores = (Map<String, Object>) desktopPs.get("scores");
        }
        Map<String, Object> mobileLayout = (Map<String, Object>) report.get("mobile_layout_audit");
        Map<String, Object> infra = (Map<String, Object>) report.get("infrastructure_and_security");
        List<Map<String, Object>> failedNetwork = (List<Map<String, Object>>) report.getOrDefault("failed_network_requests", List.of());
        List<Map<String, Object>> uncaughtErrors = (List<Map<String, Object>>) report.getOrDefault("uncaught_page_errors", List.of());
        Map<String, Object> localeAudits = (Map<String, Object>) report.getOrDefault("audits_by_locale", Map.of());
        if (mobileLayout == null || infra == null) {
            for (Object locObj : localeAudits.values()) {
                if (!(locObj instanceof Map)) continue;
                Map<String, Object> lMap = (Map<String, Object>) locObj;
                if (mobileLayout == null && lMap.get("mobile_layout_audit") instanceof Map) {
                    mobileLayout = (Map<String, Object>) lMap.get("mobile_layout_audit");
                }
                if (infra == null && lMap.get("infrastructure_and_security") instanceof Map) {
                    infra = (Map<String, Object>) lMap.get("infrastructure_and_security");
                }
            }
        }

        Map<String, Object> mobileMetrics = mobilePs != null ? (Map<String, Object>) mobilePs.get("metrics") : null;
        Map<String, Object> lead = aggregateLeadCapture(localeAudits);
        Map<String, Object> primaryLocale = primaryLocaleAudit(localeAudits, locales);
        Map<String, Object> primarySeo = primaryLocale == null ? null : (Map<String, Object>) primaryLocale.get("seo");
        Map<String, Object> primaryAssets = primaryLocale == null ? null : (Map<String, Object>) primaryLocale.get("seo_assets");

        boolean hasOverflow = mobileLayout != null && Boolean.TRUE.equals(mobileLayout.get("hasHorizontalOverflow"));
        long overflowPx = mobileLayout == null ? 0 : asLong(mobileLayout.get("overflowPx"), 0);
        String overflowSelector = null;
        if (mobileLayout != null) {
            List<Map<String, Object>> offenders = (List<Map<String, Object>>) mobileLayout.getOrDefault("offenders", List.of());
            if (!offenders.isEmpty()) {
                overflowSelector = String.valueOf(offenders.get(0).get("selector"));
            }
        }
        long ttfbMs = infra == null ? -1 : asLong(infra.get("ttfb_ms"), -1);
        int headersPresent = infra == null ? 0 : (int) asLong(infra.get("security_headers_present"), 0);
        List<String> missingHeaders = infra == null
                ? List.of()
                : (List<String>) infra.getOrDefault("security_headers_missing", List.of());
        boolean hasRobots = infra != null && Boolean.TRUE.equals(infra.get("has_robots_txt"));
        boolean hasSitemap = infra != null && Boolean.TRUE.equals(infra.get("has_sitemap_xml"));
        boolean isHttps = infra != null
                ? Boolean.TRUE.equals(infra.get("is_https"))
                : targetUrl != null && targetUrl.startsWith("https://");

        boolean hasForms = lead != null && asLong(lead.get("formsCount"), 0) > 0;
        boolean hasContactField = lead != null
                && (Boolean.TRUE.equals(lead.get("hasEmailField")) || Boolean.TRUE.equals(lead.get("hasPhoneField")));
        boolean hasSubmit = lead != null && Boolean.TRUE.equals(lead.get("hasSubmitButton"));
        boolean isProtected = lead != null && Boolean.TRUE.equals(lead.get("isProtected"));
        boolean hasInstantChannel = lead != null && Boolean.TRUE.equals(lead.get("hasInstantContactChannel"));
        // Diagnostic/Pro: a lead form on a funnel page (contact, order) counts like one on the homepage
        Map<String, Object> funnelLead = funnelLeadForms(report.get("agent_browse") instanceof Map
                ? (Map<String, Object>) report.get("agent_browse") : null);
        if (!hasForms && (int) funnelLead.get("forms") > 0) {
            hasForms = true;
            hasContactField = true;
            hasSubmit = true;
            isProtected = Boolean.TRUE.equals(funnelLead.get("allProtected"));
        }
        if (Boolean.TRUE.equals(funnelLead.get("instant"))) hasInstantChannel = true;
        // A start form leads to the contact step: a path, but its contact field and anti-spam are unknown
        boolean entryFormOnly = !hasForms && lead != null && asLong(lead.get("entryFormsCount"), 0) > 0;
        // Diagnostic/Pro opened that step: its contact field and anti-spam are known now
        Map<String, Object> entryStep = entryFormOnly ? entryStep(report) : null;
        // Findings judge that step even next to other lead forms (myblindspot.eu Pro: /whitepaper hid the sign-up)
        Map<String, Object> entryStepSeen = lead != null && asLong(lead.get("entryFormsCount"), 0) > 0
                ? entryStep(report) : null;
        boolean homeStartProtected = lead != null && Boolean.TRUE.equals(lead.get("isProtected"));
        boolean entryStepProtected = false;
        if (entryStepTakesContact(entryStep)) {
            hasContactField = true;
            entryStepProtected = Boolean.TRUE.equals(entryStep.get("isProtected"));
        }

        int mobilePerformance = mobileScores != null && mobileScores.containsKey("performance")
                ? ((Number) mobileScores.get("performance")).intValue()
                : 70;
        int speedScore = mobilePerformance;
        if (hasOverflow) speedScore -= 25;
        if (ttfbMs > 1500) speedScore -= 15;
        else if (ttfbMs > 600) speedScore -= 5;
        speedScore = clamp(speedScore, 10, 100);

        int leadScore = 35;
        if (hasForms || entryFormOnly) leadScore += 25;
        if (hasContactField) leadScore += 10;
        if (hasSubmit || entryFormOnly) leadScore += 5;
        // reCAPTCHA on a page with no form protects nothing (AUD-221 got +15 for zero forms)
        if ((isProtected && hasForms) || entryStepProtected) leadScore += 15;
        if (hasInstantChannel) leadScore += 10;
        // Broken JS blocks submit handlers, so runtime failures hit lead capture directly
        if (!uncaughtErrors.isEmpty()) leadScore -= 10;
        leadScore = clamp(leadScore, 10, 100);

        int seoScore = 65;
        if (mobileScores != null && mobileScores.containsKey("seo")) {
            seoScore = ((Number) mobileScores.get("seo")).intValue();
        }
        boolean hasOgImage = primarySeo != null && notBlank(primarySeo.get("ogImage"));
        boolean hasCanonical = primarySeo != null && notBlank(primarySeo.get("canonical"));
        List<Object> hreflangs = primaryAssets == null
                ? List.of()
                : (List<Object>) primaryAssets.getOrDefault("hreflangs", List.of());
        boolean hasFavicon = primaryAssets != null && notBlank(primaryAssets.get("favicon"));
        if (infra != null) {
            if (!hasRobots) seoScore -= 8;
            if (!hasSitemap) seoScore -= 10;
        }
        if (primarySeo != null && !hasOgImage) seoScore -= 8;
        if (primarySeo != null && !hasCanonical) seoScore -= 5;
        // hreflang is a gap only on a site that serves several languages (detected switcher /
        // alternates), not because the audit was ordered in en+ru+he (AUD-229: a Hebrew-only site)
        boolean multilingualSite = primaryAssets != null && primaryAssets.get("siteLanguages") instanceof List<?> siteLangs
                ? siteLangs.size() > 1
                : locales.size() > 1;
        if (multilingualSite && hreflangs.isEmpty()) seoScore -= 6;
        if (primaryAssets != null && !hasFavicon) seoScore -= 3;
        seoScore = clamp(seoScore, 10, 100);

        int secScore = isHttps ? 58 : 15;
        secScore += headersPresent * 7;
        if (!uncaughtErrors.isEmpty()) secScore -= 20;
        if (!failedNetwork.isEmpty()) secScore -= 10;
        if (ttfbMs > 1500) secScore -= 5;

        Map<String, Object> aiVisibility = report.get("ai_visibility") instanceof Map
                ? (Map<String, Object>) report.get("ai_visibility") : null;
        int aiVisScore = aiVisibility != null ? (int) asLong(aiVisibility.get("score"), 50) : 50;
        Map<String, Object> aiDom = aiVisibility != null && aiVisibility.get("dom") instanceof Map
                ? (Map<String, Object>) aiVisibility.get("dom") : null;
        Map<String, Object> aiLlms = aiVisibility != null && aiVisibility.get("llms_txt") instanceof Map
                ? (Map<String, Object>) aiVisibility.get("llms_txt") : null;
        Map<String, Object> aiMcp = aiVisibility != null && aiVisibility.get("mcp_manifest") instanceof Map
                ? (Map<String, Object>) aiVisibility.get("mcp_manifest") : null;
        Map<String, Object> aiRobots = aiVisibility != null && aiVisibility.get("robots_ai") instanceof Map
                ? (Map<String, Object>) aiVisibility.get("robots_ai") : null;
        Map<String, Object> aiAbout = aiVisibility != null && aiVisibility.get("about_page") instanceof Map
                ? (Map<String, Object>) aiVisibility.get("about_page") : null;
        Map<String, Object> aiVercel = aiVisibility != null && aiVisibility.get("vercel_level1") instanceof Map
                ? (Map<String, Object>) aiVisibility.get("vercel_level1") : null;
        boolean aiVercelApplies = aiVercel != null && !aiVercel.isEmpty();
        Map<String, Object> aiL1Signals = nestedMap(aiVercel, "content_signals");
        Map<String, Object> aiL1Markdown = nestedMap(aiVercel, "markdown_negotiation");
        Map<String, Object> aiL1Sitemap = nestedMap(aiVercel, "sitemap");
        boolean aiContentSignalsOk = !aiVercelApplies || Boolean.TRUE.equals(aiL1Signals.get("ok"));
        boolean aiMarkdownNegOk = !aiVercelApplies || Boolean.TRUE.equals(aiL1Markdown.get("ok"));
        boolean aiSitemapAgentOk = !aiVercelApplies || Boolean.TRUE.equals(aiL1Sitemap.get("ok"));
        aiVisScore = clamp(aiVisScore, 10, 100);

        Map<String, Object> agentBrowse = report.get("agent_browse") instanceof Map
                ? (Map<String, Object>) report.get("agent_browse") : null;
        int agentBroken = agentBrowse == null ? 0 : (int) asLong(agentBrowse.get("pages_broken"), 0);
        int agentVisited = agentBrowse == null ? 0 : (int) asLong(agentBrowse.get("pages_visited"), 0);
        int agentCtaInner = agentBrowse == null ? 0 : (int) asLong(agentBrowse.get("inner_pages_with_cta"), 0);
        int agentCandidates = agentBrowse == null ? 0 : (int) asLong(agentBrowse.get("candidates_total"), 0);
        if (agentBroken > 0) {
            seoScore -= Math.min(15, agentBroken * 8);
            leadScore -= 5;
        }
        if (agentVisited > 1 && agentCtaInner == 0 && !hasInstantChannel) {
            leadScore -= 8;
        }
        if (agentBrowse != null && Boolean.TRUE.equals(agentBrowse.get("shallow_site"))) {
            seoScore -= 4;
        }

        secScore = clamp(secScore, 10, 100);
        leadScore = clamp(leadScore, 10, 100);
        seoScore = clamp(seoScore, 10, 100);

        int overallScore = (int) Math.round(
                speedScore * 0.27 + leadScore * 0.22 + seoScore * 0.22 + secScore * 0.18 + aiVisScore * 0.11);
        String grade = switch (overallScore / 10) {
            case 10, 9 -> "A+";
            case 8 -> "A";
            case 7 -> "B";
            case 6 -> "C";
            case 5 -> "D";
            default -> "F";
        };

        scorecard.put("overall_score", overallScore);
        scorecard.put("grade", grade);
        scorecard.put("speed_mobile_ux", speedScore);
        scorecard.put("lead_gen_forms", leadScore);
        scorecard.put("seo_visibility", seoScore);
        scorecard.put("security_stability", secScore);
        scorecard.put("ai_visibility", aiVisScore);
        if (aiVercelApplies) {
            scorecard.put("agent_readiness_l1", (int) asLong(aiVercel.get("score"), 0));
        }

        boolean heRtlDeclared = true;
        String heComputedDirection = "ltr";
        boolean hePresent = LocalePresence.hebrewActive(report);
        if (hePresent) {
            Map<String, Object> heAudit = localeAudits.get("he") instanceof Map
                    ? (Map<String, Object>) localeAudits.get("he") : null;
            if (heAudit == null && localeAudits.get("iw") instanceof Map) {
                heAudit = (Map<String, Object>) localeAudits.get("iw");
            }
            Map<String, Object> rtl = heAudit == null ? null : (Map<String, Object>) heAudit.get("rtl_audit");
            if (rtl != null) {
                heRtlDeclared = Boolean.TRUE.equals(rtl.get("isRtlDeclared"));
                heComputedDirection = String.valueOf(rtl.getOrDefault("computedDirection", "ltr"));
            } else {
                heRtlDeclared = false;
            }
        }

        ReportFindingsCatalog.Context findingCtx = new ReportFindingsCatalog.Context(
                hasForms,
                isProtected,
                // Forms the finding talks about: homepage ones, else the funnel's lead forms ("0 forms" was wrong)
                asLong(lead != null ? lead.get("formsCount") : null, 0) > 0
                        ? asLong(lead.get("formsCount"), 0)
                        : (int) funnelLead.get("forms"),
                hasOverflow,
                overflowPx,
                overflowSelector,
                hePresent,
                heRtlDeclared,
                heComputedDirection,
                countSeriousA11yViolations(localeAudits),
                ttfbMs,
                speedScore,
                mobilePerformance,
                mobileMetrics == null ? null : getMetricDisplay(mobileMetrics, "LCP"),
                hasInstantChannel,
                hasRobots,
                hasSitemap,
                headersPresent,
                SECURITY_HEADERS.size(),
                missingHeaders,
                hasOgImage,
                primarySeo != null && !hasOgImage,
                infra != null,
                aiLlms != null,
                aiMcp != null,
                aiDom != null,
                aiRobots != null,
                aiLlms != null && Boolean.TRUE.equals(aiLlms.get("ok")),
                aiLlms != null ? aiLlms.get("status") : null,
                aiMcp != null && Boolean.TRUE.equals(aiMcp.get("ok")),
                aiMcp != null ? aiMcp.get("status") : null,
                aiDom != null && Boolean.TRUE.equals(aiDom.get("organization_schema")),
                aiRobots != null && Boolean.TRUE.equals(aiRobots.get("severe_block")),
                aiRobots != null ? aiRobots.getOrDefault("blocked_bots", List.of()) : List.of(),
                gaSignal(aiDom),
                failedNetwork.size(),
                failedNetworkSamples(failedNetwork),
                uncaughtErrors.size(),
                agentBroken,
                agentVisited,
                agentCtaInner,
                agentCandidates,
                aiVisScore,
                aiAbout != null,
                aiAbout != null && Boolean.TRUE.equals(aiAbout.get("ok")),
                aiDom != null && Boolean.TRUE.equals(aiDom.get("llms_describedby")),
                aiVercelApplies,
                aiContentSignalsOk,
                aiMarkdownNegOk,
                aiSitemapAgentOk,
                entryFormOnly,
                entryStepSeen == null ? null : String.valueOf(entryStepSeen.get("kind")),
                entryStepStatus(entryStepSeen, entryFormOnly ? isProtected : homeStartProtected)
        );

        List<ReportFindingsCatalog.BizFinding> bizFindings = ReportFindingsCatalog.buildAll(findingCtx, reportLang);
        bizFindings.sort(Comparator.comparingInt(ReportFindingsCatalog.BizFinding::severity).reversed());
        scorecard.put("top_vulnerabilities", ReportFindingsCatalog.toTopVulnerabilities(bizFindings, reportLang, multilingualSite));
        scorecard.put("top_candidates", ReportFindingsCatalog.toTopCandidates(bizFindings));
        scorecard.put("findings_total", bizFindings.size());
        return scorecard;
    }

    @SuppressWarnings("unchecked")
    private static void recordFailedNetwork(
            List<Map<String, Object>> failedRequests,
            Response response,
            String locale
    ) {
        int status = response.status();
        if (status < 400) {
            return;
        }
        String url = normalizeFailedNetworkUrl(response.url());
        if (isIgnoredFailedNetwork(url)) {
            return;
        }
        synchronized (failedRequests) {
            for (Map<String, Object> existing : failedRequests) {
                if (status == asLong(existing.get("status"), 0)
                        && url.equals(String.valueOf(existing.get("url")))) {
                    existing.put("hits", (int) asLong(existing.get("hits"), 1) + 1);
                    return;
                }
            }
            Map<String, Object> reqError = new LinkedHashMap<>();
            reqError.put("url", url);
            reqError.put("status", status);
            reqError.put("statusText", response.statusText());
            reqError.put("locale", locale == null ? "unknown" : locale);
            reqError.put("hits", 1);
            failedRequests.add(reqError);
        }
    }

    /** Cloudflare challenge / Turnstile token URLs are not broken site assets. */
    private static boolean isIgnoredFailedNetwork(String url) {
        if (url == null || url.isBlank()) {
            return true;
        }
        String u = url.toLowerCase(Locale.ROOT);
        return u.contains("/cdn-cgi/")
                || u.contains("challenge-platform")
                || u.contains("challenges.cloudflare.com");
    }

    private static String normalizeFailedNetworkUrl(String raw) {
        if (raw == null || raw.isBlank()) {
            return "";
        }
        try {
            URI u = URI.create(raw);
            String path = u.getRawPath() == null ? "" : u.getRawPath();
            String query = u.getRawQuery();
            String host = u.getAuthority() == null ? "" : u.getAuthority();
            String scheme = u.getScheme() == null ? "" : u.getScheme() + "://";
            return scheme + host + path + (query == null || query.isBlank() ? "" : "?" + query);
        } catch (Exception e) {
            int hash = raw.indexOf('#');
            return hash >= 0 ? raw.substring(0, hash) : raw;
        }
    }

    private static List<String> failedNetworkSamples(List<Map<String, Object>> failedNetwork) {
        List<String> out = new ArrayList<>();
        if (failedNetwork == null) {
            return out;
        }
        for (Map<String, Object> req : failedNetwork) {
            String url = String.valueOf(req.getOrDefault("url", ""));
            String path = url;
            try {
                URI u = URI.create(url);
                if (u.getPath() != null && !u.getPath().isBlank()) {
                    path = u.getPath();
                    if (u.getQuery() != null && !u.getQuery().isBlank()) {
                        path += "?" + u.getQuery();
                    }
                }
            } catch (Exception ignored) {}
            int hits = (int) asLong(req.get("hits"), 1);
            String hitBit = hits > 1 ? " ×" + hits : "";
            out.add(req.get("status") + " " + path + hitBit);
        }
        return out;
    }

    /**
     * Distinct serious/critical axe rules on the language versions the site actually serves. A
     * single-language site probed in en+ru+he is the same page three times (AUD-230: 2 rules → 6).
     */
    private static int countSeriousA11yViolations(Map<String, Object> localeAudits) {
        Set<String> rules = new LinkedHashSet<>();
        boolean anyPresent = localeAudits.entrySet().stream()
                .anyMatch(e -> LocalePresence.isActive(e.getKey(), e.getValue()));
        for (Map.Entry<String, Object> entry : localeAudits.entrySet()) {
            Object localeObj = entry.getValue();
            if (!(localeObj instanceof Map)) continue;
            if (anyPresent && !LocalePresence.isActive(entry.getKey(), localeObj)) continue;
            Object violationsObj = ((Map<String, Object>) localeObj).get("axe_wcag_violations");
            if (!(violationsObj instanceof List)) continue;
            for (Object violationObj : (List<Object>) violationsObj) {
                if (!(violationObj instanceof Map)) continue;
                Map<String, Object> violation = (Map<String, Object>) violationObj;
                String impact = String.valueOf(violation.get("impact"));
                if ("critical".equalsIgnoreCase(impact) || "serious".equalsIgnoreCase(impact)) {
                    rules.add(String.valueOf(violation.get("id")));
                }
            }
        }
        return rules.size();
    }

    /**
     * GA4 is installed when window.dataLayer exists at scan time or a G- tag is on the page:
     * delayed loaders (Site Kit, WP Rocket) set dataLayer late, AUD-222 got "no GA4" with GA4 found.
     */
    private static boolean gaSignal(Map<?, ?> dom) {
        return dom != null
                && (Boolean.TRUE.equals(dom.get("data_layer_present")) || Boolean.TRUE.equals(dom.get("ga4_id_present")));
    }

    private static int clamp(int value, int min, int max) {
        return Math.max(min, Math.min(max, value));
    }

    /**
     * Modern sites mount the contact form only after a click, so a static DOM scan reports zero forms.
     * Clicks the most likely trigger and rescans, then closes the modal to keep the page state clean.
     */
    @SuppressWarnings("unchecked")
    private static Map<String, Object> probeModalLeadForm(Page page, Map<String, Object> staticScan) {
        Object triggerLabel;
        try {
            triggerLabel = page.evaluate(CONTACT_TRIGGER_SCRIPT);
        } catch (Exception e) {
            return staticScan;
        }
        if (triggerLabel == null) {
            return staticScan;
        }
        try {
            // Native DOM click: cookie banners and splash overlays intercept real pointer events
            page.evaluate("() => document.querySelector('[data-erythro-audit-trigger=\"1\"]').click()");
            page.waitForTimeout(1800);
            Map<String, Object> rescan = (Map<String, Object>) page.evaluate(LEAD_AND_RTL_SCRIPT);
            Map<String, Object> modalLead = new LinkedHashMap<>((Map<String, Object>) rescan.get("lead_capture"));
            if (asLong(modalLead.get("formsCount"), 0) > 0) {
                modalLead.put("openedFromTrigger", true);
                modalLead.put("triggerLabel", String.valueOf(triggerLabel));
                System.out.println("  Форма найдена после клика по «" + triggerLabel + "»");
                return modalLead;
            }
        } catch (Exception e) {
            System.out.println("  [!] Не удалось раскрыть форму по кнопке «" + triggerLabel + "»: " + e.getMessage());
        } finally {
            try {
                page.keyboard().press("Escape");
                page.waitForTimeout(400);
            } catch (Exception ignored) {}
        }
        staticScan.put("openedFromTrigger", false);
        staticScan.put("triggerLabel", String.valueOf(triggerLabel));
        return staticScan;
    }

    /**
     * Same CTA-click probe as locale lead_capture, but for the lightweight agent snapshot.
     * Without this, Funnel review treats modal/widget sites as "form only on /contacts".
     */
    @SuppressWarnings("unchecked")
    private static Map<String, Object> enrichAgentPageSnapshot(Page page, Map<String, Object> snap) {
        if (snap == null) {
            return new LinkedHashMap<>();
        }
        Map<String, Object> out = new LinkedHashMap<>(snap);
        if (asLong(out.get("formsCount"), 0) > 0) {
            out.putIfAbsent("formViaCta", false);
            return out;
        }
        Object triggerLabel;
        try {
            triggerLabel = page.evaluate(CONTACT_TRIGGER_SCRIPT);
        } catch (Exception e) {
            out.put("formViaCta", false);
            return out;
        }
        if (triggerLabel == null) {
            out.put("formViaCta", false);
            return out;
        }
        try {
            page.evaluate("() => document.querySelector('[data-erythro-audit-trigger=\"1\"]').click()");
            page.waitForTimeout(1800);
            Map<String, Object> rescan = (Map<String, Object>) page.evaluate(AGENT_PAGE_SNAPSHOT_SCRIPT);
            if (asLong(rescan.get("formsCount"), 0) > 0) {
                out.put("formsCount", rescan.get("formsCount"));
                out.put("leadFormsCount", rescan.get("leadFormsCount"));
                out.put("leadFormsProtected", rescan.get("leadFormsProtected"));
                out.put("formViaCta", true);
                out.put("triggerLabel", String.valueOf(triggerLabel));
                out.put("hasCta", true);
                if (rescan.get("hasChatWidget") != null) {
                    out.put("hasChatWidget", rescan.get("hasChatWidget"));
                }
                if (rescan.get("hasInstantContactChannel") != null) {
                    out.put("hasInstantContactChannel", rescan.get("hasInstantContactChannel"));
                }
                if (rescan.get("messengerLinks") != null) {
                    out.put("messengerLinks", rescan.get("messengerLinks"));
                }
                if (rescan.get("messengerWidgets") != null) {
                    out.put("messengerWidgets", rescan.get("messengerWidgets"));
                }
                System.out.println("  Форма воронки после клика по «" + triggerLabel + "»");
                return out;
            }
            out.put("formViaCta", false);
            out.put("triggerLabel", String.valueOf(triggerLabel));
        } catch (Exception e) {
            out.put("formViaCta", false);
            out.put("triggerLabel", String.valueOf(triggerLabel));
            System.out.println("  [!] Воронка: не раскрылась форма по «" + triggerLabel + "»: " + e.getMessage());
        } finally {
            try {
                page.keyboard().press("Escape");
                page.waitForTimeout(400);
            } catch (Exception ignored) {}
        }
        return out;
    }

    /**
     * Agent browse: discover commercially important same-origin pages (sitemap + nav links),
     * open up to N of them, collect conversion signals, optionally ask Gemini for a short verdict.
     */
    @SuppressWarnings("unchecked")
    private static Map<String, Object> runAgentBrowse(Page page, String targetUrl,
                                                      Map<String, Object> infrastructure, String geminiApiKey,
                                                      String reportLang) {
        System.out.println("\n[+] Агентный просмотр: поиск и обход ключевых страниц сайта...");
        Map<String, Object> result = new LinkedHashMap<>();
        int maxPages = getAgentBrowseMaxPages();
        result.put("max_pages", maxPages);

        URI base;
        try {
            base = URI.create(targetUrl);
        } catch (Exception e) {
            result.put("error", "Некорректный URL: " + targetUrl);
            return result;
        }
        String origin = base.getScheme() + "://" + base.getAuthority();
        String homeKey = normalizeUrlKey(targetUrl);

        List<Map<String, Object>> candidates = new ArrayList<>();
        Map<String, Map<String, Object>> byKey = new LinkedHashMap<>();

        // Homepage is always visited first
        Map<String, Object> home = candidate(targetUrl, "/", "homepage", "homepage", 1000);
        byKey.put(homeKey, home);

        List<String> sitemapLocs = (List<String>) infrastructure.getOrDefault("sitemap_locs", List.of());
        String siteHost = normalizeUrlKey(origin + "/").replaceFirst("/.*$", "");
        for (String loc : sitemapLocs) {
            // Same site with or without www (the sitemap lists the apex, the client typed www)
            if (!normalizeUrlKey(loc).startsWith(siteHost + "/")) continue;
            if (loc.toLowerCase().contains("sitemap") || loc.toLowerCase().endsWith(".xml")) continue;
            String key = normalizeUrlKey(loc);
            if (byKey.containsKey(key)) continue;
            byKey.put(key, candidate(loc, pathOf(loc), "", "sitemap", scoreAgentPage(pathOf(loc), "")));
        }

        try {
            page.navigate(targetUrl, new Page.NavigateOptions()
                    .setWaitUntil(com.microsoft.playwright.options.WaitUntilState.DOMCONTENTLOADED)
                    .setTimeout(60000));
            page.waitForTimeout(800);
            List<Map<String, Object>> links = (List<Map<String, Object>>) page.evaluate(HOMEPAGE_LINK_DISCOVERY_SCRIPT);
            for (Map<String, Object> link : links) {
                String url = String.valueOf(link.get("url"));
                String key = normalizeUrlKey(url);
                String path = String.valueOf(link.getOrDefault("path", ""));
                String text = String.valueOf(link.getOrDefault("text", ""));
                int score = scoreAgentPage(path, text);
                Map<String, Object> existing = byKey.get(key);
                if (existing == null) {
                    byKey.put(key, candidate(url, path, text, "nav", score));
                } else {
                    existing.put("score", Math.max(asLong(existing.get("score"), 0), score));
                    if (!notBlank(existing.get("text")) && notBlank(text)) existing.put("text", text);
                    if ("sitemap".equals(existing.get("source"))) existing.put("source", "sitemap+nav");
                }
            }
            result.put("nav_links_discovered", links.size());
        } catch (Exception e) {
            result.put("nav_discovery_error", e.getMessage());
            System.err.println("  [!] Не удалось собрать ссылки с главной: " + e.getMessage());
        }

        candidates.addAll(byKey.values());
        candidates.sort((a, b) -> Long.compare(asLong(b.get("score"), 0), asLong(a.get("score"), 0)));
        result.put("candidates_total", candidates.size());

        List<Map<String, Object>> selected = new ArrayList<>();
        selected.add(home);
        for (Map<String, Object> c : candidates) {
            if (selected.size() >= maxPages) break;
            if (homeKey.equals(normalizeUrlKey(String.valueOf(c.get("url"))))) continue;
            // Prefer commercially scored pages; still fill with remaining sitemap/nav if scores are flat
            selected.add(c);
        }
        result.put("selected", selected.stream()
                .map(c -> Map.of(
                        "url", String.valueOf(c.get("url")),
                        "source", String.valueOf(c.get("source")),
                        "score", c.get("score"),
                        "text", String.valueOf(c.getOrDefault("text", ""))
                )).toList());

        List<Map<String, Object>> visited = new ArrayList<>();
        int okCount = 0;
        int soft404Count = 0;
        int formsOnInner = 0;
        int ctaOnInner = 0;
        List<String> broken = new ArrayList<>();

        for (Map<String, Object> pick : selected) {
            String url = String.valueOf(pick.get("url"));
            Map<String, Object> visit = new LinkedHashMap<>();
            visit.put("url", url);
            visit.put("source", pick.get("source"));
            visit.put("score", pick.get("score"));
            try {
                Response response = page.navigate(url, new Page.NavigateOptions()
                        .setWaitUntil(com.microsoft.playwright.options.WaitUntilState.DOMCONTENTLOADED)
                        .setTimeout(45000));
                page.waitForTimeout(700);
                int status = response == null ? 0 : response.status();
                visit.put("http_status", status);
                Map<String, Object> snap = (Map<String, Object>) page.evaluate(AGENT_PAGE_SNAPSHOT_SCRIPT);
                snap = enrichAgentPageSnapshot(page, snap);
                visit.putAll(snap);
                boolean soft404 = Boolean.TRUE.equals(snap.get("soft404")) || status >= 400;
                visit.put("ok", status > 0 && status < 400 && !Boolean.TRUE.equals(snap.get("soft404")));
                if (Boolean.TRUE.equals(visit.get("ok"))) okCount++;
                if (soft404) {
                    soft404Count++;
                    broken.add(url);
                }
                boolean isHome = homeKey.equals(normalizeUrlKey(url));
                if (!isHome) {
                    formsOnInner += (int) asLong(snap.get("formsCount"), 0);
                    if (Boolean.TRUE.equals(snap.get("hasCta"))) ctaOnInner++;
                }
                System.out.printf("  → %s [%s] forms=%s viaCta=%s cta=%s instant=%s%n",
                        url, status,
                        snap.get("formsCount"),
                        snap.get("formViaCta"),
                        snap.get("hasCta"),
                        snap.get("hasInstantContactChannel"));
            } catch (Exception e) {
                visit.put("ok", false);
                // The report shows a short reason; the Playwright message with its stack stays in
                // error_raw (AUD-230 printed "Error { message='Timeout 45000ms…stack=…" to the client)
                String raw = e.getMessage() == null ? "" : e.getMessage();
                boolean timeout = raw.contains("Timeout") || e.getClass().getSimpleName().contains("Timeout");
                visit.put("timeout", timeout);
                visit.put("error", timeout ? "timeout_45s" : "load_failed");
                visit.put("error_raw", raw.length() > 300 ? raw.substring(0, 300) : raw);
                soft404Count++;
                broken.add(url);
                System.err.println("  [!] Агент не открыл " + url + ": " + e.getMessage());
            }
            visited.add(visit);
        }

        result.put("pages_visited", visited.size());
        result.put("pages_ok", okCount);
        result.put("pages_broken", soft404Count);
        result.put("broken_urls", broken);
        result.put("inner_pages_with_cta", ctaOnInner);
        result.put("inner_pages_forms_total", formsOnInner);
        result.put("pages", visited);

        // Diagnostic/Pro go past a "check your site" form to the contact step behind it; Free says it
        // did not (AUD-231). After the crawl, so the submit cannot change what the other pages show.
        Map<String, Object> homeVisit = visited.isEmpty() ? null : visited.get(0);
        if (entryStepAllowed() && homeVisit != null && Boolean.TRUE.equals(homeVisit.get("ok"))
                && asLong(homeVisit.get("entryFormsCount"), 0) > 0 && asLong(homeVisit.get("leadFormsCount"), 0) == 0) {
            result.put("entry_step", probeEntryStep(page, targetUrl, origin));
        }

        boolean shallowSite = candidates.size() <= 1;
        boolean missingContactPath = selected.stream().noneMatch(c -> {
            String bag = (c.get("path") + " " + c.get("text")).toLowerCase();
            return bag.contains("contact") || bag.contains("контакт") || bag.contains("קשר") || bag.contains("связ");
        });
        result.put("shallow_site", shallowSite);
        result.put("missing_contact_page_in_sample", missingContactPath && !shallowSite);

        if (shouldAskGemini() && geminiApiKey != null && !geminiApiKey.isBlank()) {
            Map<String, Object> gemini = askGeminiAgentBrowse(geminiApiKey, targetUrl, visited, reportLang);
            result.put("gemini_review", gemini);
        } else if (!shouldAskGemini()) {
            result.put("gemini_review", Map.of("status", "SKIPPED", "reason", "not_pro_tier"));
        } else {
            result.put("gemini_review", Map.of("status", "SKIPPED", "reason", "GEMINI_API_KEY не задан"));
        }

        System.out.printf("  Агентный просмотр: %d/%d страниц OK, кандидатов %d%n",
                okCount, visited.size(), candidates.size());
        return result;
    }

    /**
     * Only an explicit Diagnostic or Pro run goes past the start form. Free stops at it, and so does the
     * local full package (no AUDIT_TIER): its one crawl also feeds Free, whose top-3 would get the
     * sign-up finding while Free says it did not open that step.
     */
    private static boolean entryStepAllowed() {
        String tier = System.getenv("AUDIT_TIER");
        if (tier == null || tier.isBlank()) {
            tier = System.getProperty("AUDIT_TIER", "");
        }
        tier = tier.trim();
        return "DIAGNOSTIC".equalsIgnoreCase(tier) || "PRO".equalsIgnoreCase(tier);
    }

    /**
     * Submits the homepage start form once with the site's own origin and records what opens
     * (ENTRY_STEP_SCRIPT). Never fills the next step: no credentials, no account.
     * Keys: submitted, from_url, url, kind (signup | signin | contact | oauth | started | unknown),
     * hasNameField, hasEmailField, hasPhoneField, hasPasswordField, providers, oauth, isProtected.
     */
    @SuppressWarnings("unchecked")
    static Map<String, Object> probeEntryStep(Page page, String targetUrl, String origin) {
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("from_url", targetUrl);
        try {
            page.navigate(targetUrl, new Page.NavigateOptions()
                    .setWaitUntil(com.microsoft.playwright.options.WaitUntilState.DOMCONTENTLOADED)
                    .setTimeout(45000));
            page.waitForTimeout(1500);
            boolean submitted = Boolean.TRUE.equals(page.evaluate(ENTRY_FORM_SUBMIT_SCRIPT, origin));
            out.put("submitted", submitted);
            if (!submitted) {
                out.put("kind", "unknown");
                return out;
            }
            // SPA route change or a full navigation; either way give the next step time to render
            page.waitForTimeout(4000);
            try {
                page.waitForLoadState(com.microsoft.playwright.options.LoadState.DOMCONTENTLOADED,
                        new Page.WaitForLoadStateOptions().setTimeout(15000));
            } catch (Exception ignored) {}
            Map<String, Object> step;
            try {
                step = (Map<String, Object>) page.evaluate(ENTRY_STEP_SCRIPT);
            } catch (Exception navigating) {
                // "Execution context was destroyed": the page was still navigating
                page.waitForTimeout(2500);
                step = (Map<String, Object>) page.evaluate(ENTRY_STEP_SCRIPT);
            }
            out.putAll(step);
            System.out.printf("  Форма запуска отправлена → %s: %s (поля: имя=%s email=%s пароль=%s; антиспам %s; OAuth %s)%n",
                    step.get("url"), step.get("kind"), step.get("hasNameField"), step.get("hasEmailField"),
                    step.get("hasPasswordField"), step.get("providers"), step.get("oauth"));
        } catch (Exception e) {
            String raw = e.getMessage() == null ? "" : e.getMessage();
            out.putIfAbsent("submitted", false);
            out.put("kind", "unknown");
            out.put("error", raw.length() > 300 ? raw.substring(0, 300) : raw);
            System.err.println("  [!] Форма запуска: шаг после отправки не открылся: " + raw);
        }
        return out;
    }

    private static Map<String, Object> candidate(String url, String path, String text, String source, long score) {
        Map<String, Object> c = new LinkedHashMap<>();
        c.put("url", url);
        c.put("path", path == null ? "" : path);
        c.put("text", text == null ? "" : text);
        c.put("source", source);
        c.put("score", score);
        return c;
    }

    private static int scoreAgentPage(String path, String text) {
        String bag = ((path == null ? "" : path) + " " + (text == null ? "" : text)).toLowerCase();
        int score = 1;
        for (String hint : AGENT_PAGE_PRIORITY_HINTS) {
            if (bag.contains(hint.toLowerCase())) score += 40;
        }
        // Prefer shallow paths (/, /about) over deep blog posts
        long depth = path == null ? 0 : Arrays.stream(path.split("/")).filter(s -> !s.isBlank()).count();
        if (depth <= 1) score += 10;
        if (depth >= 4) score -= 15;
        return score;
    }

    private static String normalizeUrlKey(String url) {
        try {
            URI u = URI.create(url);
            String path = u.getPath() == null || u.getPath().isBlank() ? "/" : u.getPath();
            if (path.length() > 1 && path.endsWith("/")) path = path.substring(0, path.length() - 1);
            String query = u.getQuery() == null ? "" : "?" + u.getQuery();
            // www and the apex are one site: AUD-230 visited the homepage twice (www/ and apex/)
            String host = u.getAuthority() == null ? "" : u.getAuthority().toLowerCase().replaceFirst("^www\\.", "");
            return (host + path + query).toLowerCase();
        } catch (Exception e) {
            return url == null ? "" : url.toLowerCase();
        }
    }

    private static String pathOf(String url) {
        try {
            String path = URI.create(url).getPath();
            return path == null || path.isBlank() ? "/" : path;
        } catch (Exception e) {
            return "/";
        }
    }

    private static int getAgentBrowseMaxPages() {
        String env = System.getenv("AGENT_BROWSE_MAX_PAGES");
        if (env == null || env.isBlank()) env = System.getProperty("AGENT_BROWSE_MAX_PAGES");
        if (env != null && !env.isBlank()) {
            try {
                return Math.max(1, Math.min(A44Tier.PRO.pageCap, Integer.parseInt(env.trim())));
            } catch (NumberFormatException ignored) {}
        }
        return DEFAULT_AGENT_BROWSE_MAX_PAGES;
    }

    private static boolean shouldAskGemini() {
        String tier = System.getenv("AUDIT_TIER");
        if (tier == null || tier.isBlank()) {
            tier = System.getProperty("AUDIT_TIER", "");
        }
        if (tier == null || tier.isBlank()) {
            // Full Free/Diagnostic/Pro package from one crawl — still include Gemini for Pro HTML.
            return true;
        }
        return "PRO".equalsIgnoreCase(tier.trim());
    }

    @SuppressWarnings("unchecked")
    private static AuditReportView.GeminiFunnel parseGeminiFunnel(Map<String, Object> finalReport) {
        if (finalReport == null) {
            return null;
        }
        Object browseObj = finalReport.get("agent_browse");
        if (!(browseObj instanceof Map<?, ?> browse)) {
            return null;
        }
        Object reviewObj = browse.get("gemini_review");
        if (!(reviewObj instanceof Map<?, ?> review)) {
            return null;
        }
        if (!"SUCCESS".equals(String.valueOf(review.get("status")))) {
            return null;
        }
        List<String> gaps = new ArrayList<>();
        Object gapsObj = review.get("gaps");
        if (gapsObj instanceof List<?> rawGaps) {
            for (Object item : rawGaps) {
                if (item == null) {
                    continue;
                }
                String text = String.valueOf(item).trim();
                if (!text.isBlank()) {
                    gaps.add(text);
                }
            }
        }
        String verdict = review.get("verdict") == null ? "" : String.valueOf(review.get("verdict"));
        String priority = review.get("priority_fix") == null ? "" : String.valueOf(review.get("priority_fix"));
        Map<String, Object> langCheck = new LinkedHashMap<>();
        langCheck.put("verdict", verdict);
        langCheck.put("priority_fix", priority);
        langCheck.put("gaps", gaps);
        String reportLang = finalReport.get("report_lang") == null
                ? ""
                : String.valueOf(finalReport.get("report_lang"));
        if (!geminiFunnelMatchesReportLang(reportLang, langCheck)) {
            System.err.println("  [!] Gemini funnel omitted from HTML: language mismatch vs report_lang="
                    + reportLang);
            return null;
        }
        AuditReportView.GeminiFunnel funnel = new AuditReportView.GeminiFunnel(verdict, gaps, priority);
        return funnel.hasContent() ? funnel : null;
    }

    @SuppressWarnings("unchecked")
    private static Map<String, Object> askGeminiAgentBrowse(String apiKey, String targetUrl,
                                                            List<Map<String, Object>> visited, String reportLang) {
        Map<String, Object> out = new LinkedHashMap<>();
        try {
            ObjectMapper mapper = new ObjectMapper();
            StringBuilder pagesBlock = new StringBuilder();
            for (Map<String, Object> page : visited) {
                pagesBlock.append("- URL: ").append(page.get("url"))
                        .append(" | status: ").append(page.getOrDefault("http_status", "?"))
                        .append(" | title: ").append(page.getOrDefault("title", ""))
                        .append(" | forms: ").append(page.getOrDefault("formsCount", 0))
                        .append(" | formViaCta: ").append(page.getOrDefault("formViaCta", false))
                        .append(" | CTA: ").append(page.getOrDefault("hasCta", false))
                        .append(" | chat: ").append(page.getOrDefault("hasChatWidget", false))
                        .append(" | messenger: ").append(page.getOrDefault("hasInstantContactChannel", false))
                        .append(" | soft404: ").append(page.getOrDefault("soft404", false))
                        .append("\n");
            }
            String lang = AuditReportI18n.normalizeLang(reportLang);
            String answerLang = switch (lang) {
                case "he" -> "Hebrew (עברית)";
                case "en" -> "English";
                default -> "Russian";
            };
            String pages = pagesBlock.toString();
            String prompt = buildGeminiFunnelPrompt(targetUrl, answerLang, pages, false);
            Map<String, Object> attempt = callGeminiFunnelOnce(apiKey, mapper, prompt);
            mergeGeminiUsage(out, attempt);
            if (!"SUCCESS".equals(attempt.get("status"))) {
                out.putAll(attempt);
                return out;
            }
            applyGeminiFunnelFields(out, attempt);
            if (!geminiFunnelMatchesReportLang(lang, out)) {
                System.err.println("  [!] Gemini funnel language mismatch for report_lang=" + lang
                        + " — retrying with strict language lock");
                String retryPrompt = buildGeminiFunnelPrompt(targetUrl, answerLang, pages, true);
                Map<String, Object> retry = callGeminiFunnelOnce(apiKey, mapper, retryPrompt);
                mergeGeminiUsage(out, retry);
                if ("SUCCESS".equals(retry.get("status")) && geminiFunnelMatchesReportLang(lang, retry)) {
                    applyGeminiFunnelFields(out, retry);
                    out.put("language_retry", true);
                } else {
                    // Never ship wrong-language funnel copy into a client HTML report.
                    out.put("status", "ERROR");
                    out.put("error", "language_mismatch");
                    out.put("language_expected", lang);
                    out.remove("verdict");
                    out.remove("gaps");
                    out.remove("priority_fix");
                    out.remove("raw_text");
                    System.err.println("  [!] Gemini funnel dropped: wrong language after retry (expected " + lang + ")");
                    return out;
                }
            }
            System.out.println("  Gemini-разбор агентного просмотра: " + out.getOrDefault("verdict", ""));
            if (out.containsKey("usage_metadata")) {
                Map<String, Object> usage = (Map<String, Object>) out.get("usage_metadata");
                System.out.println("  Расход токенов Gemini: " + usage.get("total_tokens")
                        + " (вход: " + usage.get("prompt_tokens")
                        + ", выход: " + usage.get("candidates_tokens") + ")");
            }
        } catch (Exception e) {
            out.put("status", "FAILED");
            out.put("error", e.getMessage());
            System.err.println("  [!] Gemini agent browse: " + e.getMessage());
        }
        return out;
    }

    private static String buildGeminiFunnelPrompt(String targetUrl, String answerLang, String pagesBlock,
                                                  boolean strictRetry) {
        String langLock = strictRetry
                ? ("CRITICAL LANGUAGE LOCK: every JSON string value MUST be written in " + answerLang
                + " only. Do NOT use Russian. Do NOT use Cyrillic letters (а-я, А-Я). "
                + "Product names (WhatsApp, Telegram, GPTBot) may stay in Latin. ")
                : "";
        // Standard Hebrew marketing terms: AUD-230 Pro got the odd "משעול ההמרה" ("conversion trail")
        String glossary = answerLang != null && answerLang.toLowerCase(Locale.ROOT).contains("hebrew")
                ? "Hebrew terminology: write \"משפך המרה\" for the conversion funnel and \"נתיב המרה\" for the "
                + "conversion path / user journey (Google Analytics Hebrew). Never use \"משעול\". "
                + "Use \"ליד\" / \"פנייה\" for a lead. "
                : "";
        return """
                You are Erythro.ai's commercial QA agent. From the funnel crawl of %s, \
                judge the path to a lead. Reply with strict JSON and no markdown. \
                %s%sAll string values in the JSON MUST be in %s — never Russian/Cyrillic when the target language is Hebrew or English.
                {"verdict":"short verdict, max 180 characters",\
                "gaps":["up to 3 funnel gaps"],\
                "priority_fix":"one priority fix"}
                Lead capture on a page is VALID if any of: forms>0 (inline OR opened after a CTA click — formViaCta=true), \
                chat=true, messenger=true (WhatsApp, Telegram, and similar). \
                A modal or dialog form after a CTA click is a normal modern pattern — do NOT call that \
                "CTA without an embedded form" or "form only on the contacts page". \
                Flag a gap only if the visitor cannot submit a lead and has no instant channel.
                Pages:
                %s
                """.formatted(targetUrl, langLock, glossary, answerLang, pagesBlock);
    }

    @SuppressWarnings("unchecked")
    private static Map<String, Object> callGeminiFunnelOnce(String apiKey, ObjectMapper mapper, String prompt)
            throws Exception {
        Map<String, Object> out = new LinkedHashMap<>();
        // Gemini 3.x: no temperature / top_p / top_k / thinking_budget (PIT-106).
        // Steer depth with thinkingLevel only — medium for Funnel JSON + language lock.
        Map<String, Object> body = Map.of(
                "contents", List.of(Map.of(
                        "parts", List.of(Map.of("text", prompt))
                )),
                "generationConfig", Map.of(
                        "responseMimeType", "application/json",
                        "thinkingConfig", Map.of(
                                "thinkingLevel", "medium"
                        )
                )
        );
        HttpRequest request = HttpRequest.newBuilder()
                .uri(URI.create("https://generativelanguage.googleapis.com/v1beta/models/"
                        + GEMINI_MODEL + ":generateContent?key=" + apiKey))
                .timeout(Duration.ofSeconds(45))
                .header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(mapper.writeValueAsString(body)))
                .build();
        HttpClient client = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(20)).build();
        HttpResponse<String> response = client.send(request, HttpResponse.BodyHandlers.ofString());
        out.put("http_status", response.statusCode());
        if (response.statusCode() != 200) {
            out.put("status", "ERROR");
            out.put("error", response.body() != null && response.body().length() > 300
                    ? response.body().substring(0, 300) : response.body());
            return out;
        }
        JsonNode root = mapper.readTree(response.body());
        JsonNode usageNode = root.path("usageMetadata");
        if (!usageNode.isMissingNode()) {
            Map<String, Object> usage = new LinkedHashMap<>();
            usage.put("prompt_tokens", usageNode.path("promptTokenCount").asInt(0));
            usage.put("candidates_tokens", usageNode.path("candidatesTokenCount").asInt(0));
            usage.put("total_tokens", usageNode.path("totalTokenCount").asInt(0));
            out.put("usage_metadata", usage);
        }
        String text = root.path("candidates").path(0).path("content").path("parts").path(0).path("text").asText("");
        out.put("raw_text", text);
        try {
            JsonNode parsed = mapper.readTree(text);
            out.put("status", "SUCCESS");
            out.put("verdict", parsed.path("verdict").asText(""));
            List<String> gaps = new ArrayList<>();
            if (parsed.path("gaps").isArray()) {
                parsed.path("gaps").forEach(n -> gaps.add(n.asText()));
            }
            out.put("gaps", gaps);
            out.put("priority_fix", parsed.path("priority_fix").asText(""));
        } catch (Exception parseExc) {
            out.put("status", "SUCCESS");
            out.put("verdict", text.length() > 220 ? text.substring(0, 220) : text);
            out.put("gaps", List.of());
            out.put("priority_fix", "");
        }
        return out;
    }

    @SuppressWarnings("unchecked")
    private static void applyGeminiFunnelFields(Map<String, Object> target, Map<String, Object> source) {
        target.put("status", "SUCCESS");
        target.put("verdict", source.getOrDefault("verdict", ""));
        target.put("gaps", source.getOrDefault("gaps", List.of()));
        target.put("priority_fix", source.getOrDefault("priority_fix", ""));
        if (source.get("raw_text") != null) {
            target.put("raw_text", source.get("raw_text"));
        }
        if (source.get("http_status") != null) {
            target.put("http_status", source.get("http_status"));
        }
    }

    @SuppressWarnings("unchecked")
    private static void mergeGeminiUsage(Map<String, Object> target, Map<String, Object> attempt) {
        Object next = attempt.get("usage_metadata");
        if (!(next instanceof Map<?, ?> nextMap)) {
            return;
        }
        Map<String, Object> prev = target.get("usage_metadata") instanceof Map<?, ?> existing
                ? new LinkedHashMap<>((Map<String, Object>) existing)
                : new LinkedHashMap<>();
        for (String key : List.of("prompt_tokens", "candidates_tokens", "total_tokens")) {
            int a = prev.get(key) instanceof Number n ? n.intValue() : 0;
            int b = nextMap.get(key) instanceof Number n ? n.intValue() : 0;
            prev.put(key, a + b);
        }
        target.put("usage_metadata", prev);
    }

    /**
     * HE/EN client reports must never show Cyrillic funnel copy.
     * HE also requires Hebrew letters when the answer has substantial letter content.
     */
    @SuppressWarnings("unchecked")
    static boolean geminiFunnelMatchesReportLang(String reportLang, Map<String, Object> fields) {
        String lang = AuditReportI18n.normalizeLang(reportLang);
        StringBuilder blob = new StringBuilder();
        blob.append(String.valueOf(fields.getOrDefault("verdict", ""))).append(' ');
        blob.append(String.valueOf(fields.getOrDefault("priority_fix", ""))).append(' ');
        Object gapsObj = fields.get("gaps");
        if (gapsObj instanceof List<?> gaps) {
            for (Object g : gaps) {
                blob.append(String.valueOf(g)).append(' ');
            }
        }
        String text = blob.toString().trim();
        if (text.isBlank()) {
            return true;
        }
        if ("he".equals(lang) || "en".equals(lang)) {
            if (containsCyrillic(text)) {
                return false;
            }
        }
        if ("he".equals(lang)) {
            long letters = text.codePoints().filter(Character::isLetter).count();
            long hebrew = text.codePoints().filter(AuditCollector::isHebrewLetter).count();
            // Substantial prose with zero Hebrew → English/other leak (Latin product names alone are fine).
            if (letters >= 40 && hebrew == 0) {
                return false;
            }
        }
        return true;
    }

    private static boolean containsCyrillic(String text) {
        return text != null && text.codePoints().anyMatch(cp ->
                (cp >= 0x0400 && cp <= 0x04FF) || (cp >= 0x0500 && cp <= 0x052F));
    }

    private static boolean isHebrewLetter(int cp) {
        return cp >= 0x0590 && cp <= 0x05FF;
    }

    /** Loads the page in an emulated iPhone SE to catch parasitic horizontal scroll. */
    @SuppressWarnings("unchecked")
    private static Map<String, Object> auditMobileLayout(Page mobilePage, String targetUrl, String locale) {
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("device", "iPhone SE (" + MOBILE_VIEWPORT_WIDTH + "x" + MOBILE_VIEWPORT_HEIGHT + ", mobile user agent)");
        try {
            mobilePage.context().addCookies(List.of(
                    new com.microsoft.playwright.options.Cookie("NEXT_LOCALE", locale).setUrl(targetUrl),
                    new com.microsoft.playwright.options.Cookie("i18nextLng", locale).setUrl(targetUrl),
                    new com.microsoft.playwright.options.Cookie("locale", locale).setUrl(targetUrl)
            ));
            mobilePage.navigate(targetUrl, new Page.NavigateOptions()
                    .setWaitUntil(com.microsoft.playwright.options.WaitUntilState.DOMCONTENTLOADED)
                    .setTimeout(60000));
            mobilePage.waitForTimeout(1800);
            result.putAll((Map<String, Object>) mobilePage.evaluate(MOBILE_OVERFLOW_SCRIPT));
        } catch (Exception e) {
            System.err.println("  [!] Не удалось проверить мобильную верстку: " + e.getMessage());
            result.put("error", e.getMessage());
        }
        return result;
    }

    /**
     * Merge DOM fingerprints + HTTP technology headers + lead-channel signals into
     * the ordered list shown as "Detected technologies" in the v2 report.
     * Never invents a demo stack — empty list is valid when nothing matched.
     */
    @SuppressWarnings("unchecked")
    private static List<String> mergeDetectedTechnologies(
            Map<String, Object> techDom,
            Map<String, Object> infrastructure,
            Map<String, Object> localeAudits) {
        LinkedHashSet<String> out = new LinkedHashSet<>();

        if (techDom != null && techDom.get("technologies") instanceof List<?> domList) {
            for (Object item : domList) {
                if (item != null) {
                    String name = String.valueOf(item).trim();
                    if (!name.isEmpty()) out.add(name);
                }
            }
        }

        Map<String, String> techHeaders = new LinkedHashMap<>();
        if (infrastructure != null && infrastructure.get("technology_headers") instanceof Map<?, ?> raw) {
            for (Map.Entry<?, ?> e : raw.entrySet()) {
                if (e.getKey() != null && e.getValue() != null) {
                    techHeaders.put(String.valueOf(e.getKey()).toLowerCase(Locale.ROOT),
                            String.valueOf(e.getValue()).toLowerCase(Locale.ROOT));
                }
            }
        }
        String server = infrastructure != null && infrastructure.get("server") != null
                ? String.valueOf(infrastructure.get("server")).toLowerCase(Locale.ROOT) : "";
        if (!server.isBlank()) techHeaders.putIfAbsent("server", server);

        if (techHeaders.containsKey("cf-ray") || techHeaders.containsKey("cf-cache-status")
                || techHeaders.containsKey("cf-mitigated")
                || server.contains("cloudflare")
                || (techDom != null && techDom.get("cookieHints") instanceof List<?> hints
                && hints.stream().anyMatch(h -> String.valueOf(h).contains("cloudflare")))) {
            out.add("Cloudflare");
        }
        if (techHeaders.containsKey("x-vercel-id") || techHeaders.containsKey("x-vercel-cache")
                || techHeaders.containsKey("x-nextjs-cache")
                || (techDom != null && techDom.get("cookieHints") instanceof List<?> hints
                && hints.stream().anyMatch(h -> String.valueOf(h).contains("vercel")))) {
            out.add("Vercel");
            if (!out.contains("Next.js") && techHeaders.containsKey("x-nextjs-cache")) {
                out.add("Next.js");
            }
        }
        if (techHeaders.containsKey("x-nf-request-id") || server.contains("netlify")) {
            out.add("Netlify");
        }
        if (techHeaders.containsKey("x-amz-cf-id")
                || techHeaders.getOrDefault("via", "").contains("cloudfront")
                || techHeaders.getOrDefault("x-cache", "").contains("cloudfront")) {
            out.add("Amazon CloudFront");
        }
        // Platform (CMS / site builder / shop engine): a site runs one. DOM scores + header evidence,
        // the single best score wins, a tie shows none: no guessing (AUD-226)
        Map<String, Integer> platformScores = new LinkedHashMap<>();
        if (techDom != null && techDom.get("platformScores") instanceof Map<?, ?> rawScores) {
            for (Map.Entry<?, ?> e : rawScores.entrySet()) {
                if (e.getKey() != null && e.getValue() instanceof Number n && n.intValue() > 0) {
                    platformScores.put(String.valueOf(e.getKey()), n.intValue());
                }
            }
        }
        if (techHeaders.containsKey("x-shopify-stage") || techHeaders.containsKey("x-shopid")) {
            platformScores.merge("Shopify", 3, Math::max);
        }
        if (techHeaders.containsKey("x-drupal-cache") || techHeaders.containsKey("x-drupal-dynamic-cache")) {
            platformScores.merge("Drupal", 3, Math::max);
        }
        String platform = pickPlatform(platformScores);
        if (platform != null) {
            out.add(platform);
            if ("WordPress".equals(platform) && techDom != null && techDom.get("wpPlugins") instanceof List<?> plugins) {
                for (Object p : plugins) {
                    if (p != null) out.add(String.valueOf(p));
                }
            }
        }
        String powered = techHeaders.getOrDefault("x-powered-by", "");
        if (powered.contains("express")) out.add("Express");
        if (powered.contains("php")) out.add("PHP");
        if (powered.contains("asp.net")) out.add("ASP.NET");
        if (powered.contains("next.js") || powered.contains("nextjs")) out.add("Next.js");
        if (server.contains("nginx")) out.add("Nginx");
        if (server.contains("apache")) out.add("Apache");
        if (server.contains("litespeed") || server.contains("openlitespeed")) out.add("LiteSpeed");
        if (techHeaders.containsKey("x-hostinger") || server.contains("hostinger")) {
            out.add("Hostinger");
        }

        if (localeAudits != null) {
            for (Object localeObj : localeAudits.values()) {
                if (!(localeObj instanceof Map<?, ?> localeMap)) continue;
                Object leadObj = localeMap.get("lead_capture");
                if (!(leadObj instanceof Map<?, ?> lead)) continue;
                Object anti = lead.get("antiSpam");
                if (anti instanceof Map<?, ?> antiMap && antiMap.get("providers") instanceof List<?> providers) {
                    for (Object p : providers) {
                        String name = String.valueOf(p);
                        if ("Honeypot".equalsIgnoreCase(name) || "Image CAPTCHA".equalsIgnoreCase(name)) continue;
                        if (!name.isBlank()) out.add(name);
                    }
                }
                if (lead.get("messengerLinks") instanceof List<?> links) {
                    for (Object linkObj : links) {
                        String href = String.valueOf(linkObj).toLowerCase(Locale.ROOT);
                        if (href.contains("wa.me") || href.contains("wa.link/") || href.contains("whatsapp")) {
                            out.add("WhatsApp");
                        }
                        if (href.contains("t.me") || href.contains("tg://") || href.contains("telegram")) {
                            out.add("Telegram");
                        }
                        if (href.contains("viber")) out.add("Viber");
                        if (href.contains("m.me") || href.contains("messenger.com")) {
                            out.add("Facebook Messenger");
                        }
                    }
                }
                if (lead.get("messengerWidgets") instanceof List<?> widgets) {
                    for (Object widget : widgets) {
                        if (String.valueOf(widget).toLowerCase(Locale.ROOT).contains("whatsapp")) out.add("WhatsApp");
                    }
                }
            }
        }

        List<String> preferred = List.of(
                "Next.js", "Nuxt.js", "Gatsby", "Astro", "Remix", "React", "Vue.js", "Angular", "Svelte",
                "WordPress", "WooCommerce", "Elementor", "Shopify", "Wix", "Squarespace", "Webflow", "Tilda",
                "Drupal", "Joomla", "Ghost", "Bitrix", "OpenCart", "Magento", "PrestaShop", "Payload CMS",
                "Vercel", "Netlify", "Cloudflare", "Amazon CloudFront", "Hostinger", "Nginx", "Apache",
                "LiteSpeed", "Express", "PHP", "ASP.NET",
                "jQuery", "GSAP", "Tailwind CSS", "Bootstrap",
                "Google Tag Manager", "Google Analytics 4", "Meta Pixel", "Yandex Metrica",
                "Hotjar", "Microsoft Clarity",
                "Cloudflare Turnstile", "Google reCAPTCHA", "hCaptcha",
                "WhatsApp", "Telegram", "Viber", "Facebook Messenger",
                "JSON-LD", "Open Graph"
        );
        List<String> ordered = new ArrayList<>();
        for (String name : preferred) {
            if (out.remove(name)) ordered.add(name);
        }
        ordered.addAll(out);
        return ordered;
    }

    /**
     * Lead forms on the funnel pages beyond the homepage (agent crawl). Free crawls the homepage only,
     * so it gets nothing here; Diagnostic/Pro judge the lead path by every page they open (AUD-bliainara:
     * "no forms" and lead 45 while /contact/ and /orders/ had forms).
     * Keys: pages (List of "path (n)"), forms (int), allProtected (boolean), instant (boolean).
     */
    @SuppressWarnings("unchecked")
    static Map<String, Object> funnelLeadForms(Map<String, Object> agentBrowse) {
        List<String> pages = new ArrayList<>();
        int forms = 0;
        int homeForms = 0;
        String homeTrigger = "";
        boolean allProtected = true;
        boolean instant = false;
        Object raw = agentBrowse == null ? null : agentBrowse.get("pages");
        if (raw instanceof List<?> list) {
            for (Object o : list) {
                if (!(o instanceof Map<?, ?> m)) continue;
                Map<String, Object> p = (Map<String, Object>) m;
                if (!Boolean.TRUE.equals(p.get("ok"))) continue;
                // The homepage snapshot also opens a form behind a CTA ("בואו נדבר…") that the locale
                // probe may miss (2026-10-27 erythro.ai HE: probe "no forms", agent 1 form via CTA)
                if ("homepage".equals(String.valueOf(p.get("source")))) {
                    homeForms = (int) asLong(p.get("leadFormsCount"), 0);
                    if (homeForms > 0 && !Boolean.TRUE.equals(p.get("leadFormsProtected"))) allProtected = false;
                    if (Boolean.TRUE.equals(p.get("formViaCta")) && p.get("triggerLabel") != null) {
                        homeTrigger = String.valueOf(p.get("triggerLabel"));
                    }
                    continue;
                }
                if (Boolean.TRUE.equals(p.get("hasInstantContactChannel"))) instant = true;
                // Older snapshots have no leadFormsCount: do not guess from the raw form count
                int n = (int) asLong(p.get("leadFormsCount"), 0);
                if (n <= 0) continue;
                forms += n;
                if (!Boolean.TRUE.equals(p.get("leadFormsProtected"))) allProtected = false;
                pages.add(pathOf(String.valueOf(p.get("url"))) + " (" + n + ")");
            }
        }
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("pages", pages);
        out.put("forms", forms + homeForms);
        out.put("homeForms", homeForms);
        out.put("homeTrigger", homeTrigger);
        out.put("allProtected", forms + homeForms > 0 && allProtected);
        out.put("instant", instant);
        return out;
    }

    /**
     * The step behind the homepage start form (agent_browse.entry_step, Diagnostic/Pro), or null when
     * the form was not submitted or the page that opened was not recognised.
     */
    @SuppressWarnings("unchecked")
    static Map<String, Object> entryStep(Map<String, Object> report) {
        if (report == null || !(report.get("agent_browse") instanceof Map<?, ?> browse)) return null;
        if (!(browse.get("entry_step") instanceof Map<?, ?> step)) return null;
        String kind = String.valueOf(step.get("kind"));
        if (!Boolean.TRUE.equals(step.get("submitted")) || "unknown".equals(kind) || "null".equals(kind)) return null;
        return (Map<String, Object>) step;
    }

    /** A step that asks for a contact (form or OAuth). "started" asks for none. */
    static boolean entryStepTakesContact(Map<String, Object> step) {
        return step != null && !"started".equals(String.valueOf(step.get("kind")));
    }

    /**
     * Lead check status for a start form. Contact step with anti-spam or OAuth: good. Sign-up / sign-in
     * without one: needs attention (an account step may still confirm the email, which the audit cannot
     * see). A plain contact form without one: critical, like any lead form. The service running without
     * a contact: bots spend the owner's resources — critical unless the start form itself is protected.
     */
    static String entryStepStatus(Map<String, Object> step, boolean startFormProtected) {
        if (step == null) return "na";
        String kind = String.valueOf(step.get("kind"));
        if ("started".equals(kind)) return startFormProtected ? "warn" : "bad";
        if (Boolean.TRUE.equals(step.get("isProtected"))) return "good";
        return "contact".equals(kind) ? "bad" : "warn";
    }

    /** Check status severity: bad > warn > good; "na" (not checked) never outranks a judged status. */
    static int statusRank(String status) {
        return "bad".equals(status) ? 3 : "warn".equals(status) ? 2 : "good".equals(status) ? 1 : 0;
    }

    static String entryRecVariant(Map<String, Object> step, String status) {
        if (step == null) return "entry";
        if ("started".equals(String.valueOf(step.get("kind")))) return "entry_started";
        return "good".equals(status) ? "entry_protected" : "entry_unprotected";
    }

    @SuppressWarnings("unchecked")
    static String entryStepDetail(Map<String, Object> step, List<String> startProviders, String lang) {
        String kind = String.valueOf(step.get("kind"));
        String path = pathOf(String.valueOf(step.get("url")));
        List<String> fields = new ArrayList<>();
        if (Boolean.TRUE.equals(step.get("hasNameField"))) fields.add(ReportFindingsCatalog.tr(lang, "имя", "name", "שם"));
        if (Boolean.TRUE.equals(step.get("hasEmailField"))) fields.add("email");
        if (Boolean.TRUE.equals(step.get("hasPhoneField"))) fields.add(ReportFindingsCatalog.tr(lang, "телефон", "phone", "טלפון"));
        if (Boolean.TRUE.equals(step.get("hasPasswordField"))) fields.add(ReportFindingsCatalog.tr(lang, "пароль", "password", "סיסמה"));
        String fieldList = String.join(", ", fields);
        List<String> providers = (List<String>) step.getOrDefault("providers", List.of());
        List<String> oauth = (List<String>) step.getOrDefault("oauth", List.of());
        String opened = switch (kind) {
            case "signup" -> ReportFindingsCatalog.tr(lang,
                    "открылась регистрация " + path + " (" + fieldList + ")",
                    "a sign-up page opened, " + path + " (" + fieldList + ")",
                    "נפתח דף הרשמה " + path + " (" + fieldList + ")");
            case "signin" -> ReportFindingsCatalog.tr(lang,
                    "открылся вход " + path + " (" + fieldList + ")",
                    "a sign-in page opened, " + path + " (" + fieldList + ")",
                    "נפתח דף התחברות " + path + " (" + fieldList + ")");
            case "contact" -> ReportFindingsCatalog.tr(lang,
                    "открылась форма контакта " + path + " (" + fieldList + ")",
                    "a contact form opened, " + path + " (" + fieldList + ")",
                    "נפתח טופס פרטי קשר " + path + " (" + fieldList + ")");
            case "oauth" -> ReportFindingsCatalog.tr(lang,
                    "открылся вход через " + String.join(" / ", oauth) + " " + path,
                    "a " + String.join(" / ", oauth) + " sign-in opened, " + path,
                    "נפתחה התחברות עם " + String.join(" / ", oauth) + " " + path);
            default -> ReportFindingsCatalog.tr(lang,
                    "сервис запустился без регистрации и без контакта (" + path + ")",
                    "the service started without sign-up or a contact (" + path + ")",
                    "השירות הופעל בלי הרשמה ובלי פרטי קשר (" + path + ")");
        };
        StringBuilder sb = new StringBuilder(ReportFindingsCatalog.tr(lang,
                "Форма запуска на главной (поле адреса сайта) отправлена с адресом сайта: ",
                "The homepage start form (site address field) was submitted with the site's address: ",
                "טופס ההפעלה בעמוד הבית (שדה כתובת אתר) נשלח עם כתובת האתר: ")).append(opened);
        List<String> protection = new ArrayList<>("started".equals(kind) ? startProviders : providers);
        if (!"started".equals(kind) && !"oauth".equals(kind)) {
            oauth.forEach(o -> protection.add(ReportFindingsCatalog.tr(lang, "вход через ", "sign-in with ", "התחברות עם ") + o));
        }
        sb.append("started".equals(kind)
                        ? ReportFindingsCatalog.tr(lang, ". Антиспам на форме запуска: ", ". Anti-spam on the start form: ", ". אנטי-ספאם בטופס ההפעלה: ")
                        : ReportFindingsCatalog.tr(lang, ". Антиспам на этом шаге: ", ". Anti-spam on this step: ", ". אנטי-ספאם בשלב הזה: "))
                .append(protection.isEmpty()
                        ? ReportFindingsCatalog.tr(lang, "не обнаружен", "not detected", "לא זוהה")
                        : String.join(", ", protection));
        return sb.toString();
    }

    /** The platform with the single highest score, or null when none matched or the top score is shared. */
    static String pickPlatform(Map<String, Integer> scores) {
        String best = null;
        int bestScore = 0;
        boolean tie = false;
        for (Map.Entry<String, Integer> e : scores.entrySet()) {
            int s = e.getValue() == null ? 0 : e.getValue();
            if (s > bestScore) {
                best = e.getKey();
                bestScore = s;
                tie = false;
            } else if (s == bestScore && s > 0) {
                tie = true;
            }
        }
        return tie ? null : best;
    }

    /** HTTP layer: TLS, TTFB, security headers, robots.txt and sitemap.xml. */
    private static Map<String, Object> auditInfrastructure(String targetUrl) {
        System.out.println("\n[+] Проверка инфраструктуры: TTFB, security headers, robots.txt / sitemap.xml...");
        Map<String, Object> infra = new LinkedHashMap<>();

        URI base;
        try {
            base = URI.create(targetUrl);
        } catch (Exception e) {
            infra.put("error", "Некорректный целевой URL: " + targetUrl);
            return infra;
        }
        String origin = base.getScheme() + "://" + base.getAuthority();
        infra.put("origin", origin);
        infra.put("is_https", "https".equalsIgnoreCase(base.getScheme()));

        HttpClient client = HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(15))
                .followRedirects(HttpClient.Redirect.NORMAL)
                .build();

        // Where the homepage actually lands after redirects (www → apex, http → https): robots.txt and
        // sitemap live there (AUD-229: www/sitemap.xml 404, apex/sitemap.xml → sitemap_index.xml 200)
        String siteOrigin = origin;
        try {
            // Warm-up request so TTFB is not distorted by TLS handshake and cold cache
            HttpResponse<Void> warm = client.send(documentRequest(base), HttpResponse.BodyHandlers.discarding());
            URI landed = warm.uri();
            if (landed != null && landed.getScheme() != null && landed.getAuthority() != null) {
                siteOrigin = landed.getScheme() + "://" + landed.getAuthority();
            }

            long startNs = System.nanoTime();
            HttpResponse<java.io.InputStream> response = client.send(documentRequest(base), HttpResponse.BodyHandlers.ofInputStream());
            long ttfbMs = (System.nanoTime() - startNs) / 1_000_000L;
            try (java.io.InputStream body = response.body()) {
                body.readNBytes(1);
            }

            infra.put("http_status", response.statusCode());
            infra.put("ttfb_ms", ttfbMs);
            infra.put("server", response.headers().firstValue("server").orElse(null));

            // Headers used for technology fingerprinting (CDN / host / framework)
            Map<String, String> techHeaders = new LinkedHashMap<>();
            for (String name : List.of(
                    "server", "x-powered-by", "via", "cf-ray", "cf-cache-status", "cf-mitigated",
                    "x-vercel-id", "x-vercel-cache", "x-nextjs-cache", "x-nf-request-id",
                    "x-amz-cf-id", "x-cache", "x-shopify-stage", "x-shopid", "x-drupal-cache",
                    "x-drupal-dynamic-cache", "x-generator", "x-hostinger", "x-dns-prefetch-control")) {
                response.headers().firstValue(name).ifPresent(v -> techHeaders.put(name, v));
            }
            infra.put("technology_headers", techHeaders);

Map<String, Object> securityHeaders = new LinkedHashMap<>();
            List<String> missing = new ArrayList<>();
            for (Map.Entry<String, String> header : SECURITY_HEADERS.entrySet()) {
                String value = response.headers().firstValue(header.getKey()).orElse(null);
                securityHeaders.put(header.getKey(), value);
                if (value == null || value.isBlank()) {
                    missing.add(header.getValue());
                }
            }
            infra.put("security_headers", securityHeaders);
            infra.put("security_headers_missing", missing);
            infra.put("security_headers_present", SECURITY_HEADERS.size() - missing.size());
            System.out.println("  TTFB: " + ttfbMs + " ms | Security headers: "
                    + (SECURITY_HEADERS.size() - missing.size()) + " из " + SECURITY_HEADERS.size());
        } catch (Exception e) {
            System.err.println("  [!] Не удалось измерить TTFB и заголовки безопасности: " + e.getMessage());
            infra.put("document_error", e.getMessage());
        }

        infra.put("site_origin", siteOrigin);
        // The landed origin first, then the typed one if it differs
        List<String> origins = new ArrayList<>(List.of(siteOrigin));
        if (!origins.contains(origin)) origins.add(origin);

        List<String> sitemapCandidates = new ArrayList<>();
        Object robotsStatus = "ERROR";
        boolean hasRobots = false;
        for (String o : origins) {
            try {
                HttpResponse<String> robots = client.send(documentRequest(URI.create(o + "/robots.txt")),
                        HttpResponse.BodyHandlers.ofString());
                String body = textBody(robots);
                // SPA hosts often answer 200 with index.html instead of a real robots.txt
                boolean isRealRobots = robots.statusCode() == 200 && !body.stripLeading().startsWith("<");
                robotsStatus = robots.statusCode();
                if (isRealRobots) {
                    hasRobots = true;
                    for (String line : body.split("\\R")) {
                        String trimmed = line.trim();
                        if (trimmed.toLowerCase().startsWith("sitemap:")) {
                            String url = trimmed.substring("sitemap:".length()).trim();
                            if (!url.isEmpty()) sitemapCandidates.add(url);
                        }
                    }
                    break;
                }
            } catch (Exception e) {
                infra.put("robots_txt_error", e.getMessage());
            }
        }
        infra.put("robots_txt_status", robotsStatus);
        infra.put("has_robots_txt", hasRobots);
        infra.put("robots_sitemap_directives", new ArrayList<>(sitemapCandidates));

        // Standard locations when robots.txt names none: plain, Yoast / Rank Math index, WordPress core
        for (String o : origins) {
            for (String path : List.of("/sitemap.xml", "/sitemap_index.xml", "/wp-sitemap.xml", "/sitemap-index.xml")) {
                String candidate = o + path;
                if (!sitemapCandidates.contains(candidate)) sitemapCandidates.add(candidate);
            }
        }
        boolean sitemapFound = false;
        Object lastStatus = "ERROR";
        String sitemapUrl = null;
        String sitemapBody = "";
        int sitemapUrlsCount = 0;
        for (String candidate : sitemapCandidates) {
            try {
                HttpResponse<String> sitemap = client.send(documentRequest(URI.create(candidate)),
                        HttpResponse.BodyHandlers.ofString());
                lastStatus = sitemap.statusCode();
                String body = textBody(sitemap);
                if (sitemap.statusCode() == 200 && (body.contains("<urlset") || body.contains("<sitemapindex"))) {
                    sitemapFound = true;
                    sitemapUrl = candidate;
                    sitemapBody = body;
                    sitemapUrlsCount = countOccurrences(body, "<loc>");
                    break;
                }
            } catch (Exception ignored) {
                // try the next candidate
            }
        }
        infra.put("has_sitemap_xml", sitemapFound);
        infra.put("sitemap_xml_status", lastStatus);
        infra.put("sitemap_url", sitemapUrl);
        infra.put("sitemap_urls_count", sitemapUrlsCount);
        infra.put("sitemap_locs", extractSitemapLocs(sitemapBody, 40));
        System.out.println("  robots.txt: " + infra.get("robots_txt_status")
                + " | sitemap.xml: " + (sitemapFound ? "200 OK (" + sitemapUrlsCount + " URL)" : lastStatus));

        return infra;
    }

    private static String originOf(String targetUrl) {
        try {
            URI base = URI.create(targetUrl);
            return base.getScheme() + "://" + base.getAuthority();
        } catch (Exception e) {
            return targetUrl;
        }
    }

    /** HTTP + DOM checks for AI assistants, MCP discovery, brand facts and GA4 consent readiness. */
    @SuppressWarnings("unchecked")
    private static Map<String, Object> collectAiVisibility(String origin, Map<String, Object> domSignals) {
        System.out.println("\n[+] AI Visibility: llms.txt, MCP manifest, /about, robots AI rules, JSON-LD...");
        Map<String, Object> aiVis = new LinkedHashMap<>();
        HttpClient client = HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(15))
                .followRedirects(HttpClient.Redirect.NORMAL)
                .build();

        String host = "";
        try {
            host = URI.create(origin).getHost();
        } catch (Exception ignored) {}

        Map<String, Object> llms = fetchLlmsTxt(client, origin, host);
        aiVis.put("llms_txt", llms);

        Map<String, Object> mcpManifest = fetchMcpManifest(client, origin);
        aiVis.put("mcp_manifest", mcpManifest);

        Map<String, Object> mcpBrand = fetchMcpBrandApi(client, origin);
        aiVis.put("mcp_brand_api", mcpBrand);

        Map<String, Object> aboutPage = fetchAboutPage(client, origin);
        aiVis.put("about_page", aboutPage);

        int robotsStatus = 0;
        String robotsBody = "";
        Map<String, Object> robotsAi;
        try {
            HttpResponse<String> robotsResp = client.send(
                    documentRequest(URI.create(origin + "/robots.txt")),
                    HttpResponse.BodyHandlers.ofString());
            robotsStatus = robotsResp.statusCode();
            robotsBody = textBody(robotsResp);
            robotsAi = robotsAiFromBody(robotsStatus, robotsBody);
        } catch (Exception e) {
            robotsAi = robotsAiError(e.getMessage());
        }
        aiVis.put("robots_ai", robotsAi);

        Map<String, Object> dom = domSignals != null ? new LinkedHashMap<>(domSignals) : new LinkedHashMap<>();
        aiVis.put("dom", dom);

        Map<String, Object> vercelLevel1 = collectVercelLevel1(
                client, origin, robotsStatus, robotsBody, robotsAi, dom);
        aiVis.put("vercel_level1", vercelLevel1);

        // Commercial score stays at 7 criteria — L1 markdown/signals/sitemap are reported, not weighted.
        int checksPassed = 0;
        int checksTotal = 7;
        if (Boolean.TRUE.equals(llms.get("ok"))) checksPassed++;
        if (Boolean.TRUE.equals(mcpManifest.get("ok"))) checksPassed++;
        if (Boolean.TRUE.equals(aboutPage.get("ok"))) checksPassed++;
        if (!Boolean.TRUE.equals(robotsAi.get("severe_block"))) checksPassed++;
        if (Boolean.TRUE.equals(dom.get("organization_schema"))) checksPassed++;
        if (Boolean.TRUE.equals(dom.get("llms_describedby"))) checksPassed++;
        if (gaSignal(dom) && Boolean.TRUE.equals(dom.get("gtag_consent_stub"))) {
            checksPassed++;
        } else if (gaSignal(dom)) {
            // partial credit for dataLayer without full consent stub
            checksPassed++;
        }

        int score = checksTotal == 0 ? 0 : (int) Math.round(checksPassed * 100.0 / checksTotal);
        aiVis.put("checks_passed", checksPassed);
        aiVis.put("checks_total", checksTotal);
        aiVis.put("score", score);

        System.out.printf("  AI Visibility score: %d/%d (%d%%) | llms.txt %s | MCP %s | robots severe_block %s%n",
                checksPassed, checksTotal, score,
                Boolean.TRUE.equals(llms.get("ok")) ? "OK" : "FAIL",
                Boolean.TRUE.equals(mcpManifest.get("ok")) ? "OK" : "FAIL",
                robotsAi.get("severe_block"));
        System.out.printf("  Agent Readiness L1: %s/5 (%s%%) — not weighted in AI Visibility score%n",
                vercelLevel1.getOrDefault("checks_passed", 0),
                vercelLevel1.getOrDefault("score", 0));
        return aiVis;
    }

    private static Map<String, Object> fetchLlmsTxt(HttpClient client, String origin, String host) {
        Map<String, Object> result = new LinkedHashMap<>();
        try {
            HttpResponse<String> response = client.send(
                    documentRequest(URI.create(origin + "/llms.txt")),
                    HttpResponse.BodyHandlers.ofString());
            String body = textBody(response);
            result.put("status", response.statusCode());
            boolean startsMarkdown = body.stripLeading().startsWith("#");
            boolean hasBrand = body.contains("Erythro") || (!host.isEmpty() && body.toLowerCase().contains(host.toLowerCase()));
            boolean hasStructure = body.contains("##") || body.contains(">");
            boolean ok = response.statusCode() == 200 && startsMarkdown && hasBrand && hasStructure;
            result.put("ok", ok);
            result.put("has_h1", startsMarkdown);
            result.put("has_brand", hasBrand);
            result.put("has_structure", hasStructure);
        } catch (Exception e) {
            result.put("status", "ERROR");
            result.put("ok", false);
            result.put("error", e.getMessage());
        }
        return result;
    }

    private static Map<String, Object> fetchMcpManifest(HttpClient client, String origin) {
        Map<String, Object> result = new LinkedHashMap<>();
        try {
            HttpResponse<String> response = client.send(
                    documentRequest(URI.create(origin + "/.well-known/mcp")),
                    HttpResponse.BodyHandlers.ofString());
            result.put("status", response.statusCode());
            String contentType = response.headers().firstValue("content-type").orElse("");
            result.put("content_type", contentType);
            boolean jsonType = contentType.toLowerCase().contains("json");
            boolean hasVersion = false;
            boolean hasEndpoints = false;
            if (response.statusCode() == 200 && jsonType) {
                JsonNode root = new ObjectMapper().readTree(response.body());
                hasVersion = root.has("mcp_version");
                hasEndpoints = root.has("endpoints");
            }
            result.put("has_mcp_version", hasVersion);
            result.put("has_endpoints", hasEndpoints);
            result.put("ok", response.statusCode() == 200 && jsonType && hasVersion && hasEndpoints);
        } catch (Exception e) {
            result.put("status", "ERROR");
            result.put("ok", false);
            result.put("error", e.getMessage());
        }
        return result;
    }

    private static Map<String, Object> fetchMcpBrandApi(HttpClient client, String origin) {
        Map<String, Object> result = new LinkedHashMap<>();
        try {
            HttpResponse<String> response = client.send(
                    documentRequest(URI.create(origin + "/api/mcp")),
                    HttpResponse.BodyHandlers.ofString());
            result.put("status", response.statusCode());
            boolean hasName = false;
            boolean hasUrl = false;
            boolean hasCanonical = false;
            if (response.statusCode() == 200) {
                JsonNode root = new ObjectMapper().readTree(response.body());
                hasName = root.has("name");
                hasUrl = root.has("url");
                hasCanonical = root.has("canonicalPages");
            }
            result.put("has_name", hasName);
            result.put("has_url", hasUrl);
            result.put("has_canonical_pages", hasCanonical);
            result.put("ok", response.statusCode() == 200 && hasName && hasUrl);
            result.put("warn_missing_canonical", response.statusCode() == 200 && hasName && hasUrl && !hasCanonical);
        } catch (Exception e) {
            result.put("status", "ERROR");
            result.put("ok", false);
            result.put("error", e.getMessage());
        }
        return result;
    }

    private static Map<String, Object> fetchAboutPage(HttpClient client, String origin) {
        Map<String, Object> result = new LinkedHashMap<>();
        try {
            HttpResponse<String> response = client.send(
                    documentRequest(URI.create(origin + "/about")),
                    HttpResponse.BodyHandlers.ofString());
            String body = response.body() == null ? "" : response.body();
            String lower = body.toLowerCase();
            result.put("status", response.statusCode());
            boolean hasBrandFacts = lower.contains("brand facts") || lower.contains("organization")
                    || body.contains("<dl") || lower.contains("tel:") || lower.contains("mailto:");
            result.put("has_brand_markers", hasBrandFacts);
            result.put("ok", response.statusCode() == 200 && hasBrandFacts);
        } catch (Exception e) {
            result.put("status", "ERROR");
            result.put("ok", false);
            result.put("error", e.getMessage());
        }
        return result;
    }

    /** "; training closed for: GPTBot, …" when robots.txt blocks only training crawlers. */
    @SuppressWarnings("unchecked")
    private static String trainingBlockNote(Map<String, Object> robotsAi, String lang) {
        List<String> training = robotsAi.get("training_blocked_bots") instanceof List
                ? (List<String>) robotsAi.get("training_blocked_bots") : List.of();
        if (training.isEmpty()) return "";
        String bots = String.join(", ", training);
        return ReportFindingsCatalog.tr(lang,
                "; обучение моделей закрыто (это не мешает ответам AI): " + bots,
                "; model training is closed (this does not stop AI answers): " + bots,
                "; אימון מודלים חסום (זה לא מונע תשובות AI): " + bots);
    }

    private static Map<String, Object> robotsAiFromBody(int status, String body) {
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("status", status);
        if (status != 200 || body.stripLeading().startsWith("<")) {
            result.put("severe_block", false);
            result.put("blocked_bots", List.of());
            result.put("allowed_bots", List.of());
            result.put("explicit_allow_bots", List.of());
            result.put("cloudflare_managed", false);
            result.put("ok", false);
            return result;
        }
        Map<String, Object> parsed = parseRobotsAiAccess(body);
        result.putAll(parsed);
        result.put("ok", !Boolean.TRUE.equals(parsed.get("severe_block")));
        return result;
    }

    private static Map<String, Object> robotsAiError(String message) {
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("status", "ERROR");
        result.put("severe_block", false);
        result.put("blocked_bots", List.of());
        result.put("allowed_bots", List.of());
        result.put("explicit_allow_bots", List.of());
        result.put("cloudflare_managed", false);
        result.put("ok", false);
        result.put("error", message);
        return result;
    }

    /** Detects Cloudflare Managed robots.txt and AI crawler allow/disallow on root. */
    private static Map<String, Object> parseRobotsAiAccess(String robotsBody) {
        List<String> blockedBots = new ArrayList<>();
        List<String> allowedBots = new ArrayList<>();
        List<String> explicitAllowBots = new ArrayList<>();
        List<String> answerBlockedBots = new ArrayList<>();
        List<String> trainingBlockedBots = new ArrayList<>();
        boolean cloudflareManaged = robotsBody.contains("BEGIN Cloudflare Managed");

        Map<String, List<String>> rulesByAgent = indexRobotsAllowDisallow(robotsBody);

        for (String bot : AI_CRAWLER_BOTS) {
            String botLower = bot.toLowerCase(Locale.ROOT);
            boolean hasOwnBlock = rulesByAgent.containsKey(botLower);
            List<String> rules = hasOwnBlock ? rulesByAgent.get(botLower) : rulesByAgent.get("*");
            if (rules == null) {
                allowedBots.add(bot);
                continue;
            }
            boolean hasAllowRoot = robotsHasAllowRoot(rules);
            boolean hasDisallowRoot = robotsHasDisallowRoot(rules);
            if (hasDisallowRoot && !hasAllowRoot) {
                blockedBots.add(bot);
                (AI_ANSWER_BOTS.contains(bot) ? answerBlockedBots : trainingBlockedBots).add(bot);
            } else {
                allowedBots.add(bot);
                if (hasOwnBlock && hasAllowRoot) {
                    explicitAllowBots.add(bot);
                }
            }
        }

        Map<String, Object> parsed = new LinkedHashMap<>();
        parsed.put("severe_block", !answerBlockedBots.isEmpty());
        parsed.put("blocked_bots", blockedBots);
        parsed.put("answer_blocked_bots", answerBlockedBots);
        parsed.put("training_blocked_bots", trainingBlockedBots);
        parsed.put("allowed_bots", allowedBots);
        parsed.put("explicit_allow_bots", explicitAllowBots);
        parsed.put("cloudflare_managed", cloudflareManaged);
        return parsed;
    }

    private static Map<String, List<String>> indexRobotsAllowDisallow(String robotsBody) {
        Map<String, List<String>> rulesByAgent = new LinkedHashMap<>();
        String currentAgent = "*";
        for (String line : robotsBody.split("\\R")) {
            String trimmed = line.trim();
            if (trimmed.isEmpty() || trimmed.startsWith("#")) continue;
            int colon = trimmed.indexOf(':');
            if (colon < 0) continue;
            String key = trimmed.substring(0, colon).trim().toLowerCase(Locale.ROOT);
            String value = trimmed.substring(colon + 1).trim();
            if ("user-agent".equals(key)) {
                currentAgent = value.toLowerCase(Locale.ROOT);
                rulesByAgent.computeIfAbsent(currentAgent, k -> new ArrayList<>());
            } else if ("disallow".equals(key) || "allow".equals(key)) {
                rulesByAgent.computeIfAbsent(currentAgent, k -> new ArrayList<>()).add(key + ":" + value);
            }
        }
        return rulesByAgent;
    }

    // An empty "Disallow:" allows everything (RFC 9309), it is not a root block: AUD-226 had
    // "User-agent: * / Disallow:" reported as "Disallow: / for AI bots".
    private static boolean robotsHasAllowRoot(List<String> rules) {
        return rules.stream().anyMatch(r -> {
            String v = r.substring(r.indexOf(':') + 1).trim();
            return (r.startsWith("allow:") && ("/".equals(v) || "/*".equals(v)))
                    || (r.startsWith("disallow:") && v.isEmpty());
        });
    }

    private static boolean robotsHasDisallowRoot(List<String> rules) {
        return rules.stream().anyMatch(r -> {
            String v = r.substring(r.indexOf(':') + 1).trim();
            return r.startsWith("disallow:") && ("/".equals(v) || "/*".equals(v));
        });
    }

    /**
     * Vercel Level 1 / contentsignals.org agent-readiness (5 checks).
     * Nested under ai_visibility.vercel_level1 — does not change the 7-criteria commercial score.
     */
    private static Map<String, Object> collectVercelLevel1(
            HttpClient client,
            String origin,
            int robotsStatus,
            String robotsBody,
            Map<String, Object> robotsAi,
            Map<String, Object> dom) {
        Map<String, Object> l1 = new LinkedHashMap<>();

        Map<String, Object> robotsTxt = evaluateRobotsTxtHouseRules(robotsStatus, robotsBody);
        l1.put("robots_txt", robotsTxt);

        Map<String, Object> sitemap = evaluateSitemapForAgents(client, origin, robotsBody);
        l1.put("sitemap", sitemap);

        Map<String, Object> crawler = evaluateAiCrawlerRules(robotsTxt, robotsAi);
        l1.put("ai_crawler_rules", crawler);

        Map<String, Object> signals = parseContentSignals(robotsBody);
        l1.put("content_signals", signals);

        boolean markdownAlternate = Boolean.TRUE.equals(dom.get("markdown_alternate"));
        Map<String, Object> markdown = evaluateMarkdownNegotiation(client, origin, markdownAlternate);
        l1.put("markdown_negotiation", markdown);
        if (markdown.get("content_signal_header") != null) {
            signals.put("http_header", markdown.get("content_signal_header"));
        }

        int passed = 0;
        if (Boolean.TRUE.equals(robotsTxt.get("ok"))) passed++;
        if (Boolean.TRUE.equals(sitemap.get("ok"))) passed++;
        if (Boolean.TRUE.equals(crawler.get("ok"))) passed++;
        if (Boolean.TRUE.equals(signals.get("ok"))) passed++;
        if (Boolean.TRUE.equals(markdown.get("ok"))) passed++;
        l1.put("checks_passed", passed);
        l1.put("checks_total", 5);
        l1.put("score", (int) Math.round(passed * 100.0 / 5.0));
        return l1;
    }

    private static Map<String, Object> evaluateRobotsTxtHouseRules(int status, String body) {
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("status", status);
        boolean notHtml = status == 200 && body != null && !body.stripLeading().startsWith("<");
        boolean hasUserAgent = false;
        boolean hasAllowOrDisallow = false;
        boolean hasHost = false;
        boolean cloudflareManaged = body != null && body.contains("BEGIN Cloudflare Managed");
        if (notHtml) {
            for (String line : body.split("\\R")) {
                String trimmed = line.trim();
                if (trimmed.isEmpty() || trimmed.startsWith("#")) continue;
                int colon = trimmed.indexOf(':');
                if (colon < 0) continue;
                String key = trimmed.substring(0, colon).trim().toLowerCase(Locale.ROOT);
                if ("user-agent".equals(key)) hasUserAgent = true;
                if ("allow".equals(key) || "disallow".equals(key)) hasAllowOrDisallow = true;
                if ("host".equals(key) && !trimmed.substring(colon + 1).trim().isEmpty()) hasHost = true;
            }
        }
        boolean starBlocksRoot = false;
        if (notHtml) {
            List<String> starRules = indexRobotsAllowDisallow(body).get("*");
            if (starRules != null) {
                starBlocksRoot = robotsHasDisallowRoot(starRules) && !robotsHasAllowRoot(starRules);
            }
        }
        boolean ok = notHtml && hasUserAgent && hasAllowOrDisallow && !starBlocksRoot;
        result.put("ok", ok);
        result.put("has_user_agent", hasUserAgent);
        result.put("has_allow_or_disallow", hasAllowOrDisallow);
        result.put("star_blocks_root", starBlocksRoot);
        result.put("cloudflare_managed", cloudflareManaged);
        result.put("has_host", hasHost);
        return result;
    }

    private static Map<String, Object> evaluateAiCrawlerRules(
            Map<String, Object> robotsTxt, Map<String, Object> robotsAi) {
        Map<String, Object> result = new LinkedHashMap<>();
        boolean severe = Boolean.TRUE.equals(robotsAi.get("severe_block"));
        boolean houseOk = Boolean.TRUE.equals(robotsTxt.get("ok"));
        result.put("ok", houseOk && !severe);
        result.put("severe_block", severe);
        result.put("allowed_bots", robotsAi.getOrDefault("allowed_bots", List.of()));
        result.put("blocked_bots", robotsAi.getOrDefault("blocked_bots", List.of()));
        result.put("explicit_allow_bots", robotsAi.getOrDefault("explicit_allow_bots", List.of()));
        return result;
    }

    private static Map<String, Object> parseContentSignals(String robotsBody) {
        Map<String, Object> result = new LinkedHashMap<>();
        Map<String, String> signals = new LinkedHashMap<>();
        int validDirectives = 0;
        if (robotsBody != null && !robotsBody.stripLeading().startsWith("<")) {
            for (String line : robotsBody.split("\\R")) {
                String trimmed = line.trim();
                if (trimmed.isEmpty() || trimmed.startsWith("#")) continue;
                int colon = trimmed.indexOf(':');
                if (colon < 0) continue;
                String key = trimmed.substring(0, colon).trim().toLowerCase(Locale.ROOT);
                if (!"content-signal".equals(key)) continue;
                String value = trimmed.substring(colon + 1).trim();
                Map<String, String> parsed = parseContentSignalValue(value);
                if (!parsed.isEmpty()) {
                    validDirectives++;
                    signals.putAll(parsed);
                }
            }
        }
        boolean present = validDirectives > 0;
        boolean hasAllThree = signals.containsKey("search")
                && signals.containsKey("ai-input")
                && signals.containsKey("ai-train");
        result.put("ok", present);
        result.put("present", present);
        result.put("signals", signals);
        result.put("has_all_three_keys", hasAllThree);
        result.put("directive_count", validDirectives);
        return result;
    }

    /** Parses `ai-train=no, search=yes` or `/about ai-train=yes, search=yes`. */
    private static Map<String, String> parseContentSignalValue(String raw) {
        Map<String, String> out = new LinkedHashMap<>();
        if (raw == null || raw.isBlank()) return out;
        String rest = raw.trim();
        if (rest.startsWith("/")) {
            int space = rest.indexOf(' ');
            if (space < 0) return out;
            rest = rest.substring(space + 1).trim();
        }
        for (String token : rest.split(",")) {
            String pair = token.trim();
            int eq = pair.indexOf('=');
            if (eq <= 0) continue;
            String k = pair.substring(0, eq).trim().toLowerCase(Locale.ROOT);
            String v = pair.substring(eq + 1).trim().toLowerCase(Locale.ROOT);
            if (!("search".equals(k) || "ai-input".equals(k) || "ai-train".equals(k))) continue;
            if (!("yes".equals(v) || "no".equals(v))) continue;
            out.put(k, v);
        }
        return out;
    }

    private static Map<String, Object> evaluateSitemapForAgents(
            HttpClient client, String origin, String robotsBody) {
        Map<String, Object> result = new LinkedHashMap<>();
        String directiveUrl = null;
        if (robotsBody != null) {
            for (String line : robotsBody.split("\\R")) {
                String trimmed = line.trim();
                if (trimmed.toLowerCase(Locale.ROOT).startsWith("sitemap:")) {
                    String url = trimmed.substring("sitemap:".length()).trim();
                    if (url.startsWith("http://") || url.startsWith("https://")) {
                        directiveUrl = url;
                        break;
                    }
                }
            }
        }
        boolean hasDirective = directiveUrl != null;
        String fetchUrl = hasDirective ? directiveUrl : origin + "/sitemap.xml";
        result.put("robots_sitemap_directive", hasDirective);
        result.put("sitemap_url", fetchUrl);

        int status = 0;
        boolean isXml = false;
        int locCount = 0;
        double lastmodRatio = 0;
        try {
            HttpResponse<String> response = client.send(
                    documentRequest(URI.create(fetchUrl)),
                    HttpResponse.BodyHandlers.ofString());
            status = response.statusCode();
            String body = response.body() == null ? "" : response.body();
            isXml = status == 200 && (body.contains("<urlset") || body.contains("<sitemapindex"));
            if (isXml) {
                List<String> locs = extractSitemapLocs(body, 10_000);
                locCount = 0;
                for (String loc : locs) {
                    if (loc.startsWith("http://") || loc.startsWith("https://")) locCount++;
                }
                int lastmodCount = countOccurrences(body, "<lastmod>");
                lastmodRatio = locCount == 0 ? 0 : Math.min(1.0, lastmodCount / (double) locCount);
            }
        } catch (Exception e) {
            result.put("error", e.getMessage());
            status = 0;
        }
        result.put("status", status == 0 ? "ERROR" : status);
        result.put("is_xml", isXml);
        result.put("loc_count", locCount);
        result.put("lastmod_ratio", Math.round(lastmodRatio * 1000.0) / 1000.0);
        result.put("ok", hasDirective && isXml && locCount >= 1);
        return result;
    }

    private static Map<String, Object> evaluateMarkdownNegotiation(
            HttpClient client, String origin, boolean domAlternateLink) {
        Map<String, Object> result = new LinkedHashMap<>();
        URI home = URI.create(origin.endsWith("/") ? origin : origin + "/");
        result.put("dom_alternate_link", domAlternateLink);
        try {
            HttpResponse<String> mdResp = client.send(
                    acceptRequest(home, "text/markdown"),
                    HttpResponse.BodyHandlers.ofString());
            String mdType = mdResp.headers().firstValue("content-type").orElse("");
            String mdBody = textBody(mdResp);
            String vary = mdResp.headers().firstValue("vary").orElse("");
            boolean varyAccept = Arrays.stream(vary.split(","))
                    .map(String::trim)
                    .anyMatch(t -> t.equalsIgnoreCase("Accept"));
            boolean mdTypeOk = isMarkdownContentType(mdType);
            boolean mdNotHtml = !looksLikeHtml(mdBody);
            boolean mdLooks = looksLikeMarkdown(mdBody);
            boolean aPass = mdResp.statusCode() == 200 && mdTypeOk && mdNotHtml && mdLooks;

            result.put("status", mdResp.statusCode());
            result.put("content_type", mdType);
            result.put("is_markdown_body", mdLooks && mdNotHtml);
            result.put("vary_accept", varyAccept);
            result.put("body_length", mdBody.length());
            mdResp.headers().firstValue("content-signal").ifPresent(h -> result.put("content_signal_header", h));

            HttpResponse<String> htmlResp = client.send(
                    acceptRequest(home, "text/html"),
                    HttpResponse.BodyHandlers.ofString());
            String htmlType = htmlResp.headers().firstValue("content-type").orElse("");
            String htmlBody = htmlResp.body() == null ? "" : htmlResp.body();
            boolean htmlStillHtml = htmlType.toLowerCase(Locale.ROOT).contains("html") || looksLikeHtml(htmlBody);
            boolean browserBroken = isMarkdownContentType(htmlType)
                    || (looksLikeMarkdown(htmlBody) && !looksLikeHtml(htmlBody));
            result.put("html_still_html", htmlStillHtml);
            result.put("browser_broken", browserBroken);
            result.put("html_status", htmlResp.statusCode());
            result.put("ok", aPass && !browserBroken);
        } catch (Exception e) {
            result.put("status", "ERROR");
            result.put("ok", false);
            result.put("is_markdown_body", false);
            result.put("vary_accept", false);
            result.put("html_still_html", false);
            result.put("browser_broken", false);
            result.put("error", e.getMessage());
        }
        return result;
    }

    private static boolean isMarkdownContentType(String contentType) {
        String c = contentType == null ? "" : contentType.toLowerCase(Locale.ROOT);
        return c.contains("text/markdown") || c.contains("text/x-markdown") || c.contains("text/vnd.markdown");
    }

    private static boolean looksLikeHtml(String body) {
        if (body == null || body.isBlank()) return false;
        String lead = body.stripLeading().toLowerCase(Locale.ROOT);
        return lead.startsWith("<!doctype") || lead.startsWith("<html") || lead.startsWith("<head");
    }

    private static boolean looksLikeMarkdown(String body) {
        if (body == null || body.length() < 80 || looksLikeHtml(body)) return false;
        String s = body.stripLeading();
        if (s.startsWith("#")) return true;
        if (body.contains("##")) return true;
        if (body.contains("[") && body.contains("](")) return true;
        return body.contains("\n- ") || s.startsWith("- ");
    }

    private static List<String> extractSitemapLocs(String body, int limit) {
        List<String> locs = new ArrayList<>();
        if (body == null || body.isBlank()) return locs;
        int idx = 0;
        while (locs.size() < limit) {
            int start = body.indexOf("<loc>", idx);
            if (start < 0) break;
            int end = body.indexOf("</loc>", start);
            if (end < 0) break;
            String loc = body.substring(start + 5, end).trim();
            if (!loc.isEmpty() && !locs.contains(loc)) locs.add(loc);
            idx = end + 6;
        }
        return locs;
    }

    // Body of a text file (robots.txt, llms.txt, sitemap, markdown) without a leading UTF-8 BOM:
    // Java keeps U+FEFF, so "# fast taxi" failed startsWith("#") and a real llms.txt read as missing (PIT-148).
    private static String textBody(HttpResponse<String> response) {
        String body = response.body() == null ? "" : response.body();
        return body.startsWith("\uFEFF") ? body.substring(1) : body;
    }

    private static HttpRequest documentRequest(URI uri) {
        return acceptRequest(uri, "*/*");
    }

    private static HttpRequest acceptRequest(URI uri, String accept) {
        return HttpRequest.newBuilder(uri)
                .timeout(Duration.ofSeconds(30))
                .header("User-Agent", "Mozilla/5.0 (compatible; Erythro-auditor/1.0; +https://erythro.ai/)")
                .header("Accept", accept)
                .GET()
                .build();
    }

    private static int countOccurrences(String haystack, String needle) {
        int count = 0;
        int idx = haystack.indexOf(needle);
        while (idx >= 0) {
            count++;
            idx = haystack.indexOf(needle, idx + needle.length());
        }
        return count;
    }

    /** Picks the locale with the widest horizontal overflow so the report shows the worst case. */
    @SuppressWarnings("unchecked")
    private static Map<String, Object> worstMobileLayout(Map<String, Object> localeAudits) {
        Map<String, Object> worst = null;
        long worstOverflow = -1;
        for (Object localeObj : localeAudits.values()) {
            if (!(localeObj instanceof Map)) continue;
            Object layoutObj = ((Map<String, Object>) localeObj).get("mobile_layout_audit");
            if (!(layoutObj instanceof Map)) continue;
            Map<String, Object> layout = (Map<String, Object>) layoutObj;
            long overflow = asLong(layout.get("overflowPx"), 0);
            if (overflow > worstOverflow) {
                worstOverflow = overflow;
                worst = layout;
            }
        }
        return worst;
    }

    private static long asLong(Object value, long fallback) {
        return value instanceof Number ? ((Number) value).longValue() : fallback;
    }

    /** Merges per-locale lead capture signals: the site is credited with the best result of any locale. */
    @SuppressWarnings("unchecked")
    private static Map<String, Object> aggregateLeadCapture(Map<String, Object> localeAudits) {
        Map<String, Object> aggregated = new LinkedHashMap<>();
        long maxForms = 0, maxEntryForms = 0;
        boolean hasEmail = false, hasPhone = false, hasName = false, hasSubmit = false;
        boolean isProtected = false, hasChat = false, hasInstant = false, openedFromTrigger = false;
        boolean hasPhoneLink = false, hasEmailLink = false;
        Set<String> providers = new LinkedHashSet<>();
        Set<String> messengers = new LinkedHashSet<>();
        Set<String> messengerWidgets = new LinkedHashSet<>();
        String chatSignature = null;
        boolean found = false;

        for (Object localeObj : localeAudits.values()) {
            if (!(localeObj instanceof Map)) continue;
            Object leadObj = ((Map<String, Object>) localeObj).get("lead_capture");
            if (!(leadObj instanceof Map)) continue;
            found = true;
            Map<String, Object> lead = (Map<String, Object>) leadObj;
            maxForms = Math.max(maxForms, asLong(lead.get("formsCount"), 0));
            maxEntryForms = Math.max(maxEntryForms, asLong(lead.get("entryFormsCount"), 0));

            for (Object formObj : (List<Object>) lead.getOrDefault("forms", List.of())) {
                if (!(formObj instanceof Map)) continue;
                Map<String, Object> form = (Map<String, Object>) formObj;
                hasEmail |= Boolean.TRUE.equals(form.get("hasEmailField"));
                hasPhone |= Boolean.TRUE.equals(form.get("hasPhoneField"));
                hasName |= Boolean.TRUE.equals(form.get("hasNameField"));
                hasSubmit |= Boolean.TRUE.equals(form.get("hasSubmitButton"));
            }

            Object antiSpamObj = lead.get("antiSpam");
            if (antiSpamObj instanceof Map) {
                Map<String, Object> antiSpam = (Map<String, Object>) antiSpamObj;
                isProtected |= Boolean.TRUE.equals(antiSpam.get("isProtected"));
                for (Object provider : (List<Object>) antiSpam.getOrDefault("providers", List.of())) {
                    providers.add(String.valueOf(provider));
                }
            }
            if (Boolean.TRUE.equals(lead.get("hasChatWidget"))) {
                hasChat = true;
                if (chatSignature == null && notBlank(lead.get("chatWidgetSignature"))) {
                    chatSignature = String.valueOf(lead.get("chatWidgetSignature"));
                }
            }
            hasInstant |= Boolean.TRUE.equals(lead.get("hasInstantContactChannel"));
            hasPhoneLink |= Boolean.TRUE.equals(lead.get("hasPhoneLink"));
            hasEmailLink |= Boolean.TRUE.equals(lead.get("hasEmailLink"));
            openedFromTrigger |= Boolean.TRUE.equals(lead.get("openedFromTrigger"));
            for (Object link : (List<Object>) lead.getOrDefault("messengerLinks", List.of())) {
                messengers.add(String.valueOf(link));
            }
            for (Object widget : (List<Object>) lead.getOrDefault("messengerWidgets", List.of())) {
                messengerWidgets.add(String.valueOf(widget));
            }
        }

        if (!found) return null;

        aggregated.put("formsCount", maxForms);
        aggregated.put("entryFormsCount", maxEntryForms);
        aggregated.put("hasEmailField", hasEmail);
        aggregated.put("hasPhoneField", hasPhone);
        aggregated.put("hasNameField", hasName);
        aggregated.put("hasSubmitButton", hasSubmit);
        aggregated.put("openedFromTrigger", openedFromTrigger);
        aggregated.put("isProtected", isProtected);
        aggregated.put("providers", new ArrayList<>(providers));
        aggregated.put("hasChatWidget", hasChat);
        aggregated.put("chatWidgetSignature", chatSignature);
        aggregated.put("hasInstantContactChannel", hasInstant);
        aggregated.put("messengerLinks", new ArrayList<>(messengers));
        aggregated.put("messengerWidgets", new ArrayList<>(messengerWidgets));
        aggregated.put("hasPhoneLink", hasPhoneLink);
        aggregated.put("hasEmailLink", hasEmailLink);
        return aggregated;
    }

    @SuppressWarnings("unchecked")
    private static Map<String, Object> primaryLocaleAudit(Map<String, Object> localeAudits, List<String> locales) {
        for (String loc : locales) {
            if (localeAudits.get(loc) instanceof Map) {
                return (Map<String, Object>) localeAudits.get(loc);
            }
        }
        for (Object localeObj : localeAudits.values()) {
            if (localeObj instanceof Map) {
                return (Map<String, Object>) localeObj;
            }
        }
        return null;
    }

    private static boolean notBlank(Object value) {
        return value != null && !String.valueOf(value).isBlank() && !"null".equals(String.valueOf(value));
    }

    private static String yesNo(boolean value) {
        return value ? "да" : "нет";
    }

    private static String yesNo(boolean value, AuditReportI18n i18n) {
        return value ? i18n.yes : i18n.no;
    }

    /** Joins only the non-null names, used for "missing X, Y" phrasing. */
    private static String missingList(String... names) {
        List<String> present = new ArrayList<>();
        for (String name : names) {
            if (name != null) present.add(name);
        }
        return present.isEmpty() ? "нет" : String.join(", ", present);
    }

    private static String getMetricDisplay(Map<String, Object> metrics, String metricKey) {
        if (metrics == null || !metrics.containsKey(metricKey)) return "-";
        @SuppressWarnings("unchecked")
        Map<String, Object> mInfo = (Map<String, Object>) metrics.get(metricKey);
        if (mInfo != null && mInfo.containsKey("displayValue")) {
            return String.valueOf(mInfo.get("displayValue"));
        }
        return "-";
    }

    private static String escapeHtml(String text) {
        if (text == null) return "";
        return text.replace("&", "&amp;")
                .replace("<", "&lt;")
                .replace(">", "&gt;")
                .replace("\"", "&quot;");
    }

    private static String cleanMd(String text) {
        if (text == null) return "";
        return text.replace("\n", " ").replace("|", "\\|");
    }
}
