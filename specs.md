Build "SuperCycle" — a Solana token lifecycle tracker. User pastes a token address, sees which of 6 lifecycle stages it's in, with metrics and a rule-based AI summary.

Next.js frontend already scaffolded at /apps/web (TypeScript, Tailwind, app router). Monorepo folders exist. Build in this order: packages/birdeye → packages/scorer → apps/api → frontend.

## STACK
Next.js 14, TypeScript strict, Tailwind, Express API server, Birdeye API

## 6 STAGES
1. LAUNCH — age <24h, holders <200, volume <$50K
2. ACCUMULATION — buy/sell ratio >1.2, holder count growing, price flat
3. HYPE — price up 50%+ 24h, holders spiking, buy pressure high
4. DISTRIBUTION — buy/sell ratio <1 and falling, alpha wallets selling, liquidity draining
5. BLEED — price down, volume declining, holders leaving
6. DEAD — 24h volume <$5K, no holder growth

## BIRDEYE API (header: X-API-KEY, x-chain: solana)
- GET /defi/token_overview?address={}
- GET /defi/ohlcv?address={}&type=1H&time_from={}&time_to={}
- GET /defi/txs/token?address={}&limit=50
- GET /defi/token_security?address={}
- GET /defi/token_holder?address={}

## SCORER (packages/scorer) — pure functions, no API calls
Input: raw Birdeye data
Output: { stage, confidence: 0-100, signals: { priceChange24h, volume24h, holderCount, holderTrend, buySellRatio, liquidityChange24h, alphaWalletFlow, rugRiskScore }, stageHistory }
Write 6 unit tests, one per stage.

## AI SUMMARY (packages/ai) — NO external API
Rule-based generateSummary(result) function. One specific template per stage that interpolates real signal values (buySellRatio, holderCount, priceChange24h, etc.). 2-3 sentences, direct and punchy.

## API SERVER (apps/api)
GET /api/token/:address
- Validate Solana address
- Parallel Birdeye calls (Promise.all)
- Run scorer → generateSummary
- 30s in-memory cache (Map)
- Return: stage, confidence, signals, stageHistory, summary, raw metrics

## FRONTEND (apps/web)
Single page, no auth. Components:
- Search bar (address input → API call)
- Token header (name, symbol, truncated address, last updated)
- Stage track (horizontal, 6 stages: past=muted, active=amber, future=gray)
- Metrics grid (4 cards: Price, 24h Volume, Holders, Buy/Sell Ratio + trend)
- Signals panel (2 cards: smart money + liquidity/pressure)
- AI summary card (sparkles icon + generated text)
- Loading skeleton + error states
- Mobile responsive

Stage colors: launch=blue, accumulation=teal, hype=green, distribution=amber, bleed=red, dead=gray

## ALPHA WALLETS
Hardcode 12 placeholder Solana wallet addresses as "smart money" trackers. Check if they hold the queried token. Net flow = their buys minus sells on that token.

## ENV
BIRDEYE_API_KEY=
NEXT_PUBLIC_API_URL=http://localhost:3001