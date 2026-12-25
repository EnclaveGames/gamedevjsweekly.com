import test from 'node:test'
import assert from 'node:assert/strict'
import issues, { collections, dates, related, tags, targets } from '../src/data/issue-index.js'
import { parse } from 'node-html-parser'
import { renderLinks } from '../src/data/unavailable.js'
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
  assert.equal(collections.length, 16)
  assert.ok(dates.has('/topics'))
  const destinations = new Set([...related.values()].flat())
  assert.ok(destinations.size >= issues.length * 0.9)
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

test('three-part display titles except for the two original anniversary issues', () => {
  for (const { i, title } of issues) {
    if (i === 300) assert.equal(title, 'Celebrating three hundred')
    else if (i === 500) assert.equal(title, 'Half a thousand weeks of web gamedev')
    else if (i <= 676) assert.match(title, /^[^,]+, [^,]+, and [^,]+$/, 'Check title #' + i)
  }
})

test('old social cards have stable paths, later issues retain the original PNGs', () => {
  for (const issue of issues) {
    if (issue.i < 500) assert.equal(issue.image, '/social/' + issue.i + '.png')
  }
  assert.equal(issues.find(issue => issue.i === 500).image, '/issues/500.png')
})

test('category search separates articles and games, preserving anchor targets', () => {
  const groups = issues.find(issue => issue.i === 676).groups
  assert.ok(groups.articles.length && groups.games.length)
  assert.ok(groups.tools.length >= 2)
  assert.notEqual(groups.games[0].id, groups.articles[0].id)
  assert.ok(groups.tools.every(section => section.text))
})

test('topic links open at the promised story, including shared and unavailable links', () => {
  assert.equal(new Set(collections.map(topic => topic.title)).size, collections.length)
  for (const topic of collections) {
    assert.ok(topic.title && topic.neighbors.length > 0)
    assert.ok(topic.neighbors.every(item => item.href !== topic.href && item.score > 0))
    for (const entry of topic.entries) {
      const [path, id] = entry.href.split('#')
      assert.equal(path, entry.issue.href)
      assert.equal(targets.get(entry.issue).get(entry.matches[0]), id)
    }
  }
  for (const [issue, marks] of targets) {
    if (!marks.size) continue
    const doc = parse(renderLinks(issue, undefined, marks).content)
    for (const [label, id] of marks) {
      const nodes = doc.querySelectorAll('#' + id)
      assert.equal(nodes.length, 1, issue.href + '#' + id)
      const a = nodes[0].nextElementSibling
      assert.equal(a?.rawTagName, 'a')
      assert.equal(a.text.replace(/\s+/g, ' ').trim().replace(/ Link unavailable$/, ''), label)
    }
  }
})
