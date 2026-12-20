import sanitizeHtml from 'sanitize-html'
import { parse } from 'node-html-parser'

// Only keep parameters needed to locate content (videos, articles, games).
const params = new Set(('v list index t id p a updated lang videoId superpowers topic single_page pakupaku ArticleID print orientation panel show demo en f platforms company asmjs_bundle').split(' '))
const privateHost = /(^|\.)(?:list-manage\d*\.com|campaign-archive\d*\.com|mailchi\.mp|mcusercontent\.com|forward-to-friend\.com|vpdae\.com)$/i
const email = /[\w.%+-]+@[\w.-]+\.[a-z]{2,}/i
const reserved = /\*\||\[UNIQID\]|mailto:|unsubscribe|list-manage\d*\.com|mc_(?:eid|cid)|utm_|[?&](?:token|key|auth|member_id|password|fbclid|gclid|ref|email|uid|e)=/i

export function publicLink(href) {
  if (!href) return
  const raw = href.trim()
    .replace(/([?&])utm_[^#]*/i, (match, sep) => sep === '&' && !href.includes('?') ? '' : match)
    .replace(/(#[^?]*)\?utm_.*$/i, '$1')
    .replace(/(videoId=\d+)utm_/i, '$1&utm_')
    .replace(/^\/\//, 'https://')
  if (!/^https?:\/\//i.test(raw)) return
  let url
  try { url = new URL(raw) } catch { return }
  if (url.username || url.password || (url.hostname === 'mailchimp.com' || privateHost.test(url.hostname))) return
  for (const key of [...url.searchParams.keys()]) {
    if (!params.has(key)) url.searchParams.delete(key)
  }
  let decoded = url.href
  try { decoded = decodeURIComponent(decoded) } catch { /* historical URL with a literal percent sign */ }
  if (reserved.test(decoded) || email.test(decoded)) return
  return url.href
}

export function cleanBody(markup, number) {
  const clean = sanitizeHtml(markup, {
    allowedTags: ['h2', 'p', 'br', 'span', 'strong', 'em', 'a', 'img', 'div', 'table', 'tbody', 'tr', 'td', 'ul', 'ol', 'li', 'code'],
    allowedAttributes: {
      a: ['href'], img: ['src', 'alt', 'width', 'height'],
      table: ['role', 'border', 'cellpadding', 'cellspacing', 'width', 'bgcolor'],
      td: ['align', 'valign', 'width']
    },
    allowedSchemes: ['http', 'https'],
    allowProtocolRelative: false,
    transformTags: {
      a(tagName, attrs) {
        const href = publicLink(attrs.href)
        return href ? { tagName, attribs: { href } } : { tagName: 'span', attribs: {} }
      }
    },
    exclusiveFilter({ tag, attribs }) {
      return tag === 'img' && !new RegExp('^/issues/' + number + '-inline(?:-[2-9])?\\.png$').test(attribs.src || '')
    }
  }).trim()
  const root = parse(clean)
  if (root.text.trim().length < 100 || !root.querySelector('a[href]') ||
      email.test(root.text) || email.test(clean) || reserved.test(clean)) {
    throw new Error('Review public content of issue #' + number)
  }
  return clean
}

export function validateIssue(row, number) {
  if (Object.keys(row).sort().join() !== 'content,image,number,published,title' ||
      row.number !== number || !Number.isSafeInteger(number) || number < 1 ||
      typeof row.title !== 'string' || !row.title.trim() || row.title.length > 300 ||
      email.test(row.title) || reserved.test(row.title) ||
      !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|\+00:00)$/.test(row.published) ||
      !Number.isFinite(Date.parse(row.published)) ||
      !['/gamedevjsweekly.png', '/issues/banner.png', '/issues/' + number + '.png'].includes(row.image) ||
      typeof row.content !== 'string' || cleanBody(row.content, number) !== row.content) {
    throw new Error('Invalid public archive record #' + number)
  }
}
