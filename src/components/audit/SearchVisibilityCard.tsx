'use client'

import type { ReactNode } from 'react'
import type { SearchVisibilityRow, SearchVisibilitySnapshot } from '@/lib/searchVisibilitySnapshot'
import { mainSiteUrlWithLang } from '@/lib/auditLp'

/**
 * "Google visibility" card for the client view (LP report), same content as the
 * search-visibility section of the audit HTML report (render-v2-reports.mjs), trimmed per tier:
 * Free — counts, findings, checked searches, lock note; Diagnostic — per-search table;
 * Pro — AI sources in the table, a table per language and frequent competitors.
 */

// Same tokens as the report cards in CalcReport.tsx.
const CARD = 'rounded-[10px] border-[0.75px] border-[#e0e0e0] bg-[#f8f8f8] px-5 py-8 sm:p-10 lg:p-[60px]'
const CHIP = 'inline-flex items-center whitespace-nowrap rounded-[4px] border px-2 py-[3px] text-[11px] font-medium uppercase leading-4 tracking-[0.04em] sm:text-xs'
const PILL = 'inline-block whitespace-nowrap rounded-full px-2.5 py-[3px] text-[13px] font-medium tabular-nums text-white'
const GOOD = '#22bf16'
const WARN = '#ff7900'

const COUNTRY: Record<string, [string, string, string]> = {
  il: ['Израиль', 'Israel', 'ישראל'],
  us: ['США', 'US', 'ארה״ב'],
  gb: ['Великобритания', 'UK', 'בריטניה'],
  ca: ['Канада', 'Canada', 'קנדה'],
  au: ['Австралия', 'Australia', 'אוסטרליה'],
  de: ['Германия', 'Germany', 'גרמניה'],
  ua: ['Украина', 'Ukraine', 'אוקראינה'],
}
const LANG_NAME: Record<string, [string, string, string]> = {
  he: ['иврите', 'Hebrew', 'עברית'],
  en: ['английском', 'English', 'אנגלית'],
  ru: ['русском', 'Russian', 'רוסית'],
  ar: ['арабском', 'Arabic', 'ערבית'],
}
const MONTHS_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

