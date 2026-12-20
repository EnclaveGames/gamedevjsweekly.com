import { createHash } from 'node:crypto'
import { parse } from 'node-html-parser'
import statuses from './link-status.json' with { type: 'json' }

// Only the website uses these substitutions. Leave the source, search and feed alone.
export function renderLinks(issue, records = statuses) {
  const links = []
  const seen = new Set()
  let content = ''
  let cursor = 0
  for (const anchor of parse(issue.content).querySelectorAll('a[href]')) {
    const url = anchor.getAttribute('href')
    const record = records[url]
    if (record?.status !== 'missing') continue

    // Stable across edits to other entries, even if a URL appears in several issues.
    const key = createHash('sha256').update(url).digest('hex').slice(0, 16)
    const entry = issue.i + '-' + key
    const [start, end] = anchor.range
    if (!seen.has(entry)) {
      links.push({
        entry, url, title: anchor.text.trim() || url,
        number: issue.i, date: issue.dt.slice(0, 10), back: issue.href + '#link-' + key,
        history: 'https://web.archive.org/web/*/' + url.split('#')[0],
        snapshot: record.snapshot, replacement: record.replacement
      })
    }
    const id = seen.has(entry) ? '' : ' id="link-' + key + '"'
    seen.add(entry)
    content += issue.content.slice(cursor, start) +
      '<a' + id + ' href="/unavailable/' + entry + '">' + anchor.innerHTML +
      ' <span class="unavailable-label">Link unavailable</span></a>'
    cursor = end
  }
  return { content: content + issue.content.slice(cursor), links }
}
