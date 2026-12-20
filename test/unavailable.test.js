import test from 'node:test'
import assert from 'node:assert/strict'
import { parse } from 'node-html-parser'
import { renderLinks } from '../src/data/unavailable.js'
import statuses from '../src/data/link-status.json' with { type: 'json' }
import issues from '../src/data/issue-index.js'

test('only exact confirmed URLs change, preserving surrounding markup and fragments', () => {
  const url = 'https://example.org/a?id=1&t=2#one'
  const original = '<a href="https://example.org/a?id=1&amp;t=2#one"><em>A &amp; B</em></a>'
  const other = original.replace('#one', '#two')
  const issue = { i: 404, href: '/issue-404', dt: '2021-10-01', content: original + '<br />' + other }
  assert.equal(renderLinks(issue, { [url]: { status: 'blocked' } }).content, issue.content)
  const snapshot = { url: 'https://web.archive.org/web/20211001000000/' + url, date: issue.dt }
  const { content, links } = renderLinks(issue, { [url]: { status: 'missing', snapshot } })
  assert.equal(links.length, 1)
  assert.equal(links[0].title, 'A & B')
  assert.equal(links[0].url, url)
  assert.equal(links[0].history, 'https://web.archive.org/web/*/https://example.org/a?id=1&t=2')
  assert.deepEqual(links[0].snapshot, snapshot)
  assert.match(links[0].back, /^\/issue-404#link-/)
  assert.ok(content.includes('<em>A &amp; B</em> <span class="unavailable-label">Link unavailable</span>'))
  assert.ok(content.endsWith('<br />' + other))
  const repeated = renderLinks({ ...issue, content: original + original }, { [url]: { status: 'missing' } })
  assert.equal(repeated.links.length, 1)
  assert.equal(parse(repeated.content).querySelectorAll('a[id]').length, 1)
})

test('all marked archive links resolve to their own issue and a safe archive search', () => {
  const entries = new Set()
  const urls = new Set()
  for (const issue of issues) {
    const { content, links } = renderLinks(issue)
    if (!links.length) {
      assert.equal(content, issue.content)
      continue
    }
    const body = parse(content)
    for (const link of links) {
      assert.equal(statuses[link.url].status, 'missing')
      assert.equal(link.number, issue.i)
      assert.ok(link.title)
      assert.equal(new URL(link.history).origin, 'https://web.archive.org')
      if (link.snapshot) {
        assert.match(link.snapshot.url, /^https:\/\/web\.archive\.org\/web\/\d{14}\/https?:\/\//)
        assert.equal(link.snapshot.url.split('/web/')[1].slice(0, 8), link.snapshot.date.replaceAll('-', ''))
      }
      if (link.replacement) assert.equal(new URL(link.replacement).protocol, 'https:')
      assert.ok(!entries.has(link.entry))
      entries.add(link.entry)
      urls.add(link.url)
      const anchor = body.querySelector('#' + link.back.split('#')[1])
      assert.equal(anchor.getAttribute('href'), '/unavailable/' + link.entry)
      assert.equal(anchor.querySelector('.unavailable-label').text, 'Link unavailable')
    }
  }
  assert.deepEqual(urls, new Set(Object.keys(statuses).filter(url => statuses[url].status === 'missing')))
})
