<p align="center"><img src="docs/logo-wordmark.png" alt="fairshare." width="520"></p>

<p align="center"><b>Snap it. Own it.</b><br>Point your phone at a product you use, own a piece of the company behind it on Solana, at a fair price.</p>

---

Fairshare is an Android app for the Solana Seeker. You take a photo of something you buy every day: a Coke can, a pair of Nikes, a MacBook. Fairshare recognises the brand, finds the tokenized stock for that company on Solana, tells you whether the price right now is fair, and buys it with one signature from your own wallet.

Built for the **Long Tail hackathon, Seeker Mobile track**.

## Why

Tokenized stocks on Solana are real, but buying one is a trap for a normal person:

- The same company is often listed as **several tokens from different issuers**, with very different liquidity.
- Thin tokens look cheap on a price chart but **lose a big share of your money to price impact** the moment you buy.
- Some tokens have **no market at all** on Jupiter outside their issuer's own platform.
- Stock tokens trade around the clock, but the real stock doesn't. **Off-hours prices drift** away from the real share price.

Fairshare does that homework for you before every buy, and shows its working.

**Measured, not claimed.** A live scan on 11 Dec 2026 priced a $50 buy of every token Fairshare covers (181 tokens, 94 companies, 6 issuers) with real Jupiter quotes:

- **20 companies have a trap token**: buying $50 of the wrong version loses **$17 on average** to price impact. Bitmine's Ondo token loses the full $50. Johnson & Johnson's xStocks token loses $42.66 while Backpack's costs $0.41. Microsoft's Ondo token loses $26.45 while xStocks costs nothing.
- **59 tokens can't be bought at all** through Jupiter right now.
- **81 of 94 companies** have at least one token you can buy fairly today, and Fairshare points to it.

Jupiter finds the best route for *one* token. Nothing compared the *different tokens of the same company* until now. The Insights tab recomputes these numbers every 25 minutes.

## What it does

| | |
|---|---|
| **Snap** | Photo → brand → company → its tokens on Solana. Works on products and logos. If the company isn't tokenized yet, it says so and suggests similar companies that are. |
| **Fair-price verdict** | For your amount, compares every token for that company using live Jupiter quotes: price impact, premium over the real share price, and whether the US market is open. Result: *Fair*, *Caution* or *Avoid*, in plain words. |
| **Buy and sell** | The server prepares a Jupiter swap (USDC in or out); your wallet signs it through Seeker Connect. Sell 25%, 50%, 75% or all of a holding, with the same price-impact guard as buying. Fairshare never holds keys or funds. |
| **Live portfolio** | Every tokenized stock in your wallet, read from Solana (not just what you bought here), valued at live prices, with today's change, average-cost profit and loss, realised gains from sales, and your USDC and SOL balances. |
| **Weekly Fair SIP** | A small weekly plan across brands you like. Each week, it waits for a fair moment for each brand and **sends a push notification** when it's time; tapping it opens the buy with the amount filled in. |
| **Proof** | For every brand, what the wrong token would cost you at $5, $50 and $500, from live quotes, not estimates. |
| **Markets** | Prices, 24h moves and 7-day charts for every tokenized stock we cover, with real company logos. |
| **Sign in with Solana** | One wallet prompt connects and proves the wallet is yours. Your Fair SIP, portfolio history and alerts are tied to that signed session. |
| **Settings and onboarding** | Pick your weekly buy day and time, manage alerts, sign out. A first-run welcome explains the app and asks you to confirm tokenized stocks are allowed where you live. |

## How it fits together

```
 Android app (Expo, React Native)            Fairshare API (Node, Hono)
 ┌───────────────────────────────┐           ┌────────────────────────────────┐
 │ Camera / Snap ────────────────┼── photo ─▶│ Vision (Groq → Gemini →         │
 │                               │           │   OpenRouter fallback chain)    │
 │ Verdict, Proof, Markets ◀─────┼── JSON ───│ Fair engine: Jupiter quotes,    │
 │                               │           │   Coingecko prices, market hrs  │
 │ Buy / sell: your wallet signs │           │ Orders: unsigned Jupiter swap,  │
 │   (Seeker Connect) ───────────┼── sig ───▶│   amounts read back from chain  │
 │ Sign in with Solana ──────────┼── SIWS ──▶│ Sessions: ed25519 check, nonce  │
 │ Portfolio ◀───────────────────┼── JSON ───│ Holdings from chain + P/L       │
 │                               │           │ Fair SIP: SQLite + scheduler    │
 │ Push alerts ◀─────────────────┼── FCM ────│   → Firebase Cloud Messaging    │
 └───────────────────────────────┘           └────────────────────────────────┘
```

- **The wallet stays yours.** The API only ever returns an *unsigned* transaction. Signing and sending happen in your wallet app.
- **No keys in the app.** Every API key lives on the server.
- **Your data needs your signature.** Routes that read or change your plan, history or alerts use the wallet from your signed session, never a wallet named in the request.

## Running it locally

**Server** (Node 26+):

```bash
cd server
cp .env.example .env      # fill in your own keys
npm install
npm run dev               # http://localhost:8787
npm test                  # 23 tests: sign-in, verdict rules, P/L, Fair SIP week, order guards
```

You need, at minimum, a Coingecko key, a Solana RPC URL, and one vision key (Groq, Gemini or OpenRouter all work on free tiers). Push alerts need a Firebase service-account key (see `.env.example`).

**App** (Android device or emulator):

```bash
cd app
npm install
# put your Firebase google-services.json in app/ for push alerts
npx expo run:android
adb reverse tcp:8787 tcp:8787   # lets the phone reach your local server
```

To point the app at a deployed server, set `EXPO_PUBLIC_API_BASE_URL` in `app/.env`.

## Deploying the API

`server/Dockerfile` builds the API. Set the same variables as `.env.example` on your host, and put the Firebase key in `FIREBASE_SERVICE_ACCOUNT_JSON`. Mount a persistent disk at `/data` so Fair SIP plans survive restarts. Set `APP_DOMAIN` to the API's host so sign-in messages are bound to it.

## Honest limits

- Some issuers' tokens (for example Ondo's) only trade on the issuer's own platform; Fairshare marks them as having no market instead of guessing a price.
- Savings shown in the app always come from live quotes for your amount. If there is nothing to save, it says so.
- Profit and loss covers trades made through Fairshare. Tokens that arrived in your wallet some other way show their value but no cost.
- Fair SIP never buys on its own: Solana needs your signature for every trade, so it alerts you and you approve.
- Tokenized stocks are issued under their issuers' terms, which exclude US persons and some countries.
- Pre-IPO tokens (PreStocks, Tessera) are claims on private-company shares, not listed stock. Fairshare labels them, warns, and never recommends one over a listed share.
- Tested end to end on mainnet (sign-in, a real $1 buy and full sell, portfolio, Fair SIP alert) on an Android phone with **Phantom**. Solflare's scanner currently blocks transactions from unknown apps as "scam site", including this one; its own swap of the same pair passes. Not yet tested on a Seeker device's built-in wallet.
- The company list is rebuilt from Coingecko with `server/scripts/build-brands.ts`; it keeps only tokens Jupiter can route at the time of the scan.

## Built with

Expo · React Native · Reanimated · Mobile Wallet Adapter (Seeker Connect) · @solana/kit · Jupiter · Coingecko · Hono · SQLite · Firebase Cloud Messaging · Groq, Gemini and OpenRouter vision models

Market data [Powered by Coingecko API](https://www.coingecko.com/en/api/). Swaps routed by Jupiter. Not investment advice.
