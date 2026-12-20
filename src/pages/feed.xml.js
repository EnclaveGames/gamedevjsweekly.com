import rss     from '@astrojs/rss'

import archive from '../data/issue-index'

export function GET(ctx) {
  return rss({
    title: 'Gamedev.js Weekly',
    description: 'Weekly newsletter about web game development. Curated by Andrzej Mazur, creator of the js13kGames competition.',
    site: ctx.site,
    trailingSlash: false,
    items: archive.filter(v => v.dt).slice(0, 10).map(v => ({
      title:   'Issue #' + v.i + ': ' + v.title,
      link:    v.href,
      pubDate: (new Date(v.dt)).toUTCString(),
      content: v.content.replaceAll('src="/issues/', 'src="https://gamedevjsweekly.com/issues/')
    }))
  })
}