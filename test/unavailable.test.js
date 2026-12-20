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

test('a moved link changes only in reviewed issues, including when mixed with missing links', () => {
  const url = 'https://example.org/#results'
  const target = 'https://example.org/2020/?a=1&b=2#results'
  const original = '<a href="' + url + '"><em>A &amp; B</em></a>'
  const missing = '<a href="https://example.org/gone">Gone</a>'
  const issue = { i: 344, dt: '2020-08-07', href: '/344', content: original + missing + original }
  const records = {
    [url]: { status: 'moved', byIssue: { 344: target } },
    'https://example.org/gone': { status: 'missing' }
  }
  const { content, links } = renderLinks(issue, records)
  const updated = original.replace(url, target.replace('&', '&amp;'))
  assert.ok(content.startsWith(updated) && content.endsWith(updated))
  assert.equal(links.length, 1)
  assert.equal(links[0].url, 'https://example.org/gone')
  assert.equal(renderLinks({ i: 677, content: original }, records).content, original)
  assert.equal(issue.content, original + missing + original)
  records[url].byIssue[344] = 'javascript:void(0)'
  assert.throws(() => renderLinks(issue, records), /Invalid replacement/)
})

test('all marked archive links resolve to their own issue and a safe archive search', () => {
  const entries = new Set()
  const urls = new Set()
  const moved = new Set()
  for (const issue of issues) {
    const { content, links } = renderLinks(issue)
    const body = parse(content)
    const before = parse(issue.content).querySelectorAll('a[href]')
    const after = body.querySelectorAll('a[href]')
    assert.equal(after.length, before.length)
    let changed = false
    for (const [index, anchor] of before.entries()) {
      const url = anchor.getAttribute('href')
      const record = statuses[url]
      if (record?.status === 'missing') continue
      const target = record?.byIssue?.[issue.i]
      if (target) {
        moved.add(issue.i + ':' + url)
        changed = true
      }
      assert.equal(after[index].getAttribute('href'), target || url)
      assert.equal(after[index].innerHTML, anchor.innerHTML)
    }
    if (!links.length && !changed) assert.equal(content, issue.content)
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
  for (const [url, record] of Object.entries(statuses)) {
    if (record.status !== 'moved') continue
    for (const number of Object.keys(record.byIssue)) assert.ok(moved.has(number + ':' + url))
  }
})
