import { parse } from 'node-html-parser'
import archive from './archive.js'
import { discover, displayTitle } from './discovery.js'

const clean = value => value.replace(/\s+/g, ' ').trim()

const issues = archive.map(issue => {
  const body = parse(issue.content)
  const anchors = body.querySelectorAll('a').map(link => clean(link.text)).filter(Boolean)
  const lead = anchors.find(s => s.length > 12)
  // Cloudflare Pages reserves /404 for errors.
  const href = issue.i === 404 ? '/issue-404' : '/' + issue.i
  return { ...issue, title: displayTitle(issue), href, lead, anchors, text: clean(body.structuredText) }
})

export const { collections, related, tags, dates } = discover(issues)
export default issues
