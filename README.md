<p align="center"><img src="docs/logo-wordmark.png" alt="fairshare." width="520"></p>

<p align="center"><b>Snap it. Own it. At the fair price.</b><br>
Point your phone at a product you use and own a piece of the company behind it on Solana, through the token that is actually fairly priced.</p>

<p align="center">
  <a href="https://github.com/Rohitamalraj/Fairshare/releases/tag/v1.0.0"><b>Download the APK</b></a> ·
  <a href="https://rohitamalraj.github.io/Fairshare">Website</a> ·
  <a href="https://fairshare-production-21b7c216.up.railway.app/health">Live API</a>
</p>

---

Fairshare is an Android app for the Solana Seeker and any Android phone. You take a photo of something you buy every day, such as a Coke can, a pair of Nikes or a MacBook. Fairshare recognises the brand, finds every tokenized version of that company's stock on Solana, prices each one live for the amount you want to spend, and tells you which one to buy. You then buy it, and later sell it, with one signature from your own wallet.

Built for the **Long Tail hackathon, Seeker Mobile track**. Runs on **Solana mainnet**.

## Contents

- [The problem](#the-problem)
- [Measured, not claimed](#measured-not-claimed)
- [What Fairshare does](#what-fairshare-does)
- [How the verdict is decided](#how-the-verdict-is-decided)
- [Architecture](#architecture)
- [How Fairshare uses CoinGecko](#how-fairshare-uses-coingecko)
- [How Fairshare uses Solana](#how-fairshare-uses-solana)
- [Security model](#security-model)
- [Try it](#try-it)
- [Run it yourself](#run-it-yourself)
- [API reference](#api-reference)
- [Project structure](#project-structure)
- [Honest limits](#honest-limits)
- [Built with](#built-with)

## The problem

Tokenized stocks on Solana are real, but buying one is a trap for a normal person:

- **One company, many tokens.** The same share is issued as separate tokens by xStocks, Backpack, Ondo, Securitize, PreStocks and Tessera. Each has its own liquidity and its own price. SpaceX alone has five.
- **Cheap-looking tokens can be expensive.** A thin token looks fine on a price chart but loses a large part of your money to price impact the moment you buy.
- **Some tokens have no market at all** on Solana's DEXs, outside their issuer's own platform. Buy one and you may not be able to sell.
- **The real market closes; tokens don't.** Off-hours prices drift away from the last real share price.

Jupiter finds the best route for *one* token. Nothing compared the *different tokens of the same company*. That is the gap Fairshare fills.

## Measured, not claimed

A live scan on **11 Dec 2026** priced a **$50 buy of every token Fairshare covers** (181 tokens, 94 companies, 6 issuers) with real Jupiter quotes:

| Finding | Result |
|---|---|
| Companies with a "trap" token | **20**: buying $50 of the wrong version loses **$17 on average** to price impact |
| Johnson & Johnson | xStocks token loses **$42.66**; Backpack token costs **$0.41** |
| Microsoft | Ondo token loses **$26.45**; xStocks token costs nothing |
| Bitmine | Ondo token loses the full **$50** |
| Tokens with no route at all | **59** |
| Companies with at least one fair option | **81 of 94**, and Fairshare points to it |

The app's **Insights** tab recomputes these numbers from live quotes every 25 minutes. Every saving the app shows comes from a live quote for your amount; if there is nothing to save, it says so.

## What Fairshare does

| Feature | What happens |
|---|---|
| **Snap** | Photo → brand → company → its tokens on Solana. Works on products, packaging and logos. If the company isn't tokenized yet (for example Puma), it says so and suggests the closest company that is (Nike). |
| **Fair-price verdict** | For the amount you choose ($1 to $500), every token for that company is quoted live through Jupiter. Each one is labelled **Best option**, **OK**, **Costly** or **No market**, and the page gives one overall verdict: **Fair**, **Caution** or **Avoid**, in plain words. |
| **Buy** | The server prepares an unsigned Jupiter swap from USDC. You review it, your wallet signs and sends it over Mobile Wallet Adapter, and Fairshare reads the result back from the chain. |
| **Sell** | Sell 25%, 50%, 75% or all of a holding, with a live quote and the same price-impact guard as buying. Paid out in USDC. |
| **Live portfolio** | Every tokenized stock in your wallet, read from Solana (not just what you bought here), at live prices: today's change, average-cost profit and loss, realised gains, and your USDC and SOL balances. |
| **Fair SIP** | A weekly plan across companies you like. Each week, from the day and time you pick, Fairshare checks every 30 minutes for up to 72 hours and **sends a push notification** when the price is fair. Tapping it opens the buy with the amount filled in. You approve every buy. |
| **Insights** | The whole market at a glance: which companies have trap tokens, which tokens can't be bought, and what the right pick saves on average. |
| **Proof** | For each company, what the wrong token would cost you at $5, $50 and $500, from live quotes. |
| **Markets** | Prices, 24-hour moves and 7-day charts for every covered stock, with search, top movers, gainers and losers. |
| **Receipts** | A push notification after every buy and sale, and a Solscan link for every trade. |
| **Pre-IPO tokens** | Tokens for private companies (OpenAI, SpaceX and others from PreStocks and Tessera) are shown, labelled "Pre-IPO, higher risk", and never recommended over a listed share. |
| **Onboarding and settings** | A first-run welcome explains the app and asks you to confirm tokenized stocks are allowed where you live. Settings holds your Fair SIP day and time, alerts, and sign-out. |

## How the verdict is decided

For each token of the company, at the amount you chose:

1. **Quote it.** A live Jupiter quote from USDC gives the real price impact for your amount. No route means **No market**.
2. **Label it.**
   - **OK** when price impact is within **0.5%**.
   - **Costly** when impact is higher than that.
   - **Trap** when buying would lose **5% or more** to price impact.
3. **Rank it.** Listed shares come before pre-IPO tokens, then lower price impact, then deeper liquidity. The top buyable token is the **Best option**.
4. **Check the clock.** Outside US market hours, the token's price is compared with the last real close. A drift of more than **3%** is shown as a warning.
5. **Give one verdict.**
   - **Fair:** the best token is OK and the market drift is small.
   - **Caution:** the best token is costly, the market is closed with a large drift, or only pre-IPO tokens exist.
   - **Avoid:** nothing can be bought.

Every warning names the token and the cost, for example: *"Avoid NKEX (xStocks): buying $50 loses ~12.4% to price impact."*

## Architecture

```
 Android app (Expo, React Native)             Fairshare API (Node 26, Hono, SQLite)
 ┌────────────────────────────────┐           ┌──────────────────────────────────────┐
 │ Camera / Snap ─────────────────┼── photo ─▶│ Vision: Groq → Gemini → OpenRouter   │
 │                                │           │   fallback chain → brand → company   │
 │ Verdict · Proof · Markets ◀────┼── JSON ───│ Fair engine: Jupiter quotes,         │
 │ Insights                       │           │   CoinGecko prices, pools, charts,   │
 │                                │           │   US market hours                    │
 │ Buy / sell: wallet signs ──────┼── sig ───▶│ Orders: unsigned Jupiter swap,       │
 │   (Mobile Wallet Adapter)      │           │   result read back from the chain    │
 │ Sign in with Solana ───────────┼── SIWS ──▶│ Sessions: ed25519 check, one-time    │
 │                                │           │   nonce, domain-bound message        │
 │ Portfolio ◀────────────────────┼── JSON ───│ Holdings from chain, P/L, Token-2022 │
 │                                │           │   scaled UI amounts                  │
 │ Fair SIP · push alerts ◀───────┼── FCM ────│ Scheduler (every 30 min) → Firebase  │
 └────────────────────────────────┘           └──────────────────────────────────────┘
          │                                              │
          ▼                                              ▼
   Phantom / Seeker wallet                Solana mainnet · Jupiter · CoinGecko
```

- **App:** Expo SDK 58 development client, React Native, expo-router, React Query and Reanimated. Wallet connection uses `@solana-mobile/seeker-connect-react-native` (Mobile Wallet Adapter) and `@solana/kit`.
- **API:** Hono on Node 26, with `node:sqlite` for sessions, Fair SIP plans, trades and push tokens. It's deployed on Railway with a persistent volume.
- **Jobs:** a scheduler checks Fair SIP plans every 30 minutes and refreshes Insights every 25 minutes.
- **Push:** Firebase Cloud Messaging for fair-price alerts and trade receipts.

## How Fairshare uses CoinGecko

CoinGecko is the data backbone of the app:

| Use | Endpoint | Where it shows |
|---|---|---|
| **Discovering every stock token** | Categories `tokenized-stock`, `xstocks-ecosystem`, `tokenized-pre-ipo-stocks`, `remora-markets-tokenized-rstocks`, plus `/coins/list?include_platform=true` for Solana mints | The company list (`server/scripts/build-brands.ts` → `server/data/brands.json`) |
| **Live prices** | `/coins/markets`, `/simple/price` | Markets, verdicts, portfolio values, top movers |
| **Charts** | `/coins/{id}/market_chart` (7 days) | Company pages and market cards |
| **DEX liquidity** | Onchain (GeckoTerminal) `/onchain/networks/solana/tokens/{mint}/pools` | The liquidity figure on each token card, used in ranking |

The company list is rebuilt from CoinGecko with one command. Tokens are grouped by company, mapped to their issuer, and kept only if Jupiter can route them at the time of the scan.

## How Fairshare uses Solana

- **Mobile Wallet Adapter / Seeker Connect.** The app connects to any MWA wallet on the phone: the Seeker's built-in wallet, Phantom or Solflare. It identifies itself as `rohitamalraj.github.io/Fairshare`.
- **Sign In With Solana.**
  - Sign-in uses the MWA sign-in request.
  - Wallets that decline the combined request get a fallback: connect, then sign a SIWS-format message.
  - Either way, the server verifies the ed25519 signature against a one-time nonce and the API's domain.
- **Trading on mainnet.**
  - The API builds an unsigned Jupiter swap (USDC ↔ stock token) with a dynamic compute limit and priority fee.
  - The wallet signs and sends it with `signAndSendTransactions`, passing `minContextSlot`, which Phantom requires.
  - The API then reads the confirmed balance change from the chain to record the trade.
- **Token-2022.**
  - Most stock tokens are Token-2022 mints.
  - xStocks tokens use the scaled UI amount extension to pay dividends.
  - Fairshare applies the live multiplier, so share counts match Solscan exactly.
- **Digital Asset Links.** The API serves `/.well-known/assetlinks.json` for the app's package and signing certificate, so wallets can verify the app's identity.

## Security model

- **Your keys never leave your wallet.** The API only returns *unsigned* transactions. Signing and sending happen in your wallet app. Fairshare never holds funds.
- **No secrets in the app.** Every API key (CoinGecko, Jupiter, RPC, vision, Firebase) lives on the server. The APK contains only the public API URL.
- **Your data needs your signature.** Routes that read or change your plan, history, portfolio or alerts use the wallet from your signed session, never a wallet named in the request.
- **Guarded orders.** Buys and sells are checked against the same price-impact limits as the verdict before a transaction is prepared.
- **Release-signed APK.** SHA-256 certificate fingerprint `1B:E3:13:40:5F:AF:FC:42:EE:F0:57:27:13:87:AA:21:AA:F5:0E:51:9B:58:72:7B:7A:3E:E2:48:27:25:3C:DC`.

## Try it

1. **Download** [`fairshare-1.0.0.apk`](https://github.com/Rohitamalraj/Fairshare/releases/tag/v1.0.0) on an **arm64 Android phone**: a Seeker or any recent phone. It won't run on most x86 PC emulators.
2. **Install it.** Allow "install unknown apps" when Android asks.
3. **Install a wallet.** Use the Seeker's wallet or Phantom.
4. **Sign in** from the Portfolio tab.
5. **Explore without funds.** Browsing, snapping, verdicts, Insights and Proof need no money.
6. **To trade,** keep a little USDC plus about 0.01 SOL for fees in the wallet. Trades are real mainnet swaps.

## Run it yourself

### Server (Node 26+)

```bash
cd server
cp .env.example .env      # add your own keys
npm install
npm run dev               # http://localhost:8787
npm test                  # 25 tests
```

The tests cover sign-in, verdict rules (including pre-IPO ranking), profit and loss, the Fair SIP week and order guards.

| Variable | Needed for |
|---|---|
| `COINGECKO_API_KEY`, `COINGECKO_BASE_URL` | Prices, charts, pools, token discovery |
| `SOLANA_RPC_URL` | Balances, Token-2022 data, confirming trades |
| `JUPITER_API_KEY`, `JUPITER_SWAP_BASE` | Quotes and swap transactions |
| `GROQ_API_KEY` / `VISION_API_KEY` (Gemini) / `OPENROUTER_API_KEY` | Brand recognition. Any one works; they're tried in order. |
| `FIREBASE_SERVICE_ACCOUNT_JSON` (or a file path in `FIREBASE_SERVICE_ACCOUNT`) | Push alerts and receipts |
| `DATABASE_PATH`, `APP_DOMAIN` | SQLite location, and the domain sign-in messages are bound to |

Rebuild the company list from CoinGecko:

```bash
node --env-file=.env --import tsx scripts/build-brands.ts --dry   # preview
node --env-file=.env --import tsx scripts/build-brands.ts         # write data/brands.json
```

### App (Android)

```bash
cd app
npm install
# add your Firebase google-services.json in app/ for push alerts
npx expo run:android
adb reverse tcp:8787 tcp:8787      # lets the phone reach your local server
```

Set `EXPO_PUBLIC_API_BASE_URL` in `app/.env` to point the app at a deployed server. To build a release APK:

1. Put your keystore path and passwords in your Gradle user properties: `fairshareKeystorePath`, `fairshareKeystorePwd` and `fairshareKeyPwd`.
2. Run this:

```bash
cd app/android
./gradlew :app:assembleRelease -PreactNativeArchitectures=arm64-v8a
```

### Deploy the API

`server/Dockerfile` and `server/railway.json` build and run the API.
- Set the variables above on your host.
- Mount a persistent volume at `/data` so plans and history survive restarts.
- Set `APP_DOMAIN` to the API's host.

## API reference

| Method | Route | Auth | Purpose |
|---|---|---|---|
| GET | `/health` | | Liveness check |
| GET | `/market` | | Every covered company with live price, 24h change and chart |
| GET | `/brands/search?q=` | | Search companies and products |
| POST | `/snap` | | Photo (max 2 MB) → brand → company, or the closest tokenized alternatives |
| GET | `/verdict/:rwaId?amount=` | | Live per-token quotes and the overall verdict |
| GET | `/proof`, `/proof/:rwaId` | | Market-wide trap statistics, and per-company cost at $5 / $50 / $500 |
| POST | `/auth/nonce`, `/auth/verify`, `/auth/signout` | | Sign In With Solana session |
| POST | `/orders/prepare-swap`, `/orders/prepare-sell` | session | Unsigned Jupiter transaction for a buy or sell |
| POST | `/orders/confirm` | session | Record a trade from its confirmed on-chain result |
| GET | `/portfolio`, `/history` | session | Holdings, profit and loss, and trades |
| GET, POST, DELETE | `/basket` | session | Fair SIP plan |
| PATCH | `/basket/schedule` | session | Fair SIP day and time |
| POST | `/push/register`, `/push/test` | session | Register a device for alerts; send a test alert |
| GET | `/.well-known/assetlinks.json` | | Digital Asset Links for wallet identity checks |

## Project structure

```
app/                         Android app (Expo, React Native)
  app/(tabs)/                Markets, Fair SIP, Insights, Portfolio
  app/snap.tsx               Camera and brand recognition
  app/verdict/[rwaId].tsx    Fair-price verdict, buy flow
  app/holding/[mint].tsx     Holding detail, sell flow
  app/proof/[rwaId].tsx      Cost of the wrong token
  app/welcome.tsx            First-run onboarding
  app/settings.tsx           Fair SIP schedule, alerts, sign-out
  components/                Wallet and session providers, UI
  plugins/                   Release-signing config plugin
server/                      Fairshare API (Hono, SQLite)
  src/services/              fairEngine, jupiter, coingecko, market, orders,
                             portfolio, proof, basket, auth, push, vision
  src/jobs/scheduler.ts      Fair SIP alerts, Insights refresh
  scripts/build-brands.ts    Rebuilds the company list from CoinGecko
  data/brands.json           94 companies, 181 tokens
  test/                      node:test suite
docs/                        Landing page (GitHub Pages)
```

## Honest limits

- **Tested with Phantom.** The full flow was tested on mainnet with Phantom on an Android phone: sign-in, a real $1 buy and full sale, portfolio, receipts and a Fair SIP alert. It has not yet been tested with a Seeker device's built-in wallet.
- **Solflare blocks it.** Solflare's security scanner currently blocks transactions from unknown apps as "scam site", including Fairshare. Solflare's own swap of the same pair passes.
- **Some tokens only trade on their issuer's platform** (for example some Ondo tokens). Fairshare marks them as having no market instead of guessing a price.
- **Profit and loss covers trades made through Fairshare.** Tokens that arrived some other way show their value but no cost.
- **Fair SIP never buys on its own.** Solana needs your signature for every trade, so it alerts you and you approve.
- **Issuer terms apply.** Tokenized stocks are issued under their issuers' terms, which exclude US persons and some other countries.
- **Pre-IPO tokens** are claims on private-company shares through a special vehicle, not listed stock. They can be hard to sell, and could be worth nothing if the company never lists.
- **The company list is a snapshot.** It reflects the tokens Jupiter could route when it was last rebuilt.

## Built with

Expo · React Native · Reanimated · Mobile Wallet Adapter (Seeker Connect) · @solana/kit · Jupiter · CoinGecko API · Hono · SQLite · Firebase Cloud Messaging · Groq, Gemini and OpenRouter vision models · Railway

Market data [Powered by CoinGecko API](https://www.coingecko.com/en/api/). Swaps routed by Jupiter. Tokenized stocks are tokens issued by third parties, not the shares themselves. **Not investment advice.**
