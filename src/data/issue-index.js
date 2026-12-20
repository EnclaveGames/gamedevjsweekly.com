import { parse } from 'node-html-parser'
import { Sema } from 'async-sema'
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
  if (!response.ok) throw new Error('Public archive returned ' + response.status)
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
  const cachePath = 'node_modules/.astro/weekly-preview.json'
  const cache = fs.existsSync(cachePath) ? JSON.parse(fs.readFileSync(cachePath, 'utf8')) : {}
  const slots = new Sema(4)
  const issues = await Promise.all(unique.map(async row => {
    if (cache[row.i]?.title === row.title) return cache[row.i]
    await slots.acquire()
    try {
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          // Minification omits </p> before the navigation. A full-document
          // parse can discard <main>, so isolate the issue fragment first.
          const html = await published('/' + row.i)
          const fragment = html.match(/<main\b[^>]*>[\s\S]*?<\/header>([\s\S]*?)(?:<nav\b|<\/main>)/i)
          if (!fragment) throw new Error('Missing issue body')
          const data = extract(parse(fragment[1]))
          if (data.text) return cache[row.i] = { ...row, ...data }
        } catch (error) {
          if (attempt) console.warn('Preview could not index issue', row.i, error.message)
        }
      }
      return { ...row, text: '' }
    } finally {
      slots.release()
    }
  }))
  fs.writeFileSync(cachePath, JSON.stringify(cache))
  return issues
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
