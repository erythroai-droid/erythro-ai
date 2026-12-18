package ai.erythro;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;

import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.security.MessageDigest;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.*;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * "Search visibility" block (docs/architecture/audit-search-visibility-plan.md, stage 1).
 *
 * Builds customer queries from the site's own <title> and meta description, H1 only as a fallback
 * (Gemini rewrites them into search phrasing; every query must use the words of those tags), checks each of them in
 * Google of the site's market through SerpApi and records: position of the site
 * (top 10 / 20), whether Google shows an AI Overview and whether it cites the site, top
 * domains, local pack. Output goes to {@code audit_data.json → search_visibility}; the
 * report does not render it yet and the scorecard does not use it.
 *
 * Budget per tier (§12 of the plan): Free ≤ 4 searches (3 + AI Overview sources once); Diagnostic ≈ 35 % of Pro; Pro without
 * limits. The block never skips because of the SerpApi quota: it records the quota so the
 * Node worker can email the team (SEARCH_VISIBILITY_ALERT_BELOW).
 */
final class SearchVisibility {

    private SearchVisibility() {}

    private static final String SERPAPI_URL = "https://serpapi.com/search.json";
    private static final String SERPAPI_ACCOUNT_URL = "https://serpapi.com/account.json";
    private static final Duration HTTP_TIMEOUT = Duration.ofSeconds(60);
    /** Whole block must not eat the worker's 15-minute audit timeout. */
    private static final long BLOCK_TIMEOUT_SECONDS = 300;
    private static final int PARALLEL = 4;

    /** Platforms that appear in results / AI answers but are not the client's competitors. */
    private static final Set<String> NOT_COMPETITORS = Set.of(
            "google.com", "youtube.com", "facebook.com", "instagram.com", "linkedin.com", "tiktok.com",
            "x.com", "twitter.com", "reddit.com", "wikipedia.org", "he.wikipedia.org", "en.wikipedia.org",
            "ru.wikipedia.org", "quora.com", "medium.com", "pinterest.com", "codelabs.developers.google.com",
            "support.google.com", "microsoft.com", "apple.com");

    record Market(String country, String googleDomain, String gl, String location, String tz) {}

    private static final Map<String, Market> MARKETS = Map.of(
            "il", new Market("il", "google.co.il", "il", "Israel", "Asia/Jerusalem"),
            "us", new Market("us", "google.com", "us", "United States", "America/New_York"),
            "gb", new Market("gb", "google.co.uk", "uk", "United Kingdom", "Europe/London"),
            "ca", new Market("ca", "google.ca", "ca", "Canada", "America/Toronto"),
            "au", new Market("au", "google.com.au", "au", "Australia", "Australia/Sydney"),
            "de", new Market("de", "google.de", "de", "Germany", "Europe/Berlin"),
            "ua", new Market("ua", "google.com.ua", "ua", "Ukraine", "Europe/Kyiv"));

    /**
     * @param aiFetchLimit extra google_ai_overview calls when Google returns the AI Overview as a
     *                     page_token only: -1 = every query, 0 = never, N = first N queries that need it
     */
    record Budget(int maxLanguages, int queriesPerLanguage, int depth, boolean brand, int aiFetchLimit,
                  long cacheTtlDays) {}

    static Budget budgetFor(String tier) {
        return switch (tier == null ? "" : tier.toUpperCase(Locale.ROOT)) {
            // Pro: maximum check, no search cap (plan §12)
            case "PRO" -> new Budget(3, 15, 20, true, -1, 7);
            // Diagnostic: ≈ 30–40 % of Pro
            case "DIAGNOSTIC" -> new Budget(1, 12, 20, true, -1, 30);
            // Free: ≤ 4 searches — top 10 only, no brand query; AI Overview sources for one query
            // (decision 2026-12-16: the letter can name who Google's AI answer recommends)
            default -> new Budget(1, 3, 10, false, 1, 30);
        };
    }

    // ------------------------------------------------------------------ entry point

    /**
     * @param localeAudits  audits_by_locale (seo.title / description / h1_list / htmlLang, extracted_texts)
     * @param reportLocales live site locales (LocalePresence.forReport)
     * @param agentBrowse   agent_browse (pages[].title / h1)
     * @param sitePage      the target page opened without any language choice (seo, extracted_texts); its
     *                      language is the language of the queries, whatever the report language is
     */
    @SuppressWarnings("unchecked")
    static Map<String, Object> collect(String targetUrl, String tier, String reportLang,
                                       Map<String, Object> localeAudits, List<String> reportLocales,
                                       Map<String, Object> agentBrowse, Map<String, Object> sitePage,
                                       String geminiKey, String geminiModel) {
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("version", 1);
        out.put("provider", "serpapi");
        out.put("tier", tier == null ? "FREE" : tier.toUpperCase(Locale.ROOT));
        long started = System.currentTimeMillis();
        System.out.println("\n[+] Видимость в поиске (SerpApi)...");

        String enabled = env("SEARCH_VISIBILITY_ENABLED");
        if (enabled != null && List.of("0", "false", "off", "no").contains(enabled.toLowerCase(Locale.ROOT))) {
            return skip(out, "DISABLED", "SEARCH_VISIBILITY_ENABLED=" + enabled);
        }
        String serpKey = env("SERPAPI_KEY");
        if (serpKey == null) return skip(out, "SKIPPED", "SERPAPI_KEY not set");
        if (geminiKey == null || geminiKey.isBlank()) return skip(out, "SKIPPED", "GEMINI_API_KEY not set (queries)");

        String site = normalizeHost(targetUrl);
        if (site.isEmpty()) return skip(out, "SKIPPED", "bad target url");
        out.put("site", site);

        Budget budget = budgetFor(tier);
        Market market = detectMarket(site);
        // Queries are in the language of the site itself (user decision 2026-12-18): the Free crawl opens
        // the page in the report language, and erythro.ai then shows a Russian H1 under an English title.
        String siteLang = siteLanguage(sitePage);
        List<String> languages = detectLanguages(localeAudits, reportLocales, reportLang, 10);
        if (siteLang != null) {
            LinkedHashSet<String> ordered = new LinkedHashSet<>(List.of(siteLang));
            ordered.addAll(languages);
            languages = new ArrayList<>(ordered);
            localeAudits = pagesInOwnLanguage(sitePage, siteLang, localeAudits, languages);
        }
        languages = List.copyOf(languages.subList(0, Math.min(budget.maxLanguages(), languages.size())));
        agentBrowse = browsePagesIn(agentBrowse, languages);
        out.put("site_language", siteLang);
        Map<String, Object> marketMap = new LinkedHashMap<>();
        marketMap.put("country", market.country());
        marketMap.put("google_domain", market.googleDomain());
        marketMap.put("gl", market.gl());
        marketMap.put("location", market.location());
        marketMap.put("tz", market.tz());
        out.put("market", marketMap);
        out.put("languages_checked", languages);
        out.put("budget", Map.of(
                "queries_per_language", budget.queriesPerLanguage(),
                "depth", budget.depth(),
                "brand_query", budget.brand(),
                "ai_overview_fetch_limit", budget.aiFetchLimit()));

        ObjectMapper mapper = new ObjectMapper();
        HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(20)).build();

        // Quota first (free call): the block still runs when it is low — the worker emails the team
        Map<String, Object> quota = fetchQuota(http, mapper, serpKey);
        out.put("quota", quota);

        // 1. Queries from the crawl
        Map<String, Object> gen = generateQueries(http, mapper, geminiKey, geminiModel, targetUrl, site, market,
                languages, budget, localeAudits, agentBrowse);
        out.put("query_generation", gen.get("meta"));
        Map<String, List<String>> queriesByLang = (Map<String, List<String>>) gen.get("queries");
        Map<String, Map<String, String>> queryFrom = gen.get("query_from") instanceof Map<?, ?> qf
                ? (Map<String, Map<String, String>>) qf : Map.of();
        String brand = budget.brand() ? (String) gen.get("brand") : null;
        if (brand != null) out.put("brand", brand);
        if (queriesByLang == null || queriesByLang.values().stream().allMatch(List::isEmpty)) {
            // A failure, not a planned skip: the worker emails the team (the client report just leaves the block out)
            Object genError = gen.get("meta") instanceof Map<?, ?> gm ? gm.get("error") : null;
            return skip(out, "ERROR", "no queries generated" + (genError != null ? ": " + genError : ""));
        }

