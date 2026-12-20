// The public archive already contains #1 through #676. A shorter list would
// silently remove permanent links, even if the API request succeeded.
const publishedFloor = 676

export async function readCampaigns(auth, { production, request = fetch }) {
  try {
    if (!auth?.trim()) throw new Error('Missing MAILCHIMP_AUTH')
    const query = new URLSearchParams({
      folder_id: '73571a9f27',
      count: '1000',
      status: 'sent',
      sort_field: 'send_time',
      sort_dir: 'ASC',
      fields: 'total_items,campaigns.id,campaigns.send_time,campaigns.settings.subject_line,campaigns.social_card.image_url'
    })
    const response = await request('https://us3.api.mailchimp.com/3.0/campaigns?' + query, {
      headers: { Authorization: auth },
      signal: AbortSignal.timeout(30000)
    })
    if (!response.ok) throw new Error('Mailchimp returned HTTP ' + response.status)
    const { campaigns, total_items } = await response.json()
    if (!Array.isArray(campaigns) || !campaigns.length ||
        (total_items != null && total_items !== campaigns.length) ||
        (production && campaigns.length < publishedFloor)) {
      throw new Error('Incomplete Mailchimp archive')
    }
    const ids = new Set()
    let last = -Infinity
    for (const campaign of campaigns) {
      const sent = Date.parse(campaign?.send_time)
      if (!campaign?.id || ids.has(campaign.id) || !Number.isFinite(sent) || sent < last) {
        throw new Error('Invalid or out-of-order Mailchimp campaign')
      }
      ids.add(campaign.id)
      last = sent
    }
    return campaigns
  } catch (error) {
    if (production) throw new Error('Refusing to publish an incomplete newsletter archive', { cause: error })
    if (auth) console.warn('Mailchimp archive unavailable. Using preview data.')
    return []
  }
}
