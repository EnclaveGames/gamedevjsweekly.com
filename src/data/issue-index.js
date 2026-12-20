import sanitizeHtml from 'sanitize-html'
import { parse } from 'node-html-parser'
import { setTimeout as pause } from 'node:timers/promises'
import fs from 'node:fs'
import archive from './archive'

const origin = 'https://gamedevjsweekly.com'
// Cloudflare reserves 404.html for errors. The old /404 URL redirects at the edge.
const issuePath = i => i === 404 ? '/issue-404' : '/' + i
const clean = text => text.replace(/\s+/g, ' ').trim()

function extract(root) {
  root.querySelectorAll('script, style, nav, header, noscript').forEach(el => el.remove())
  const lead = root.querySelectorAll('a').map(a => clean(a.text)).find(s => s.length > 12)
  return { text: clean(root.structuredText), lead }
}

// Cloudflare previews without Mailchimp credentials have only two test issues.
// Only reuse the public newsletter body, with a restricted set of elements and attributes.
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
    const match = link.getAttribute('href')?.match(/^\/?(?:issue-)?(\d+)$/)
    const at = link.querySelector('time')?.getAttribute('datetime')?.slice(0, 10).replaceAll('-', '/') ||
      clean(link.querySelector('time')?.text || '')
    const title = link.querySelector('[data-title], b')?.text
    if (!match || !title || !/^\d{4}\/\d\d\/\d\d$/.test(at)) return []
    const i = Number(match[1])
    return [{ i, title: clean(title), at, href: origin + '/' + match[0].replace(/^\//, '') }]
  })
  const unique = [...new Map(rows.map(v => [v.i, v])).values()]
  if (!unique.length) throw new Error('No dated issues found')
  // Once Archive is live, future previews can reuse its public index in one request.
  const index = page.querySelector('[data-issue]') ? JSON.parse(await published('/archive-search.json')) : null
  const samples = new Map(archive.map(issue => [issue.i, issue.content]))
  // With the full index available, fetch just the newest issues for template previews.
  const needed = index ? unique.slice(0, 10).concat(unique.filter(row => row.i === 404)) : unique

  // Bootstrap previews against the legacy site, pacing requests and respecting
  // Retry-After. Only missing issues need to be read again on the next build.
  const cachePath = 'node_modules/.astro/weekly-preview.json'
  const cache = fs.existsSync(cachePath) ? JSON.parse(fs.readFileSync(cachePath, 'utf8')) : {}
  let interval = 250
  let failures = 0
  for (const row of needed) {
    if (samples.has(row.i) || (cache[row.i]?.title === row.title && cache[row.i]?.content)) continue
    if (failures >= 3) break
    for (let attempt = 0; attempt < 3; attempt++) {
      await pause(interval)
      try {
        const html = await published(row.href.slice(origin.length))
        // The minifier omits </p> before navigation, which can discard
        // <main> during parsing. Isolate the newsletter fragment first.
        const fragment = html.match(/<article\b[^>]*data-issue-body[^>]*>([\s\S]*?)<\/article>/i) || html.match(/<main\b[^>]*>[\s\S]*?<\/header>([\s\S]*?)(?:<nav\b|<\/main>)/i)
        if (!fragment) throw new Error('Missing issue body')
        const content = sanitizeHtml(fragment[1], {
          allowedTags: [...sanitizeHtml.defaults.allowedTags, 'img'].filter(tag => !['article', 'header', 'nav', 'footer', 'aside', 'main'].includes(tag)),
          allowedAttributes: { a: ['href', 'title'], img: ['src', 'alt', 'width', 'height'], td: ['colspan', 'rowspan'] },
          allowedSchemes: ['https', 'http', 'mailto']
        })
        const data = extract(parse(content))
        if (!data.text) throw new Error('Empty issue body')
        cache[row.i] = { ...row, ...data, content }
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
  return unique.map(row => {
    const sample = samples.get(row.i)
    const cached = cache[row.i]?.title === row.title ? cache[row.i] : null
    const content = sample || cached?.content
    const data = sample ? extract(parse(sample)) : cached
    return { ...row, content, href: content ? issuePath(row.i) : row.href,
      text: index?.[row.i] || data?.text || '', lead: data?.lead }
  })
}

async function buildIndex() {
  if (process.env.CF_PAGES && process.env.CF_PAGES_BRANCH !== 'main' && !archive.some(v => v.dt)) {
    try {
      return await previewIssues()
    } catch (error) {
      console.warn('Using local archive samples:', error.message)
    }
  }
  return archive.map(({ i, title, at, content, image }) => ({
    i, title, at, content, image, href: issuePath(i), ...extract(parse(content))
  }))
}

export default await buildIndex()
