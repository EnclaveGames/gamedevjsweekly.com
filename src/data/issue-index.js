import { parse } from 'node-html-parser'
import archive from './archive.js'

const clean = value => value.replace(/\s+/g, ' ').trim()

export default archive.map(issue => {
  const body = parse(issue.content)
  const lead = body.querySelectorAll('a').map(link => clean(link.text)).find(s => s.length > 12)
  // Cloudflare Pages reserves /404 for errors.
  const href = issue.i === 404 ? '/issue-404' : '/' + issue.i
  return { ...issue, href, lead, text: clean(body.structuredText) }
})
