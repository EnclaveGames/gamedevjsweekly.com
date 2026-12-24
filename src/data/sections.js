import { parse } from 'node-html-parser'

export const categories = {
  articles: 'Articles', tutorials: 'Tutorials', tools: 'Tools and resources',
  games: 'Games', demos: 'Demos', events: 'Events', competitions: 'Competitions',
  jobs: 'Jobs', videos: 'Videos', podcasts: 'Podcasts', crowdfunding: 'Crowdfunding'
}

const aliases = {
  'featured article': 'articles', 'tools and resources': 'tools', resources: 'tools',
  frameworks: 'tools', books: 'tools', kickstarter: 'crowdfunding', indiegogo: 'crowdfunding',
  webcasts: 'videos'
}

export function sectionsOf(content) {
  const groups = {}
  let index = 0
  for (const match of content.matchAll(/<h2\b[^>]*>[^]*?<\/h2>([^]*?)(?=<h2\b|$)/gi)) {
    const node = parse(match[0]).querySelector('h2')
    const key = node?.text.trim().toLowerCase()
    if (!key) continue
    index++
    const id = node.getAttribute('id') || 'section-' + index
    const category = aliases[key] || key
    if (!Object.hasOwn(categories, category)) continue
    const text = parse(match[1]).structuredText.replace(/\s+/g, ' ').trim()
    if (!text) continue
    groups[category] ??= []
    groups[category].push({ id, text })
  }
  return groups
}
