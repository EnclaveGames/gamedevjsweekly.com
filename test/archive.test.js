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
