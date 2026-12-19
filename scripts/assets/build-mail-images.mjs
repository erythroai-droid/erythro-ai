/**
 * Pictures for the designed follow-up letters (`src/lib/mailDesign.ts`) → `public/images/mail/*.png`.
 * PNG only: Gmail and Outlook do not show SVG or WebP reliably. All files are drawn at 2×.
 * No words inside the pictures — one set serves EN, RU and HE.
 *
 *   node scripts/assets/build-mail-images.mjs
 *
 * After a change bump `MAIL_IMAGE_VERSION` in `mailDesign.ts`: mail clients cache images by URL.
 */
import { mkdirSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const require = createRequire(process.env.MAIL_IMAGES_REQUIRE || import.meta.url)
const sharp = require('sharp')
const out = join(root, 'public', 'images', 'mail')
mkdirSync(out, { recursive: true })

const PANEL = '#f3f3f3'
const RED = '#e52421'
const INK = '#1e1e1e'

const save = (name, svg, width) =>
  sharp(Buffer.from(svg), { density: 192 })
    .resize({ width })
    .png({ compressionLevel: 9, palette: true, quality: 95 })
    .toFile(join(out, name))

/* Logo on the panel colour, not transparent: dark themes invert the panel, the black wordmark must stay readable. */
const logo = readFileSync(join(root, 'public/images/logo/letterhead-full-email.svg'), 'utf8').replace(
  /<rect width="251" height="90" fill="#ffffff"\/>/,
  `<rect width="251" height="90" fill="${PANEL}"/>`,
)

const bar = (x, y, w, h = 14, fill = '#dcdcdc') =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${h / 2}" fill="${fill}"/>`

/* Letter 2: a search page with an AI answer; the second place is an empty dashed slot — is the client there? */
const search = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1040 600" width="1040" height="600">
<rect width="1040" height="600" fill="#e9e9e9"/>
<rect x="150" y="52" width="740" height="72" rx="36" fill="#fff" stroke="#d2d2d2" stroke-width="2"/>
<circle cx="194" cy="86" r="13" fill="none" stroke="${INK}" stroke-width="4"/><path d="M204 96l11 11" stroke="${INK}" stroke-width="4" stroke-linecap="round"/>
${bar(238, 80, 330, 16, '#bdbdbd')}
<rect x="150" y="152" width="740" height="148" rx="16" fill="#fff"/>
<path d="M196 178c3 16 8 21 24 24c-16 3-21 8-24 24c-3-16-8-21-24-24c16-3 21-8 24-24z" fill="${INK}"/>
${bar(240, 186, 560)}${bar(240, 214, 600)}${bar(240, 242, 380)}
<rect x="150" y="322" width="740" height="76" rx="16" fill="#fff"/><circle cx="196" cy="360" r="18" fill="#dcdcdc"/>${bar(240, 342, 300, 14, '#bdbdbd')}${bar(240, 368, 520, 12)}
<rect x="151" y="419" width="738" height="76" rx="16" fill="#f3f3f3" stroke="#8a8a8a" stroke-width="2.5" stroke-dasharray="10 9"/>
<circle cx="196" cy="457" r="18" fill="none" stroke="${RED}" stroke-width="4"/><circle cx="196" cy="457" r="6" fill="${RED}"/>
<rect x="150" y="516" width="740" height="84" fill="#fff"/><rect x="150" y="516" width="740" height="40" rx="16" fill="#fff"/><circle cx="196" cy="556" r="18" fill="#dcdcdc"/>${bar(240, 538, 260, 14, '#bdbdbd')}${bar(240, 564, 470, 12)}
</svg>`

/* Letter 3: the three banner formats of the gift, true to their proportions. */
const banner = (x, y, w, h, ratio) => {
  const p = Math.round(Math.min(w, h) * 0.1)
  const art = Math.round(h * 0.56)
  const id = ratio.replace(':', 'x')
  return `<g transform="translate(${x} ${y})"><clipPath id="c${id}"><rect width="${w}" height="${h}" rx="12"/></clipPath>
<rect width="${w}" height="${h}" rx="12" fill="#fff"/><g clip-path="url(#c${id})"><rect width="${w}" height="${art}" fill="#d9d9d9"/>
<circle cx="${w * 0.72}" cy="${art * 0.36}" r="${Math.min(w, h) * 0.09}" fill="#fff"/>
<path d="M0 ${art}L${w * 0.3} ${art * 0.45}L${w * 0.52} ${art * 0.78}L${w * 0.68} ${art * 0.6}L${w} ${art}z" fill="#b9b9b9"/></g>
${bar(p, art + p * 0.8, w * 0.56, 12, INK)}${bar(p, art + p * 0.8 + 20, w * 0.4, 9)}
<text x="${w - p}" y="${h - p}" text-anchor="end" font-family="Inter,Arial,sans-serif" font-size="24" font-weight="600" fill="#595959">${ratio}</text>
<rect x="${p}" y="${h - p - 22}" width="${Math.max(60, w * 0.2)}" height="22" rx="6" fill="#8a8a8a"/></g>`
}
const banners = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 90 1040 420" width="1040" height="420">
<rect width="1040" height="600" fill="#e9e9e9"/>
${banner(60, 178, 434, 244, '16:9')}${banner(530, 178, 244, 244, '1:1')}${banner(810, 152, 166, 296, '9:16')}
</svg>`

const GLYPH = '#595959'
const ICONS = {
  linkedin: `<path fill="${GLYPH}" d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 1 1 0-4.125 2.062 2.062 0 0 1 0 4.125zM7.119 20.452H3.555V9h3.564v11.452z"/>`,
  facebook: `<path fill="${GLYPH}" d="M13.6 22v-8.9h3l.5-3.5h-3.5V7.4c0-1 .3-1.7 1.8-1.7H17.200V2.500c-.3 0-1.400-.1-2.700-.1-2.700 0-4.500 1.600-4.500 4.600v2.600H7v3.500h3V22z"/>`,
  instagram: `<rect x="3" y="3" width="18" height="18" rx="5" fill="none" stroke="${GLYPH}" stroke-width="2"/><circle cx="12" cy="12" r="4.200" fill="none" stroke="${GLYPH}" stroke-width="2"/><circle cx="17.200" cy="6.800" r="1.300" fill="${GLYPH}"/>`,
  youtube: `<rect x="1.500" y="4.800" width="21" height="14.400" rx="4.200" fill="${GLYPH}"/><path d="M9.800 8.900v6.200l5.400-3.100z" fill="#fff"/>`,
}

// The artboard has empty edges: trim them, so the logo lines up with the card.
const wordmark = await sharp(Buffer.from(logo), { density: 576 })
  .trim()
  .resize({ width: 284 })
  .png({ compressionLevel: 9 })
  .toFile(join(out, 'logo.png'))
await save('search.png', search, 1040)
await save('banners.png', banners, 1040)
for (const [name, glyph] of Object.entries(ICONS)) {
  await save(
    `${name}.png`,
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 36 36" width="36" height="36"><circle cx="18" cy="18" r="18" fill="#fff"/><g transform="translate(9.500 9.500) scale(.708)">${glyph}</g></svg>`,
    72,
  )
}
console.log('written', out, `logo ${wordmark.width}×${wordmark.height}`)
