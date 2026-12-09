// Brand detection from a photo. Images are processed in memory and never stored.
// Free-tier providers are tried in order; on a rate limit (429), server error or timeout we move to the next.
// Measured 9 Dec 2026: Groq qwen3.8-27b ~1 s; Gemini 3.5-flash 2–4 s normally but 15–45 s / 429 under load;
// OpenRouter free models are often rate-limited upstream, so they come last.

export type Detected = { name: string; confidence: number }
type Mode = 'product' | 'receipt'
type Provider = { name: string; budgetMs: number; run: (b64: string, mime: string, mode: Mode, signal: AbortSignal) => Promise<Detected[]> }

const env = (k: string) => process.env[k]?.trim() ?? ''
const GEMINI_KEY = env('VISION_API_KEY')
const GEMINI_MODEL = env('VISION_MODEL') || 'gemini-3.5-flash'
const GROQ_KEY = env('GROQ_API_KEY')
const GROQ_MODEL = env('GROQ_VISION_MODEL') || 'qwen/qwen3.8-27b'
// Accept the OpenRouter key under OPENAI_API_KEY too, as long as it is an OpenRouter key.
const OR_KEY = env('OPENROUTER_API_KEY') || (env('OPENAI_API_KEY').startsWith('sk-or-') ? env('OPENAI_API_KEY') : '')
const OR_MODELS = (env('OPENROUTER_VISION_MODELS') || 'google/gemma-4-31b-it:free,nvidia/nemotron-3.5-super-vl:free').split(',').map((s) => s.trim()).filter(Boolean)

const PROMPTS: Record<Mode, string> = {
  product:
    'Identify the consumer brands or companies visible in this photo (logos, packaging, storefronts, devices, products). ' +
    'Name the brand as people know it (e.g. "Sprite", "iPhone", "Instagram"), not the parent company. ' +
    'Only name brands whose logo or name is actually visible; do not guess. ' +
    'Return at most 3, most prominent first. If none, return an empty list.',
  receipt:
    'This is a shopping receipt or bill. List the merchant and any well-known consumer brands printed on it. ' +
    'Return at most 5. If none, return an empty list.',
}
const JSON_HINT = ' Reply with only JSON: {"brands":[{"name":string,"confidence":number between 0 and 1}]}'

const SCHEMA = {
  type: 'OBJECT',
  properties: {
    brands: {
      type: 'ARRAY',
      items: { type: 'OBJECT', properties: { name: { type: 'STRING' }, confidence: { type: 'NUMBER' } }, required: ['name', 'confidence'] },
    },
  },
  required: ['brands'],
}

class Retryable extends Error {}

function parseBrands(text: string): Detected[] {
  const m = text.match(/\{[\s\S]*\}/) // tolerate ```json fences and stray prose
  if (!m) throw new Error('vision: no JSON in reply')
  const parsed = JSON.parse(m[0])
  return (parsed.brands ?? [])
    .filter((b: any) => typeof b?.name === 'string' && b.name.trim())
    .slice(0, 5)
    .map((b: any) => ({ name: b.name.trim(), confidence: Math.max(0, Math.min(1, Number(b.confidence) || 0)) }))
}

function check(r: Response, who: string) {
  if (r.status === 429 || r.status >= 500) throw new Retryable(`${who} ${r.status}`)
  if (!r.ok) throw new Error(`${who} ${r.status}`)
}

const gemini: Provider = {
  name: `gemini:${GEMINI_MODEL}`,
  budgetMs: 15_000,
  async run(b64, mime, mode, signal) {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': GEMINI_KEY },
      body: JSON.stringify({
        contents: [{ parts: [{ inlineData: { mimeType: mime, data: b64 } }, { text: PROMPTS[mode] }] }],
        generationConfig: {
          responseMimeType: 'application/json',
          responseSchema: SCHEMA,
          temperature: 0,
          thinkingConfig: { thinkingLevel: 'minimal' }, // brand spotting needs no reasoning; thinking adds 20–60 s
        },
      }),
      signal,
    })
    check(r, 'gemini')
    const j: any = await r.json()
    return parseBrands(j.candidates?.[0]?.content?.parts?.map((p: any) => p.text ?? '').join('') ?? '{}')
  },
}

function openAiCompat(name: string, url: string, key: string, model: string, budgetMs: number): Provider {
  return {
    name: `${name}:${model}`,
    budgetMs,
    async run(b64, mime, mode, signal) {
      const r = await fetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` },
        body: JSON.stringify({
          model,
          temperature: 0,
          max_tokens: 1000,
          messages: [
            {
              role: 'user',
              content: [
                { type: 'text', text: PROMPTS[mode] + JSON_HINT },
                { type: 'image_url', image_url: { url: `data:${mime};base64,${b64}` } },
              ],
            },
          ],
        }),
        signal,
      })
      check(r, name)
      const j: any = await r.json()
      const text = j.choices?.[0]?.message?.content
      if (!text) throw new Retryable(`${name}: empty reply`)
      return parseBrands(text)
    },
  }
}

const PROVIDERS: Provider[] = [
  ...(GROQ_KEY ? [openAiCompat('groq', 'https://api.groq.com/openai/v1/chat/completions', GROQ_KEY, GROQ_MODEL, 10_000)] : []),
  ...(GEMINI_KEY ? [gemini] : []),
  ...(OR_KEY ? OR_MODELS.map((m) => openAiCompat('openrouter', 'https://openrouter.ai/api/v1/chat/completions', OR_KEY, m, 12_000)) : []),
]

export const visionConfigured = () => PROVIDERS.length > 0
export const visionProviders = () => PROVIDERS.map((p) => p.name)

/** Tries each provider in turn; the whole call stays under ~45 s so the app's 55 s timeout never fires first. */
export async function detectBrands(image: Uint8Array, mimeType: string, mode: Mode): Promise<Detected[] & { provider?: string }> {
  if (!PROVIDERS.length) throw new Error('vision not configured')
  const b64 = Buffer.from(image).toString('base64')
  const deadline = Date.now() + 45_000
  const errors: string[] = []
  for (const p of PROVIDERS) {
    const left = deadline - Date.now()
    if (left < 2_000) break
    try {
      const out: Detected[] & { provider?: string } = await p.run(b64, mimeType, mode, AbortSignal.timeout(Math.min(p.budgetMs, left)))
      out.provider = p.name
      return out
    } catch (e: any) {
      errors.push(`${p.name}: ${e?.name === 'TimeoutError' ? 'timeout' : e?.message}`)
      // Malformed replies and rate limits/timeouts all fall through to the next provider.
    }
  }
  throw new Error(`all vision providers failed (${errors.join('; ')})`)
}
