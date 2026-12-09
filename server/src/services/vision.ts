// Brand detection from a photo via Gemini (Google AI Studio API). Images are processed in memory and never stored.
const KEY = process.env.VISION_API_KEY?.trim() ?? ''
// gemini-3.5-flash + minimal thinking: ~2 s and accurate (measured 9 Dec 2026). 3.8-flash took ~57 s and
// rejects minimal thinking; flash-lite models were faster than 3.8 but invented logos.
const MODEL = process.env.VISION_MODEL?.trim() || 'gemini-3.5-flash'
const URL_ = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`

const PROMPTS = {
  product:
    'Identify the consumer brands or companies visible in this photo (logos, packaging, storefronts, devices, products). ' +
    'Name the brand as people know it (e.g. "Sprite", "iPhone", "Instagram"), not the parent company. ' +
    'Return at most 3, most prominent first. If none, return an empty list.',
  receipt:
    'This is a shopping receipt or bill. List the merchant and any well-known consumer brands printed on it. ' +
    'Return at most 5. If none, return an empty list.',
}

const SCHEMA = {
  type: 'OBJECT',
  properties: {
    brands: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: { name: { type: 'STRING' }, confidence: { type: 'NUMBER' } },
        required: ['name', 'confidence'],
      },
    },
  },
  required: ['brands'],
}

export type Detected = { name: string; confidence: number }
export const visionConfigured = () => KEY.length > 0

export async function detectBrands(image: Uint8Array, mimeType: string, mode: 'product' | 'receipt'): Promise<Detected[]> {
  if (!KEY) throw new Error('vision not configured')
  const body = {
    contents: [{ parts: [{ inlineData: { mimeType, data: Buffer.from(image).toString('base64') } }, { text: PROMPTS[mode] }] }],
    generationConfig: {
      responseMimeType: 'application/json',
      responseSchema: SCHEMA,
      temperature: 0,
      thinkingConfig: { thinkingLevel: 'minimal' }, // brand spotting needs no reasoning; thinking adds 20–60 s
    },
  }
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), 25_000)
  try {
    const r = await fetch(URL_, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': KEY },
      body: JSON.stringify(body),
      signal: ctrl.signal,
    })
    if (!r.ok) throw new Error(`vision ${r.status}`)
    const j: any = await r.json()
    const text = j.candidates?.[0]?.content?.parts?.map((p: any) => p.text ?? '').join('') ?? '{}'
    const parsed = JSON.parse(text)
    return (parsed.brands ?? [])
      .filter((b: any) => typeof b?.name === 'string' && b.name.trim())
      .map((b: any) => ({ name: b.name.trim(), confidence: Math.max(0, Math.min(1, Number(b.confidence) || 0)) }))
  } finally {
    clearTimeout(timer)
  }
}
