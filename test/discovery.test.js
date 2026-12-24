import test from 'node:test'
import assert from 'node:assert/strict'
import issues, { collections, dates, related, tags } from '../src/data/issue-index.js'
import { article } from '../src/data/discovery.js'
import headlines from '../src/data/issue-headlines.json' with { type: 'json' }

test('each early title quotes three different links, verbatim and in the original case', () => {
  assert.equal(Object.keys(headlines).length, 240)
  for (const issue of issues.filter(row => row.i <= 240)) {
    const parts = headlines[issue.i]
    assert.equal(parts.length, 3)
    const sources = parts.map(part => issue.anchors.find(label => label.includes(part)))
    assert.ok(sources.every(Boolean), 'Source mismatch in #' + issue.i)
    assert.equal(new Set(sources).size, 3, 'Repeated source in #' + issue.i)
    assert.match(issue.title, /^[^,]+, [^,]+, and [^,]+$/)
  }
})

test('three distinct recommendations, canonical URLs and consistent dates for every issue', () => {
  const valid = new Set(issues.map(issue => issue.href))
  for (const issue of issues) {
    const links = related.get(issue.i)
    assert.equal(links.length, 3)
    assert.equal(new Set(links.map(item => item.i)).size, 3)
    assert.ok(links.every(item => valid.has(item.href) && Math.abs(item.i - issue.i) > 1))
    const data = article(issue, 'https://gamedevjsweekly.com', dates.get(issue.href))
    assert.ok(data.dateModified >= data.datePublished.slice(0, 10))
    assert.equal(data.url, 'https://gamedevjsweekly.com' + issue.href)
    assert.ok(data.headline.endsWith(issue.title))
  }
  assert.ok(dates.has('/issue-404') && dates.has('/500'))
  assert.ok(!dates.has('/404'))
})

test('topic pages contain matching issues, three picks and reciprocal links', () => {
  assert.equal(collections.length, 7)
  for (const topic of collections) {
    assert.equal(topic.featured.length, 3)
    assert.ok(dates.has(topic.href))
    assert.equal(new Set(topic.entries.map(row => row.issue.i)).size, topic.entries.length)
    for (const { issue, matches } of topic.entries) {
      assert.ok(matches[0] && issue.anchors.includes(matches[0]))
      assert.ok(tags.get(issue).some(tag => tag.href === topic.href))
    }
  }
})
