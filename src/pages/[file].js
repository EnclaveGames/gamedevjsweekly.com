import issues from '../data/issue-index'

// Build Cloudflare Pages rules alongside the HTML. /latest must be temporary
// so returning readers follow the next edition after each Friday's build.
export function getStaticPaths() {
  return [{ params: { file: '_redirects' } }]
}

export function GET() {
  const paths = { '/latest': issues[0]?.href || '/archive' }
  const original = issues.find(issue => issue.i === 404)
  if (original) paths['/404'] = original.href
  const rules = Object.entries(paths).flatMap(([from, to]) => [
    from + ' ' + to + ' 302', from + '/ ' + to + ' 302'
  ])
  // Match only the old issue links, leaving /issues/*.png artwork untouched.
  for (const number of [662, 670]) {
    rules.push(`/issues/${number} /${number} 301`, `/issues/${number}/ /${number} 301`)
  }
  return new Response(rules.join('\n') + '\n')
}
