// Plain-language notices shown in onboarding and Settings. Kept in one place so they stay consistent.

export const ISSUERS = ['xStocks', 'Ondo Finance', 'Backpack Securities', 'Securitize'] as const

export const AVAILABILITY =
  `Tokenized stocks are issued by third parties (${ISSUERS.join(', ')}) under their own terms. ` +
  'Those terms exclude US persons and residents of some other countries. Check the issuer’s terms for where you live before buying.'

export const WHAT_YOU_OWN =
  'A tokenized stock tracks the price of a real share, but it is a token issued by that company’s partner, not the share itself. ' +
  'It usually carries no voting rights, and its price can differ from the real share, especially when the US market is closed.'

export const NON_CUSTODIAL =
  'Fairshare never holds your money or your keys. Every buy and sell is a swap your own wallet signs, routed by Jupiter on Solana. ' +
  'Fairshare charges no fee; you pay the Solana network fee and the price impact shown before you sign.'

export const NOT_ADVICE =
  'Fairshare shows live prices and costs to help you avoid overpaying. It is not investment advice. Prices can go down as well as up, and you can lose money.'

export const RISKS: { title: string; body: string }[] = [
  { title: 'What you own', body: WHAT_YOU_OWN },
  { title: 'Where it’s available', body: AVAILABILITY },
  { title: 'Your keys, your money', body: NON_CUSTODIAL },
  { title: 'Not advice', body: NOT_ADVICE },
]
