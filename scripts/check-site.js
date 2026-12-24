import { readFile, readdir, stat } from 'node:fs/promises'
import { join, relative } from 'node:path'
import { parse } from 'node-html-parser'

// Run against the final minified output, including files copied from public/.
export async function checkSite(root, site, issues) {
  const files = new Set((await readdir(root, { recursive: true, withFileTypes: true }))
    .filter(file => file.isFile()).map(file => '/' + relative(root, join(file.parentPath, file.name)).replaceAll('\\', '/')))
  const pages = new Map()
  const errors = []
  const titles = new Map()
  const references = []
  const images = new Set()
  const paths = new Set(issues.map(issue => issue.href))
  const redirects = new Map([['/latest', issues[0].href], ['/404', '/issue-404'], ['/issues/662', '/662'], ['/issues/670', '/670']])
  for (const file of files) {
    if (!file.endsWith('.html')) continue
    const path = file === '/index.html' ? '/' : file.slice(0, -5)
    const html = await readFile(join(root, file), 'utf8')
    const doc = parse(html)
    const fail = reason => errors.push(path + ' - ' + reason)
    const title = doc.querySelector('title')?.text.trim()
    const skip = /\bnoindex\b/i.test(doc.querySelector('meta[name=robots]')?.getAttribute('content') || '')
    const canon = doc.querySelectorAll('link[rel=canonical]')
    if (!title || doc.querySelectorAll('title').length !== 1) fail('missing or multiple titles')
    if (!skip) {
      if (titles.has(title)) fail('duplicate title with ' + titles.get(title))
      titles.set(title, path)
      if (canon.length !== 1 || canon[0].getAttribute('href') !== new URL(path, site).href) fail('wrong canonical')
    } else if (canon.length || !(path === '/404' || path.startsWith('/unavailable/'))) fail('unexpected robots or canonical tag')
    if (paths.has(path)) {
      paths.delete(path)
      if (doc.querySelectorAll('.related .recommendations a').length !== 3) fail('expected three related issues')
      const json = JSON.parse(doc.querySelector('script[type="application/ld+json"]')?.innerHTML || '{}')
      if (json.url !== new URL(path, site).href || json['@type'] !== 'Article') fail('invalid Article metadata')
    }
    const ids = new Set(doc.querySelectorAll('[id]').map(node => node.getAttribute('id')))
    // Check opening section tags independently of the parser's handling of nested paragraphs.
    for (const [tag] of html.matchAll(/<section\b[^>]*>/gi)) {
      const id = parse(tag + '</section>').querySelector('section')?.getAttribute('id')
      if (id) ids.add(id)
    }
    pages.set(path, ids)
    for (const [selector, attr, image] of [
      ['a[href]', 'href', false], ['link[rel=stylesheet]', 'href', false], ['script[src]', 'src', false],
      ['img', 'src', true], ['meta[property="og:image"]', 'content', true], ['meta[name="twitter:image"]', 'content', true]
    ]) {
      const nodes = doc.querySelectorAll(selector)
      if (selector.startsWith('meta') && !nodes.length) fail('missing ' + selector)
      for (const node of nodes) {
        const value = node.getAttribute(attr)
        if (!value) { fail('empty ' + selector); continue }
        if (/^(?:mailto:|data:|tel:)/i.test(value)) continue
        let url
        try { url = new URL(value, new URL(path, site)) } catch { fail('invalid URL ' + value); continue }
        if (url.hostname !== new URL(site).hostname) continue
        const local = decodeURIComponent(url.pathname).replace(/\/$/, '') || '/'
        if (image) images.add(local)
        references.push([path, redirects.get(local) || local, url.hash.slice(1)])
      }
    }
  }
  for (const path of paths) errors.push('Missing issue ' + path)
  for (const [source, path, hash] of references) {
    if (!pages.has(path) && !files.has(path)) errors.push(source + ' links to missing ' + path)
    else if (hash && pages.has(path) && !pages.get(path).has(decodeURIComponent(hash))) errors.push(source + ' missing target ' + path + '#' + hash)
  }
  for (const image of images) {
    if (!files.has(image) || !(await stat(join(root, image))).size) errors.push('Missing or empty image ' + image)
  }
  if (errors.length) throw new Error('Site checks failed\n' + [...new Set(errors)].slice(0, 25).join('\n'))
  console.log('Checked', pages.size, 'pages,', images.size, 'images and', references.length, 'internal references')
}
