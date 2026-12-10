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

## What it does

| | |
|---|---|
| **Snap** | Photo → brand → company → its tokens on Solana. Works on products and logos. If the company isn't tokenized yet, it says so and suggests similar companies that are. |
| **Fair-price verdict** | For your amount, compares every token for that company using live Jupiter quotes: price impact, premium over the real share price, and whether the US market is open. Result: *Fair*, *Caution* or *Avoid*, in plain words. |
| **One-tap buy** | The server prepares a Jupiter swap from USDC; your wallet signs it through Mobile Wallet Adapter. Fairshare never holds keys or funds. |
| **Weekly Fair SIP** | A small weekly plan across brands you like. Each week, it waits for a fair moment for each brand and **sends a push notification** when it's time; tapping it opens the buy with the amount filled in. |
| **Proof** | For every brand, what the wrong token would cost you at $5, $50 and $500, from live quotes, not estimates. |
| **Markets** | Prices, 24h moves and 7-day charts for every tokenized stock we cover, with real company logos. |

## How it fits together

```
 Android app (Expo, React Native)            Fairshare API (Node, Hono)
 ┌───────────────────────────────┐           ┌────────────────────────────────┐
 │ Camera / Snap ────────────────┼── photo ─▶│ Vision (Groq → Gemini →         │
 │                               │           │   OpenRouter fallback chain)    │
 │ Verdict, Proof, Markets ◀─────┼── JSON ───│ Fair engine: Jupiter quotes,    │
 │                               │           │   Coingecko prices, market hrs  │
 │ Buy: sign with your wallet    │           │ Orders: unsigned Jupiter swap,  │
 │   (Mobile Wallet Adapter) ────┼── sig ───▶│   confirm on-chain              │
 │                               │           │ Fair SIP: SQLite + scheduler    │
 │ Push alerts ◀─────────────────┼── FCM ────│   → Firebase Cloud Messaging    │
 └───────────────────────────────┘           └────────────────────────────────┘
```

- **The wallet stays yours.** The API only ever returns an *unsigned* transaction. Signing and sending happen in your wallet app.
- **No keys in the app.** Every API key lives on the server.

## Running it locally

**Server** (Node 26+):

```bash
cd server
cp .env.example .env      # fill in your own keys
npm install
npm run dev               # http://localhost:8787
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

`server/Dockerfile` builds the API. Set the same variables as `.env.example` on your host, and put the Firebase key in `FIREBASE_SERVICE_ACCOUNT_JSON`. Mount a persistent disk at `/data` so Fair SIP plans survive restarts.

## Honest limits

- Fair SIP plans are tied to a wallet address, but the server doesn't yet verify you own that address with a signature.
- Some issuers' tokens (for example Ondo's) only trade on the issuer's own platform; Fairshare marks them as having no market instead of guessing a price.
- Savings shown in the app always come from live quotes for your amount. If there is nothing to save, it says so.

## Built with

Expo · React Native · Reanimated · Mobile Wallet Adapter (Seeker Connect) · @solana/kit · Jupiter · Coingecko · Hono · SQLite · Firebase Cloud Messaging · Groq, Gemini and OpenRouter vision models

Market data [Powered by Coingecko API](https://www.coingecko.com/en/api/). Swaps routed by Jupiter. Not investment advice.
