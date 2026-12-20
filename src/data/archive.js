import fs from 'node:fs'
import { join } from 'node:path'
import { validateIssue } from './public-issue.js'

// Only read versioned public files. No API credentials, cache or network needed.
export function readArchive(root = process.cwd()) {
  const dir = join(root, 'archive')
  const count = Number(fs.readFileSync(join(dir, 'latest.txt'), 'utf8'))
  if (!Number.isSafeInteger(count) || count < 676 ||
      fs.readdirSync(dir).filter(name => name.endsWith('.json')).length !== count) {
    throw new Error('Incomplete local issue archive')
  }
  const issues = []
  for (let i = 1; i <= count; i++) {
    const file = join(dir, String(i).padStart(3, '0') + '.json')
    const row = JSON.parse(fs.readFileSync(file, 'utf8'))
    validateIssue(row, i)
    const { published: dt, title, content, image } = row
    if (i > 1 && Date.parse(dt) <= Date.parse(issues.at(-1).dt)) {
      throw new Error('Check publication order at issue #' + i)
    }
    const inline = Array.from(content.matchAll(/<img [^>]*src="([^"]+)"/g), match => match[1])
    for (const asset of [image, ...inline]) {
      if (!fs.statSync(join(root, 'public', asset)).size) throw new Error('Empty image ' + asset)
    }
    issues.push({ i, title, dt, at: dt.slice(0, 10).replaceAll('-', '/'), image, content })
  }
  return issues.reverse()
}

export default readArchive()