export function SearchVisibilityCard({ locale, sv }: { locale: string; sv: SearchVisibilitySnapshot }) {
  const li = locale === 'ru' ? 0 : locale === 'he' ? 2 : 1
  const T = (ru: string, en: string, he: string) => [ru, en, he][li]
  const q = (t: string) =>
    locale === 'he' ? <>״<bdi>{t}</bdi>״</> : locale === 'ru' ? <>«<bdi>{t}</bdi>»</> : <>“<bdi>{t}</bdi>”</>
  const domains = (list: string[]) => <bdi dir="ltr">{list.join(', ')}</bdi>

  const tier = sv.tier
  const rows = sv.rows
  const n = rows.length
  const depth = Math.max(...rows.map((r) => r.depthChecked || 10))
  const inTop = rows.filter((r) => r.position != null && r.position <= depth).length
  const withAi = rows.filter((r) => r.aiOverview)
  const aiListed = withAi.filter((r) => r.aiReferences.length > 0)
  // Searches whose AI-answer sources the audit knows (also when the tier hides the list) — the base of the AI tile
  const aiKnown = withAi.filter((r) => r.aiSourcesKnown ?? r.aiReferences.length > 0)

  const country = (sv.country && COUNTRY[sv.country]?.[li]) || sv.location || ''
  const [y, mo, d] = String(sv.checkedDate || '').split('-')
  const date = y && mo && d ? (locale === 'en' ? `${Number(d)} ${MONTHS_EN[Number(mo) - 1]} ${y}` : `${d}.${mo}.${y}`) : ''
  const where = `Google${country ? ` ${country}` : ''}${date ? ` · ${date}` : ''}`

  const tiles: { num: number; of: number; label: string }[] = [
    {
      num: inTop,
      of: n,
      label: T(`запросов, где ваш сайт в топ-${depth} Google`, `searches where your site is in Google's top ${depth}`, `חיפושים שבהם האתר שלכם בטופ ${depth} של גוגל`),
    },
  ]
  if (aiKnown.length) {
    tiles.push({
      num: aiKnown.filter((r) => r.aiCitesSite).length,
      of: aiKnown.length,
      label: T('AI-ответов Google, где ваш сайт среди источников', 'Google AI answers that list your site as a source', 'תשובות AI של גוגל שבהן האתר שלכם בין המקורות'),
    })
  } else if (withAi.length) {
    // Sources unknown: count the searches where Google answers with AI before the links
    tiles.push({
      num: withAi.length,
      of: n,
      label: T('запросов, где Google сначала отвечает сам (AI)', 'searches where Google answers first with AI', 'חיפושים שבהם גוגל עונה קודם בעצמו (AI)'),
    })
  }

  // Findings in plain words
  const points: ReactNode[] = []
  points.push(
    inTop === 0
      ? T(
          `Ни по одному из ${n} запросов сайта нет в первой ${depth === 10 ? 'десятке' : 'двадцатке'} Google.`,
          `The site is not in Google's top ${depth} for any of the ${n} searches.`,
          `האתר לא נמצא בטופ ${depth} של גוגל באף אחד מ-${n} החיפושים.`,
        )
      : T(`Сайт в топ-${depth} Google по ${inTop} из ${n} запросов.`, `The site is in Google's top ${depth} for ${inTop} of ${n} searches.`, `האתר בטופ ${depth} של גוגל ב-${inTop} מתוך ${n} חיפושים.`),
  )
  if (withAi.length) {
    points.push(
      T(
        `В ${withAi.length} из ${n} запросов Google сначала показывает свой AI-ответ, а ссылки на сайты — ниже. Клиент видит этот ответ раньше любого сайта.`,
        `In ${withAi.length} of ${n} searches Google shows its own AI answer first, with links to sites below it. Customers see that answer before any site.`,
        `ב-${withAi.length} מתוך ${n} חיפושים גוגל מציג קודם תשובת AI משלו, והקישורים לאתרים מתחתיה. הלקוח רואה את התשובה הזו לפני כל אתר.`,
      ),
    )
  }
  if (tier === 'FREE' && aiListed.length) {
    const r = aiListed[0]
    const refs = r.aiReferences.slice(0, 4)
    points.push(
      r.aiCitesSite ? (
        <>
          {T('По запросу ', 'For ', 'בחיפוש ')}
          {q(r.query)}
          {T(' AI-ответ ссылается на ваш сайт.', ' the AI answer cites your site.', ' תשובת ה-AI מצטטת את האתר שלכם.')}
        </>
      ) : (
        <>
          {T('По запросу ', 'For ', 'בחיפוש ')}
          {q(r.query)}
          {T(' AI-ответ ссылается на ', ' the AI answer cites ', ' תשובת ה-AI מצטטת את ')}
          {domains(refs)}
          {T(' — вашего сайта среди источников нет.', ' — your site is not among the sources.', ' — האתר שלכם לא בין המקורות.')}
        </>
      ),
    )
  }
  if (tier !== 'FREE' && sv.brandRow && sv.brand) {
    const b = sv.brandRow
    points.push(
      b.position ? (
        <>
          {T('По названию ', 'Searching the name ', 'בחיפוש השם ')}
          {q(sv.brand)}
          {T(` сайт на ${b.position}-м месте.`, ` puts the site at #${b.position}.`, ` האתר במקום ${b.position}.`)}
        </>
      ) : (
        <>
          {T('По названию ', 'Searching the name ', 'בחיפוש השם ')}
          {q(sv.brand)}
          {T(` сайта нет в топ-${b.depthChecked}.`, ` does not bring the site into the top ${b.depthChecked}.`, ` האתר לא בטופ ${b.depthChecked}.`)}
        </>
      ),
    )
    if (b.position && inTop === 0) {
      points.push(T('Итог: сайт находят только те, кто уже знает название.', 'Bottom line: only people who already know the name find the site.', 'בשורה התחתונה: את האתר מוצאים רק מי שכבר מכירים את השם.'))
    }
  }

  const colQ = T('Запрос', 'Search', 'חיפוש')
  const colPos = T('Место сайта', 'Site position', 'מיקום האתר')
  const colAi = T('AI-ответ Google', 'Google AI answer', 'תשובת AI של גוגל')
  const colTop = T('Топ-3 вместо вас', 'Top 3 instead of you', '3 הראשונים במקומכם')

  const posCell = (r: SearchVisibilityRow) => (
    <span className={PILL} style={{ background: r.position && r.position <= 10 ? GOOD : WARN }}>
      {r.position ? <bdi dir="ltr">#{r.position}</bdi> : T(`нет в топ-${r.depthChecked}`, `not in top ${r.depthChecked}`, `לא בטופ ${r.depthChecked}`)}
    </span>
  )
  const aiCell = (r: SearchVisibilityRow) => {
    if (!r.aiOverview) return <span className="text-[#94a3b8]">{T('нет', 'no', 'אין')}</span>
    if (tier !== 'PRO') return <span>{T('есть', 'yes', 'יש')}</span>
    if (r.aiCitesSite) return <span className={PILL} style={{ background: GOOD }}>{T('цитирует вас', 'cites you', 'מצטט אתכם')}</span>
    // Sources unknown: do not claim the site is missing
    if (!r.aiReferences.length) return <span>{T('есть', 'yes', 'יש')}</span>
    return (
      <span className="flex flex-col gap-0.5">
        <span>{T('есть, без вас', 'yes, not you', 'יש, בלעדיכם')}</span>
        <span className="text-[13px] leading-[1.4] text-[#6b6254]">{domains(r.aiReferences.slice(0, 3))}</span>
      </span>
    )
  }

  const th = 'border-b border-[#e0e0e0] px-3 py-3.5 text-start text-[11px] font-normal uppercase tracking-[0.04em] text-[#6b6254] first:ps-0'
  const td = 'border-b border-[#e0e0e0] px-3 py-3.5 align-top first:ps-0'
  const table = (list: SearchVisibilityRow[]) => (
    <>
      {/* Wide screens: table */}
      <div className="hidden sm:block">
        <table className="w-full table-fixed border-collapse text-[15px] leading-[1.5]">
          <thead>
            <tr>
              <th scope="col" className={`${th} w-[30%]`}>{colQ}</th>
              <th scope="col" className={`${th} w-[18%]`}>{colPos}</th>
              <th scope="col" className={`${th} w-[27%]`}>{colAi}</th>
              <th scope="col" className={`${th} w-[25%]`}>{colTop}</th>
            </tr>
          </thead>
          <tbody>
            {list.map((r) => (
              <tr key={r.query}>
                <th scope="row" className={`${td} break-words text-start font-normal text-[#1e1e1e]`}><bdi>{r.query}</bdi></th>
                <td className={td}>{posCell(r)}</td>
                <td className={td}>{aiCell(r)}</td>
                <td className={`${td} break-words text-[13px] text-[#6b6254]`}>{domains(r.top3)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {/* Phones: one card per search */}
      <ul className="m-0 flex list-none flex-col gap-2.5 p-0 sm:hidden">
        {list.map((r) => (
          <li key={r.query} className="flex flex-col gap-2.5 rounded-[8px] border border-[#e0e0e0] bg-white px-4 py-4">
            <span className="text-[15px] font-medium leading-[1.5] text-[#1e1e1e]"><bdi>{r.query}</bdi></span>
            <dl className="m-0 grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-x-4 gap-y-2 text-sm leading-[1.5]">
              <dt className="text-[#6b6254]">{colPos}</dt>
              <dd className="m-0">{posCell(r)}</dd>
              <dt className="text-[#6b6254]">{colAi}</dt>
              <dd className="m-0">{aiCell(r)}</dd>
              {r.top3.length ? (
                <>
                  <dt className="text-[#6b6254]">{colTop}</dt>
                  <dd className="m-0 text-[13px] text-[#6b6254]">{domains(r.top3)}</dd>
                </>
              ) : null}
            </dl>
          </li>
        ))}
      </ul>
    </>
  )

  const sub = (t: string) => (
    <h3 className="m-0 flex items-baseline text-lg font-medium leading-[1.4] text-[#1e1e1e]">
      <span aria-hidden className="me-3 inline-block h-[1em] w-px shrink-0 translate-y-[0.12em] self-start bg-[#475569]" />
      <span>{t}</span>
    </h3>
  )

  let body: ReactNode
  if (tier === 'FREE') {
    body = (
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm text-[#6b6254]">{T('Проверили:', 'Searches checked:', 'בדקנו:')}</span>
        {rows.map((r) => (
          <span key={r.query} dir="auto" className="rounded-full border border-[#e0e0e0] bg-white px-3 py-1 text-sm leading-[1.5] text-[#1e1e1e]">{r.query}</span>
        ))}
      </div>
    )
  } else {
    const langs = [...new Set(rows.map((r) => r.lang))]
    const groups = tier === 'PRO' ? langs : langs.slice(0, 1)
    body = (
      <div className="flex flex-col gap-6">
        {groups.map((l) => {
          const list = rows.filter((r) => r.lang === l)
          const name = LANG_NAME[l]
          return (
            <div key={l || 'all'} className="flex flex-col gap-3">
              {tier === 'PRO' && groups.length > 1 && name ? sub(T(`Запросы на ${name[0]}`, `Searches in ${name[1]}`, `חיפושים ב${name[2]}`)) : null}
              {table(list)}
            </div>
          )
        })}
        {tier === 'PRO' && sv.competitors.length ? (
          <div className="flex flex-col gap-3">
            {sub(T('Кто чаще всего стоит вместо вас', 'Who most often ranks instead of you', 'מי מופיע הכי הרבה במקומכם'))}
            <div className="flex flex-wrap gap-2">
              {sv.competitors.map((c) => (
                <span key={c.domain} className="rounded-full border border-[#e0e0e0] bg-white px-3 py-1 text-sm leading-[1.5] text-[#1e1e1e]">
                  <bdi dir="ltr">{c.domain}</bdi> · {c.count}
                </span>
              ))}
            </div>
          </div>
        ) : null}
      </div>
    )
  }

  // "Diagnostic" / "Pro" in the lock note open the order page of that tier
  const planHref = (plan: string) => mainSiteUrlWithLang(`/order/audit-${plan.toLowerCase()}`, locale)
  const withPlanLinks = (text: string) =>
    text.split(/\b(Diagnostic|Pro)\b/).map((part, i) =>
      i % 2 === 1 ? (
        <a
          key={i}
          href={planHref(part)}
          target="_blank"
          rel="noopener noreferrer"
          className="font-medium text-[#1e1e1e] underline decoration-[#cfcfcf] underline-offset-4 transition-colors hover:decoration-current"
        >
          {part}
        </a>
      ) : (
        part
      ),
    )

  const lock =
    tier === 'PRO' ? null : (
      <div className="flex flex-col gap-2 rounded-[8px] border border-[#e0e0e0] bg-white px-4 py-4 sm:px-[22px] sm:py-5">
        <span className="flex items-center gap-2.5 text-[15px] font-medium leading-[1.4] text-[#1e1e1e] sm:text-base">
          <svg className="size-[18px] shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
            <path d="M7 11V7a5 5 0 0 1 10 0v4" />
          </svg>
          <span>
            {withPlanLinks(
              tier === 'FREE'
                ? T('Таблица по запросам — в Diagnostic и Pro', 'The per-search table is in Diagnostic and Pro', 'טבלה לפי חיפושים — ב-Diagnostic וב-Pro')
                : T('Кого цитирует AI-ответ и кто стоит вместо вас — в Pro', 'Who the AI answer cites and who ranks instead of you — in Pro', 'את מי תשובת ה-AI מצטטת ומי מופיע במקומכם — ב-Pro'),
            )}
          </span>
        </span>
        <p className="m-0 text-sm leading-[1.5] text-[#6b6254]">
          {withPlanLinks(tier === 'FREE'
            ? T(
                'Diagnostic: 12 запросов, место сайта в топ-20, AI-ответ и топ-3 по каждому, проверка по названию. Pro: до 15 запросов на каждом языке сайта, источники AI-ответа, частые конкуренты и блок с картой.',
                "Diagnostic: 12 searches, the site's position in the top 20, the AI answer and top 3 for each, a search by name. Pro: up to 15 searches per site language, AI answer sources, frequent competitors and the map block.",
                'Diagnostic: ‏12 חיפושים, מיקום האתר בטופ 20, תשובת ה-AI ו-3 הראשונים בכל אחד, חיפוש לפי שם. Pro: עד 15 חיפושים בכל שפת אתר, מקורות תשובת ה-AI, מתחרים חוזרים ובלוק המפה.',
              )
            : T(
                'Источники AI-ответа Google по каждому запросу, сайты, которые чаще всего стоят вместо вас, блок с картой и проверка на каждом языке сайта — до 15 запросов на язык.',
                'The sources of the Google AI answer for every search, the sites that most often rank instead of you, the map block and a check in every site language — up to 15 searches per language.',
                'מקורות תשובת ה-AI של גוגל בכל חיפוש, האתרים שהכי הרבה מופיעים במקומכם, בלוק המפה ובדיקה בכל שפת אתר — עד 15 חיפושים לשפה.',
              ))}
        </p>
      </div>
    )

  const gd = sv.googleDomain || 'Google'
  const note = T(
    `Как проверяли: живая выдача ${gd} без входа в аккаунт${date ? `, ${date}` : ''}. Выдача зависит от места и истории поиска и меняется — это срез на день проверки. В общий балл блок не входит.`,
    `How we checked: live ${gd} results without signing in${date ? `, ${date}` : ''}. Results depend on location and search history and change over time — this is a snapshot of that day. This block is not part of the overall score.`,
    `איך בדקנו: תוצאות חיות של ${gd} בלי להתחבר לחשבון${date ? `, ${date}` : ''}. התוצאות תלויות במיקום ובהיסטוריית החיפוש ומשתנות — זו תמונת מצב של יום הבדיקה. הבלוק לא נכלל בציון הכולל.`,
  )

  return (
    <section className={`${CARD} flex flex-col gap-6`} id="search-visibility">
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="m-0 flex items-baseline text-[22px] font-normal normal-case leading-[1.4] tracking-[-0.01em] text-[#1e1e1e] sm:text-[26px] lg:text-[28px]">
            <span aria-hidden className="me-3 inline-block h-[1em] w-[2px] shrink-0 translate-y-[0.12em] self-start rounded-[2px] bg-[#e52421]" />
            <span className="min-w-0 text-balance">{T('Видимость в Google по запросам клиентов', 'Google visibility for customer searches', 'נראות בגוגל בחיפושים של לקוחות')}</span>
          </h2>
          <span className={`${CHIP} border-[#d6d6d6] bg-[#f0ebe3] text-[#1e1e1e]`}>{where}</span>
        </div>
        <p className="m-0 max-w-[720px] text-sm leading-[1.5] text-[#6b6254] sm:text-base">
          {T(
            'Типовые запросы, которыми клиенты ищут такие услуги, и где по ним стоит сайт в живой выдаче Google и в AI-ответе Google над ней.',
            'Typical searches customers use to find services like these, and where the site stands for them in live Google results and in the Google AI answer above them.',
            'חיפושים טיפוסיים שבהם לקוחות מחפשים שירותים כאלה, ואיפה האתר עומד בהם בתוצאות החיות של גוגל ובתשובת ה-AI של גוגל שמעליהן.',
          )}
        </p>
      </div>

      <dl className={`m-0 grid grid-cols-1 gap-3 sm:gap-4 ${tiles.length === 3 ? 'sm:grid-cols-3' : 'sm:grid-cols-2'}`}>
        {tiles.map((t) => (
          <div key={t.label} className="flex min-w-0 flex-col gap-1 rounded-[8px] border border-[#e0e0e0] bg-white px-4 py-4 sm:px-[22px] sm:py-5">
            <dt className="order-last text-sm leading-[1.5] text-[#6b6254]">{t.label}</dt>
            <dd className="m-0 text-[28px] font-medium leading-none tracking-[-0.02em] text-[#1e1e1e] lg:text-[32px]">
              <bdi dir="ltr">
                {t.num}
                <small className="ms-0.5 text-sm font-normal text-[#94a3b8]">/{t.of}</small>
              </bdi>
            </dd>
          </div>
        ))}
      </dl>

      <ul className="m-0 flex list-none flex-col gap-2 p-0">
        {points.map((p, i) => (
          <li key={i} className="flex gap-3 text-[15px] leading-[1.5] text-[#1e1e1e] sm:text-base">
            <span aria-hidden className="mt-[0.6em] size-1.5 shrink-0 rounded-full bg-[#1e1e1e]" />
            <span className="min-w-0">{p}</span>
          </li>
        ))}
      </ul>

      {body}
      {lock}

      <p className="m-0 text-[13px] leading-[1.5] text-[#6b6254]">{note}</p>
    </section>
  )
}
