import { describe, expect, it } from 'vitest'
import { faqItemsFromBlogBody } from '@/lib/blogBodyFaq'
import { buildFaqPageSchema } from '@/lib/brandSchema'

const t = (text: string) => ({ type: 'text', text })
const h = (tag: string, text: string) => ({ type: 'heading', tag, children: [t(text)] })
const p = (...parts: unknown[]) => ({ type: 'paragraph', children: parts })
const doc = (...children: unknown[]) => ({
  root: { type: 'root', format: '', indent: 0, version: 1, direction: null, children },
})

describe('faqItemsFromBlogBody', () => {
  it('reads H3 questions and their paragraphs up to the next H2', () => {
    const body = doc(
      h('h2', 'Intro'),
      p(t('Not part of the FAQ.')),
      h('h2', 'FAQ'),
      h('h3', 'How much does it cost?'),
      p(t('It depends on '), { type: 'link', children: [t('the scope')] }, t('.')),
      p(t('Second line.')),
      h('h3', 'Empty question'),
      h('h3', 'How long?'),
      p(t('Two weeks.')),
      h('h2', 'Sources'),
      h('h3', 'Not a question'),
      p(t('Not an answer.')),
    )
    expect(faqItemsFromBlogBody(body, 'en')).toEqual([
      { question: { en: 'How much does it cost?' }, answer: { en: 'It depends on the scope.\nSecond line.' } },
      { question: { en: 'How long?' }, answer: { en: 'Two weeks.' } },
    ])
  })

  it('matches RU / HE headings (no \\b after Cyrillic / Hebrew)', () => {
    for (const [locale, heading] of [
      ['ru', 'Вопросы и ответы'],
      ['ru', 'Частые вопросы'],
      ['he', 'שאלות נפוצות'],
      ['he', 'שאלות ותשובות'],
    ] as const) {
      const items = faqItemsFromBlogBody(doc(h('h2', heading), h('h3', 'Q?'), p(t('A.'))), locale)
      expect(items, heading).toEqual([{ question: { [locale]: 'Q?' }, answer: { [locale]: 'A.' } }])
    }
  })

  it('ignores bodies without a FAQ section, look-alike headings and non-Lexical input', () => {
    expect(faqItemsFromBlogBody(doc(h('h2', 'FAQs about pricing'), h('h3', 'Q?'), p(t('A.'))), 'en')).toEqual([])
    expect(faqItemsFromBlogBody(doc(h('h2', 'Intro'), p(t('Text.'))), 'en')).toEqual([])
    expect(faqItemsFromBlogBody(null, 'en')).toEqual([])
    expect(faqItemsFromBlogBody('FAQ', 'en')).toEqual([])
  })

  it('feeds buildFaqPageSchema in the page language', () => {
    const items = faqItemsFromBlogBody(doc(h('h2', 'שאלות נפוצות'), h('h3', 'שאלה?'), p(t('תשובה.'))), 'he')
    expect(buildFaqPageSchema(items, 'he', 'https://erythro.ai/he/blog/x#faq')).toMatchObject({
      '@type': 'FAQPage',
      inLanguage: 'he',
      mainEntity: [{ '@type': 'Question', name: 'שאלה?', acceptedAnswer: { text: 'תשובה.' } }],
    })
  })
})
