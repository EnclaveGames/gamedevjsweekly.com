import test from 'node:test'
import assert from 'node:assert/strict'
import { readCampaigns } from '../src/data/campaigns.js'

const campaigns = Array.from({ length: 676 }, (_, index) => ({
  id: String(index + 1), send_time: new Date(Date.UTC(2014, 0, 10 + index * 7)).toISOString()
}))
const ok = data => async () => Response.json(data)
const production = request => readCampaigns('test', { production: true, request })

test('production rejects missing credentials and API failures', async () => {
  await assert.rejects(readCampaigns('', { production: true }), /Refusing to publish/)
  await assert.rejects(production(async () => new Response(null, { status: 503 })), /Refusing to publish/)
  await assert.rejects(production(async () => { throw new Error('offline') }), /Refusing to publish/)
})

test('production rejects missing, truncated, duplicate and out-of-order records', async () => {
  for (const data of [{}, { campaigns: [] }, { campaigns: campaigns.slice(0, 2) },
    { campaigns, total_items: 677 }, { campaigns: [...campaigns, campaigns[0]] },
    { campaigns: [...campaigns].reverse() }]) {
    await assert.rejects(production(ok(data)), /Refusing to publish/)
  }
})

test('the full archive builds, and previews can still run without credentials', async () => {
  assert.deepEqual(await production(ok({ campaigns, total_items: campaigns.length })), campaigns)
  assert.deepEqual(await readCampaigns('', { production: false }), [])
})
