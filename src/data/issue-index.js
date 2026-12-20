import { parse } from 'node-html-parser'
import { setTimeout as pause } from 'node:timers/promises'
import fs from 'node:fs'
import archive from './archive'

const origin = 'https://gamedevjsweekly.com'
const clean = text => text.replace(/\s+/g, ' ').trim()

function extract(root) {
  root.querySelectorAll('script, style, nav, header, noscript').forEach(el => el.remove())
  const lead = root.querySelectorAll('a').map(a => clean(a.text)).find(s => s.length > 12)
  return { text: clean(root.structuredText), lead }
}

// Cloudflare previews without Mailchimp credentials have only two test issues.
// Read public, published pages only. Keep remote markup out of the generated site.
async function published(path) {
  const response = await fetch(origin + path, { signal: AbortSignal.timeout(12000) })
  if (!response.ok) {
    const error = new Error('Public archive returned ' + response.status)
    error.status = response.status
    error.retryAfter = Number(response.headers.get('retry-after')) || 0
    throw error
  }
  return response.text()
}

async function previewIssues() {
  const page = parse(await published('/archive'))
  const rows = page.querySelectorAll('#m-i a').flatMap(link => {
    const match = link.getAttribute('href')?.match(/^\/?(\d+)$/)
    const at = link.querySelector('time')?.getAttribute('datetime')?.slice(0, 10).replaceAll('-', '/') ||
      clean(link.querySelector('time')?.text || '')
    const title = link.querySelector('[data-title], b')?.text
    if (!match || !title || !/^\d{4}\/\d\d\/\d\d$/.test(at)) return []
    const i = Number(match[1])
    return [{ i, title: clean(title), at, href: origin + '/' + i }]
  })
  const unique = [...new Map(rows.map(v => [v.i, v])).values()]
  if (!unique.length) throw new Error('No dated issues found')
  // Once Archive is live, future previews can reuse its public index in one request.
  if (page.querySelector('[data-issue]')) {
    const index = JSON.parse(await published('/archive-search.json'))
    return unique.map(row => ({ ...row, text: index[row.i] || '' }))
  }

  // Bootstrap previews against the legacy site, pacing requests and respecting
  // Retry-After. Only missing issues need to be read again on the next build.
  const cachePath = 'node_modules/.astro/weekly-preview.json'
  const cache = fs.existsSync(cachePath) ? JSON.parse(fs.readFileSync(cachePath, 'utf8')) : {}
  let interval = 250
  let failures = 0
  for (const row of unique) {
    if (cache[row.i]?.title === row.title) continue
    if (failures >= 3) break
    for (let attempt = 0; attempt < 3; attempt++) {
      await pause(interval)
      try {
        const html = await published('/' + row.i)
        // The minifier omits </p> before navigation, which can discard
        // <main> during parsing. Isolate the newsletter fragment first.
        const fragment = html.match(/<main\b[^>]*>[\s\S]*?<\/header>([\s\S]*?)(?:<nav\b|<\/main>)/i)
        if (!fragment) throw new Error('Missing issue body')
        const data = extract(parse(fragment[1]))
        if (!data.text) throw new Error('Empty issue body')
        cache[row.i] = { ...row, ...data }
        failures = 0
        break
      } catch (error) {
        console.warn('Preview could not index issue', row.i, error.message)
        if (error.status === 403 || error.status === 401) {
          failures = 3
          break
        }
        if (attempt === 2 || error.status === 404) {
          failures++
          break
        }
        if (error.status === 429) interval = Math.min(1150, interval * 2)
        await pause(1000 * Math.max(error.retryAfter || 0, error.status === 429 ? 60 : 2))
      }
    }
  }
  fs.writeFileSync(cachePath, JSON.stringify(cache))
  return unique.map(row => cache[row.i] || { ...row, text: '' })
}

async function buildIndex() {
  if (process.env.CF_PAGES && process.env.CF_PAGES_BRANCH !== 'main' && !archive.some(v => v.dt)) {
    try {
      return await previewIssues()
    } catch (error) {
      console.warn('Using local archive samples:', error.message)
    }
  }
  return archive.map(({ i, title, at, content }) => ({
    i, title, at, href: '/' + i, ...extract(parse(content))
  }))
}

export default await buildIndex()
