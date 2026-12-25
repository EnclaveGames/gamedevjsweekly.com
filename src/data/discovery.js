import headlines from './issue-headlines.json' with { type: 'json' }

// Display-only corrections. #300 and #500 are anniversary editions.
// The narrow space in #409 groups the digits without an extra list comma.
const specialTitles = {
  329: 'Fog of War, Infinite Jumper in Phaser 3, and Multipod',
  359: 'NFTs, hoisting, and Caves',
  364: 'The 15 best video games of 2020, Game Off 2020 results, and Countdown to New Year',
  409: 'SkyOffice, 252\u202f144 particles, and Stack Three',
  428: 'Gamedev.js Survey 2022, Gamedev.js Jam 2022, and Brush Ninja',
  523: 'Godot games from Game Off, Monster Valle, and Monster Tamer'
}

// The original emails and their subjects remain untouched. Only the site uses these excerpts.
export function displayTitle({ i, title }) {
  if (specialTitles[i]) return specialTitles[i]
  const parts = headlines[i]
  if (!parts || title !== 'Gamedev.js Weekly #' + i) return title
  return parts[0] + ', ' + parts[1] + ', and ' + parts[2]
}

// Use link labels, not the footer or a passing mention in a description.
// The three picks are hand-selected entry points into each collection.
const topics = [
  ['phaser', 'Phaser tutorials and browser game examples', 'Phaser', /\bphaser(?:js|[234])?\b/i, [673, 669, 655],
    'Build a browser game with Phaser. Explore game physics, input, animation and examples from the first releases through Phaser 4.'],
  ['three-js', 'Three.js games, shaders and 3D tutorials', 'Three.js', /\bthree\.?js\b/i, [665, 664, 662],
    'Explore 3D scenes in the browser, from your first WebXR project to shaders, lighting and real-time visual effects.'],
  ['godot', 'Godot tutorials and web exports', 'Godot', /\bgodot\b/i, [506, 507, 556],
    'Try building a Godot game, explore the engine’s UI tools and follow the evolution of its web exports.'],
  ['webgl', 'WebGL tutorials and rendering demos', 'WebGL', /\bwebgl2?\b/i, [528, 645, 674],
    'Learn how developers draw scenes, reduce build sizes and render text with WebGL and WebGL 2.'],
  ['pixijs', 'PixiJS tutorials and 2D game tools', 'PixiJS', /\bpixi\.?js\b/i, [87, 520, 676],
    'Explore fast 2D rendering with PixiJS, from sprites and bitmap fonts to game templates and visual editors.'],
  ['playcanvas', 'PlayCanvas games, tools and tutorials', 'PlayCanvas', /\bplaycanvas\b/i, [169, 538, 601],
    'Follow PlayCanvas through browser-based 3D games, editor updates, scripting examples and WebGPU experiments.'],
  ['js13kgames', 'js13kGames entries and postmortems', 'js13kGames', /\bjs13kgames\b/i, [35, 137, 666],
    'See what developers can fit into 13 kB. Browse competition results, postmortems, tiny sound engines and code golf techniques.'],
  ['game-jams', 'Game jams, winners and postmortems', 'Game jams', /\bgame jams?\b/i, [24, 43, 330],
    'Find a theme, run your own jam and learn from other developers’ postmortems. Browse past deadlines, winners and experiments.'],
  ['unity', 'Unity web games and build optimization', 'Unity', /\bunity\b/i, [611, 632, 123],
    'Learn how to shrink Unity builds, bring existing projects to the browser and keep up with changes to the engine.'],
  ['webxr', 'WebXR and WebVR demos and tutorials', 'WebXR and WebVR', /\bweb(?:xr|vr)\b/i, [665, 381, 585],
    'Start a WebXR project, profile a headset experience and see how a developer fitted a VR game into 13 kB.'],
  ['construct', 'Construct 2 and 3 game tutorials', 'Construct 2 and 3', /\bconstruct [23]\b/i, [161, 203, 145],
    'Browse event-based game prototypes and tutorials, from early Construct 2 experiments to the latest Construct 3 releases.'],
  ['babylon-js', 'Babylon.js demos and game tutorials', 'Babylon.js', /\bbabylon\.?js\b/i, [149, 290, 534],
    'Try shaders and virtual reality in Babylon.js and follow changes to the engine through game demos and release notes.'],
  ['melonjs', 'melonJS game tutorials and releases', 'melonJS', /\bmelon\.?js\b/i, [405, 304, 676],
    'Build a platformer or a typing game with melonJS. Explore tutorials and engine releases from the archive.'],
  ['webgpu', 'WebGPU games, graphics demos and tools', 'WebGPU', /\bwebgpu\b/i, [538, 663, 672],
    'Build a WebGPU app with PlayCanvas, explore the SuperSplat editor and see how a browser can simulate cloth in real time.'],
  ['webassembly', 'WebAssembly for games, compilers and physics', 'WebAssembly', /\b(?:webassembly|wasm)\b/i, [165, 578, 618],
    'Start with a cartoon guide to WebAssembly, write a tiny Wasm compiler or try Box2D physics in a browser game.'],
  ['ludum-dare', 'Ludum Dare games and development stories', 'Ludum Dare', /\bludum dare\b/i, [330, 545, 86],
    'Read Ludum Dare development stories and postmortems, and revisit compo entries and jam games.']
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
  // One anchor per story, even when two topics point to the same link.
  const targets = new Map(issues.map(issue => [issue, new Map()]))
  const collections = topics.map(([slug, title, name, pattern, picks, description]) => {
    const entries = []
    for (const issue of issues) {
      const matches = issue.anchors.filter(label => pattern.test(label))
      if (!matches.length) continue
      const marks = targets.get(issue)
      if (!marks.has(matches[0])) marks.set(matches[0], 'topic-' + slug)
      const href = issue.href + '#' + marks.get(matches[0])
      entries.push({ issue, matches, href })
    }
    const featured = picks.map(i => entries.find(entry => entry.issue.i === i)).filter(Boolean)
    return { slug, title, name, description, href: '/topics/' + slug, entries, featured }
  })
  // Rank other collections by the share of issues they have in common.
  for (const topic of collections) {
    const ids = new Set(topic.entries.map(entry => entry.issue.i))
    topic.neighbors = collections.filter(item => item !== topic).map(other => {
      const both = other.entries.filter(entry => ids.has(entry.issue.i)).length
      return { name: other.name, href: other.href, score: both / (ids.size + other.entries.length - both) }
    }).filter(row => row.score > 0).sort((a, b) => b.score - a.score).slice(0, 5)
  }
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
  const alternatives = new Map()
  const incoming = new Map(issues.map(issue => [issue, 0]))
  for (const issue of issues) {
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
    for (const target of links) incoming.set(target, incoming.get(target) + 1)

    // Keep the two best matches. Only consider replacements close to the third score.
    const cutoff = scores.get(links[2])
    if (!cutoff) continue
    for (const target of ranked.slice(3)) {
      const ratio = (scores.get(target) || 0) / cutoff
      if (ratio < 0.8) break
      if (!alternatives.has(target)) alternatives.set(target, [])
      alternatives.get(target).push({ issue, ratio })
    }
  }

  // Give issues without topic links first choice. Never remove the only link to an issue.
  const unlinked = issues.filter(item => !incoming.get(item)).sort((a, b) =>
    tags.get(a).length - tags.get(b).length || a.i - b.i)
  const used = new Set()
  for (const target of unlinked) {
    const options = alternatives.get(target) || []
    const candidate = options.sort((a, b) => b.ratio - a.ratio).find(({ issue }) =>
      !used.has(issue) && incoming.get(related.get(issue.i)[2]) > 1)
    if (!candidate) continue
    const links = related.get(candidate.issue.i)
    incoming.set(links[2], incoming.get(links[2]) - 1)
    links[2] = target
    incoming.set(target, 1)
    used.add(candidate.issue)
  }

  const dates = new Map()
  for (const [pos, issue] of issues.entries()) {
    const links = related.get(issue.i)
    dates.set(issue.href, latest(revised(issue), ...links.map(revised), ...issues.slice(Math.max(0, pos - 1), pos + 2).map(revised)))
  }
  const topicsRevised = '2026-12-25'
  for (const topic of collections) dates.set(topic.href, latest(topicsRevised, ...topic.entries.map(row => revised(row.issue))))
  dates.set('/about', latest(revision, published(issues[0])))
  dates.set('/featured', latest(revision, published(issues[0])))
  dates.set('/topics', latest(revision, ...collections.map(topic => dates.get(topic.href))))
  dates.set('/archive', latest(revision, ...issues.map(revised)))
  dates.set('/', latest(revision, ...issues.slice(0, 10).map(revised)))
  return { collections, related, tags, dates, targets }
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
