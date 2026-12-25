import { createHash } from 'node:crypto'
import { parse } from 'node-html-parser'
import statuses from './link-status.json' with { type: 'json' }

// Only the website uses these substitutions. Leave the source, search and feed alone.
export function renderLinks(issue, records = statuses, targets = new Map()) {
  const pending = new Map(targets)
  const links = []
  const seen = new Set()
  let content = ''
  let cursor = 0
  for (const anchor of parse(issue.content).querySelectorAll('a[href]')) {
    // Add a destination before the first matching story. A separate marker
    // preserves existing IDs, including the back links from /unavailable/.
    if (pending.size) {
      const label = anchor.text.replace(/\s+/g, ' ').trim()
      const target = pending.get(label)
      if (target) {
        const [start] = anchor.range
        content += issue.content.slice(cursor, start) + '<span id="' + target + '" class="topic-anchor" aria-hidden="true"></span>'
        cursor = start
        pending.delete(label)
      }
    }
    const url = anchor.getAttribute('href')
    const record = records[url]
    // The same competition homepage can refer to a different edition in each issue.
    if (record?.status === 'moved') {
      const target = record.byIssue[issue.i]
      if (!target) continue
      const destination = new URL(target)
      if (destination.protocol !== 'https:' || destination.username || destination.password) {
        throw new Error('Invalid replacement in issue #' + issue.i)
      }
      const [start, end] = anchor.range
      anchor.setAttribute('href', destination.href.replaceAll('&', '&amp;'))
      content += issue.content.slice(cursor, start) + anchor.toString()
      cursor = end
      continue
    }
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