        // 2. SERP checks
        SerpRunner runner = new SerpRunner(http, mapper, serpKey, market, budget, site);
        List<Map<String, Object>> langBlocks = new ArrayList<>();
        // A capped AI Overview fetch goes to the first query that needs it: run those budgets in order
        ExecutorService pool = Executors.newFixedThreadPool(budget.aiFetchLimit() > 0 ? 1 : PARALLEL);
        try {
            Map<String, List<Future<Map<String, Object>>>> futures = new LinkedHashMap<>();
            for (String lang : languages) {
                List<String> qs = queriesByLang.getOrDefault(lang, List.of());
                List<Future<Map<String, Object>>> fs = new ArrayList<>();
                for (String q : qs) fs.add(pool.submit(() -> runner.check(q, lang, false)));
                if (brand != null && !qs.isEmpty()) fs.add(pool.submit(() -> runner.check(brand, lang, true)));
                futures.put(lang, fs);
            }
            long deadline = System.currentTimeMillis() + BLOCK_TIMEOUT_SECONDS * 1000;
            for (Map.Entry<String, List<Future<Map<String, Object>>>> e : futures.entrySet()) {
                List<Map<String, Object>> rows = new ArrayList<>();
                Map<String, String> fromMap = queryFrom.getOrDefault(e.getKey(), Map.of());
                for (Future<Map<String, Object>> f : e.getValue()) {
                    long left = Math.max(1, deadline - System.currentTimeMillis());
                    try {
                        Map<String, Object> row = f.get(left, TimeUnit.MILLISECONDS);
                        String from = fromMap.get(String.valueOf(row.get("query")));
                        if (from != null && !from.isEmpty() && !Boolean.TRUE.equals(row.get("brand"))) {
                            row.put("from", from);
                        }
                        rows.add(row);
                    } catch (TimeoutException te) {
                        f.cancel(true);
                        rows.add(Map.of("error", "timeout"));
                    } catch (Exception ex) {
                        rows.add(Map.of("error", String.valueOf(ex.getMessage())));
                    }
                }
                Map<String, Object> block = new LinkedHashMap<>();
                block.put("lang", e.getKey());
                block.put("hl", hl(e.getKey()));
                block.put("queries", rows);
                block.put("summary", summarize(rows, site));
                langBlocks.add(block);
            }
        } finally {
            pool.shutdownNow();
        }
        out.put("languages", langBlocks);

        List<Map<String, Object>> allRows = new ArrayList<>();
        for (Map<String, Object> b : langBlocks) allRows.addAll((List<Map<String, Object>>) b.get("queries"));
        out.put("summary", summarize(allRows, site));

        Instant now = Instant.now();
        out.put("checked_at", now.toString());
        out.put("checked_date", LocalDate.ofInstant(now, ZoneId.of(market.tz())).toString());
        Map<String, Object> usage = new LinkedHashMap<>();
        usage.put("api_calls", runner.apiCalls.get());
        usage.put("cache_hits", runner.cacheHits.get());
        usage.put("duration_ms", System.currentTimeMillis() - started);
        out.put("usage", usage);
        if (quota.get("searches_left") instanceof Number n) {
            quota.put("searches_left_after_est", Math.max(0, n.intValue() - runner.apiCalls.get()));
        }

