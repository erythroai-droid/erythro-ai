import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

/**
 * `tsc` does not check side-effect stylesheet imports. Moving `(frontend)` under `[locale]`
 * broke `(audit-lp)/layout.tsx` → `../(frontend)/styles.css` and only `next build` noticed.
 */
describe('relative stylesheet imports resolve', () => {
  const srcDir = path.resolve(__dirname, '../../src')

  function walk(dir: string, out: string[] = []): string[] {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if (e.name === 'node_modules' || e.name.startsWith('.')) continue
      const full = path.join(dir, e.name)
      if (e.isDirectory()) walk(full, out)
      else if (/\.(tsx?|jsx?|mjs)$/.test(e.name)) out.push(full)
    }
    return out
  }

  it('every `import "./x.css"` points at an existing file', () => {
    const broken: string[] = []
    let checked = 0
    for (const file of walk(srcDir)) {
      const text = fs.readFileSync(file, 'utf8')
      for (const m of text.matchAll(/import\s+['"](\.{1,2}\/[^'"]+\.(?:css|scss))['"]/g)) {
        checked++
        const target = path.resolve(path.dirname(file), m[1])
        if (!fs.existsSync(target)) broken.push(`${path.relative(srcDir, file)} → ${m[1]}`)
      }
    }
    expect(checked).toBeGreaterThan(0)
    expect(broken).toEqual([])
  })
})
