// Weekly Fair SIP checker (brief section 15.2). Every 30 minutes, for each user with a push token, re-run the
// fair engine on their basket; when a brand turns fair during its weekly window, send one push for that cycle.
import { db } from '../db.js'
import { getBasket } from '../services/basket.js'
import { pushConfigured, sendOnce } from '../services/push.js'

const EVERY_MS = 30 * 60_000

export async function checkFairSips() {
  if (!pushConfigured()) return { users: 0, sent: 0 }
  const users = db.prepare('SELECT wallet FROM users WHERE push_token IS NOT NULL').all() as { wallet: string }[]
  let sent = 0
  for (const { wallet } of users) {
    try {
      const b = await getBasket(wallet)
      for (const i of b.items) {
        if (i.status !== 'BUY_NOW') continue
        const left = Math.max(0, i.weeklyUsd - i.boughtThisWeekUsd)
        const ok = await sendOnce(wallet, 'fair-now', `${i.rwaId}:${b.schedule.cycleStart}`, {
          title: `Fair price now: buy $${left} of ${i.brand}?`,
          body: i.verdictText ? `${i.verdictText} Tap to review.` : 'Tap to review before your wallet signs.',
          data: { rwaId: i.rwaId, amount: String(left) },
        })
        if (ok) sent++
      }
    } catch (e) {
      console.error('fair sip check failed for a user:', (e as Error).message)
    }
  }
  return { users: users.length, sent }
}

export function startScheduler() {
  if (!pushConfigured()) {
    console.log('push: no Firebase service account, weekly Fair SIP alerts are off')
    return
  }
  const run = () =>
    checkFairSips()
      .then((r) => r.sent && console.log(`push: sent ${r.sent} fair-price alert(s) to ${r.users} user(s)`))
      .catch((e) => console.error('scheduler:', (e as Error).message))
  setTimeout(run, 60_000) // first pass a minute after boot
  setInterval(run, EVERY_MS)
  console.log('push: weekly Fair SIP checker every 30 min')
}