        long errors = allRows.stream().filter(r -> r.get("error") != null).count();
        if (allRows.isEmpty()) {
            out.put("status", "SKIPPED");
            out.put("reason", "no queries checked");
        } else if (runner.quotaExhausted) {
            out.put("status", "QUOTA_EXHAUSTED");
            out.put("reason", "SerpApi: searches ran out");
        } else if (errors == allRows.size()) {
            out.put("status", "ERROR");
            out.put("reason", String.valueOf(allRows.get(0).get("error")));
        } else {
            out.put("status", "OK");
        }
        printSummary(out);
        return out;
    }

    private static Map<String, Object> skip(Map<String, Object> out, String status, String reason) {
        out.put("status", status);
        out.put("reason", reason);
        System.out.println("  [!] Блок пропущен: " + reason);
        return out;
    }

    // ------------------------------------------------------------------ market & languages

    static Market detectMarket(String host) {
        String forced = env("SEARCH_VISIBILITY_COUNTRY");
        if (forced != null && MARKETS.containsKey(forced.toLowerCase(Locale.ROOT))) {
            return MARKETS.get(forced.toLowerCase(Locale.ROOT));
        }
        String h = host.toLowerCase(Locale.ROOT);
        if (h.endsWith(".il")) return MARKETS.get("il");
        if (h.endsWith(".uk")) return MARKETS.get("gb");
        if (h.endsWith(".de")) return MARKETS.get("de");
        if (h.endsWith(".ua")) return MARKETS.get("ua");
        if (h.endsWith(".ca")) return MARKETS.get("ca");
        if (h.endsWith(".au")) return MARKETS.get("au");
        // Our clients come from the Israeli landing pages: .com / .club / .org default to Israel
        return MARKETS.get("il");
    }

    @SuppressWarnings("unchecked")
    static List<String> detectLanguages(Map<String, Object> localeAudits, List<String> reportLocales,
                                        String reportLang, int max) {
        LinkedHashSet<String> langs = new LinkedHashSet<>();
        List<String> order = reportLocales == null ? List.of() : reportLocales;
        for (String loc : order) {
            Object a = localeAudits == null ? null : localeAudits.get(loc);
            String fromHtml = null;
            if (a instanceof Map<?, ?> m && m.get("seo") instanceof Map<?, ?> seo) {
                fromHtml = normLang(seo.get("htmlLang") == null ? null : String.valueOf(seo.get("htmlLang")));
            }
            langs.add(fromHtml != null ? fromHtml : normLang(loc));
        }
        langs.remove(null);
        if (langs.isEmpty()) langs.add(Objects.requireNonNullElse(normLang(reportLang), "he"));
        List<String> list = new ArrayList<>(langs);
        return list.subList(0, Math.min(max, list.size()));
    }

    static String normLang(String raw) {
        if (raw == null || raw.isBlank()) return null;
        String l = raw.trim().toLowerCase(Locale.ROOT);
        if (l.startsWith("he") || l.startsWith("iw")) return "he";
        if (l.startsWith("ru")) return "ru";
        if (l.startsWith("en")) return "en";
        if (l.startsWith("de")) return "de";
        if (l.startsWith("uk")) return "uk";
        if (l.startsWith("ar")) return "ar";
        return l.length() >= 2 ? l.substring(0, 2) : null;
    }

    private static final Set<String> CYRILLIC_LANGS = Set.of("ru", "uk", "bg", "be", "sr", "mk", "kk");
    private static final Set<String> ARABIC_LANGS = Set.of("ar", "fa", "ur");

    private static String scriptOfLang(String lang) {
        if ("he".equals(lang)) return "he";
        if (CYRILLIC_LANGS.contains(lang)) return "cyr";
        if (ARABIC_LANGS.contains(lang)) return "ar";
        return "lat";
    }

    /**
     * Script of a text: he / cyr / ar / lat / other; null = no letters. A non-Latin script wins from 30 %
     * of the letters: brand names and terms in a Hebrew or Russian text are often in Latin.
     */
    static String scriptOf(String text) {
        int he = 0, cyr = 0, ar = 0, lat = 0, other = 0;
        for (int i = 0; i < text.length(); i++) {
            char c = text.charAt(i);
            if (!Character.isLetter(c)) continue;
            switch (Character.UnicodeScript.of(c)) {
                case HEBREW -> he++;
                case CYRILLIC -> cyr++;
                case ARABIC -> ar++;
                case LATIN -> lat++;
                default -> other++;
            }
        }
        int total = he + cyr + ar + lat + other;
        if (total == 0) return null;
        int best = Math.max(Math.max(he, cyr), Math.max(ar, other));
        if (best * 10 < total * 3) return "lat";
        return best == he ? "he" : best == cyr ? "cyr" : best == ar ? "ar" : "other";
    }

    private static boolean fitsScript(String lang, String text) {
        String script = scriptOf(text);
        return script == null || script.equals("other") || script.equals(scriptOfLang(lang));
    }

    /** Title and description (og: as a stand-in), or H1 when the page has neither. */
    private static String tagText(Map<?, ?> seo) {
        String s = (firstText(seo.get("title"), seo.get("ogTitle")) + " "
                + firstText(seo.get("description"), seo.get("ogDescription"))).trim();
        return s.isEmpty() && seo.get("h1_list") instanceof List<?> h ? String.join(" ", h.stream().map(String::valueOf).toList()) : s;
    }

    private static String firstText(Object a, Object b) {
        String s = clip(a, 300);
        return s.isBlank() ? clip(b, 300) : s;
    }

    /**
     * Language the site itself is written in. By the letters of the page text, then of the tags; html lang
     * only tells apart languages of one script (templates often keep lang="en" on a Hebrew site).
     * null = the page was not read.
     */
    static String siteLanguage(Map<String, Object> sitePage) {
        if (sitePage == null || !(sitePage.get("seo") instanceof Map<?, ?> seo)) return null;
        String html = normLang(seo.get("htmlLang") == null ? null : String.valueOf(seo.get("htmlLang")));
        String body = sitePage.get("extracted_texts") instanceof List<?> t
                ? String.join(" ", t.stream().map(String::valueOf).toList()) : "";
        // A short text (a splash screen, a menu) says less than the tags
        String script = body.length() >= 200 ? scriptOf(body) : scriptOf(tagText(seo) + " " + body);
        if (script == null || script.equals("other")) return html;
        if (html != null && scriptOfLang(html).equals(script)) return html;
        return switch (script) {
            case "he" -> "he";
            case "cyr" -> "ru";
            case "ar" -> "ar";
            default -> "en";
        };
    }

    /** The page has a title or description and enough text to tell its language. */
    static boolean hasPageText(Map<String, Object> sitePage) {
        if (sitePage == null || !(sitePage.get("seo") instanceof Map<?, ?> seo)) return false;
        int chars = sitePage.get("extracted_texts") instanceof List<?> t
                ? t.stream().mapToInt(x -> String.valueOf(x).length()).sum() : 0;
        return !tagText(seo).isBlank() && chars >= 200;
    }

    /**
     * Pages the queries are built from: the site page first, then the other language versions whose tags
     * really are in that language (a probe may switch the text but leave the title of the main language).
     */
    static Map<String, Object> pagesInOwnLanguage(Map<String, Object> sitePage, String siteLang,
                                                  Map<String, Object> localeAudits, List<String> languages) {
        Map<String, Object> out = new LinkedHashMap<>();
        Map<String, Object> site = new LinkedHashMap<>(sitePage);
        Map<Object, Object> siteSeo = new LinkedHashMap<>((Map<?, ?>) sitePage.get("seo"));
        siteSeo.put("htmlLang", siteLang);
        site.put("seo", siteSeo);
        out.put("site", site);
        if (localeAudits == null) return out;
        for (Map.Entry<String, Object> e : localeAudits.entrySet()) {
            if (!(e.getValue() instanceof Map<?, ?> a) || !(a.get("seo") instanceof Map<?, ?> seo)) continue;
            String lang = normLang(seo.get("htmlLang") == null ? null : String.valueOf(seo.get("htmlLang")));
            if (lang == null) lang = normLang(e.getKey());
            if (lang == null || lang.equals(siteLang) || !languages.contains(lang)) continue;
            if (fitsScript(lang, tagText(seo))) out.put(e.getKey(), a);
        }
        return out;
    }

    /** Crawled pages whose title (H1 without a title) is in one of the checked languages. */
    static Map<String, Object> browsePagesIn(Map<String, Object> agentBrowse, List<String> languages) {
        if (agentBrowse == null || !(agentBrowse.get("pages") instanceof List<?> pages)) return agentBrowse;
        List<Object> kept = new ArrayList<>();
        for (Object p : pages) {
            if (!(p instanceof Map<?, ?> pm)) continue;
            String title = clip(pm.get("title"), 120);
            String h1 = clip(pm.get("h1"), 120);
            String main = title.isBlank() ? h1 : title;
            if (languages.stream().noneMatch(l -> fitsScript(l, main))) continue;
            Map<Object, Object> copy = new LinkedHashMap<>(pm);
            if (languages.stream().noneMatch(l -> fitsScript(l, h1))) copy.put("h1", "");
            kept.add(copy);
        }
        Map<String, Object> out = new LinkedHashMap<>(agentBrowse);
        out.put("pages", kept);
        return out;
    }

    static String hl(String lang) {
        return "he".equals(lang) ? "iw" : lang;
    }

    private static String languageName(String lang) {
        return switch (lang) {
            case "he" -> "Hebrew";
            case "ru" -> "Russian";
            case "de" -> "German";
            case "uk" -> "Ukrainian";
            case "ar" -> "Arabic";
            default -> {
                String name = Locale.forLanguageTag(lang).getDisplayLanguage(Locale.ENGLISH);
                yield name.isBlank() || name.equals(lang) ? "English" : name;
            }
        };
    }

    // ------------------------------------------------------------------ query generation (Gemini)

    @SuppressWarnings("unchecked")
    private static Map<String, Object> generateQueries(HttpClient http, ObjectMapper mapper, String apiKey,
                                                       String model, String targetUrl, String site, Market market,
                                                       List<String> languages, Budget budget,
                                                       Map<String, Object> localeAudits,
                                                       Map<String, Object> agentBrowse) {
        Map<String, Object> result = new LinkedHashMap<>();
        Map<String, Object> meta = new LinkedHashMap<>();
        meta.put("model", model);
        result.put("meta", meta);

        // Queries come from what the site itself targets in Google: <title> and meta description
        // (user decision 2026-12-18 — free niche guesses gave queries nobody types). The words of
        // those tags are also the grounding text every query is checked against. H1 is only a
        // fallback: on a home page it is often a slogan (AUD-304: «Проектируем будущее»).
        MetaSources sources = collectMetaSources(localeAudits, agentBrowse);
        boolean fromMeta = !sources.isEmpty();
        meta.put("source", fromMeta ? "meta_tags" : "gemini_niche");

        int n = budget.queriesPerLanguage();
        // Spare candidates: ungrounded ones are dropped below (AUD-304 was left with one query)
        int ask = fromMeta ? n + Math.min(n, 5) + 1 : n;
        StringBuilder langSpec = new StringBuilder();
        for (String l : languages) {
            langSpec.append("\"").append(l).append("\": ").append(ask).append(" queries in ")
                    .append(languageName(l)).append("; ");
        }
        String prompt = fromMeta
                ? """
                You help audit a business website. Below are the <title> and meta description of the
                site's pages — the phrases the site itself targets in Google — plus the H1 headings
                as a fallback. Turn the title and description into the search queries a real customer
                in %s types into Google to find this kind of business, product or service — NOT the
                site itself.

                Rules:
                - %s
                - Build every query only from the words of the title and description below: the
                  service, product, audience and city named there. You may shorten, reorder and change
                  word forms (singular / plural, case, Hebrew prefixes ה ו ב ל מ ש כ), and add at most
                  one common search word ("price", "near me", "course" or the same in the query
                  language). Never invent a service, product or place that is not named there.
                - 2–5 words each, the way people really search; commercial or local intent first.
                - Never include the brand name, the person's name or the domain.
                - Every query must name a service, product or type of business. Never use a slogan,
                  motto or mission phrase ("designing the future", "your success is our goal").
                - Use the H1 only when the title and description name no service or product at all.
                - All queries distinct; the most important first: title, then description.
                - A language with no tags of its own: translate the phrases of the other tags.
                - "from": where the query's words come from — "title", "description" or "h1".
                - "brand": the business or person name customers would type to find this exact site
                  (as written on the site, in its main language), or "" if unclear.

                Answer with JSON only:
                {"brand": "...", "queries": {"<lang>": [{"q": "...", "from": "title"}, ...]}}

                Site: %s
                %s
                """.formatted(market.location(), langSpec.toString().trim(), targetUrl, sources.prompt())
                : nichePrompt(market, langSpec.toString().trim(), targetUrl, localeAudits, agentBrowse);
        // Gemini sometimes hangs past the timeout (AUD-297: HttpTimeoutException after 45 s, block lost).
        // Retry on timeout / network error / 429 / 5xx / empty answer. The last attempt goes to another model:
        // an overload hits one model at a time (2026-12-18: 3.6-flash hung, 3.5-flash-lite answered in 1 s).
        // Other 4xx (model retired, bad key) skip straight to it.
        final String[] models = {model, model, FALLBACK_GEMINI_MODEL};
        final int[] timeoutsSec = {45, 60, 45};
        final long[] backoffMs = {0, 2_000, 5_000};
        String body;
        try {
            body = mapper.writeValueAsString(Map.of(
                    "contents", List.of(Map.of("parts", List.of(Map.of("text", prompt)))),
                    "generationConfig", Map.of(
                            "responseMimeType", "application/json",
                            "thinkingConfig", Map.of("thinkingLevel", "low"))));
        } catch (Exception e) {
            meta.put("error", e.getClass().getSimpleName() + ": " + clip(e.getMessage(), 200));
            return result;
        }
        List<String> attemptErrors = new ArrayList<>();
        for (int attempt = 0; attempt < timeoutsSec.length; attempt++) {
            if (backoffMs[attempt] > 0) {
                try {
                    Thread.sleep(backoffMs[attempt]);
                } catch (InterruptedException ie) {
                    Thread.currentThread().interrupt();
                    break;
                }
            }
            meta.put("attempts", attempt + 1);
            meta.put("model", models[attempt]);
            String error;
            boolean retryable = true;
            boolean interrupted = false;
            try {
                HttpRequest req = HttpRequest.newBuilder()
                        .uri(URI.create("https://generativelanguage.googleapis.com/v1beta/models/"
                                + models[attempt] + ":generateContent?key=" + apiKey))
                        .timeout(Duration.ofSeconds(timeoutsSec[attempt]))
                        .header("Content-Type", "application/json")
                        .POST(HttpRequest.BodyPublishers.ofString(body))
                        .build();
                HttpResponse<String> res = http.send(req, HttpResponse.BodyHandlers.ofString());
                int code = res.statusCode();
                meta.put("http_status", code);
                if (code == 200) {
                    Map<String, List<String>> queries = parseQueries(mapper, res.body(), site, languages, n,
                            fromMeta ? sources : null, result, meta);
                    if (queries.values().stream().anyMatch(q -> !q.isEmpty())) {
                        result.put("queries", queries);
                        meta.remove("error");
                        if (!attemptErrors.isEmpty()) meta.put("attempt_errors", attemptErrors);
                        return result;
                    }
                    error = "no usable queries in answer";
                } else {
                    error = "HTTP " + code + ": " + clip(res.body(), 240);
                    retryable = code == 429 || code >= 500;
                }
            } catch (InterruptedException ie) {
                Thread.currentThread().interrupt();
                error = "InterruptedException";
                interrupted = true;
            } catch (Exception e) {
                error = e.getClass().getSimpleName() + ": " + clip(e.getMessage(), 200);
            }
            // The error goes to audit_data and the team email: never let the API key from the URL through
            error = error.replaceAll("key=[^&\\s\"']+", "key=***");
            attemptErrors.add(models[attempt] + ": " + error);
            meta.put("error", error);
            System.out.println("  [!] Gemini (запросы), попытка " + (attempt + 1) + ", " + models[attempt] + ": " + error);
            if (interrupted) break;
            if (!retryable) attempt = Math.max(attempt, models.length - 2);
        }
        if (!attemptErrors.isEmpty()) meta.put("attempt_errors", attemptErrors);

        // No model answered: plain phrases of the title / description, so the block is not lost
        Map<String, List<String>> plain = new LinkedHashMap<>();
        Map<String, Map<String, String>> plainFrom = new LinkedHashMap<>();
        for (String l : languages) {
            Map<String, String> phrases = tagPhrases(sources.pages(), l, site, n);
            plain.put(l, new ArrayList<>(phrases.keySet()));
            plainFrom.put(l, phrases);
        }
        if (plain.values().stream().anyMatch(q -> !q.isEmpty())) {
            meta.remove("model");
            meta.put("source", "tags_no_ai");
            meta.put("query_from", plainFrom);
            result.put("queries", plain);
            result.put("query_from", plainFrom);
            System.out.println("  [i] Запросы взяты из title / description без AI: " + plain);
        }
        return result;
    }

    /** Used for the last attempt when the main model does not answer. */
    private static final String FALLBACK_GEMINI_MODEL = "gemini-3.5-flash-lite";

    /** Words of slogans, calls to action and service pages: a phrase with one of them is not a search query. */
    private static final Set<String> NOT_A_QUERY = Set.of(
            "your", "our", "you", "we", "us", "my", "is", "are", "contact", "call", "today", "now", "welcome",
            "home", "homepage", "page", "official", "website", "ваш", "ваша", "ваше", "ваши", "вашего", "вашей",
            "вас", "вам", "наш", "наша", "наше", "наши", "нас", "мы", "вы", "звоните", "закажите", "узнайте",
            "сейчас", "сегодня", "добро", "пожаловать", "главная", "страница", "официальный", "שלך", "שלכם",
            "שלנו", "אנחנו", "אתם", "היא", "הוא", "התקשרו", "צרו", "קשר", "עכשיו", "היום", "ברוכים", "הבאים",
            "דף", "עמוד", "הבית", "ראשי", "רשמי");

    /**
     * Queries without AI: the title split at its separators, then short phrases of the description.
     * Skips the domain name, slogans and calls to action; H1 is not used (a slogan cannot be told apart).
     */
    static Map<String, String> tagPhrases(List<TagTexts> pages, String lang, String site, int max) {
        Map<String, String> out = new LinkedHashMap<>();
        Set<Set<String>> seen = new HashSet<>();
        String label = site.split("\\.")[0].toLowerCase(Locale.ROOT).replaceAll("[^\\p{L}\\p{N}]", "");
        for (String tag : List.of("title", "description")) {
            boolean title = tag.equals("title");
            for (TagTexts page : pages) {
                if (!lang.equals(page.lang())) continue;
                String text = title ? page.title() : page.description();
                // «…» = a tag cut by clip(): its last phrase is incomplete
                if (text.endsWith("…")) text = text.replaceAll("[^|,;:!?–—·•]*…$", "");
                for (String part : text.split("[|,;:!?()«»\"–—·•]+|\\s[-/&+]\\s|\\.(?=\\s|$)|\\s(?:и|and)\\s")) {
                    String q = part.replaceAll("\\s+", " ").trim();
                    if (q.length() > 60) continue;
                    Set<String> words = tokenize(q);
                    if (words.size() < 2 || words.size() > (title ? 6 : 4)) continue;
                    if (words.stream().anyMatch(NOT_A_QUERY::contains)) continue;
                    String joined = String.join("", words);
                    if (q.toLowerCase(Locale.ROOT).contains(site)
                            || (label.length() >= 4 && (joined.contains(label) || label.contains(joined)))) continue;
                    if (!seen.add(words)) continue;
                    out.put(q.toLowerCase(Locale.ROOT), tag);
                    if (out.size() >= max) return out;
                }
            }
        }
        return out;
    }

    /**
     * Queries per language from one Gemini answer; drops brand / domain mentions. Sets "brand" and
     * "query_from" (lang → query → title / description / h1) on result. Title / description queries
     * win; H1-only ones are used when there are none.
     *
     * @param sources meta-tag text to ground the queries in; null = niche mode, no grounding check
     */
    private static Map<String, List<String>> parseQueries(ObjectMapper mapper, String responseBody, String site,
                                                          List<String> languages, int n, MetaSources sources,
                                                          Map<String, Object> result, Map<String, Object> meta)
            throws Exception {
        JsonNode root = mapper.readTree(responseBody);
        meta.put("total_tokens", root.path("usageMetadata").path("totalTokenCount").asInt(0));
        String text = root.path("candidates").path(0).path("content").path("parts").path(0).path("text").asText("");
        Map<String, List<String>> queries = new LinkedHashMap<>();
        for (String l : languages) queries.put(l, new ArrayList<>());
        if (text.isBlank()) return queries;
        JsonNode parsed = mapper.readTree(stripFence(text));
        String brand = parsed.path("brand").asText("").trim();
        if (!brand.isEmpty() && brand.length() <= 80) result.put("brand", brand);
        String label = site.split("\\.")[0].toLowerCase(Locale.ROOT);
        Map<String, Map<String, String>> fromByLang = new LinkedHashMap<>();
        List<String> dropped = new ArrayList<>();
        List<String> droppedH1 = new ArrayList<>();
        List<String> fallbackLangs = new ArrayList<>();
        for (String l : languages) {
            LinkedHashMap<String, String> grounded = new LinkedHashMap<>();
            LinkedHashMap<String, String> h1Only = new LinkedHashMap<>();
            LinkedHashMap<String, String> loose = new LinkedHashMap<>();
            for (JsonNode q : parsed.path("queries").path(l)) {
                // Old answer shape (plain strings) is still accepted
                String s = (q.isObject() ? q.path("q").asText("") : q.asText("")).replaceAll("\\s+", " ").trim();
                String from = q.isObject() ? q.path("from").asText("").trim().toLowerCase(Locale.ROOT) : "";
                String low = s.toLowerCase(Locale.ROOT);
                if (s.length() < 3 || s.length() > 80) continue;
                if (low.contains(site) || (label.length() >= 4 && low.contains(label))) continue;
                if (!brand.isEmpty() && low.contains(brand.toLowerCase(Locale.ROOT))) continue;
                if (grounded.containsKey(s) || h1Only.containsKey(s) || loose.containsKey(s)) continue;
                // A language without tags of its own gets translated phrases: nothing to check them against
                if (sources == null || !sources.langs().contains(l)
                        || (!sources.tokens().isEmpty() && isGrounded(s, sources.tokens()))) {
                    grounded.put(s, from);
                } else if (!sources.h1Tokens().isEmpty() && isGrounded(s, sources.h1Tokens())) {
                    h1Only.put(s, "h1");
                } else {
                    loose.put(s, from);
                    dropped.add(s);
                }
            }
            // Title / description first; H1 when they gave nothing. Gemini ignored the tags entirely for
            // this language: better its queries than an empty block.
            LinkedHashMap<String, String> use = !grounded.isEmpty() ? grounded : !h1Only.isEmpty() ? h1Only : loose;
            if (use == loose && !loose.isEmpty()) fallbackLangs.add(l);
            if (use == grounded && !h1Only.isEmpty()) droppedH1.addAll(h1Only.keySet());
            List<String> picked = new ArrayList<>(use.keySet()).subList(0, Math.min(n, use.size()));
            queries.put(l, new ArrayList<>(picked));
            Map<String, String> from = new LinkedHashMap<>();
            for (String p : picked) from.put(p, use.get(p));
            fromByLang.put(l, from);
        }
        result.put("query_from", fromByLang);
        if (sources != null) {
            meta.put("query_from", fromByLang);
            if (!dropped.isEmpty()) meta.put("dropped_ungrounded", dropped);
            if (!droppedH1.isEmpty()) meta.put("dropped_h1_only", droppedH1);
            if (!fallbackLangs.isEmpty()) meta.put("ungrounded_fallback", fallbackLangs);
        }
        return queries;
    }

    // ------------------------------------------------------------------ meta-tag sources & grounding

    /**
     * Tags of the crawled pages: prompt text, the title / description words queries must come from, and
     * the H1 words (fallback).
     */
    record MetaSources(String prompt, Set<String> tokens, Set<String> h1Tokens, Set<String> langs,
                       List<TagTexts> pages) {
        boolean isEmpty() {
            return tokens.isEmpty() && h1Tokens.isEmpty();
        }
    }

    /** Title and description of one audited language version. */
    record TagTexts(String lang, String title, String description) {
    }

    @SuppressWarnings("unchecked")
    static MetaSources collectMetaSources(Map<String, Object> localeAudits, Map<String, Object> agentBrowse) {
        StringBuilder prompt = new StringBuilder();
        StringBuilder all = new StringBuilder();
        StringBuilder allH1 = new StringBuilder();
        Set<String> langs = new LinkedHashSet<>();
        List<TagTexts> tagTexts = new ArrayList<>();
        if (localeAudits != null) {
            for (Map.Entry<String, Object> e : localeAudits.entrySet()) {
                if (!(e.getValue() instanceof Map<?, ?> a) || !(a.get("seo") instanceof Map<?, ?> seo)) continue;
                // og:title / og:description stand in for a missing tag
                String title = clip(seo.get("title"), 160);
                if (title.isBlank()) title = clip(seo.get("ogTitle"), 160);
                String desc = clip(seo.get("description"), 300);
                if (desc.isBlank()) desc = clip(seo.get("ogDescription"), 300);
                String h1 = seo.get("h1_list") instanceof List<?> hs
                        ? clip(String.join(" | ", hs.stream().map(String::valueOf).toList()), 240)
                        : clip(seo.get("h1_list"), 240);
                if (title.isBlank() && desc.isBlank() && h1.isBlank()) continue;
                String lang = normLang(seo.get("htmlLang") == null ? null : String.valueOf(seo.get("htmlLang")));
                if (lang == null) lang = normLang(e.getKey());
                if (lang != null) {
                    // Tags in another language: the queries are translations, nothing to check them against
                    if (fitsScript(lang, tagText(seo))) langs.add(lang);
                    tagTexts.add(new TagTexts(lang, title, desc));
                }
                prompt.append("[").append(e.getKey()).append(lang != null ? ", lang " + lang : "").append("]\n")
                        .append("  title: ").append(title).append("\n")
                        .append("  description: ").append(desc).append("\n")
                        .append("  h1: ").append(h1).append("\n");
                all.append(title).append(' ').append(desc).append(' ');
                allH1.append(h1).append(' ');
            }
        }
        if (agentBrowse != null && agentBrowse.get("pages") instanceof List<?> pages) {
            for (Object p : pages) {
                if (!(p instanceof Map<?, ?> pm)) continue;
                String title = clip(pm.get("title"), 120);
                String h1 = clip(pm.get("h1"), 120);
                if (title.isBlank() && h1.isBlank()) continue;
                prompt.append("[page ").append(pm.get("url")).append("] title: ").append(title)
                        .append(" / h1: ").append(h1).append("\n");
                all.append(title).append(' ');
                allH1.append(h1).append(' ');
            }
        }
        return new MetaSources(prompt.toString(), tokenize(all.toString()), tokenize(allH1.toString()), langs, tagTexts);
    }

    /** Common search words a query may add on top of the tags (the prompt allows one). */
    private static final Set<String> SEARCH_WORDS = Set.of(
            "price", "prices", "cost", "near", "best", "cheap", "course", "courses", "online", "service",
            "services", "цена", "цены", "стоимость", "рядом", "лучший", "недорого", "курс", "курсы", "онлайн",
            "услуги", "под", "ключ", "для", "for", "and", "מחיר", "מחירים", "זול",
            "הכי", "קורס", "קורסים", "ליד", "באזור", "אונליין", "שירות", "שירותי", "המלצות", "מומלץ");

    /** Two-letter words that do name a service: they count when the tags have them too («ai автоматизация бизнеса»). */
    private static final Set<String> SHORT_TERMS = Set.of("ai", "ии", "3d", "ux", "ui");

    private static final String HEBREW_PREFIXES = "הובלמשכ";

    /**
     * A query is grounded when its meaningful words (3+ letters or a SHORT_TERMS word, not a common search word) come from
     * the tags, allowing word-form changes and Hebrew prefixes; one extra word only next to 2+ words from
     * the tags («hotel eilat» for a dive centre is dropped, «סדנה לבינה מלאכותית» passes).
     */
    static boolean isGrounded(String query, Set<String> sourceTokens) {
        if (sourceTokens == null || sourceTokens.isEmpty()) return true;
        int matched = 0;
        int unmatched = 0;
        for (String t : tokenize(query)) {
            boolean ai = t.equals("ai") || t.equals("ии");   // the same word in a Russian search
            if (SHORT_TERMS.contains(t) && (sourceTokens.contains(t)
                    || (ai && (sourceTokens.contains("ai") || sourceTokens.contains("ии"))))) {
                matched++;
                continue;
            }
            if (t.length() < 3 || SEARCH_WORDS.contains(t)) continue;
            if (matchesAny(t, sourceTokens)) matched++;
            else unmatched++;
        }
        return matched >= 1 && unmatched <= 1 && matched >= 2 * unmatched;
    }

    static Set<String> tokenize(String text) {
        Set<String> out = new LinkedHashSet<>();
        if (text == null) return out;
        String norm = java.text.Normalizer.normalize(text.toLowerCase(Locale.ROOT), java.text.Normalizer.Form.NFKC)
                .replaceAll("\\p{M}+", "")          // Hebrew niqqud
                .replaceAll("[^\\p{L}\\p{N}]+", " ");
        for (String t : norm.trim().split("\\s+")) if (!t.isEmpty()) out.add(t);
        return out;
    }

    private static boolean matchesAny(String token, Set<String> sourceTokens) {
        Set<String> tv = variants(token);
        for (String s : sourceTokens) {
            if (s.length() < 3) continue;
            for (String a : tv) {
                for (String b : variants(s)) {
                    if (sameStem(a, b)) return true;
                }
            }
        }
        return false;
    }

    /** The word itself plus, for Hebrew, the word without one or two prefix letters (ה, ו, ב, ל, מ, ש, כ). */
    private static Set<String> variants(String t) {
        Set<String> v = new LinkedHashSet<>();
        v.add(t);
        if (!t.isEmpty() && Character.UnicodeScript.of(t.codePointAt(0)) == Character.UnicodeScript.HEBREW) {
            String cur = t;
            for (int i = 0; i < 2 && cur.length() > 3 && HEBREW_PREFIXES.indexOf(cur.charAt(0)) >= 0; i++) {
                cur = cur.substring(1);
                v.add(cur);
            }
        }
        return v;
    }

    /** Same word up to an ending: «курс» / «курсы», «ремонт» / «ремонта», «קורס» / «קורסים», «service» / «services». */
    private static boolean sameStem(String a, String b) {
        if (a.equals(b)) return true;
        int min = Math.min(a.length(), b.length());
        if (min < 3) return false;
        int cp = 0;
        while (cp < min && a.charAt(cp) == b.charAt(cp)) cp++;
        if (min == 3) return cp == 3;
        return cp >= Math.max(4, min - 2);
    }

    /** Fallback when the crawl has no title / description / H1: queries for the niche from the page text. */
    private static String nichePrompt(Market market, String langSpec, String targetUrl,
                                      Map<String, Object> localeAudits, Map<String, Object> agentBrowse) {
        StringBuilder ctx = new StringBuilder();
        if (localeAudits != null) {
            for (Map.Entry<String, Object> e : localeAudits.entrySet()) {
                if (!(e.getValue() instanceof Map<?, ?> a)) continue;
                if (a.get("extracted_texts") instanceof List<?> texts) {
                    List<String> picked = new ArrayList<>();
                    int chars = 0;
                    for (Object t : texts) {
                        String s = String.valueOf(t).replaceAll("\\s+", " ").trim();
                        if (s.length() < 3 || s.length() > 140) continue;
                        picked.add(s);
                        chars += s.length();
                        if (picked.size() >= 60 || chars > 2500) break;
                    }
                    if (!picked.isEmpty()) {
                        ctx.append("[").append(e.getKey()).append("] page text: ")
                                .append(String.join(" | ", picked)).append("\n");
                    }
                }
            }
        }
        if (agentBrowse != null && agentBrowse.get("pages") instanceof List<?> pages) {
            for (Object p : pages) {
                if (p instanceof Map<?, ?> pm) ctx.append("[page] ").append(pm.get("url")).append("\n");
            }
        }
        return """
                You help audit a business website. Based on the site content below, write the search
                queries that real potential customers type into Google in %s to find this kind of
                business, product or service — NOT the site itself.

                Rules:
                - %s
                - 2–5 words each, the way people really search; commercial or local intent first
                  (service + audience / city / "course", "price", "near me" style where natural).
                - Never include the brand name, the person's name or the domain.
                - All queries distinct; the first ones are the most important for the business.
                - "brand": the business or person name customers would type to find this exact site
                  (as written on the site, in its main language), or "" if unclear.

                Answer with JSON only: {"brand": "...", "queries": {"<lang>": ["...", ...]}}

                Site: %s
                %s
                """.formatted(market.location(), langSpec, targetUrl, ctx);
    }

    private static String stripFence(String text) {
        String t = text == null ? "" : text.trim();
        if (t.startsWith("```")) {
            t = t.replaceFirst("^```(?:json)?\\s*", "").replaceFirst("\\s*```$", "");
        }
        return t;
    }

    // ------------------------------------------------------------------ SerpApi

    private static Map<String, Object> fetchQuota(HttpClient http, ObjectMapper mapper, String key) {
        Map<String, Object> q = new LinkedHashMap<>();
        q.put("alert_below", parseIntEnv("SEARCH_VISIBILITY_ALERT_BELOW", 60));
        try {
            HttpRequest req = HttpRequest.newBuilder()
                    .uri(URI.create(SERPAPI_ACCOUNT_URL + "?api_key=" + enc(key)))
                    .timeout(Duration.ofSeconds(20)).GET().build();
            HttpResponse<String> res = http.send(req, HttpResponse.BodyHandlers.ofString());
            JsonNode a = mapper.readTree(res.body());
            if (res.statusCode() != 200) {
                q.put("error", a.path("error").asText("HTTP " + res.statusCode()));
                return q;
            }
            q.put("plan", a.path("plan_name").asText(""));
            q.put("searches_per_month", a.path("searches_per_month").asInt(0));
            q.put("this_month_usage", a.path("this_month_usage").asInt(0));
            JsonNode left = a.has("total_searches_left") ? a.get("total_searches_left") : a.path("plan_searches_left");
            q.put("searches_left", left.asInt(0));
            System.out.println("  SerpApi: " + q.get("plan") + ", осталось поисков " + q.get("searches_left"));
        } catch (Exception e) {
            q.put("error", e.getClass().getSimpleName() + ": " + clip(e.getMessage(), 160));
        }
        return q;
    }

    private static final class SerpRunner {
        final HttpClient http;
        final ObjectMapper mapper;
        final String key;
        final Market market;
        final Budget budget;
        final String site;
        final AtomicInteger apiCalls = new AtomicInteger();
        final AtomicInteger cacheHits = new AtomicInteger();
        final AtomicInteger aiFetches = new AtomicInteger();
        volatile boolean quotaExhausted = false;
        final Path cacheDir;

        SerpRunner(HttpClient http, ObjectMapper mapper, String key, Market market, Budget budget, String site) {
            this.http = http;
            this.mapper = mapper;
            this.key = key;
            this.market = market;
            this.budget = budget;
            this.site = site;
            String dir = env("SEARCH_VISIBILITY_CACHE_DIR");
            this.cacheDir = Paths.get(dir != null ? dir : "serp-cache");
        }

        Map<String, Object> check(String query, String lang, boolean brand) {
            Map<String, Object> row = new LinkedHashMap<>();
            row.put("query", query);
            row.put("lang", lang);
            row.put("brand", brand);
            row.put("position", null);
            row.put("url", null);
            row.put("depth_checked", 10);
            Map<String, Object> ai = new LinkedHashMap<>();
            ai.put("present", false);
            ai.put("fetched", false);
            ai.put("cites_site", false);
            ai.put("references", List.of());
            row.put("ai_overview", ai);
            row.put("top3", List.of());
            row.put("top10", List.of());
            Map<String, Object> local = new LinkedHashMap<>();
            local.put("present", false);
            local.put("site_in", false);
            row.put("local_pack", local);
            row.put("error", null);
            try {
                Map<String, String> base = new LinkedHashMap<>();
                base.put("engine", "google");
                base.put("q", query);
                base.put("google_domain", market.googleDomain());
                base.put("gl", market.gl());
                base.put("hl", hl(lang));
                base.put("location", market.location());
                boolean p1FromCache = readCache(base) != null;
                JsonNode p1 = serp(base);
                JsonNode organic1 = p1.path("organic_results");
                List<String> top10 = new ArrayList<>();
                int hit = -1;
                for (int i = 0; i < organic1.size(); i++) {
                    String link = organic1.get(i).path("link").asText("");
                    String host = normalizeHost(link);
                    if (top10.size() < 10 && !host.isEmpty()) top10.add(host);
                    if (hit < 0 && isSite(host, site)) {
                        hit = i;
                        row.put("url", link);
                    }
                }
                row.put("top10", top10);
                row.put("top3", top10.subList(0, Math.min(3, top10.size())));
                if (hit >= 0) {
                    row.put("position", hit + 1);
                } else if (budget.depth() >= 20) {
                    Map<String, String> p2params = new LinkedHashMap<>(base);
                    p2params.put("start", "10");
                    JsonNode p2 = serp(p2params);
                    row.put("depth_checked", 20);
                    JsonNode organic2 = p2.path("organic_results");
                    for (int i = 0; i < organic2.size(); i++) {
                        String link = organic2.get(i).path("link").asText("");
                        if (isSite(normalizeHost(link), site)) {
                            row.put("position", 10 + i + 1);
                            row.put("url", link);
                            break;
                        }
                    }
                }

                JsonNode aiNode = p1.path("ai_overview");
                if (!aiNode.isMissingNode() && !aiNode.isNull()) {
                    ai.put("present", true);
                    boolean hasBody = aiNode.has("text_blocks") || aiNode.has("references");
                    if (!hasBody && aiNode.has("page_token")) {
                        // page_token lives < 1 minute at SerpApi: never reuse one from a cached search.
                        // The resolved AI Overview is cached on its own, keyed by the search itself.
                        Map<String, String> aiKey = new LinkedHashMap<>(base);
                        aiKey.put("_resolved", "ai_overview");
                        JsonNode cachedAi = readCache(aiKey);
                        if (cachedAi != null) {
                            cacheHits.incrementAndGet();
                            aiNode = cachedAi;
                            ai.put("fetched", true);
                        } else if (budget.aiFetchLimit() < 0 || (!p1FromCache && aiFetchAllowed())) {
                            try {
                                String token = aiNode.path("page_token").asText();
                                if (p1FromCache) {
                                    // Paid tiers: refresh the search for a live token (+1 search)
                                    Map<String, String> fresh = new LinkedHashMap<>(base);
                                    fresh.put("no_cache", "true");
                                    token = fetch(fresh).path("ai_overview").path("page_token").asText("");
                                }
                                if (!token.isEmpty()) {
                                    Map<String, String> aiParams = new LinkedHashMap<>();
                                    aiParams.put("engine", "google_ai_overview");
                                    aiParams.put("page_token", token);
                                    JsonNode full = fetch(aiParams).path("ai_overview");
                                    if (!full.isMissingNode() && !full.isNull()) {
                                        aiNode = full;
                                        writeCache(aiKey, mapper.writeValueAsString(full));
                                    }
                                    ai.put("fetched", true);
                                }
                            } catch (Exception aiExc) {
                                ai.put("fetch_error", clip(aiExc.getMessage(), 160));
                            }
                        } else {
                            ai.put("fetch_skipped", p1FromCache ? "search from cache" : "free limit");
                        }
                    }
                    LinkedHashSet<String> refs = new LinkedHashSet<>();
                    for (JsonNode r : aiNode.path("references")) {
                        String h = normalizeHost(r.path("link").asText(""));
                        if (!h.isEmpty()) refs.add(h);
                    }
                    ai.put("references", new ArrayList<>(refs));
                    ai.put("cites_site", refs.stream().anyMatch(h -> isSite(h, site)));
                    ai.put("references_listed", aiNode.has("references"));
                }

                JsonNode lr = p1.path("local_results");
                JsonNode places = lr.isArray() ? lr : lr.path("places");
                if (places.isArray() && places.size() > 0) {
                    local.put("present", true);
                    boolean in = false;
                    for (JsonNode pl : places) {
                        String w = pl.path("links").path("website").asText(pl.path("website").asText(""));
                        if (isSite(normalizeHost(w), site)) in = true;
                    }
                    local.put("site_in", in);
                }
            } catch (Exception e) {
                row.put("error", clip(e.getMessage(), 200));
            }
            return row;
        }

        private boolean aiFetchAllowed() {
            int limit = budget.aiFetchLimit();
            if (limit < 0) return true;
            if (limit == 0) return false;
            return aiFetches.incrementAndGet() <= limit;
        }

        private Path cacheFile(Map<String, String> params) throws Exception {
            return cacheDir.resolve(sha1(mapper.writeValueAsString(new TreeMap<>(params))) + ".json");
        }

        /** Fresh cached response for these params, or null. */
        private JsonNode readCache(Map<String, String> params) {
            try {
                Path file = cacheFile(params);
                long ttlMs = budget.cacheTtlDays() * 24L * 3600_000L;
                if (Files.exists(file)
                        && System.currentTimeMillis() - Files.getLastModifiedTime(file).toMillis() < ttlMs) {
                    return mapper.readTree(Files.readString(file, StandardCharsets.UTF_8));
                }
            } catch (Exception ignored) {
                // broken cache file — fetch again
            }
            return null;
        }

        private void writeCache(Map<String, String> params, String body) {
            try {
                Files.createDirectories(cacheDir);
                Files.writeString(cacheFile(params), body, StandardCharsets.UTF_8);
            } catch (Exception ignored) {
                // cache is an optimisation only
            }
        }

        /** Organic search through the cache. */
        private JsonNode serp(Map<String, String> params) throws Exception {
            JsonNode cached = readCache(params);
            if (cached != null) {
                cacheHits.incrementAndGet();
                return cached;
            }
            JsonNode data = fetch(params);
            writeCache(params, mapper.writeValueAsString(data));
            return data;
        }

        /** One SerpApi call, no cache. */
        private JsonNode fetch(Map<String, String> params) throws Exception {
            StringBuilder url = new StringBuilder(SERPAPI_URL).append('?');
            for (Map.Entry<String, String> e : params.entrySet()) {
                url.append(enc(e.getKey())).append('=').append(enc(e.getValue())).append('&');
            }
            url.append("api_key=").append(enc(key));
            HttpRequest req = HttpRequest.newBuilder().uri(URI.create(url.toString()))
                    .timeout(HTTP_TIMEOUT).GET().build();
            apiCalls.incrementAndGet();
            HttpResponse<String> res = http.send(req, HttpResponse.BodyHandlers.ofString());
            JsonNode data = mapper.readTree(res.body());
            String error = data.path("error").asText("");
            if (!error.isEmpty() && !error.toLowerCase(Locale.ROOT).contains("hasn't returned any results")) {
                if (error.toLowerCase(Locale.ROOT).contains("run out of searches")) quotaExhausted = true;
                throw new IllegalStateException("SerpApi " + res.statusCode() + ": " + error);
            }
            if (res.statusCode() != 200 && error.isEmpty()) {
                throw new IllegalStateException("SerpApi HTTP " + res.statusCode());
            }
            return data;
        }
    }

    // ------------------------------------------------------------------ summary

    @SuppressWarnings("unchecked")
    static Map<String, Object> summarize(List<Map<String, Object>> rows, String site) {
        List<Map<String, Object>> generic = new ArrayList<>();
        Map<String, Object> brandRow = null;
        int errors = 0;
        for (Map<String, Object> r : rows) {
            if (r.get("error") != null) {
                errors++;
                continue;
            }
            if (Boolean.TRUE.equals(r.get("brand"))) {
                if (brandRow == null) brandRow = r;
            } else {
                generic.add(r);
            }
        }
        int top10 = 0, top20 = 0, aiCount = 0, aiCites = 0, localCount = 0, localIn = 0;
        Map<String, Integer> counts = new HashMap<>();
        for (Map<String, Object> r : generic) {
            Object pos = r.get("position");
            if (pos instanceof Number p) {
                top20++;
                if (p.intValue() <= 10) top10++;
            }
            Map<String, Object> ai = (Map<String, Object>) r.get("ai_overview");
            if (Boolean.TRUE.equals(ai.get("present"))) aiCount++;
            if (Boolean.TRUE.equals(ai.get("cites_site"))) aiCites++;
            Map<String, Object> lp = (Map<String, Object>) r.get("local_pack");
            if (Boolean.TRUE.equals(lp.get("present"))) localCount++;
            if (Boolean.TRUE.equals(lp.get("site_in"))) localIn++;
            LinkedHashSet<String> seen = new LinkedHashSet<>((List<String>) r.get("top10"));
            seen.addAll((List<String>) ai.get("references"));
            for (String d : seen) {
                if (!isSite(d, site) && !NOT_COMPETITORS.contains(d)) counts.merge(d, 1, Integer::sum);
            }
        }
        List<Map<String, Object>> competitors = new ArrayList<>();
        counts.entrySet().stream()
                .sorted((a, b) -> b.getValue() - a.getValue() != 0 ? b.getValue() - a.getValue() : a.getKey().compareTo(b.getKey()))
                .limit(10)
                .forEach(e -> competitors.add(Map.of("domain", e.getKey(), "count", e.getValue())));
        Map<String, Object> s = new LinkedHashMap<>();
        s.put("total", generic.size());
        s.put("found_top10", top10);
        s.put("found_top20", top20);
        s.put("ai_overview_count", aiCount);
        s.put("ai_cites_site", aiCites);
        s.put("local_pack_count", localCount);
        s.put("local_pack_site_in", localIn);
        s.put("competitors", competitors);
        Object brandPos = brandRow == null ? null : brandRow.get("position");
        s.put("brand_checked", brandRow != null);
        s.put("brand_position", brandPos);
        s.put("brand_only", brandPos instanceof Number bp && bp.intValue() <= 3 && top20 == 0 && !generic.isEmpty());
        s.put("errors", errors);
        return s;
    }

    @SuppressWarnings("unchecked")
    private static void printSummary(Map<String, Object> out) {
        Map<String, Object> s = (Map<String, Object>) out.get("summary");
        Map<String, Object> u = (Map<String, Object>) out.get("usage");
        System.out.printf("  Статус %s: топ-10 %s из %s, топ-20 %s, AI-ответ %s, цитирует сайт %s, бренд %s; "
                        + "поисков %s, из кэша %s%n",
                out.get("status"), s.get("found_top10"), s.get("total"), s.get("found_top20"),
                s.get("ai_overview_count"), s.get("ai_cites_site"),
                Boolean.TRUE.equals(s.get("brand_checked")) ? String.valueOf(s.get("brand_position")) : "—",
                u.get("api_calls"), u.get("cache_hits"));
    }

    /** Markdown lines for audit-report.md (internal; the client report does not use them yet). */
    @SuppressWarnings("unchecked")
    static String toMarkdown(Map<String, Object> sv) {
        if (sv == null) return "";
        StringBuilder sb = new StringBuilder("\n## 🔎 ВИДИМОСТЬ В ПОИСКЕ (SerpApi, не входит в оценку)\n");
        sb.append("- Статус: ").append(sv.get("status"));
        if (sv.get("reason") != null) sb.append(" — ").append(sv.get("reason"));
        sb.append("\n");
        if (!"OK".equals(sv.get("status"))) return sb.toString();
        Map<String, Object> m = (Map<String, Object>) sv.get("market");
        sb.append("- Рынок: ").append(m.get("location")).append(" (").append(m.get("google_domain"))
                .append("), дата ").append(sv.get("checked_date")).append("\n");
        if (sv.get("brand") != null) sb.append("- Бренд: ").append(sv.get("brand")).append("\n");
        for (Map<String, Object> b : (List<Map<String, Object>>) sv.get("languages")) {
            sb.append("\n| ").append(b.get("lang")).append(" | Запрос | Позиция | AI-ответ | Топ-3 |\n|---|---|---|---|---|\n");
            for (Map<String, Object> r : (List<Map<String, Object>>) b.get("queries")) {
                if (r.get("error") != null) {
                    sb.append("| | ").append(r.getOrDefault("query", "?")).append(" | ошибка | | |\n");
                    continue;
                }
                Map<String, Object> ai = (Map<String, Object>) r.get("ai_overview");
                String pos = r.get("position") == null ? "нет в топ-" + r.get("depth_checked") : "#" + r.get("position");
                String aiTxt = !Boolean.TRUE.equals(ai.get("present")) ? "нет"
                        : Boolean.TRUE.equals(ai.get("cites_site")) ? "цитирует сайт" : "без сайта";
                sb.append("| ").append(Boolean.TRUE.equals(r.get("brand")) ? "бренд" : "")
                        .append(" | ").append(r.get("query")).append(" | ").append(pos).append(" | ").append(aiTxt)
                        .append(" | ").append(String.join(", ", (List<String>) r.get("top3"))).append(" |\n");
            }
        }
        Map<String, Object> s = (Map<String, Object>) sv.get("summary");
        sb.append("\n- Итог: в топ-10 ").append(s.get("found_top10")).append(" из ").append(s.get("total"))
                .append(", в топ-20 ").append(s.get("found_top20"))
                .append("; AI-ответ в ").append(s.get("ai_overview_count"))
                .append(", цитирует сайт в ").append(s.get("ai_cites_site")).append("\n");
        if (Boolean.TRUE.equals(s.get("brand_only"))) sb.append("- Сайт находят только по бренду\n");
        List<Map<String, Object>> comp = (List<Map<String, Object>>) s.get("competitors");
        if (!comp.isEmpty()) {
            List<String> parts = new ArrayList<>();
            for (Map<String, Object> c : comp.subList(0, Math.min(6, comp.size()))) {
                parts.add(c.get("domain") + " (" + c.get("count") + ")");
            }
            sb.append("- Чаще всего вместо сайта: ").append(String.join(", ", parts)).append("\n");
        }
        Map<String, Object> u = (Map<String, Object>) sv.get("usage");
        sb.append("- Поисков SerpApi: ").append(u.get("api_calls")).append(", из кэша: ").append(u.get("cache_hits")).append("\n");
        return sb.toString();
    }

    // ------------------------------------------------------------------ helpers

    static String normalizeHost(String input) {
        if (input == null) return "";
        String s = input.trim().toLowerCase(Locale.ROOT);
        if (s.isEmpty()) return "";
        if (!s.matches("^[a-z][a-z0-9+.-]*://.*")) s = "https://" + s;
        try {
            String host = URI.create(s.replace(" ", "%20")).getHost();
            if (host == null) return "";
            return host.startsWith("www.") ? host.substring(4) : host;
        } catch (Exception e) {
            return "";
        }
    }

    static boolean isSite(String host, String site) {
        return host != null && !host.isEmpty() && (host.equals(site) || host.endsWith("." + site));
    }

    private static String env(String name) {
        String v = System.getenv(name);
        if (v == null || v.isBlank()) v = System.getProperty(name);
        return v == null || v.isBlank() ? null : v.trim();
    }

    private static int parseIntEnv(String name, int def) {
        try {
            String v = env(name);
            return v == null ? def : Integer.parseInt(v);
        } catch (NumberFormatException e) {
            return def;
        }
    }

    private static String enc(String s) {
        return URLEncoder.encode(s, StandardCharsets.UTF_8);
    }

    private static String sha1(String s) throws Exception {
        byte[] d = MessageDigest.getInstance("SHA-1").digest(s.getBytes(StandardCharsets.UTF_8));
        StringBuilder sb = new StringBuilder();
        for (byte b : d) sb.append(String.format("%02x", b));
        return sb.toString();
    }

    private static String clip(Object o, int max) {
        if (o == null) return "";
        String s = String.valueOf(o).replaceAll("\\s+", " ").trim();
        return s.length() > max ? s.substring(0, max) + "…" : s;
    }
}
