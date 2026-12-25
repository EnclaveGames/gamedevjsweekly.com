import sharp from 'sharp'
import { cards } from '../../../data/social-cards.js'

export function getStaticPaths() {
  return Array.from(cards.values(), card => ({ params: { card: card.id }, props: { card } }))
}

const escape = text => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')

// Size by rendered glyphs, so short names can stay large and long ones never
// run into the illustration. The final images need no fonts or client JS.
function label(text, headline) {
  const style = headline ? 'foreground="#223344" letter_spacing="-3500"' : 'foreground="#205e8b"'
  return sharp({ text: {
    text: '<span ' + style + '>' + escape(text) + '</span>',
    font: headline ? 'DejaVu Sans Bold 94' : 'DejaVu Sans 34',
    width: 1800, wrap: 'word-char', spacing: headline ? 0 : 4, rgba: true
  }}).resize({ width: 506, height: headline ? 190 : 124, withoutEnlargement: true, fit: 'inside' })
    .png().toBuffer({ resolveWithObject: true })
}

export async function GET({ props: { card } }) {
  const [logo, illustration, headline, caption] = await Promise.all([
    sharp('src/assets/social/logo.svg', { density: 180 }).resize(242).png().toBuffer(),
    sharp(card.art, { density: 180 }).resize({ width: 510, height: 396, fit: 'inside' })
      .png().toBuffer({ resolveWithObject: true }),
    label(card.heading, true),
    label(card.caption, false)
  ])
  const y = Math.round(366 - (headline.info.height + 38 + caption.info.height) / 2)
  const png = await sharp({ create: { width: 1200, height: 630, channels: 3, background: '#fff' } })
    .composite([
      { input: { create: { width: 1200, height: 16, channels: 3, background: '#fd1' } }, left: 0, top: 0 },
      { input: logo, left: 74, top: 65 },
      { input: headline.data, left: 74, top: y },
      { input: caption.data, left: 76, top: y + headline.info.height + 38 },
      { input: illustration.data, left: Math.round(883 - illustration.info.width / 2), top: Math.round(322 - illustration.info.height / 2) }
    ]).png().toBuffer()
  return new Response(png, { headers: { 'Content-Type': 'image/png' } })
}
