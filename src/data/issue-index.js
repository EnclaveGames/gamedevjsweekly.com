import { parse } from 'node-html-parser'
import { sectionsOf } from './sections.js'
import archive from './archive.js'
import { discover, displayTitle } from './discovery.js'

const clean = value => value.replace(/\s+/g, ' ').trim()

const issues = archive.map(issue => {
  const body = parse(issue.content)
  const anchors = body.querySelectorAll('a').map(link => clean(link.text)).filter(Boolean)
  const lead = anchors.find(s => s.length > 12)
  // Cloudflare Pages reserves /404 for errors.
  const href = issue.i === 404 ? '/issue-404' : '/' + issue.i
  return { ...issue, title: displayTitle(issue), href, lead, anchors,
    image: issue.i < 500 ? '/social/' + issue.i + '.png' : issue.image,
    linkCount: body.querySelectorAll('a[href]').length, groups: sectionsOf(issue.content), text: clean(body.structuredText) }
})

export const { collections, related, tags, dates, targets } = discover(issues)
export default issues
