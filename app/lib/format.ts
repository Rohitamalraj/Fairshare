export const usd = (x: number) => (x >= 100 ? `$${x.toFixed(0)}` : x >= 1 ? `$${x.toFixed(2)}` : `$${x.toFixed(3)}`)

export const PROOF_FOOTNOTE =
  'Cost = price impact × amount, from live Jupiter quotes: value lost on the swap versus the pool price. Price gaps between tokens and network fees are not included. Not investment advice.'

/** Exact money for balances and trades: always cents, thousands separated. */
export const money = (x: number) => `$${x.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
