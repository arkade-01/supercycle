# SuperCycle

Solana token lifecycle tracker. Paste any token address, get an instant classification of where it sits in its lifecycle — from launch through hype to death — powered by real-time Birdeye data, rule-based signal scoring, and AI-generated summaries. No LLM calls, no latency tax; everything is computed deterministically on the server.

## Live

> **[supercycle.vercel.app](https://supercycle.vercel.app)** *(update after deploy)*

## Tech Stack

| Layer | Tech |
|-------|------|
| Framework | Next.js 16 (App Router, Turbopack) |
| Language | TypeScript (strict) |
| API | Next.js Route Handler (`app/api/token/[address]/route.ts`) |
| Data | Birdeye Public API |
| Scoring | Custom rule-based engine (`packages/scorer`) |
| Summaries | Template-based generator (`packages/ai`) |
| Styling | Tailwind CSS v4 + custom glassmorphism design system |

## Lifecycle Stages

Tokens are classified into one of **6 stages** based on weighted signal scoring:

| Stage | Key Signals |
|-------|-------------|
| **Launch** | Age < 24h, holders < 200, volume < $50K |
| **Accumulation** | Buy/sell ratio > 1.2, holders growing, price flat (±15%) |
| **Hype** | Price up 50%+, holder spike, buy pressure > 1.5x, high volume |
| **Distribution** | Buy/sell < 1, alpha wallets selling, liquidity draining |
| **Bleed** | Price down 20%+, declining liquidity, holders leaving |
| **Dead** | Volume < $5K, no holder growth, price cratered |

### Signals Extracted

- `priceChange24h` — from token overview
- `volume24h` — 24h USD volume (`v24hUSD`)
- `holderCount` / `holderTrend` — holder count + unique wallet delta
- `buySellRatio` — computed from recent transactions
- `liquidityChange24h` — approximated from OHLCV volume trend
- `rugRiskScore` — locally computed (0–100) from top-10 holder concentration, liquidity/mcap ratio, and holder count
- `alphaWalletFlow` — checked against a curated list of known wallets

## Birdeye Endpoints Used

| Endpoint | Purpose |
|----------|---------|
| `GET /defi/token_overview` | Core token data (price, volume, holders, liquidity, mcap) |
| `GET /defi/ohlcv` | 24h candles for liquidity change approximation |
| `GET /defi/txs/token` | Recent transactions for buy/sell ratio |

All calls run in parallel via `Promise.allSettled` with automatic retry + exponential backoff on 429s.

## Project Structure

```
supercycle/
├── app/
│   ├── api/token/[address]/route.ts   # API route handler
│   ├── page.tsx                        # Dashboard UI
│   ├── globals.css                     # Design system
│   └── layout.tsx
├── packages/
│   ├── birdeye/src/                    # Typed Birdeye API client
│   ├── scorer/src/                     # Lifecycle scoring engine
│   └── ai/src/                         # Rule-based summary generator
├── .env.local                          # API keys (not committed)
└── package.json
```

## Local Setup

### 1. Clone & install

```bash
git clone https://github.com/your-username/supercycle.git
cd supercycle
npm install
```

### 2. Environment variables

Create `.env.local` in the project root:

```env
BIRDEYE_API_KEY=your_birdeye_api_key_here
```

Get a free API key at [birdeye.so](https://birdeye.so).

### 3. Run

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000), paste a Solana token address, hit Analyze.

### 4. Build

```bash
npm run build
npm start
```

## License

MIT
