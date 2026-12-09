# Fairshare — Development Brief

> **Snap what you use. Own a piece of it every week, never at the markup.**

A native Android app for the Solana Seeker. Point the camera at things you use (a Coke bottle, a McDonald's bag, your iPhone, a receipt). Fairshare identifies the company. It shows that company's tokenized stock on Solana, with a fair-price verdict built from CoinGecko data. One tap adds it to a weekly "Fair SIP" that buys only at fair prices.

| | |
|---|---|
| Hackathon | Long Tail (Superteam × CoinGecko API) |
| Track | Seeker: Mobile Apps with CoinGecko Data (Solana Mobile) |
| Builder | Rohit (solo, unless a team is added) |
| Build window | 1–15 December 2026 |
| **Submission deadline** | **15 Dec 2026, 23:59 UTC (= 16 Dec, 05:29 IST)** |
| Results | 22 Dec 2026 |
| Document status | v1.0, written 9 Dec 2026, before development started |

---

## Table of contents

1. [Hackathon overview](#1-hackathon-overview)
2. [Seeker track: brief, prizes, rules](#2-seeker-track-brief-prizes-rules)
3. [Rules common to all tracks](#3-rules-common-to-all-tracks)
4. [Submission requirements checklist](#4-submission-requirements-checklist)
5. [The idea: Fairshare](#5-the-idea-fairshare)
6. [Problem and validation research](#6-problem-and-validation-research)
7. [Product spec: features and screens](#7-product-spec-features-and-screens)
8. [Why this fits the track and past winners](#8-why-this-fits-the-track-and-past-winners)
9. [System architecture](#9-system-architecture)
10. [Tech stack](#10-tech-stack)
11. [CoinGecko API integration](#11-coingecko-api-integration)
12. [Solana and Jupiter integration](#12-solana-and-jupiter-integration)
13. [The fair-price engine (core logic)](#13-the-fair-price-engine-core-logic)
14. [Snap to own: camera, receipts, brand mapping](#14-snap-to-own-camera-receipts-brand-mapping)
15. [Fair SIP: scheduler and execution](#15-fair-sip-scheduler-and-execution)
16. [Backtest: "saved by Fairshare"](#16-backtest-saved-by-fairshare)
17. [Data model](#17-data-model)
18. [Backend API contract](#18-backend-api-contract)
19. [Repository structure](#19-repository-structure)
20. [Environment variables and secrets](#20-environment-variables-and-secrets)
21. [Feasibility findings (verified so far)](#21-feasibility-findings-verified-so-far)
22. [Day-1 live tests and the go/no-go rule](#22-day-1-live-tests-and-the-gono-go-rule)
23. [Build plan (Dec 9–15)](#23-build-plan-dec-915)
24. [Testing and judge-proofing](#24-testing-and-judge-proofing)
25. [Demo video script](#25-demo-video-script)
26. [README template (required sections)](#26-readme-template-required-sections)
27. [Risks, fallbacks, open questions](#27-risks-fallbacks-open-questions)
28. [Self-assessment against judging criteria](#28-self-assessment-against-judging-criteria)
29. [Reference: addresses, IDs, URLs](#29-reference-addresses-ids-urls)
30. [Sources](#30-sources)

---

## 1. Hackathon overview

| Item | Detail |
|---|---|
| Name | **Long Tail** |
| Organizers | **CoinGecko API** and **Superteam** (run on Superteam Earn) |
| Theme | Solana apps built on market data that reaches into the long tail, "from Bitcoin to tokenized stocks" |
| Build window | 1–15 December 2026 |
| Submission deadline | **15 Dec 2026, 23:59 UTC**, submitted on Superteam Earn |
| Results | 22 Dec 2026 |
| Total prize pool | $125,000+ (made up of $31,250 USDC, CoinGecko API plans worth $90,432, and 8 Seeker phones) |
| Tracks | 5 tracks with 5 winners each (25 winners in total) |
| Hackathon page | https://superteam.fun/earn/hackathon/long-tail |

### The five tracks
| Track | Listing |
|---|---|
| Analytics, Data & Media | https://superteam.fun/earn/listing/long-tail-analytics-data-and-media-with-coingecko-data |
| AI Agents | https://superteam.fun/earn/listing/long-tail-ai-agents-with-coingecko-data |
| Consumer Apps | https://superteam.fun/earn/listing/long-tail-consumer-apps-with-coingecko-data |
| Trading & Financial Markets | https://superteam.fun/earn/listing/long-tail-trading-and-financial-markets-with-coingecko-data |
| **Seeker Mobile Apps (our track)** | https://superteam.fun/earn/listing/long-tail-seeker-mobile-apps-with-coingecko-data |

### Free CoinGecko API key (do this first)
- All registered participants can get a **free CoinGecko API key with Analyst plan access** through a Tally form: https://tally.so/r/4arjxO
- The access lasts until **31 Dec 2026**. It includes **REST + WebSocket**, but **no webhooks**.
- **The form closes 12 Dec 2026, 23:59 UTC.**
- The form asks for your email, name, X handle (optional), **Superteam Earn profile link**, GitHub (optional) and country.
- The form only gets you API access. **You still submit the project on Superteam Earn.**

---

## 2. Seeker track: brief, prizes, rules

### The official brief (quoted from the listing)
> A Solana Mobile track for the Long Tail hackathon.
> Build a native Android app for Seeker that only makes sense on a phone, with Coingecko market data at its core and Solana as the backbone. Use what a device in your pocket can do, such as the camera, NFC, push notifications, location or tap to pay, to turn live prices, liquidity and token data into something people would keep on their home screen.
> The winning apps are the ones we would want to see on the Solana dApp Store tomorrow. 8 Seeker devices go to the top five teams.

**The four things this brief tests:**
1. **Only makes sense on a phone.** Use the camera, NFC, push, location or tap to pay.
2. **CoinGecko market data at its core.**
3. **Solana as the backbone.**
4. **Something people would keep on their home screen**, good enough to be on the Solana dApp Store tomorrow.

### Seeker track prizes
- Track total: **$6,250 USDC + 8 Seeker phones + CoinGecko API plans (~$6,192)**.
- **1st:** $3,000 USDC + 3 Seeker phones + Analyst plan.
- **4th and 5th:** 1 Seeker phone + a 6-month API plan each.
- **2nd and 3rd:** the remaining $3,250 USDC and 3 phones. *Confirm the exact split on the listing page.*
- Winners **complete KYC with Solana Mobile** before the USDC is paid.
- Places can go unawarded if entries don't meet the bar.

### Seeker-specific technical requirements
- **Native Android app** built from an **official Solana Mobile template**.
  - No PWAs, no wrapped web apps.
- **The CoinGecko API key must not be in the APK.** Call CoinGecko through **our own backend**.
- **The wallet flow must work when judges install the APK.** If connecting and signing fails, the entry is disqualified.
- You **don't need a Seeker device**: any Android device or emulator with the mock/fake wallet works.
- Judges install the **APK** and run the **connect and sign flow**. The judging focus is on execution.

---

## 3. Rules common to all tracks

### Judging criteria (the same five in every track)
1. **Usefulness** to a specific user.
2. **CoinGecko data drives the product.** It's core, not decoration.
3. **End-to-end execution**, runnable from the README.
4. **Meaningful Solana integration.**
5. **Design + a clear 3-minute demo story.**

### Eligibility
- The project must be **built during the hackathon** (from 1 Dec).
  - An existing project can enter only with a **new, separate feature built from 1 Dec**.
- **One project per track.** A team can enter several tracks with **different** projects.
- **CoinGecko must be core**, and the project **must use Solana**. Onchain data or a wallet connection counts.

### Gets an entry excluded from prizes
- Slides or mockups without a working build.
- A token mention of CoinGecko without real API use.
- A **CoinGecko Builder Kit recipe with only a new skin**.
- **Leaked API keys** (disqualifying).
- **Fabricated results.**
- The same project entered in several tracks.

### Attribution (required)
Every screen that shows CoinGecko data must display: **"Data by Coingecko API"** (link to coingecko.com/api).

---

## 4. Submission requirements checklist

Submit on Superteam Earn (Seeker listing) before **15 Dec 23:59 UTC**.

- [ ] **Live app / demo link.** For Seeker: an **APK download link** (GitHub Release) and the backend URL.
- [ ] **Public GitHub repo.**
- [ ] **Demo video, maximum 3 minutes.**
- [ ] **README** containing:
  - [ ] Setup steps (runnable end to end)
  - [ ] `.env.example` (no real keys)
  - [ ] Section **"How Coingecko API is used"**
  - [ ] Section **"How Solana is used"**
  - [ ] **2–4 screenshots or GIFs**
- [ ] "Data by Coingecko API" attribution on every screen with CoinGecko data.
- [ ] No API keys in the repo, the APK or the git history.
- [ ] Wallet connect + sign works on a **clean emulator with the mock wallet**.
- [ ] Backend stays **online through judging** (until at least 22 Dec).

---

## 5. The idea: Fairshare

### One-liner
**Fairshare turns the brands you use into stocks you own.** Snap a product, get a fair-price verdict on that company's tokenized stock on Solana, and build a weekly habit of owning it. Fairshare never buys at the markup.

### Pitch (30 seconds)
> Stash proved people want to own the brands they use: over 100 million pieces of stock rewarded for everyday spending. But it only works with a US bank card. For the billions of people outside the US, tokenized stocks on Solana now make it possible. These markets are thin, though: Starbucks' Ondo token has just 26 holders. Buying at the wrong time means paying a premium. Fairshare lets you point your phone at the things you use, see a fair-price verdict built on CoinGecko data, and own a piece every week through a Fair SIP that only buys at fair prices.

### Taglines
- Main: ***"Snap what you use. Own a piece of it every week, never at the markup."***
- Alternative: ***"Stock-back for the rest of the world: own the brands you use, priced fair every time."*** *(Don't use "Stock-Back" as a product name; it's Stash's registered trademark.)*

### Target user
First-time investors in **emerging markets** (non-US) who hold stablecoins (USDC) and want US stock exposure. They know the brands in their daily lives, but not tickers, issuers or premiums.

### What makes it unique
1. **Discovery through the camera.** Nobody maps "things I use" to tokenized stocks.
2. **A fair-price engine across issuers.** It compares xStocks and Ondo versions of the same stock against a market-hours reference price, plus price impact and thin-market checks.
3. **The habit.** A weekly Fair SIP with measurable "saved by Fairshare" numbers, rather than a one-off trading tool.

---

## 6. Problem and validation research

### 6.1 "Own what you use" is a proven behaviour (web2)
- **Stash Stock-Back:** buy at Amazon and earn AMZN stock; eat at McDonald's and earn MCD. Users earned more than **500,000 Stock-Back rewards in the first couple of weeks** after launch, and Stash reports **100M+ pieces of stock rewarded**.
- **Bumped:** fractional shares rewarded for spending at the brands you pick. In its beta research, **89% of sign-ups preferred ownership** over points.
- **Academic evidence:** an **NBER study** (Medina, Mittal, Pagel, 2021) using Bumped data found that people who received stock in a brand **increased their weekly spending at it by 100%**, with loyalty as the main reason.
- **The gap:** Stash and Bumped need **US bank cards and US brokerage accounts**. Nobody offers this to non-US users.

### 6.2 Tokenized stocks on Solana are real and growing
- Tokenized stocks are aimed mainly at **non-US investors** and trade on **weekends and holidays**.
- Users mostly **hold**: in Binance's first week of stock trading, **70% of users held their stocks**, and **93% of new users came from emerging markets**.
- Solana handled **~95% of global onchain equity DEX trading in Q2 2026**. The value of tokenized stocks on Solana grew from **$684M (Sep 2026) to $1.22B (19 Nov 2026)**.
- **Ondo Global Markets** launched on Solana on **21 Jan 2026** with 200+ tokenized US stocks and ETFs, available through **Jupiter**.
  - Tokens are backed 1:1 and can be minted and redeemed **24/5** (Sun 8 PM ET to Fri 7:59 PM ET).
  - They are **total-return** trackers: **dividends are reinvested**.
  - Restricted to **non-US** investors.
- **xStocks** (Backed) are on Solana as **Token-2022** tokens.
- **Everyday brands exist onchain:** Ondo has KOON (Coca-Cola), MCDON (McDonald's), SBUXon (Starbucks), NKEon (Nike), PEPON (PepsiCo), HOODon (Robinhood) and others. xStocks covers big names (TSLAx, NVDAx, AAPLx, etc.).

### 6.3 The fair-price problem (why the engine matters)
- **Weekend drift:** when US markets are closed, arbitrage can't pull token prices back to the real stock, so they drift.
- **Premiums observed:** reports of AAPLX at a **12% premium** and AMZNX at **4× Amazon's price**. *These came from certain platforms, not necessarily Solana pools. **Do not use them in the pitch unless our own Day-1 measurement confirms them on Solana.***
- **Price impact:** a six-figure trade on Jupiter can lose 1%+ to price impact.
- **IMF:** tokenized stocks are **less liquid** than the real shares and about **1.5× as volatile**.
- **Consumer-brand tokens are thin:** SBUXon has about **$1.7M total value and 26 holders**. Thin markets have the biggest premiums and the most price impact, **so fair buying matters most for exactly the brands people use**.
- **Confusion:** the same company can have several tokens (e.g. AAPLx vs AAPLon). They have different issuers, liquidity and dividend handling.

### 6.4 Honest framing
- Stash and Bumped gave **free** stock, paid for by brands or fees. **Fairshare is funded by the user.** Its value is **discovery + habit + fair pricing**, not free money.
- A weekend premium is **not always wrong**: it can reflect real news. Fairshare **informs**; the user decides.

---

## 7. Product spec: features and screens

### 7.1 Core user flow
```
Onboarding → Eligibility check (non-US) → Connect wallet (MWA)
   → Snap / Scan receipt / Search
   → Brand match → Fair verdict (all tokenized versions)
   → "Add $X/week" → Basket
   → Weekly fair buy (Trigger or push-to-sign) → Push "Bought at fair price, saved $Y"
   → Home-screen widget + Portfolio (fair value) + "Saved by Fairshare"
```

### 7.2 Feature list and priority

| # | Feature | Priority | Notes |
|---|---|---|---|
| F1 | **Snap to own (camera)** | MUST | Photo → backend vision → brand candidates → confirm |
| F2 | **Fair verdict screen** | MUST | All tokenized versions; premium, impact, liquidity, holders, dividend style, market status; one verdict |
| F3 | **Weekly basket** | MUST | Add brand with a weekly USD amount; edit and remove |
| F4 | **Fair buy execution** | MUST | Jupiter swap (push-to-sign) for all; Jupiter Trigger for xStocks if Day-1 tests pass |
| F5 | **Push notifications** | MUST | Buy prompts, fills, "saved" summaries |
| F6 | **Portfolio at fair value + "saved"** | MUST | Holdings valued at the fair reference; cumulative savings |
| F7 | **Backtest "what fair buying saves"** | MUST | Works on a judge's emulator with no funds; proof for the demo |
| F8 | **Home-screen widget** | SHOULD | "You own N brands · Saved $X", fair/wait per brand |
| F9 | **Receipt scan (OCR)** | SHOULD | On-device text recognition → merchant names → brands |
| F10 | **Manual search** | MUST (fallback) | Type a brand or ticker |
| F11 | **Test-sign path** | MUST | Sign a message / devnet memo, so judges can test signing without funds |
| F12 | Location nudge | STRETCH | Opt-in nudge in stores you visit often |
| F13 | Android 16 Live Update | STRETCH | ProgressStyle notification while a Trigger order waits |
| F14 | Shareable "brands I own" card | STRETCH | Light social feature |

### 7.3 Screens
1. **Onboarding (3 slides):** "Snap what you use" → "Own a piece every week" → "Never at the markup". Then the eligibility screen: *"Tokenized stocks are not available to US persons. I confirm I am not a US person."* Then connect the wallet.
2. **Home:**
   - big "Snap" button;
   - basket summary;
   - "Saved by Fairshare: $X";
   - next buy time;
   - "Data by Coingecko API" footer.
3. **Camera:** full-screen viewfinder with a shutter; a "Scan receipt" toggle.
4. **Brand match:** *"Looks like **Starbucks**"* with confidence, plus alternatives and "Search instead".
5. **Fair verdict:**
   - a card per tokenized version (issuer, symbol, price);
   - premium vs reference (colour-coded);
   - price impact for the chosen amount;
   - liquidity (USD) and holder count;
   - dividend style;
   - market status (open / closed / weekend);
   - verdict banner: 🟢 Fair / 🟡 Caution / 🔴 Wait, with a one-line reason;
   - CTA: "Add $5/week".
6. **Basket:** a list of brands with weekly amounts, the next buy time and a fair/wait status.
7. **Buy confirmation:** a quote summary, then MWA sign.
8. **Portfolio:**
   - holdings (correct Token-2022 scaled UI amounts for xStocks);
   - fair value vs "sell now" value;
   - "Saved by Fairshare";
   - buy history.
9. **Proof / backtest:** a chart comparing naive vs fair buying over 26 weeks for a brand or basket, with the dollar amount saved.
10. **Settings:**
    - premium tolerance band (default 0.5%);
    - max price impact (default 0.5%);
    - buy day and time;
    - notifications;
    - test-sign;
    - disclaimers.

### 7.4 Copy rules
- Never say "safe", "guaranteed" or "always cheaper". Say "fair price window" and "estimated saving".
- Always show the **issuer** and **"Not available to US persons"** on buy screens.
- Show the custody note on Trigger orders: *"While waiting, funds sit in Jupiter's order vault. When filled, tokens arrive in your wallet."*

---

## 8. Why this fits the track and past winners

### Fit against the brief
| Brief | Fairshare |
|---|---|
| Native Android for Seeker | Expo dev build from the official Solana Mobile template |
| Only makes sense on a phone | **Camera** (snap products, scan receipts), **push**, **home-screen widget**, Seed Vault signing, (location) |
| CoinGecko at the core | RWA endpoints, onchain pools, liquidity and holders, OHLCV history, WebSocket |
| Solana as the backbone | Jupiter Swap + Trigger, MWA, Token-2022 handling |
| Keep on the home screen | "Brands you own / saved" widget |
| On the dApp Store tomorrow | A consumer product with a proven web2 model |

### Patterns from past winners
- **Solana Mobile hackathon (CLOCK IN):** the top 3 (Sprouts, Vanna, Glyf) each moved a **money habit people already have** onchain (savings, lending, payments). Judges included Anatoly Yakovenko and Mert (Helius). They scored **stickiness, UX, innovation and presentation**.
  → **Fair SIP is a habit; the widget and weekly pushes give stickiness.**
- **MONOLITH (Solana Mobile):** winners came from consumer finance, mobile-native social, AI agents, games and prediction markets.
- **Colosseum:** judges want **a real problem for real users**.
  → **Validated by Stash, Bumped and NBER; measured premiums.**
- **CoinGecko's featured customers:** tax/accounting, portfolio, onchain banking, security. These are **useful, data-heavy** products.
- **Common criticism of crypto consumer apps:** too much trading and speculation.
  → **Fairshare is about owning, not trading.**

---

## 9. System architecture

```
┌───────────────────────── Android (Seeker / emulator) ─────────────────────────┐
│  Expo dev build (expo-kit-minimal template, React Native, Solana Kit)          │
│  ├─ expo-camera ──► photo (JPEG, resized) ───────────┐                        │
│  ├─ ML Kit text recognition (receipts, on-device)    │                        │
│  ├─ MWA (Mobile Wallet Adapter) ──► Seed Vault / Mock wallet (sign tx/msg)    │
│  ├─ expo-notifications (push token → backend)        │                        │
│  └─ Android widget (react-native-android-widget)     │                        │
└──────────────────────────────────────────────────────┼────────────────────────┘
                                                       │ HTTPS (no secrets in app)
┌──────────────────────────── Backend (Node + Hono) ───▼────────────────────────┐
│  /snap        → Vision model (brand detection) → brand table lookup          │
│  /verdict     → Fair-price engine                                             │
│                   ├─ CoinGecko RWA (+ tokens) / coins / onchain pools / OHLCV │
│                   └─ Jupiter quote (price impact at user's amount)            │
│  /backtest    → CoinGecko history (cached) → naive vs fair simulation         │
│  /basket, /portfolio, /push/register                                          │
│  /orders/prepare-swap   → Jupiter Swap API → unsigned tx (base64) → app signs │
│  /orders/trigger/*      → Jupiter Trigger V2 (xStocks, if supported)          │
│  Scheduler (cron)       → weekly fair-buy evaluation → Expo push              │
│  Cache (in-memory/SQLite) + rate limiter for CoinGecko                        │
│  DB: SQLite (users, basket, buys, brands)                                     │
└───────────────────────────────────────────────────────────────────────────────┘
        │                      │                         │
   CoinGecko Pro API      Jupiter APIs               Solana RPC (Helius/public)
   (+ WebSocket)          (Swap, Trigger V2)         (balances, Token-2022 mint data)
```

**Principles**
- **No secrets in the APK.** Every CoinGecko, Jupiter and vision call goes through the backend.
- **Non-custodial swaps.** The backend builds unsigned transactions; the app signs with MWA and sends them.
- **Cache aggressively.** RWA lists, brand mappings and OHLCV history are cached, which protects CoinGecko rate limits and keeps the demo fast.

---

## 10. Tech stack

| Layer | Choice | Notes |
|---|---|---|
| Mobile | **Expo + React Native (TypeScript)** | `npx create-solana-dapp@latest fairshare --template expo-kit-minimal` (official template with Seeker Connect) |
| Alt template | `yarn create expo-app --template @solana-mobile/solana-mobile-expo-template` | Fallback official template |
| Build | **Expo development build** (NOT Expo Go) | MWA native module won't link in Expo Go |
| Wallet | **Mobile Wallet Adapter** (`@solana-mobile/mobile-wallet-adapter-protocol(-web3js)`) | Seed Vault on Seeker; **Mock MWA Wallet** on emulator (install and open it once) |
| Solana SDK | Solana Kit (`@solana/kit`) as in the template; `@solana-program/token-2022` for Token-2022 helpers | Scaled UI amount conversions |
| Camera | `expo-camera` | Capture → resize → upload |
| OCR | `@react-native-ml-kit/text-recognition` (on-device) | Needs a dev build; fallback = send the image to the backend vision model |
| Push | `expo-notifications` + Expo Push Service | Android needs FCM credentials (`google-services.json`) |
| Widget | `react-native-android-widget` (Expo config plugin) | **Verify Expo SDK compatibility on Day 1** |
| Backend | **Node 20+, Hono**, TypeScript | Deploy on Railway / Fly.io / Render (must stay up through 22 Dec) |
| DB | SQLite (better-sqlite3 or Drizzle) | Simple, file-based |
| Scheduler | node-cron (in-process) | Weekly buy evaluation, history refresh |
| Vision | Any multimodal LLM API (provider of choice) | Prompt returns JSON `{brands:[{name,confidence}]}` |
| Market data | **CoinGecko Pro API (Analyst key)** + WebSocket | Base `https://pro-api.coingecko.com/api/v3`, header `x-cg-pro-api-key` |
| Swaps | **Jupiter Swap API** | `https://lite-api.jup.ag/swap/v1/quote`, `/swap` (or `api.jup.ag` with key) |
| Limit orders | **Jupiter Trigger API V2** | `https://api.jup.ag/trigger/v2`, needs `x-api-key` + JWT |
| RPC | Helius (free tier) or public mainnet RPC | Mint/extension reads, balances, send tx |
| Optional reference | Finnhub free tier (~60 calls/min, real-time US quotes) | Only as a live market-hours cross-check; not for history |

---

## 11. CoinGecko API integration

**Base URL (paid / Analyst):** `https://pro-api.coingecko.com/api/v3`
**Auth:** header `x-cg-pro-api-key: <KEY>` (or query `x_cg_pro_api_key`).
**WebSocket:** `wss://stream.coingecko.com/v1`, channels `CGSimplePrice`, `OnchainOHLCV`, `OnchainTrade` (paid tier).

### 11.1 Endpoints used, and why

| Purpose | Endpoint | Key params / fields | Tier |
|---|---|---|---|
| List tokenized stocks | `GET /rwas/list` | `asset_type=stock` | Demo+ |
| Market overview | `GET /rwas/markets` | `asset_type=stock`, `ids`, `issuer`, `order`, `per_page` (≤250), `price_change_percentage` → `tokenized_market_data.current_price`, `market_cap`, `total_volume`, `price_change_percentage_*_in_currency` | Demo+ |
| **All tokenized versions of a company** | `GET /rwas/{rwa_id}` | `tokens=true`, `tokenized_market_data=true` → `tokens[]`: `id` (usable as a coin ID), `symbol`, `name`, `platforms` (chain → contract address, e.g. `solana`), `issuer_details` (`id`, `name`) | Demo+ |
| Per-venue price, liquidity, spread | `GET /rwas/{rwa_id}/tickers` | `order`, `depth`, `exchange_ids`, `dex_pair_format` → `market.name`, `converted_last.usd`, `converted_volume.usd`, `bid_ask_spread_percentage` | **Paid** |
| RWA price history | `GET /rwas/{rwa_id}/market_chart` | `days` → `tokenized_prices` (aggregated across issuers) | **Paid** (Analyst = full range) |
| Issuer info | `GET /rwas/issuers/{issuer_id}` | `name`, `tokens`, `market_cap` | ? |
| Category discovery | `GET /coins/categories/list` | IDs: `xstocks-ecosystem`, `tokenized-stock`, Ondo category (e.g. `ondo-tokenized-assets`) | Demo+ |
| Category markets | `GET /coins/markets` | `vs_currency=usd`, `category=…` | Demo+ |
| Per-token detail and Solana address | `GET /coins/{id}` | `detail_platforms.solana.contract_address` | Demo+ |
| Per-token history (per issuer) | `GET /coins/{id}/market_chart` / `/market_chart/range` | `vs_currency=usd`, `days` or `from`/`to` | Demo+ (365 d) / Analyst full |
| **Solana pools for a token** | `GET /onchain/networks/solana/tokens/{token_address}/pools` | liquidity (`reserve_in_usd`), volume, price, DEX | Demo+ |
| Token onchain info (holders) | `GET /onchain/networks/solana/tokens/{token_address}/info` | holder count and distribution | Demo+ (top holders/charts = paid) |
| Onchain token price | `GET /onchain/simple/networks/solana/token_price/{addresses}` | comma-separated addresses | Demo+ |
| **Pool OHLCV (reference and backtest)** | `GET /onchain/networks/solana/pools/{pool_address}/ohlcv/{timeframe}` | `timeframe` = `minute`/`hour`/`day`, `aggregate`, `before_timestamp`, `limit` | Demo+ |
| Token-address OHLCV | `/onchain/networks/solana/tokens/{token_address}/ohlcv/{timeframe}` | | **Paid** (Analyst) |
| Pool trades | `/onchain/networks/solana/pools/{pool_address}/trades` | recent trades | Analyst+ |
| Live prices | WebSocket `CGSimplePrice` / `OnchainOHLCV` / `OnchainTrade` | | **Paid** |
| News context (optional) | News endpoint, *if available on the key* | Used to explain a premium | **Verify** |

### 11.2 Important limitations (verified from the docs)
- **CoinGecko does NOT provide the real stock's price** (NYSE/Nasdaq spot) for tokenized equities.
  - `tokenized_market_data` reflects **the onchain tokenized market only**.
  - There is **no premium/discount field**.
  - CoinGecko's own guide says equities need an **outside reference** (e.g. Finnhub).
  → **Our design uses a market-hours reference computed from CoinGecko OHLCV** (§13), so CoinGecko stays the source of truth.
- `/rwas/{id}` returns **no per-token price**. Get per-token prices through the coin ID (`/coins/{id}`, `/coins/markets?ids=`) or onchain (`/onchain/simple/.../token_price`).
- `/rwas/markets` has **no per-issuer breakdown** (`issuer` is only a filter).

### 11.3 Usage hygiene
- Cache: the RWA list and brand mappings (24h), token pools (1h), OHLCV history (6h), verdict inputs (30–60s).
- Respect rate limits with a token-bucket limiter in the backend proxy.
- Show "Data by Coingecko API" on: verdict, portfolio, backtest, basket, widget (where data is shown).

---

## 12. Solana and Jupiter integration

### 12.1 Wallet (MWA)
- Connect through **Mobile Wallet Adapter** (`transact(...)` → `authorize` → `signTransactions` / `signAndSendTransactions` / `signMessages`).
- **On Seeker:** Seed Vault. **On the emulator:** the **Mock MWA Wallet** (install it and open it once before connecting).
- **Test-sign path (F11):** `signMessages("Fairshare test signature <timestamp>")`, plus an optional devnet memo transaction. This lets judges with an empty mock wallet complete the sign flow.

### 12.2 Market buys: Jupiter Swap API (all issuers)
1. `GET https://lite-api.jup.ag/swap/v1/quote?inputMint=<USDC>&outputMint=<stockMint>&amount=<usdcBaseUnits>&slippageBps=50&maxAccounts=33`
   - **`maxAccounts=33` is required for Ondo tokens** (multi-hop routes through Manifest, Meteora DLMM or Raydium CLMM).
   - The response includes `priceImpactPct` and `outAmount`, used in the verdict.
2. `POST https://lite-api.jup.ag/swap/v1/swap` with `{quoteResponse, userPublicKey, wrapAndUnwrapSol:true, dynamicComputeUnitLimit:true, prioritizationFeeLamports:"auto"}` → `swapTransaction` (base64).
3. The app deserializes it and signs with MWA, then it is sent (by the wallet or the app) and confirmed through RPC.

### 12.3 Patient buys: Jupiter Trigger API V2 (xStocks, if Day-1 test passes)
- **Base URL:** `https://api.jup.ag/trigger/v2`. Every call needs an **`x-api-key`** (get one at portal.jup.ag). Authenticated calls also need **`Authorization: Bearer <JWT>`** (see the Jupiter "authentication" doc; the user signs to get the JWT).
- **Flow:**
  1. Register a vault: `/vault/register` (first time).
  2. Deposit: the user signs the deposit transaction.
  3. `POST /orders/price` with `orderType: "single"`, `depositRequestId`, `depositSignedTx`, `userPubkey`, `inputMint`, `outputMint`, `triggerMint`, `triggerPriceUsd`, direction "buy below".
- **Facts that shape the design:**
  - **Minimum $10** per price order (DCA: ≥$10 per round, ≥2 rounds).
  - **Token-2022 supported, except** mints with **transfer-fee** or **transfer-hook** extensions (unless whitelisted).
    - **xStocks** use permanent delegate, pausable and scaled UI amount (no transfer hook), so they **should work**.
    - **Ondo** is designed around transfer hooks for compliance, so it is **likely unsupported** and **must be tested**.
  - **Custodial vault (Privy):** deposits sit in Jupiter's vault, not an account the user owns.
  - **Orders keep executing after the JWT expires**; the JWT is only needed to create, edit or cancel.
  - **Expiry:** expired orders exist, but how to set an expiry isn't documented. **Implement the expiry in the app:** at the deadline, push "tap to cancel" (two-step cancel/withdraw).
  - **Triggers use Jupiter's USD price** of the trigger mint. We set `triggerPriceUsd = reference × (1 + band)` when placing the order.
  - The docs say integrator fees aren't supported in V2. We don't need them.

### 12.4 Token-2022 handling
- **xStocks have the Scaled UI Amount extension** (the multiplier changes for splits and dividends). **Always convert** raw amounts with the mint's current multiplier (`amount_to_ui_amount` / helpers in `@solana-program/token-2022`) before showing balances or computing value.
- xStocks also have **permanent delegate** and **pausable**. Show issuer controls in the verdict's "About this token" section.
- **Transfer hooks (Ondo):** if one appears, our swap still goes through Jupiter (which resolves hook accounts). If the hook blocks wallets that aren't eligible, show Ondo for comparison only.

### 12.5 Key mints
- USDC: `EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v`
- TSLAx (xStocks): `XsDoVfqeBukxuZHWhdvWHBhgEHjGNst4MLodqsJHzoB`
- NVDAx (xStocks): `Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh`
- TSLAx/USDC pool: `8aDaBQkTrS6HVMjyc6EZebgdiaXhLYGriDWKWWp1NpFF`
- Ondo mints: fetch from CoinGecko (`/rwas/{id}?tokens=true` → `platforms.solana`) or the Jupiter Ondo screener (https://jup.ag/tokens/ondo). **Never hard-code an unverified mint.**

---

## 13. The fair-price engine (core logic)

### 13.1 Definitions
- **US regular session:** 09:30–16:00 America/New_York, Mon–Fri, excluding US market holidays (hard-code the 2026 holiday list).
- **Reference price `R`:** the **last token price recorded during the most recent regular session**, from CoinGecko pool OHLCV (hourly/minute candles), for the **most liquid pool of that token**. Reasoning: during market hours, mint/redeem arbitrage keeps the token close to the real stock.
  - *Optional cross-check:* a Finnhub real-time quote during market hours. Not used for history.
- **Current price `P`:** the onchain price (CoinGecko onchain token price / WebSocket), plus the **effective price** from a Jupiter quote at the user's amount.
- **Premium:** `prem = (P_eff − R) / R`.
- **Price impact:** `impact = quote.priceImpactPct` (Jupiter) at the user's USD amount.
- **Thin-market flags:**
  - `liquidityUSD` (sum of `reserve_in_usd` across the token's pools) below **$250k** → `THIN`;
  - holders below **100** → `FEW_HOLDERS`.
  - *(Tune after the Day-1 data.)*
- **Market status:** `OPEN` / `PRE_POST` / `CLOSED_OVERNIGHT` / `WEEKEND` / `HOLIDAY`.

### 13.2 Verdict rules (defaults; user can tune band and impact)
```
band = 0.5%  (user setting)
maxImpact = 0.5% (user setting)

if |prem| <= band and impact <= maxImpact            → 🟢 FAIR   "Fair price now"
elif prem > band and market != OPEN                  → 🔴 WAIT   "+x% above Friday's market-hours price. Markets reopen in Hh Mm."
elif prem > band and market == OPEN                  → 🟡 CAUTION "+x% above reference during market hours — unusual; check news"
elif impact > maxImpact                              → 🟡 CAUTION "Thin market: buying $A moves price y%. Try ≤ $B."
if THIN or FEW_HOLDERS                               → add badge "Thin market (N holders)" + cap suggested buy size
```
- **News context:** if `|prem| > band` while the market is closed, show the price change since the close and (if available) news headlines: *"May reflect news: …"*. **Never say "overpriced"**; say "above market-hours price".

### 13.3 Choosing between issuers
For a company with several tokens (e.g. AAPLx vs AAPLon), score each one:
```
score = 0.5*(1 - min(|prem|/2%,1)) + 0.3*(1 - min(impact/1%,1)) + 0.2*liquidityScore
```
Recommend the highest score. Show the **dividend style** as a factor the user can see (Ondo: dividends reinvested, total return; xStocks: adjusted through the scaled UI multiplier).

### 13.4 Output object (backend → app)
```json
{
  "rwaId": "starbucks",
  "brand": "Starbucks",
  "amountUsd": 5,
  "marketStatus": "WEEKEND",
  "reopensAt": "2026-12-14T14:30:00Z",
  "reference": { "price": 97.10, "at": "2026-12-11T20:59:00Z", "source": "coingecko_onchain_ohlcv" },
  "tokens": [
    {
      "issuer": "Ondo", "symbol": "SBUXon", "mint": "…", "coinId": "starbucks-ondo-tokenized-stock",
      "price": 97.95, "effPrice": 98.02, "premiumPct": 0.95, "impactPct": 0.07,
      "liquidityUsd": 180000, "holders": 26, "flags": ["THIN","FEW_HOLDERS"],
      "dividendStyle": "reinvested", "triggerSupported": false, "score": 0.61
    }
  ],
  "verdict": { "level": "WAIT", "text": "+0.95% above Friday's market-hours price. Markets reopen in 38h.", "recommendedMint": "…", "maxSuggestedUsd": 10 },
  "attribution": "Data by Coingecko API"
}
```

---

## 14. Snap to own: camera, receipts, brand mapping

### 14.1 Camera pipeline
1. `expo-camera` captures the photo, resized to ~768px on the long edge, JPEG quality 0.7.
2. `POST /snap` (multipart) → the backend calls a **vision model** with a strict prompt:
   > "Identify consumer brands/companies visible (logos, packaging, storefronts, devices). Return JSON only: {"brands":[{"name":string,"confidence":0-1}]}. Max 3. If none, return empty list."
3. The backend normalizes names → looks them up in the **brand table** (aliases, fuzzy match) → returns candidates with `rwaId` and the available tokens.
4. The app shows *"Looks like **Starbucks**"* plus alternatives. **The user confirms before anything else happens.**

### 14.2 Receipt pipeline (F9)
- On-device **ML Kit text recognition** → lines → merchant-name heuristics (top lines, known-alias matching) → brand table.
- Fallback: send the image to `/snap?mode=receipt` (the vision model reads the merchants).

### 14.3 Brand table (`server/data/brands.json`)
A curated list of the **consumer brands that have tokenized stocks on Solana** (Ondo + xStocks). Build it on Day 1 from CoinGecko `/rwas/list?asset_type=stock` plus the categories. **Only include brands with a Solana mint.**
```json
{
  "brand": "Starbucks",
  "aliases": ["starbucks", "sbux", "starbucks coffee"],
  "ticker": "SBUX",
  "rwaId": "starbucks",
  "subBrands": [],
  "tokens": [
    { "issuer": "Ondo", "symbol": "SBUXon", "coinId": "starbucks-ondo-tokenized-stock", "solanaMint": "<from CoinGecko>" }
  ]
}
```
**Sub-brand mapping** makes snapping much more useful:
- Whole Foods → Amazon (AMZN)
- Instagram / WhatsApp → Meta
- YouTube → Alphabet
- Sprite / Fanta → Coca-Cola
- Lay's / Doritos → PepsiCo
- iPhone / AirPods → Apple
- Model 3 → Tesla

Start with ~40–60 brands people recognize globally, and grow the list if time allows.

### 14.4 Privacy
- Images are processed and **not stored**. Delete them after inference; log only the brand matched.
- No location is stored unless the location stretch feature is enabled (opt-in).

---

## 15. Fair SIP: scheduler and execution

### 15.1 Basket
- Item: `{ brand, rwaId, preferredMint (or "auto"), weeklyUsd }`.
- **Minimum:** for Trigger, **$10** per order. For swap-based buys, no hard minimum, but suggest ≥ $5.
- **Batching:** if a brand's weekly amount is under $10 and Trigger is used, accumulate it until it reaches $10.

### 15.2 Weekly cycle (non-custodial v1)
1. **Buy day/time** (user setting; default Tuesday 20:30 IST ≈ market hours).
2. The scheduler evaluates each basket item with the fair engine:
   - 🟢 **FAIR** → push: *"Fair price now: buy $5 of Starbucks?"* → tap → the app requests `/orders/prepare-swap` → MWA sign → confirm → record the buy.
   - 🔴 **WAIT / 🟡** → re-evaluate every 30 min within a window of up to 72h. **Or**, for xStocks with Trigger support, offer a **Patient Buy**: a Trigger order at `R × (1 + band)` with an in-app expiry. It fills while the phone is off.
3. On fill/confirm: a push notification, *"Bought $5 of SBUXon at fair price. Saved ~$0.18 vs buying at the weekend premium."*
4. **Saving per buy** = `(naivePrice − execPrice) × qty`, where `naivePrice` = the price at the moment the user *would* have bought (the first evaluation time of the cycle). Store both prices; **never invent savings**.

### 15.3 Honest limitations (show in the app)
- In v1, each swap buy requires the user's tap and signature (non-custodial).
- Trigger orders pre-fund Jupiter's vault (custodial while waiting).

---

## 16. Backtest: "saved by Fairshare"

**Purpose:** prove the value with real CoinGecko history. It works on any emulator without funds.

**Method (per brand token, last 26 weeks):**
- Data: hourly pool OHLCV (CoinGecko onchain) for the token's main pool.
- **Naive strategy:** buy $X every week at a fixed "impulse" time. Default: **Sunday 12:00 UTC** (weekend), and also test a random time per week, reporting the average over 100 random seeds.
- **Fair strategy:** each week, from the same start time, buy at the first hour where the premium vs the reference is within the band (or at the market open if none), within 72h.
- Output: total units bought, average cost, **% and $ saved**, a chart of the weekly premium.
- **Use costs only; no profit claims.** Label it: *"Historical simulation using CoinGecko onchain data. Not a guarantee."*
- Cache the results.
- **Report what the data says.** If the saving is small for a liquid name, say so. The thin consumer names are where it matters.

---

## 17. Data model

```sql
-- users
CREATE TABLE users (
  wallet TEXT PRIMARY KEY,
  push_token TEXT,
  eligibility_ack_at INTEGER,          -- unix ts
  band_bps INTEGER DEFAULT 50,
  max_impact_bps INTEGER DEFAULT 50,
  buy_dow INTEGER DEFAULT 2,           -- 0=Sun
  buy_time_utc TEXT DEFAULT '15:00',
  created_at INTEGER
);

-- basket items
CREATE TABLE basket_items (
  id INTEGER PRIMARY KEY,
  wallet TEXT REFERENCES users(wallet),
  rwa_id TEXT, brand TEXT,
  preferred_mint TEXT,                  -- NULL = auto
  weekly_usd REAL,
  accumulated_usd REAL DEFAULT 0,       -- for $10 Trigger batching
  active INTEGER DEFAULT 1,
  created_at INTEGER
);

-- buys (history + savings)
CREATE TABLE buys (
  id INTEGER PRIMARY KEY,
  wallet TEXT, rwa_id TEXT, mint TEXT, issuer TEXT,
  usd_in REAL, qty_raw TEXT, qty_ui REAL,
  naive_price REAL, exec_price REAL, ref_price REAL,
  saved_usd REAL,
  method TEXT,                          -- 'swap' | 'trigger'
  tx_sig TEXT, status TEXT,             -- 'pending'|'confirmed'|'failed'|'expired'
  created_at INTEGER
);

-- trigger orders
CREATE TABLE trigger_orders (
  id TEXT PRIMARY KEY, wallet TEXT, mint TEXT,
  trigger_price_usd REAL, usd_in REAL,
  expires_at INTEGER, status TEXT, created_at INTEGER
);

-- brands (loaded from brands.json at boot)
```

---

## 18. Backend API contract

All responses are JSON and include `"attribution":"Data by Coingecko API"` when CoinGecko data is present.

| Method | Path | Body / Query | Returns |
|---|---|---|---|
| GET | `/health` | | `{ok, version}` |
| POST | `/snap` | multipart `image`, `mode=product\|receipt` | `{candidates:[{brand, rwaId, confidence, tokens:[…]}]}` |
| GET | `/brands/search` | `q` | `[{brand, rwaId, ticker}]` |
| GET | `/verdict/:rwaId` | `amountUsd`, `wallet?` | Verdict object (§13.4) |
| GET | `/backtest/:rwaId` | `weeklyUsd`, `weeks=26` | `{naive:{avgCost,units}, fair:{avgCost,units}, savedUsd, savedPct, series:[…]}` |
| POST | `/users` | `{wallet, pushToken, eligibilityAck}` | `{ok}` |
| GET/POST/DELETE | `/basket` | `{wallet, rwaId, weeklyUsd, preferredMint?}` | basket |
| GET | `/portfolio/:wallet` | | holdings (scaled UI amounts), fair value, sell-now value, `savedTotalUsd`, buys |
| POST | `/orders/prepare-swap` | `{wallet, mint, amountUsd}` | `{swapTransaction(base64), quote, naivePrice, refPrice}` |
| POST | `/orders/confirm` | `{wallet, txSig, …}` | records the buy, computes the saving |
| POST | `/orders/trigger/prepare` | `{wallet, mint, amountUsd, bandBps, expiresAt}` | deposit tx to sign, etc. (Trigger V2 flow) |
| POST | `/orders/trigger/submit` | signed deposit + params | `{orderId}` |
| POST | `/orders/trigger/cancel` | `{orderId}` | tx(s) to sign (two-step) |
| POST | `/push/register` | `{wallet, pushToken}` | `{ok}` |

**Security:** a rate limit per IP and wallet; image size limit (≤2 MB); no keys in responses; CORS locked to the app (or none, since it's mobile only).

---

## 19. Repository structure

```
fairshare/
├─ app/                         # Expo (from expo-kit-minimal template)
│  ├─ app/                      # file-based routes
│  │  ├─ (onboarding)/
│  │  ├─ index.tsx              # Home
│  │  ├─ snap.tsx               # Camera
│  │  ├─ match.tsx              # Brand match
│  │  ├─ verdict/[rwaId].tsx
│  │  ├─ basket.tsx
│  │  ├─ portfolio.tsx
│  │  ├─ proof/[rwaId].tsx      # Backtest
│  │  └─ settings.tsx
│  ├─ components/               # VerdictCard, Attribution, PremiumBadge, …
│  ├─ lib/
│  │  ├─ api.ts                 # backend client
│  │  ├─ mwa.ts                 # connect/sign helpers, test-sign
│  │  ├─ token2022.ts           # scaled UI amount helpers
│  │  └─ push.ts
│  ├─ widget/                   # Android widget
│  ├─ app.json / app.config.ts  # plugins: camera, notifications, widget, ML Kit
│  └─ eas.json
├─ server/
│  ├─ src/
│  │  ├─ index.ts               # Hono app
│  │  ├─ routes/                # snap, verdict, backtest, basket, orders, portfolio, push
│  │  ├─ services/
│  │  │  ├─ coingecko.ts        # client + cache + rate limit
│  │  │  ├─ jupiter.ts          # swap + trigger v2
│  │  │  ├─ vision.ts
│  │  │  ├─ fairEngine.ts       # §13
│  │  │  ├─ backtest.ts         # §16
│  │  │  ├─ marketHours.ts      # sessions + 2026 holidays
│  │  │  └─ push.ts             # Expo push
│  │  ├─ jobs/scheduler.ts      # weekly cycle
│  │  └─ db/                    # sqlite schema + queries
│  ├─ data/brands.json
│  └─ .env.example
├─ scripts/
│  ├─ day1-feasibility.ts       # §22 checks
│  ├─ measure-premiums.ts       # 15 tokens × 8 weekends
│  └─ build-brand-table.ts      # generate brands.json from CoinGecko
├─ shared/types.ts
├─ docs/                        # this brief, screenshots, architecture.png
└─ README.md
```

---

## 20. Environment variables and secrets

`server/.env.example`
```
PORT=8787
COINGECKO_API_KEY=            # Analyst key from the hackathon form — NEVER commit
COINGECKO_BASE_URL=https://pro-api.coingecko.com/api/v3
COINGECKO_WS_URL=wss://stream.coingecko.com/v1
JUPITER_API_KEY=              # portal.jup.ag (needed for Trigger V2)
JUPITER_SWAP_BASE=https://lite-api.jup.ag/swap/v1
JUPITER_TRIGGER_BASE=https://api.jup.ag/trigger/v2
SOLANA_RPC_URL=               # Helius or other mainnet RPC
VISION_API_KEY=               # multimodal LLM provider key
VISION_MODEL=
EXPO_ACCESS_TOKEN=            # optional, for Expo push security
FINNHUB_API_KEY=              # optional market-hours cross-check
DATABASE_PATH=./fairshare.db
```
`app/.env.example`
```
EXPO_PUBLIC_API_BASE_URL=https://<your-backend>
EXPO_PUBLIC_CLUSTER=mainnet-beta
```
**Rules**
- Only `EXPO_PUBLIC_*` values go in the app, and **none of them are secrets**.
- Add `.env` to `.gitignore` **before the first commit**. Run a secret scan (e.g. `gitleaks`) before making the repo public.

---

## 21. Feasibility findings (verified so far)

| # | Check | Result | Action |
|---|---|---|---|
| 1 | CoinGecko gives the real stock price | ❌ No | Market-hours reference from CoinGecko OHLCV (§13) |
| 2 | All tokenized versions per company | ✅ `/rwas/{id}?tokens=true` | Use it |
| 3 | Price history | ✅ `/rwas/{id}/market_chart` (paid), `/coins/{id}/market_chart`, pool OHLCV | Use it |
| 4 | Liquidity / price impact | ✅ Onchain pools + Jupiter quote | Use it |
| 5 | Live prices | ✅ WebSocket (paid, included with Analyst) | Use it |
| 6 | Trigger supports xStocks | ⚠️ Probably (no transfer hook) | **Test with $10** |
| 7 | Trigger supports Ondo | ⚠️ Risky (transfer hooks) | **Test**; fallback to swap + push |
| 8 | Trigger is self-custody | ❌ Custodial vault (Privy) | Custody note in the UI |
| 9 | Trigger expiry | ⚠️ Not documented | Expiry handled in the app + push to cancel |
| 10 | MWA in Expo | ✅ Official templates; dev build required | Use expo-kit-minimal |
| 11 | Android 16 Live Updates | ⚠️ Needs compile SDK 36 + custom native module | Stretch only |
| 12 | xStocks balances | ⚠️ Scaled UI amount extension | Always convert with the multiplier |
| 13 | Ondo swaps via Jupiter | ✅ Documented (`maxAccounts=33`) | Test into a fresh wallet (hook eligibility) |
| 14 | Consumer brands onchain | ✅ KOON, MCDON, SBUXon, NKEon, PEPON, etc. | Brand table |

---

## 22. Day-1 live tests and the go/no-go rule

Run `scripts/day1-feasibility.ts` with the Analyst key (≈2 hours, ≈$40 at risk).

| # | Test | Pass condition |
|---|---|---|
| T1 | `GET /rwas/list?asset_type=stock` and `/rwas/{id}?tokens=true` for nvidia, apple, starbucks, coca-cola, mcdonalds | Solana `platforms` addresses appear (xStocks and/or Ondo) |
| T2 | `/onchain/networks/solana/tokens/{mint}/pools` for 5 mints | Pools are returned with `reserve_in_usd` |
| T3 | Hourly OHLCV for pool `8aDaBQkTrS6HVMjyc6EZebgdiaXhLYGriDWKWWp1NpFF`, last 4 weekends | Candles cover Sat/Sun, and Fri 16:00 ET is visible |
| T4 | **Premium measurement:** 15 tokens × 8 weekends (`measure-premiums.ts`) | Produces a table: median/p90 weekend premium, weekday premium, impact at $50/$500/$5k |
| T5 | Jupiter swap $5 USDC → NVDAx and $5 USDC → an Ondo token, **from a fresh wallet** | Both confirm. If Ondo fails → hook eligibility issue → Ondo for comparison only. |
| T6 | Trigger V2: $10 buy-below on NVDAx → list → cancel/withdraw | Order created, visible, cancelled |
| T7 | Trigger V2: same with an Ondo token | Accepted or rejected (decides Patient Buy scope) |
| T8 | Emulator: dev build + Mock MWA wallet → connect + `signMessages` | Works |
| T9 | Release APK installs on a clean emulator; camera permission + capture works | Works |
| T10 | Vision model on 10 test photos (Coke, McDonald's bag, iPhone, Nike, Starbucks cup…) | ≥8/10 correct top-1 brand |

### Go/no-go
- **STOP and pick a new idea on Dec 9** if: T1 shows **no Solana addresses** for tokenized stocks, **or** T3 has **no weekend candles**.
- **Change the pitch focus based on T4:**
  - **Liquid names have weekend premium ≥0.5%:** lead with the "weekend markup".
  - **Liquid names are tight:** lead with **thin consumer brands** (where premiums and impact really hurt) and use **measured numbers only**.
- All other failures have fallbacks (§27).

---

## 23. Build plan (Dec 9–15)

| Day | Date | Deliverables |
|---|---|---|
| **D1** | **Tue Dec 9** | Claim the Analyst key (form closes Dec 12). Run T1–T10. Generate `brands.json`. Scaffold the app from the template; MWA connect + test-sign on the emulator; **build a release APK once** to find build problems early. Get the Jupiter API key. |
| D2 | Wed Dec 10 | Backend: Hono skeleton, CoinGecko client + cache + rate limit, market-hours module, **fair engine** (`/verdict`), Jupiter quote integration. Deploy the backend. |
| D3 | Thu Dec 11 | **Snap to own:** camera screen, `/snap` with vision, brand match screen, **verdict screen** with attribution. Manual search fallback. |
| D4 | Fri Dec 12 | Basket + `/basket`, receipt OCR, **backtest** service + proof screen. **Weekend starts in the US at 4 PM ET Fri (2:30 AM IST Sat): start recording live premiums.** |
| D5 | Sat Dec 13 | Execution: `/orders/prepare-swap` → MWA sign → confirm → savings. Trigger V2 Patient Buy for xStocks (if T6 passed). Push notifications (FCM + Expo push). Scheduler. |
| D6 | Sun Dec 14 | Portfolio (scaled UI amounts, fair vs sell-now value), **home-screen widget**, settings, disclaimers, polish. **Clean-emulator test of the release APK.** README + screenshots. |
| D7 | Mon Dec 15 | Record the demo (a weekend premium is visible Sunday; the US market opens Mon 9:30 AM ET = **8:00 PM IST**, so a fill can be captured). Upload the APK to GitHub Releases. **Submit by evening IST.** The hard deadline is 05:29 IST Dec 16, but don't use the buffer. |

**Cut list (if behind schedule), in order:**
1. Location
2. Live Update
3. Widget polish
4. Receipt OCR
5. Trigger (keep swap + push)

**Never cut:** snap → verdict → buy → push → backtest → attribution → working APK.

---

## 24. Testing and judge-proofing

- **The judges' path must work with an empty mock wallet:**
  - snap / search → verdict (no wallet needed);
  - backtest (no funds);
  - connect wallet → **test-sign** (message) succeeds;
  - "Buy" with no USDC shows a clear "Insufficient USDC — here's what would happen" quote preview.
- **Install the release APK on a fresh emulator** (API 34+ with Google Play services for push; also check a device without them, since push may be missing there and the app must not crash).
- Check every screen for **attribution**.
- **Search for secrets** in the repo history and the built APK (`apktool d` + grep for keys).
- **Backend uptime** through 22 Dec: a health check + a free uptime monitor.
- **Error states:** CoinGecko rate-limited → cached data with a "as of HH:MM" label; Jupiter quote fails → "Try again" with no silent failure.
- **Correctness checks:**
  - scaled UI balances match an explorer's display;
  - savings computed only from recorded prices;
  - market-hours handling covers DST and US holidays.

---

## 25. Demo video script (≤ 3:00)

| Time | Visual | Voice-over |
|---|---|---|
| 0:00–0:20 | Title + Stash/Bumped references | "Stash proved people want to own the brands they use: 100M+ stock rewards. But only with a US bank card. Fairshare brings it to everyone else, on Solana." |
| 0:20–0:55 | **Point the Seeker at a Coke bottle** → "Coca-Cola" → verdict card (KOON) | "Snap what you use. CoinGecko data finds every tokenized version and checks if the price is fair right now." |
| 0:55–1:20 | Verdict detail: premium vs market-hours price, impact for $5, liquidity, **26-holder thin-market badge** | "These markets are thin. Buy at the wrong moment and you pay a premium. Fairshare shows you." |
| 1:20–1:45 | Scan a receipt → 3 brands → add to the weekly basket | "Your basket becomes the brands in your life." |
| 1:45–2:15 | Fair buy: push → tap → MWA/Seed Vault sign → "Bought at fair price, saved $0.18" → widget updates | "Every week it buys only in fair windows. Signed on your Seeker." |
| 2:15–2:40 | **Proof screen:** backtest from real CoinGecko history, with **our measured numbers** | "We measured it: here's what fair buying would have saved over 26 weeks." |
| 2:40–3:00 | Architecture slide: CoinGecko RWA + onchain + OHLCV + WebSocket → engine → Jupiter → MWA | "CoinGecko at the core, Solana underneath, built for your phone." |

**Recording tips:**
- Record the camera scene on a real phone if possible; otherwise use the emulator's virtual scene and image injection.
- Use **only measured numbers**.
- Keep the attribution visible.

---

## 26. README template (required sections)

```markdown
# Fairshare — Snap what you use. Own a piece of it every week, never at the markup.

Long Tail Hackathon · Seeker Mobile Apps track · Built Dec 1–15, 2026

## Demo
- Video (≤3 min): <link>
- APK: <GitHub Release link>
- Backend: <url>/health

## What it does
<3–5 lines + 2–4 screenshots/GIFs>

## How Coingecko API is used
- RWA endpoints (/rwas/list, /rwas/{id}?tokens=true, /rwas/markets, /rwas/{id}/tickers, /rwas/{id}/market_chart)
- Onchain: token pools, token info (holders), pool OHLCV, token price
- WebSocket: CGSimplePrice / OnchainOHLCV for live verdicts
- Fair-price engine: market-hours reference from OHLCV, premium, liquidity/holder flags, backtest
- Attribution: "Data by Coingecko API" on every data screen

## How Solana is used
- Mobile Wallet Adapter + Seed Vault signing (test-sign path for judges)
- Jupiter Swap API for fair buys of xStocks / Ondo tokenized stocks (SPL / Token-2022)
- Jupiter Trigger API V2 for patient buys (xStocks)
- Token-2022: scaled UI amount handling for xStocks balances

## Setup
### Backend
cp server/.env.example server/.env   # fill keys
cd server && npm i && npm run dev
### App
cd app && npm i
npx expo prebuild && npx expo run:android   # dev build (not Expo Go)
# Emulator: install & open Mock MWA Wallet once before connecting

## Judge quick path
1. Install APK → Search "Coca-Cola" → verdict
2. Open Proof → backtest
3. Connect wallet (mock) → Settings → Test signature

## Disclaimers
Not available to US persons. Not investment advice. Estimates use CoinGecko data and may differ from execution.
```

---

## 27. Risks, fallbacks, open questions

| Risk | Impact | Fallback |
|---|---|---|
| T4 shows tiny premiums everywhere | The pitch weakens | Lead with thin markets, price impact and issuer choice; if still tiny, **switch ideas on Dec 9** |
| No Solana addresses in the RWA data | Core broken | **Stop**: new idea (go/no-go) |
| Ondo swap blocked by transfer hook | Fewer brands can be bought | Buy only xStocks; show Ondo for comparison |
| Trigger rejects tokens | No Patient Buy | Swap + push-to-sign at fair windows |
| Vision misidentifies brands | Bad UX | A confirm step, alternatives, manual search |
| Widget library incompatible | Lose the home-screen feature | A persistent notification as the "widget", or a minimal native widget |
| Push needs FCM setup | Delay | Set up FCM on D1; local notifications as a fallback |
| CoinGecko rate limits | Slow or blank screens | Caching, request batching, stale-while-revalidate |
| Backend down during judging | Disqualified in practice | Uptime monitor, a free tier that doesn't sleep (or a keep-alive ping) |
| Judge's emulator has no funds | Can't see the buy | Test-sign + quote preview + backtest |
| Eligibility/legal | Reputational | Non-US gate, disclaimers, no "advice" language |

**Open questions to resolve on D1**
- Exact Seeker prize split for 2nd/3rd (listing page).
- Whether the CoinGecko News endpoint is available on the Analyst key.
- Trigger V2: is there an expiry parameter? (Check the create-order API reference.)
- Do Ondo mints on Solana have a transfer-hook extension? (Read the mint extensions over RPC.)

---

## 28. Self-assessment against judging criteria

| Criterion | Target score | How we earn it |
|---|---|---|
| Useful to a specific user | 8–9 | Non-US first-time investors; proven Stash/Bumped behaviour; measured fair-price problem |
| CoinGecko drives the product | 9–10 | RWA, onchain pools, holders, OHLCV, WebSocket. No CoinGecko = no product |
| End-to-end execution | 7–8 | A narrow, working flow with fallbacks; the judge path works without funds |
| Solana integration | 7 | MWA + Seed Vault, Jupiter Swap/Trigger, Token-2022 scaled UI handling |
| Design + 3-min demo | 8–9 | Opens with the "point at a Coke bottle" moment; proof with real data |
| **Track fit (phone-only)** | **9** | Camera + push + widget (+ location) |

---

## 29. Reference: addresses, IDs, URLs

**Hackathon**
- Hackathon: https://superteam.fun/earn/hackathon/long-tail
- Seeker listing: https://superteam.fun/earn/listing/long-tail-seeker-mobile-apps-with-coingecko-data
- Analyst key form (closes Dec 12, 23:59 UTC): https://tally.so/r/4arjxO

**CoinGecko docs**
- RWA by ID: https://docs.coingecko.com/reference/rwas-id
- RWA markets: https://docs.coingecko.com/reference/rwas-markets
- RWA data guide: https://www.coingecko.com/learn/tokenized-rwa-data-api-guide
- Tokenized stocks guide (Solana): https://www.coingecko.com/learn/track-tokenized-stocks-rwa-data
- Ondo category: https://www.coingecko.com/en/categories/ondo-tokenized-assets

**Solana Mobile**
- Expo template: https://solana.com/developers/templates/expo-kit-minimal
- Solana Mobile Expo dApp template: https://docs.solanamobile.com/react-native/expo-dapp-template

**Jupiter**
- Trigger API V2 docs: https://developers.jup.ag/docs/trigger
- Ondo screener: https://jup.ag/tokens/ondo
- Ondo swap guide (Crossmint): https://docs.crossmint.com/wallets/guides/wallet-extensions/swap-ondo

**Solana token extensions**
- Scaled UI amount: https://solana.com/docs/tokens/extensions/scaled-ui-amount
- Transfer hook integration: https://solana.com/docs/tokens/extensions/transfer-hook-integration

**Android**
- Live Updates / ProgressStyle: https://developer.android.com/develop/ui/compose/notifications/live-update

**Mints / IDs**
- USDC `EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v`
- TSLAx `XsDoVfqeBukxuZHWhdvWHBhgEHjGNst4MLodqsJHzoB`
- NVDAx `Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh`
- TSLAx/USDC pool `8aDaBQkTrS6HVMjyc6EZebgdiaXhLYGriDWKWWp1NpFF`
- Ondo coin IDs (CoinGecko):
  - `coca-cola-ondo-tokenized-stock`
  - `mcdonald-s-ondo-tokenized-stock`
  - `starbucks-ondo-tokenized-stock`
  - `nike-ondo-tokenized-stock`
  - `robinhood-markets-ondo-tokenized-stock`
  - Fetch the Solana mints from `/coins/{id}`.

---

## 30. Sources

**Hackathon and listings:** superteam.fun (hackathon + 5 track listings), cryptonews.net (Seeker track announcement), tally.so (API key form).

**Validation:**
- Stash (stash.com: Stock-Back launch, 100M+ rewards)
- Bumped (TechCrunch, Benzinga, PYMNTS)
- NBER Working Paper 28479 (Medina, Mittal, Pagel 2021)

**Tokenized stocks:**
- solana.com (Ondo Global Markets on Solana, Jan 21 2026)
- Cointelegraph (Ondo transfer hooks)
- CoinGecko categories
- rwa.xyz (SBUXon)
- Market reports on Solana tokenized-stock share and growth, Binance holding behaviour, weekend premiums, IMF volatility (as cited during research; **re-verify any number before putting it in the pitch**)

**Technical:**
- CoinGecko API docs and guides
- Jupiter developer docs (Trigger V2)
- Solana docs (token extensions)
- Solana Mobile docs and templates
- Android developer docs (Live Updates)
- Finnhub (free tier info)

**Past winners:** Solana Mobile CLOCK IN and MONOLITH results, Colosseum judging guidance, CoinGecko customer case studies.

---

*Not investment advice. Tokenized stocks are not available to US persons. Every number in the pitch must be either measured by our scripts or cited, never invented.*
