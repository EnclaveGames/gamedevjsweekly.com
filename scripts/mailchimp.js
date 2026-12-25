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

export async function folderIssues(current, auth, request = fetch) {
  async function get(path) {
    const response = await request(api + path, {
      headers: { Authorization: auth },
      signal: AbortSignal.timeout(30000),
      redirect: 'error'
    })
    if (!response.ok) throw new Error('Mailchimp HTTP ' + response.status)
    return response.json()
  }

  const query = new URLSearchParams({
    folder_id: folder, status: 'sent', since_send_time: current.dt,
    count: '1000', sort_field: 'send_time', sort_dir: 'ASC',
    fields: 'total_items,campaigns.id,campaigns.send_time,campaigns.settings.subject_line,campaigns.social_card.image_url'
  })
  const { campaigns, total_items } = await get('?' + query)
  if (!Array.isArray(campaigns) || campaigns.length !== total_items) {
    throw new Error('Incomplete Mailchimp folder response')
  }

  const latest = new Map()
  for (const campaign of campaigns) {
    const subject = issueSubject(campaign.settings?.subject_line)
    if (!subject || subject.number <= current.i) continue
    if (!/^[a-z0-9]+$/i.test(campaign.id || '')) throw new Error('Invalid campaign reference')
    const published = new Date(campaign.send_time).toISOString()
    if (!latest.has(subject.number) || latest.get(subject.number).published < published) {
      latest.set(subject.number, { ...subject, published, id: campaign.id, cover: campaign.social_card?.image_url })
    }
  }

  const items = []
  for (const { id, ...issue } of [...latest.values()].sort((a, b) => a.number - b.number)) {
    const { archive_html } = await get('/' + id + '/content?fields=archive_html')
    if (!archive_html) throw new Error('Missing archived HTML for issue #' + issue.number)
    items.push({ ...issue, body: archive_html })
  }
  return items
}
