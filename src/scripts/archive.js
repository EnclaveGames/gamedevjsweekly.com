const input = document.querySelector('#query')
const category = document.querySelector('#category')
const random = document.querySelector('#random')
const clear = document.querySelector('#clear')
const count = document.querySelector('#results')
const empty = document.querySelector('#empty')
const filters = [...document.querySelectorAll('[data-filter]')]
const months = [...document.querySelectorAll('#issues .month')].map(section => ({
  section,
  year: section.parentElement.dataset.year,
  rows: [...section.querySelectorAll('[data-issue]')].map(link => {
    const title = link.querySelector('[data-title]')
    return {
      link, title, label: title.textContent,
      number: link.querySelector('.number'),
      id: link.dataset.issue, href: link.getAttribute('href'), sections: link.dataset.categories.split(' '),
      snippet: link.querySelector('.snippet')
    }
  })
}))

const latestYear = months[0]?.year || 'all'
let year = latestYear
let explicitYear = false
let results = []
const indexes = {}
const loading = new Set()
const failedIndexes = new Set()
let timer

// Highlight plain text, including punctuation such as C++ and Phaser.js.
function highlight(node, text, term) {
  const pos = term ? text.toLowerCase().indexOf(term) : -1
  if (pos === -1) {
    if (node.childElementCount || node.textContent !== text) node.textContent = text
    return
  }
  const mark = document.createElement('mark')
  mark.textContent = text.slice(pos, pos + term.length)
  node.replaceChildren(text.slice(0, pos), mark, text.slice(pos + term.length))
}

async function loadIndex(file) {
  loading.add(file)
  failedIndexes.delete(file)
  try {
    const response = await fetch(file)
    if (!response.ok) throw new Error('Search index unavailable')
    indexes[file] = await response.json()
  } catch {
    failedIndexes.add(file)
  } finally {
    loading.delete(file)
    render()
  }
}

function render() {
  const term = input.value.trim().toLowerCase()
  const id = term.match(/^#?(\d+)$/)?.[1]
  const key = category.value
  const file = key ? '/archive-sections.json' : '/archive-search.json'
  const index = indexes[file]
  const failed = failedIndexes.has(file)
  const needsText = term && !id
  results = []
  const pending = needsText && !index && !failed
  let matches = 0
  let missing = false
  clear.hidden = !input.value
  for (const filter of filters) {
    if (year === filter.dataset.filter) filter.setAttribute('aria-current', 'true')
    else filter.removeAttribute('aria-current')
  }
  for (const month of months) {
    const included = year === 'all' || month.year === year
    let visible = 0
    if (included) {
      for (const row of month.rows) {
        const { link, title, label, snippet, number } = row
        if (key && !row.sections.includes(key)) {
          link.hidden = true
          continue
        }
        const titleMatch = !term || (!key && label.toLowerCase().includes(term))
        const section = key && needsText && index?.[row.id]?.[key]?.find(item => item.text.toLowerCase().includes(term))
        const body = key ? section?.text || '' : index?.[row.id] || ''
        if (needsText && index && !index[row.id]) missing = true
        const pos = needsText && !titleMatch ? body.toLowerCase().indexOf(term) : -1
        link.hidden = id ? id !== row.id : !titleMatch && pos === -1
        if (link.hidden) continue
        link.setAttribute('href', section ? row.href + '#' + section.id : row.href)
        results.push(link)
        visible++
        highlight(number, '#' + row.id, id ? term : '')
        highlight(title, label, id || key ? '' : term)
        snippet.hidden = pos === -1
        if (pos !== -1) {
          const start = Math.max(0, pos - 50)
          const end = pos + term.length + 90
          highlight(snippet, (start ? '…' : '') + body.slice(start, end) + (end < body.length ? '…' : ''), term)
        }
      }
    }
    month.section.hidden = !visible
    matches += visible
  }
  const scope = year === 'all' ? ' across all years' : year === 'samples' ? '' : ' in ' + year
  const message = matches + (matches === 1 ? ' issue' : ' issues') + scope
  random.disabled = !results.length || Boolean(pending)
  random.title = !term && !key && !explicitYear ? 'Open a random issue from the full archive' : 'Open a random issue from the current results'
  count.textContent = pending ? 'Searching full issues…' : message +
    (needsText && failed ? ' · Search unavailable. Retry full search below.' :
      missing ? ' · Some issues are searchable by title only.' : '')
  empty.hidden = !!matches || !!pending || !!(needsText && failed)
  document.querySelector('#retry').hidden = !(needsText && failed)
  if (pending && !loading.has(file)) loadIndex(file)
}

function update(push = false) {
  const url = new URL(location.href)
  const term = input.value.trim()
  if (term) url.searchParams.set('q', term)
  else url.searchParams.delete('q')
  if (category.value) url.searchParams.set('category', category.value)
  else url.searchParams.delete('category')
  url.hash = !explicitYear && !term && !category.value ? '' : year === 'all' ? 'all' : 'year-' + year
  history[push ? 'pushState' : 'replaceState'](null, '', url)
  render()
}

function restore() {
  const url = new URL(location.href)
  input.value = (url.searchParams.get('q') || '').slice(0, 120)
  category.value = url.searchParams.get('category') || ''
  if (category.selectedIndex < 0) category.value = ''
  const chosen = filters.find(a => a.hash === url.hash)
  explicitYear = Boolean(chosen)
  year = chosen?.dataset.filter || (input.value || category.value ? 'all' : latestYear)
  render()
}

random.addEventListener('click', () => {
  const pool = !input.value.trim() && !category.value && !explicitYear ? document.querySelectorAll('[data-issue]') : results
  if (pool.length) location.assign(pool[Math.floor(Math.random() * pool.length)].href)
})
category.addEventListener('change', () => {
  clearTimeout(timer)
  if (!explicitYear) year = category.value || input.value.trim() ? 'all' : latestYear
  update(true)
})

input.addEventListener('input', () => {
  if (!explicitYear) year = category.value || input.value.trim() ? 'all' : latestYear
  clearTimeout(timer)
  timer = setTimeout(() => update(), 100)
})

for (const filter of filters) {
  filter.addEventListener('click', event => {
    if (event.ctrlKey || event.shiftKey || event.metaKey || event.altKey) return
    event.preventDefault()
    explicitYear = true
    year = filter.dataset.filter
    update(true)
  })
}

function reset() {
  clearTimeout(timer)
  input.value = ''
  category.value = ''
  explicitYear = false
  year = latestYear
  update()
  input.focus()
}

document.querySelector('#reset').addEventListener('click', reset)
document.querySelector('#retry').addEventListener('click', () => {
  failedIndexes.clear()
  render()
})
clear.addEventListener('click', () => {
  clearTimeout(timer)
  input.value = ''
  if (!explicitYear && !category.value) year = latestYear
  update()
  input.focus()
})
window.addEventListener('popstate', () => {
  if (location.hash === '#browse' || location.hash === '#subscribe') return
  clearTimeout(timer)
  restore()
})
document.querySelector('.search').hidden = false
restore()
