import headlines from './issue-headlines.json' with { type: 'json' }

// The original emails and their subjects remain untouched. Only the site uses these excerpts.
export function displayTitle({ i, title }) {
  const parts = headlines[i]
  if (!parts || title !== 'Gamedev.js Weekly #' + i) return title
  return parts[0] + ', ' + parts[1] + ', and ' + parts[2]
}

// Use link labels, not the footer or a passing mention in a description.
// The three picks are hand-selected entry points into each collection.
const topics = [
  ['phaser', 'Phaser', /\bphaser(?:js|[234])?\b/i, [673, 669, 655],
    'Build a browser game with Phaser. Explore game physics, input, animation and examples from the first releases through Phaser 4.'],
  ['three-js', 'Three.js', /\bthree\.?js\b/i, [665, 664, 662],
    'Explore 3D scenes in the browser, from your first WebXR project to shaders, lighting and real-time visual effects.'],
  ['godot', 'Godot', /\bgodot\b/i, [506, 507, 556],
    'Try building a Godot game, explore the engine’s UI tools and follow the evolution of its web exports.'],
  ['webgl', 'WebGL', /\bwebgl2?\b/i, [528, 645, 674],
    'Learn how developers draw scenes, reduce build sizes and render text with WebGL and WebGL 2.'],
  ['pixijs', 'PixiJS', /\bpixi\.?js\b/i, [87, 520, 676],
    'Explore fast 2D rendering with PixiJS, from sprites and bitmap fonts to game templates and visual editors.'],
  ['playcanvas', 'PlayCanvas', /\bplaycanvas\b/i, [169, 538, 601],
    'Follow PlayCanvas through browser-based 3D games, editor updates, scripting examples and WebGPU experiments.'],
  ['js13kgames', 'js13kGames', /\bjs13kgames\b/i, [35, 137, 666],
    'See what developers can fit into 13 kB. Browse competition results, postmortems, tiny sound engines and code golf techniques.']
]

const revision = '2026-12-24' // Archive navigation, issue headlines and Article markup.
// Record subsequent substantive corrections by issue number. Never use the CI clock.
const corrections = {}
const latest = (...dates) => dates.sort().at(-1)
const published = issue => issue.dt.slice(0, 10)
const revised = issue => latest(revision, published(issue), corrections[issue.i] || '')

const stop = new Set(('this that what with about into from your when will have more using games game gaming develop developer developers developing development gamedev html5 javascript browser make making build building creating create tutorial free part weekly released release update news video online design first play indie mobile tips guide best most after some other just want over start should need there their these they like only than them time through world learn editor series open source engine tool tools very been here help code edition introduce introducing available').split(' '))
function keywords(issue) {
  const words = issue.anchors.join(' ').toLowerCase().match(/[a-z][a-z0-9]{3,}/g) || []
  return new Set(words.filter(word => !stop.has(word)))
}

export function discover(issues) {
  const collections = topics.map(([slug, name, pattern, picks, description]) => {
    const entries = []
    for (const issue of issues) {
      const matches = issue.anchors.filter(label => pattern.test(label))
      if (matches.length) entries.push({ issue, matches })
    }
    const featured = picks.map(i => entries.find(entry => entry.issue.i === i)).filter(Boolean)
    return { slug, name, description, href: '/topics/' + slug, entries, featured }
  })
  const words = new Map(issues.map(issue => [issue, keywords(issue)]))
  const tags = new Map(issues.map(issue => [issue, []]))
  for (const topic of collections) {
    for (const { issue } of topic.entries) {
      tags.get(issue).push({ name: topic.name, href: topic.href })
      words.get(issue).add(topic.href)
    }
  }

  // Inverted index. Prioritize shared tools and unusual terms over generic words.
  const index = new Map()
  for (const [issue, terms] of words) {
    for (const term of terms) {
      if (!index.has(term)) index.set(term, [])
      index.get(term).push(issue)
    }
  }
  const related = new Map()
  const dates = new Map()
  for (const [pos, issue] of issues.entries()) {
    const scores = new Map()
    for (const term of words.get(issue)) {
      const matches = index.get(term)
      const weight = term.startsWith('/topics/') ? 9 : Math.log(issues.length / matches.length)
      for (const other of matches) {
        if (Math.abs(other.i - issue.i) <= 1) continue // Already linked by previous/next.
        scores.set(other, (scores.get(other) || 0) + weight)
      }
    }
    const distance = item => Math.abs(item.i - issue.i)
    const ranked = [...scores.keys()].sort((a, b) => scores.get(b) - scores.get(a) || distance(a) - distance(b) || b.i - a.i)
    if (ranked.length < 3) {
      ranked.push(...issues.filter(item => distance(item) > 1 && !scores.has(item)).sort((a, b) => distance(a) - distance(b)))
    }
    const links = ranked.slice(0, 3)
    related.set(issue.i, links)
    dates.set(issue.href, latest(revised(issue), ...links.map(revised), ...issues.slice(Math.max(0, pos - 1), pos + 2).map(revised)))
  }
  for (const topic of collections) dates.set(topic.href, latest(revision, ...topic.entries.map(row => revised(row.issue))))
  dates.set('/archive', latest(revision, ...issues.map(revised)))
  dates.set('/', latest(revision, ...issues.slice(0, 10).map(revised)))
  return { collections, related, tags, dates }
}

export function article(issue, site, modified) {
  const url = new URL(issue.href, site).href
  return {
    '@context': 'https://schema.org',
    '@type': 'Article',
    mainEntityOfPage: url,
    url,
    headline: 'Issue #' + issue.i + ' - ' + issue.title,
    datePublished: issue.dt,
    dateModified: modified,
    author: { '@type': 'Person', name: 'Andrzej Mazur', url: new URL('/about', site).href },
    publisher: { '@type': 'Organization', name: 'Gamedev.js Weekly', url: new URL('/', site).href },
    image: [new URL(issue.image, site).href],
    inLanguage: 'en'
  }
}
