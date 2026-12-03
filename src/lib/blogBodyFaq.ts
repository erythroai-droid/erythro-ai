import type { FaqSchemaItem } from './brandSchema'
import { isLexicalDoc } from './lexical'

type LexNode = { type?: string; tag?: string; text?: string; children?: LexNode[] }

/**
 * H2 that opens the FAQ section inside a blog body. No `\b`: it does not work after
 * Cyrillic / Hebrew, so the heading must end or be followed by punctuation / a space.
 */
const FAQ_HEADING =
  /^(faq|frequently asked questions|questions and answers|частые вопросы|вопросы и ответы|שאלות נפוצות|שאלות ותשובות)(?=$|[\s:?!.—–-])/i

function nodeText(node: LexNode): string {
  if (node.type === 'linebreak') return ' '
  return (node.text ?? '') + (node.children ?? []).map(nodeText).join('')
}

const clean = (s: string) => s.replace(/\s+/g, ' ').trim()

/**
 * FAQ written in the post body as `H2 FAQ` → `H3 question` → paragraphs / lists (answer),
 * up to the next H2. Returns FAQPage items for that body's language, so the JSON-LD
 * matches the questions shown on the page (SEO audit 2026-12-03, п.4).
 */
export function faqItemsFromBlogBody(body: unknown, locale: string): FaqSchemaItem[] {
  if (!isLexicalDoc(body)) return []
  const nodes = body.root.children as LexNode[]
  const start = nodes.findIndex(
    (n) => n.type === 'heading' && n.tag === 'h2' && FAQ_HEADING.test(clean(nodeText(n))),
  )
  if (start < 0) return []

  const items: { question: string; answer: string[] }[] = []
  for (const node of nodes.slice(start + 1)) {
    if (node.type === 'heading' && node.tag === 'h2') break
    if (node.type === 'heading') {
      const question = clean(nodeText(node))
      if (question) items.push({ question, answer: [] })
      continue
    }
    const current = items[items.length - 1]
    const text = clean(nodeText(node))
    if (current && text) current.answer.push(text)
  }

  return items
    .filter((item) => item.answer.length)
    .map((item) => ({
      question: { [locale]: item.question },
      answer: { [locale]: item.answer.join('\n') },
    }))
}
