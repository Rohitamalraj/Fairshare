import { serve } from '@hono/node-server'
import { Hono } from 'hono'
import { logger } from 'hono/logger'
import { searchBrands, verdict } from './services/fairEngine.js'

const app = new Hono()
app.use(logger())

app.get('/health', (c) => c.json({ ok: true, version: '0.2.0' }))

app.get('/brands/search', (c) => c.json(searchBrands(c.req.query('q') ?? '')))

app.get('/verdict/:rwaId', async (c) => {
  const amountUsd = Number(c.req.query('amountUsd') ?? 5)
  if (!(amountUsd > 0 && amountUsd <= 10_000)) return c.json({ error: 'amountUsd must be 0–10000' }, 400)
  const maxImpactPct = c.req.query('maxImpactPct') ? Number(c.req.query('maxImpactPct')) : undefined
  try {
    const v = await verdict(c.req.param('rwaId'), amountUsd, maxImpactPct ? { maxImpactPct } : {})
    return v ? c.json(v) : c.json({ error: 'unknown brand' }, 404)
  } catch (e) {
    console.error(e)
    return c.json({ error: 'market data unavailable, try again' }, 503)
  }
})

const port = Number(process.env.PORT ?? 8787)
serve({ fetch: app.fetch, port }, (info) => console.log(`fairshare-server listening on :${info.port}`))
