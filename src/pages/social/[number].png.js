import sharp from 'sharp'
import issues from '../../data/issue-index.js'

export function getStaticPaths() {
  return issues.filter(issue => issue.i < 500).map(({ i, dt, title }) => ({
    params: { number: String(i) }, props: { i, dt, title }
  }))
}

const escape = text => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
const date = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })

// Wrap the actual rendered glyphs, then fit unusually long titles into the central band.
export async function GET({ props: { i, dt, title } }) {
  const bg = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630">
    <rect width="1200" height="630" fill="#f0f6fa"/>
    <rect width="1200" height="16" fill="#ffdd11"/>
    <rect x="74" y="71" width="76" height="76" rx="18" fill="#223344"/>
    <path d="M92 96h40v28H92z M92 97l20 16 20-16" fill="none" stroke="#fd1" stroke-width="4" stroke-linejoin="round"/>
    <g font-family="DejaVu Sans, sans-serif">
      <text x="172" y="123" font-size="40" font-weight="bold" fill="#234">Gamedev.js Weekly</text>
      <text x="1124" y="125" text-anchor="end" font-size="48" font-weight="bold" fill="#205e8b">#${i}</text>
      <path d="M76 505H1124" stroke="#99bbdd" stroke-width="3"/>
      <text x="76" y="568" font-size="29" fill="#345">${date.format(new Date(dt))}</text>
      <text x="1124" y="568" text-anchor="end" font-size="29" fill="#205e8b">gamedevjsweekly.com/${i === 404 ? 'issue-404' : i}</text>
    </g>
  </svg>`)
  const headline = await sharp({ text: {
    text: '<span foreground="#223344">' + escape(title) + '</span>',
    font: 'DejaVu Sans Bold 62', width: 1048, wrap: 'word-char', spacing: 12, rgba: true
  }}).resize({ width: 1048, height: 258, fit: 'inside', withoutEnlargement: true })
    .png().toBuffer({ resolveWithObject: true })
  const card = await sharp(bg).composite([{ input: headline.data, top: Math.round(325 - headline.info.height / 2), left: 76 }]).png().toBuffer()
  return new Response(card, { headers: { 'Content-Type': 'image/png' } })
}
