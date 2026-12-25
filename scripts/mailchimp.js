// Only Cloudflare production passes its existing Authorization value. Keep
// credentials on Mailchimp's API host, separate from the public artwork fetch.
const api = 'https://us3.api.mailchimp.com/3.0/campaigns'
const folder = '73571a9f27'

export function issueSubject(subject) {
  const match = /^Issue #(\d+):\s*(.+)$/i.exec(subject || '')
  if (!match) return
  const title = match[2].replace(/\s+/g, ' ').trim()
  if (!title) throw new Error('Empty newsletter subject')
  return { number: Number(match[1]), title: title[0].toUpperCase() + title.slice(1) }
}

// A transient failure listing the folder can still fall back to the public
// feed. Once a ready issue is found, don't hide an import error behind RSS.
export class FolderUnavailable extends Error {}

export async function folderIssues(current, auth, request = fetch, now = new Date()) {
  async function get(path) {
    const response = await request(api + path, {
      headers: { Authorization: auth },
      signal: AbortSignal.timeout(30000),
      redirect: 'error'
    })
    if (!response.ok) throw new Error('Mailchimp HTTP ' + response.status)
    return response.json()
  }

  // Drafts have no send_time. Filter by folder alone, then verify membership
  // again before requesting any content. Never request a subscriber list.
  const query = new URLSearchParams({
    folder_id: folder, count: '1000', sort_field: 'create_time', sort_dir: 'ASC',
    fields: 'total_items,campaigns.id,campaigns.status,campaigns.send_time,campaigns.settings.folder_id,campaigns.settings.subject_line,campaigns.social_card.image_url'
  })
  const sent = new Map()
  const drafts = new Map()
  let offset = 0
  while (true) {
    query.set('offset', String(offset))
    let page
    try {
      page = await get('?' + query)
    } catch {
      throw new FolderUnavailable('Mailchimp folder unavailable')
    }
    const { campaigns, total_items } = page
    if (!Array.isArray(campaigns) || !Number.isSafeInteger(total_items) ||
        offset + campaigns.length > total_items || (!campaigns.length && offset < total_items)) {
      throw new Error('Incomplete Mailchimp folder response')
    }
    for (const campaign of campaigns) {
      if (campaign.settings?.folder_id !== folder) continue
      const subject = issueSubject(campaign.settings.subject_line)
      if (!subject || subject.number <= current.i) continue
      const issue = { ...subject, id: campaign.id, cover: campaign.social_card?.image_url }
      if (campaign.status === 'sent') {
        const published = new Date(campaign.send_time).toISOString()
        if (!sent.has(issue.number) || sent.get(issue.number).published < published) {
          sent.set(issue.number, { ...issue, published })
        }
      } else if (['save', 'schedule', 'sending'].includes(campaign.status)) {
        if (!drafts.has(issue.number)) drafts.set(issue.number, [])
        drafts.get(issue.number).push(issue)
      }
    }
    offset += campaigns.length
    if (offset === total_items) break
  }

  const selected = [...sent.values()].sort((a, b) => a.number - b.number)
  let next = current.i + 1
  for (const issue of selected) {
    if (issue.number !== next) throw new Error('Missing sent issue #' + next)
    next++
  }
  // The folder is the editor's approval. Never publish multiple future issues,
  // guess between duplicate drafts, or let a draft replace a completed send.
  const ready = drafts.get(next) || []
  if (ready.length > 1) throw new Error('Multiple drafts in the Weekly folder for issue #' + next)
  if (ready.length) selected.push({ ...ready[0], preSend: true, published: now.toISOString() })

  const items = []
  for (const { id, ...issue } of selected) {
    if (!/^[a-z0-9]+$/i.test(id || '')) throw new Error('Invalid campaign reference')
    const fields = issue.preSend ? 'archive_html,html' : 'archive_html'
    const content = await get('/' + id + '/content?fields=' + fields)
    const body = content.archive_html?.trim() || (issue.preSend && content.html?.trim())
    if (!body) throw new Error('Missing email content for issue #' + issue.number)
    items.push({ ...issue, body })
  }
  return items
}
