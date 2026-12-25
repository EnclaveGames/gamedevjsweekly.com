import { collections } from './issue-index.js'
import { audience } from './sponsorship.js'

// Line breaks are intentional. Keep the text readable in a small link preview.
const pages = [
  ['home', 'Web game\ndevelopment', 'A free newsletter,\nevery Friday.'],
  ['sponsor', 'Sponsor\nan issue', 'Reach ' + audience.subscribers + '\nweb game developers.', 'weekly-sponsor.svg'],
  ['submit', 'Submit a link', 'Share a game, tool,\ntutorial or event.', 'weekly-mail.svg'],
  ['archive', 'Explore\nthe archive', 'Every issue since\nJanuary 2014.', 'weekly-archive.svg'],
  ['about', 'Meet the\neditor', 'How Andrzej Mazur picks\nyour Friday links.', 'weekly-about.svg'],
  ['media-kit', 'Media kit', 'Audience, ad rates and\nsample placements.'],
  ['privacy', 'Privacy policy', 'How we handle your data.'],
  ['featured', 'Get your\nbadge', 'Show readers where your\nproject was featured.'],
  ['topics', 'Browse\nby topic', 'Game engines, graphics\nand game jams.'],
  ['404', 'Page not found', 'Try searching the\nnewsletter archive.', 'weekly-archive.svg'],
  ['unavailable', 'Link\nunavailable', 'Look for a saved copy\nof the page.', 'weekly-archive.svg']
]

const captions = {
  phaser: 'Game physics, input\nand animation.',
  'three-js': '3D scenes, lighting\nand shaders.',
  godot: 'Game tutorials, tools\nand web exports.',
  webgl: 'Rendering techniques\nfor browser games.',
  pixijs: '2D sprites, bitmap fonts\nand editors.',
  playcanvas: 'Build and script 3D games\nin the browser.',
  js13kgames: 'What can you build in 13 kB?',
  'game-jams': 'Themes, games and\nlessons from jam teams.',
  unity: 'Smaller builds and\nsmoother web releases.',
  webxr: 'Virtual reality in the browser.',
  construct: 'Build game prototypes\nwith events.',
  'babylon-js': 'Shaders, game demos\nand virtual worlds.',
  melonjs: 'Platformers, typing games\nand tutorials.',
  webgpu: 'Graphics and simulation\nin the browser.',
  webassembly: 'Compilers, physics engines\nand games.',
  'ludum-dare': 'Jam entries and the\nstories behind them.'
}

export const cards = new Map()
function add(path, id, heading, caption, art) {
  cards.set(path, {
    id, heading, caption, art,
    image: '/social/pages/' + id + '.png',
    alt: 'Gamedev.js Weekly - ' + (heading + '. ' + caption).replaceAll('\n', ' ')
  })
}
for (const [id, heading, caption, svg] of pages) {
  add(id === 'home' ? '/' : '/' + id, id, heading, caption,
    svg ? 'public/' + svg : 'src/assets/social/' + id + '.webp')
}
for (const { href, slug, name } of collections) {
  const caption = captions[slug] || 'Selected links from the\nnewsletter archive.'
  const heading = name.replace(' and ', '\nand ')
  add(href, 'topic-' + slug, heading, caption, captions[slug] ? 'src/assets/social/' + slug + '.webp' : 'src/assets/social/topics.webp')
}
