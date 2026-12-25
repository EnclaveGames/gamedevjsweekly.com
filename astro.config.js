import fs from 'node:fs/promises'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

import { defineConfig } from 'astro/config'
import sitemap          from '@astrojs/sitemap'
import { checkSite } from './scripts/check-site.js'
import { minify }       from 'html-minifier-terser'

// On a production retry Cloudflare checks out the same commit again. Refresh its
// temporary checkout before Astro or the sitemap loads the cached issue index.
// The importer reads the old index in its own Node process. It never pushes.
if (process.env.CF_PAGES === '1' && process.env.CF_PAGES_BRANCH === 'main') {
  execFileSync(process.execPath, ['scripts/sync.js', '--cloudflare'], { stdio: 'inherit' })
}
const { default: issues, dates } = await import('./src/data/issue-index.js')

// https://astro.build/config
const site = 'https://gamedevjsweekly.com'
export default defineConfig({
  site,
  trailingSlash: 'never',
  compressHTML: false,
  build: {
    format: 'file'
  },
  vite: {
    build: {
      cssMinify: 'lightningcss'
    }
  },
  // Astro excludes /500 as an error route. It is a published issue here.
  integrations: [sitemap({
    customPages: [site + '/500'],
    filter: url => !new URL(url).pathname.startsWith('/unavailable/'),
    serialize(item) {
      const path = new URL(item.url).pathname.replace(/(?:\.html|\/)$/, '') || '/'
      const lastmod = dates.get(path)
      return lastmod ? { ...item, lastmod } : item
    }
  }), {
    name: 'gdjs:post:minify',
    hooks: {
      'astro:build:done': ({ dir, pages }) => Promise.all(pages.map(v => {
        const
          s = v.pathname || 'index',
          p = fileURLToPath(new URL(s + '.html', dir))

        return fs.readFile(p)
          .then(v => minify(v.toString(), {
            caseSensitive:                 true,
            keepClosingSlash:              true,
            collapseBooleanAttributes:     true,
            collapseInlineTagWhitespace:   false,
            collapseWhitespace:            true,
            minifyURLs:                    true,
            quoteCharacter:                "'",
            removeOptionalTags:            false, // Keep paragraph boundaries around section targets.
            removeAttributeQuotes:         true,
            removeEmptyAttributes:         true,
            removeRedundantAttributes:     true,
            removeScriptTypeAttributes:    true,
            removeStyleLinkTypeAttributes: true,
            removeEmptyElements:           false,
            removeComments:                true,
            minifyJS:                      false,
            minifyCSS:                     {
              level: {
                1: { all: true },
                2: { all: true }
              }
            },
          }))
        .then(v => fs.writeFile(p, v))
      }))
    }
  }, {
    name: 'weekly:check-output',
    hooks: {
      'astro:build:done': ({ dir }) => checkSite(fileURLToPath(dir), site, issues)
    }
  }]
})
