import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import archive from '../src/data/archive.js'
import { publicLink, cleanBody, validateIssue } from '../src/data/public-issue.js'
import { sync } from '../scripts/sync.js'
import { publicPng } from '../scripts/artwork.js'

const cover = 'https://mcusercontent.com/4ad274b490aa6da8c2d29b775/images/abcd.png'
const current = { i: 676, dt: '2026-12-18T14:15:00Z' }
const story = '<h2>Games:</h2><p><a href="https://example.org/play?utm_source=email">A new puzzle game</a><br>' +
  'Explore the castle, find the clues hidden in the shadows and bring back the missing treasure to unlock the gate.</p>'
function feed(number, body = story, image = cover) {
  return Buffer.from(`<rss><channel><title>Gamedev.js Weekly Archive Feed</title><item>
    <title>Issue #${number}: puzzles</title><pubDate>Fri, 25 Dec 2026 15:00:00 +0000</pubDate>
    <description><![CDATA[<meta property="og:image" content="${image}">
    <div class="mcnTextContent">Private preheader</div><div class="mcnTextContent">
    <h1>Issue #${number} - December 25th 2026</h1><p>Weekly newsletter about Web Game Development.</p>
    ${body}</div><div class="mcnTextContent">unsubscribe and private@example.org</div>]]></description>
  </item></channel></rss>`)
}
function request(xml) {
  return async url => {
    if (url.startsWith('https://us3.campaign-archive.com/feed?')) return xml
    assert.equal(url, cover)
    return readFile('public/issues/676.png')
  }
}
async function temporary(t) {
  const root = await mkdtemp(join(tmpdir(), 'weekly-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  return root
}

test('local archive is contiguous and contains all historical issues', () => {
  assert.ok(archive.length >= 676)
  assert.ok(archive.every(({ i }, index) => i === archive.length - index))
  assert.equal(archive.find(r => r.i === 500).image, '/issues/500.png')
  assert.match(archive.find(r => r.i === 675).content, /675-inline.png/)
})
test('constrain URLs, content, metadata and local artwork', async () => {
  assert.equal(publicLink('//example.org/watch?v=12&utm_medium=email&token=secret#demo'), 'https://example.org/watch?v=12#demo')
  for (const url of ['mailto:a@example.com', 'javascript:alert(1)', 'https://x.list-manage.com/track/click',
    'https://user:pass@example.com/', 'https://example.org/a%40example.com']) assert.equal(publicLink(url), undefined)
  const safe = cleanBody(story + '<img src="https://remote.example/a"><script>bad</script>', 677)
  assert.doesNotMatch(safe, /script|remote|utm_/)
  assert.throws(() => cleanBody(story + '<p>private@example.com</p>', 677))
  const row = JSON.parse(await readFile('archive/676.json', 'utf8'))
  assert.throws(() => validateIssue({ ...row, campaign: 'private' }, 676))
  assert.throws(() => validateIssue({ ...row, image: '/outside/file.png' }, 676))
  await assert.rejects(publicPng(Buffer.from('<html>error</html>')))
})
test('import only a new public issue and its images, once', async t => {
  const root = await temporary(t)
  const read = request(feed(677, story + '<img src="' + cover + '" width="96"><img src="https://invalid.example" width="1">'))
  assert.equal(await sync({ root, current, request: read }), 1)
  const row = JSON.parse(await readFile(join(root, 'archive/677.json'), 'utf8'))
  assert.equal(row.title, 'Puzzles')
  assert.match(row.content, /677-inline.png/)
  assert.doesNotMatch(JSON.stringify(row), /private|utm_|unsubscribe|mcusercontent|invalid.example/i)
  assert.equal(await sync({ root, current: { i: 677, dt: row.published }, request: read }), 0)
  assert.deepEqual((await readdir(join(root, 'public/issues'))).sort(), ['677-inline.png', '677.png'])
})
test('stop before writing a gap, stale feed, template change or unsafe asset', async t => {
  const root = await temporary(t)
  for (const xml of [feed(678), feed(675), feed(677, 'changed'), feed(677, story, 'https://example.org/tracker'),
    feed(677, story + 'private@example.org'), Buffer.from('<bad/>')]) {
    await assert.rejects(sync({ root, current, request: request(xml) }), undefined, xml.toString().slice(-260))
  }
  assert.deepEqual(await readdir(root), [])
})

test('a Cloudflare rebuild imports sent content once and keeps credentials on the API host', async t => {
  const root = await temporary(t)
  const calls = []
  const auth = 'test-authorization'
  const apiRequest = async (input, options) => {
    const url = new URL(input)
    calls.push({ url, options })
    if (url.pathname === '/3.0/campaigns') {
      const row = { id: 'abc677', status: 'sent', send_time: '2026-12-25T12:45:00+00:00',
        settings: { folder_id: '73571a9f27', subject_line: 'Issue #677: Mojo Ski, Preá, and Dying Dreams' },
        social_card: { image_url: cover } }
      return Response.json({ total_items: 3, campaigns: [
        { ...row, id: 'old', settings: { subject_line: 'Issue #676: older' } },
        { ...row, id: 'other', settings: { subject_line: 'Other campaign' } },
        row
      ] })
    }
    const html = feed(677).toString().split('<![CDATA[')[1].split(']]>')[0].replace(/^<meta[^>]+>/, '')
    return Response.json({ archive_html: html, html: 'Do not publish the private template' })
  }
  const options = { root, current, auth, apiRequest, request: request(null) }
  assert.equal(await sync(options), 1)
  assert.deepEqual(calls.map(call => call.url.pathname), ['/3.0/campaigns', '/3.0/campaigns/abc677/content'])
  for (const { url, options } of calls) {
    assert.equal(url.origin, 'https://us3.api.mailchimp.com')
    assert.equal(options.headers.Authorization, auth)
    assert.equal(options.redirect, 'error')
  }
  const params = calls[0].url.searchParams
  assert.equal(params.has('status'), false)
  assert.equal(params.get('folder_id'), '73571a9f27')
  assert.equal(params.has('since_send_time'), false)
  assert.equal(calls[1].url.searchParams.get('fields'), 'archive_html')
  const json = await readFile(join(root, 'archive/677.json'), 'utf8')
  assert.doesNotMatch(json, /abc677|private|test-authorization|mcusercontent|utm_/)
  const row = JSON.parse(json)
  assert.equal(row.title, 'Mojo Ski, Preá, and Dying Dreams')
  assert.equal(row.image, '/issues/677.png')
  assert.equal((await readFile(join(root, 'archive/latest.txt'), 'utf8')).trim(), '677')
  assert.equal(await sync({ ...options, current: { i: 677, dt: row.published } }), 0)
  assert.equal(calls.length, 3)
})

test('an empty folder never imports another send, a failed connection can use public RSS', async t => {
  const root = await temporary(t)
  const options = { root, current, auth: 'test', request: request(feed(677)) }
  const empty = async () => Response.json({ total_items: 0, campaigns: [] })
  assert.equal(await sync({ ...options, apiRequest: empty }), 0)
  assert.deepEqual(await readdir(root), [])
  assert.equal(await sync({ ...options, apiRequest: async () => new Response(null, { status: 503 }) }), 1)
})

function campaign(number, status = 'save', id = 'draft' + number) {
  return {
    id, status, settings: { folder_id: '73571a9f27', subject_line: 'Issue #' + number + ': A new puzzle game' },
    social_card: { image_url: cover }
  }
}

function folderApi(rows, content, calls = []) {
  return async input => {
    const url = new URL(input)
    if (url.pathname === '/3.0/campaigns') {
      const offset = Number(url.searchParams.get('offset'))
      return Response.json({ campaigns: rows.slice(offset, offset + 2), total_items: rows.length })
    }
    calls.push(url)
    return Response.json(content)
  }
}

const preSendTime = new Date('2026-12-25T12:40:00Z')
const draftHtml = feed(677, story, '*|CAMPAIGN_SOCIAL_IMAGE|*').toString().split('<![CDATA[')[1].split(']]>')[0]

test('only the next approved issue goes live, including an unsent draft with no send time', async t => {
  for (const status of ['save', 'schedule', 'sending']) {
    const root = await temporary(t)
    const calls = []
    const rows = [
      { ...campaign(677), settings: { ...campaign(677).settings, folder_id: 'another' } },
      campaign(677, 'paused'), campaign(676), campaign(678),
      { ...campaign(677, status), send_time: status === 'save' ? '' : '2026-12-25T12:45:00Z' }
    ]
    const apiRequest = folderApi(rows, { archive_html: '', html: draftHtml }, calls)
    assert.equal(await sync({ root, current, now: preSendTime, auth: 'test', apiRequest, request: request(null) }), 1)
    assert.deepEqual(calls.map(c => c.pathname), ['/3.0/campaigns/draft677/content'])
    assert.equal(calls[0].searchParams.get('fields'), 'archive_html,html')
    const json = await readFile(join(root, 'archive/677.json'), 'utf8')
    assert.doesNotMatch(json, /draft677|preSend|private|preheader|unsubscribe|utm_|mcusercontent|CAMPAIGN_SOCIAL_IMAGE/i)
    const row = JSON.parse(json)
    validateIssue(row, 677)
    assert.equal(row.published, preSendTime.toISOString())
    assert.match(row.content, /A new puzzle game/)
    assert.equal(row.image, '/issues/677.png')
    assert.deepEqual(await readdir(join(root, 'public/issues')), ['677.png'])
    assert.deepEqual((await readdir(join(root, 'archive'))).sort(), ['677.json', 'latest.txt'])
  }
})

test('the public backup sees no draft and later saves the actual sent version', async t => {
  const root = await temporary(t)
  const options = { root, current, apiRequest: () => assert.fail('GitHub must never query the private API') }
  assert.equal(await sync({ ...options, request: request(feed(676)) }), 0)
  assert.deepEqual(await readdir(root), [])
  assert.equal(await sync({ ...options, request: request(feed(677, story.replace('A new puzzle game', 'Sent headline'))) }), 1)
  const saved = JSON.parse(await readFile(join(root, 'archive/677.json'), 'utf8'))
  assert.match(saved.content, /Sent headline/)
  assert.equal(saved.published, '2026-12-25T15:00:00.000Z')
})

test('a completed send wins over a stale draft of the same number', async t => {
  const root = await temporary(t)
  const sent = { ...campaign(677, 'sent', 'sent677'), send_time: '2026-12-25T12:45:00Z' }
  const calls = []
  const apiRequest = folderApi([sent, campaign(677)], { archive_html: draftHtml.replace('*|CAMPAIGN_SOCIAL_IMAGE|*', cover) }, calls)
  assert.equal(await sync({ root, current, auth: 'test', apiRequest, request: request(null) }), 1)
  assert.deepEqual(calls.map(c => c.pathname), ['/3.0/campaigns/sent677/content'])
  assert.equal(calls[0].searchParams.get('fields'), 'archive_html')
})

test('no guessing between candidates, skipping issues or releasing an incompatible draft', async t => {
  const root = await temporary(t)
  const options = { root, current, auth: 'test', now: preSendTime, request: request(feed(677)) }
  const calls = []
  assert.equal(await sync({ ...options, apiRequest: folderApi([campaign(678)], {}, calls) }), 0)
  const duplicates = [campaign(677), campaign(677, 'save', 'other677')]
  await assert.rejects(sync({ ...options, apiRequest: folderApi(duplicates, {}, calls) }), /Multiple drafts/)
  assert.equal(calls.length, 0)
  for (const html of ['', draftHtml.replace('Issue #677', 'Issue #675'), draftHtml.replace('A new puzzle game', 'private@example.org')]) {
    await assert.rejects(sync({ ...options, apiRequest: folderApi([campaign(677)], { html }) }),
      /Missing email content|Review email template|Review public content/)
  }
  assert.deepEqual(await readdir(root), [])
})
