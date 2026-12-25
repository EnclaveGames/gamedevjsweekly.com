import { parse } from 'node-html-parser'
import { XMLParser } from 'fast-xml-parser'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { publicPng } from './artwork.js'
import { FolderUnavailable, folderIssues, issueSubject } from './mailchimp.js'
import { cleanBody, validateIssue } from '../src/data/public-issue.js'
import archive from '../src/data/archive.js'

// This is the public RSS URL linked by Mailchimp's hosted archive.
// It carries the ten most recent sends and requires no API key.
const account = '4ad274b490aa6da8c2d29b775'
const feed = 'https://us3.campaign-archive.com/feed?u=' + account + '&id=bacab0c8ca'
const text = s => s.replace(/\s+/g, ' ').trim()

async function download(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(30000), redirect: 'error' })
  if (!response.ok) throw new Error('Public feed or image unavailable: HTTP ' + response.status)
  return Buffer.from(await response.arrayBuffer())
}

export function readFeed(xml) {
  if (xml.length > 8000000 || /<!ENTITY\b/i.test(xml)) throw new Error('Unexpected XML')
  const result = new XMLParser({ processEntities: false, parseTagValue: false }).parse(xml)
  const channel = result?.rss?.channel
  if (channel?.title !== 'Gamedev.js Weekly Archive Feed' || !channel.item) throw new Error('Invalid public newsletter feed')
  const latest = new Map()
  for (const item of [channel.item].flat()) {
    const subject = issueSubject(item.title)
    if (!subject) continue
    const { number } = subject
    const published = new Date(item.pubDate).toISOString()
    if (!latest.has(number) || latest.get(number).published < published) {
      latest.set(number, { ...subject, published, body: item.description })
    }
  }
  if (!latest.size) throw new Error('No numbered campaigns in feed')
  return [...latest.values()].sort((a, b) => a.number - b.number)
}

export async function prepareIssue({ number, published, title, body, cover, preSend }, request = download) {
  const page = parse(body)
  const blocks = page.querySelectorAll('.mcnTextContent')
  const [heading, introduction, ...sections] = blocks[1]?.childNodes.filter(el => el.rawTagName || el.text.trim()) || []
  if (blocks.length !== 3 || !text(heading?.text || '').startsWith('Issue #' + number + ' -') ||
      introduction?.rawTagName !== 'p' || !introduction.text.includes('Weekly newsletter') ||
      !sections.some(e => e.rawTagName === 'h2')) {
    throw new Error('Review email template for issue #' + number)
  }
  const assets = new Map()
  async function saveImage(url, suffix = '') {
    if (!URL.canParse(url)) throw new Error('Review artwork for issue #' + number)
    const remote = new URL(url)
    if (remote.origin !== 'https://mcusercontent.com' || remote.username || remote.password ||
        remote.search || remote.hash || !remote.pathname.startsWith('/' + account + '/images/') ||
        !/\/[a-f0-9-]+\.png$/i.test(remote.pathname)) {
      throw new Error('Review artwork for issue #' + number)
    }
    const filename = '/issues/' + number + suffix + '.png'
    assets.set(filename, await publicPng(await request(remote.href)))
    return filename
  }
  // The raw editor template may still have a merge tag for the social image.
  const ogImage = page.querySelector('meta[property="og:image"]')?.getAttribute('content')
  const image = await saveImage(preSend && cover ? cover : ogImage || cover)
  const article = parse(sections.map(e => e.toString()).join(''))
  let position = 0
  for (const img of article.querySelectorAll('img')) {
    if (img.getAttribute('width') === '1' || img.getAttribute('height') === '1') {
      img.remove()
      continue
    }
    position++
    if (position > 9) throw new Error('Review inline images')
    const src = await saveImage(img.getAttribute('src'), position === 1 ? '-inline' : '-inline-' + position)
    img.setAttribute('src', src)
  }
  for (const h of article.querySelectorAll('h2')) h.set_content(h.innerHTML.trim().replace(/:$/, ''))
  const content = cleanBody(article.innerHTML, number)
  const row = { number, title, published, image, content }
  validateIssue(row, number)
  return { row, assets }
}

export async function sync({
  root = process.cwd(), current = archive[0], request = download, auth, apiRequest, now
} = {}) {
  let items
  if (auth?.trim()) {
    try {
      items = await folderIssues(current, auth, apiRequest, now)
      console.log('Checked the Mailchimp 01 folder for sent and ready issues after #' + current.i)
    } catch (error) {
      if (!(error instanceof FolderUnavailable)) throw error
      // Do not log request errors or Mailchimp response bodies in build logs.
      console.warn('Mailchimp folder unavailable. Checking the public archive feed instead.')
    }
  }
  // An empty folder result is authoritative. Only use the feed as the
  // independent GitHub importer or when the folder could not be queried.
  if (!items) {
    items = readFeed((await request(feed)).toString('utf8'))
    if (items.at(-1).number < current.i) throw new Error('Stale feed. Check the latest campaign.')
  }
  const pending = []
  let previous = current
  for (const item of items.filter(item => item.number > current.i)) {
    if (item.number !== previous.i + 1 || Date.parse(item.published) <= Date.parse(previous.dt)) {
      throw new Error('Gap in public feed or out-of-order issue after #' + previous.i)
    }
    pending.push(await prepareIssue(item, request))
    previous = { i: item.number, dt: item.published }
  }
  // Validate the entire batch before writing anything. Never replace a saved issue.
  if (!pending.length) return 0
  await mkdir(join(root, 'public/issues'), { recursive: true })
  await mkdir(join(root, 'archive'), { recursive: true })
  for (const { row, assets } of pending) {
    for (const [file, bytes] of assets) await writeFile(join(root, 'public', file), bytes, { flag: 'wx' })
    await writeFile(join(root, 'archive', row.number + '.json'), JSON.stringify(row, null, 2) + '\n', { flag: 'wx' })
  }
  await writeFile(join(root, 'archive/latest.txt'), previous.i + '\n')
  if (items.at(-1)?.preSend) console.log('Prepared pre-send issue #' + previous.i + ' for Cloudflare')
  return pending.length
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const production = process.argv[2] === '--cloudflare'
  const auth = production ? process.env.MAILCHIMP_AUTH : undefined
  if (production && !auth?.trim()) console.warn('No MAILCHIMP_AUTH. Checking the public archive feed.')
  console.log('New public issues saved:', await sync({ auth }))
}
