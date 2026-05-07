// ── Birdeye API response types ──────────────────────────────────────

/** GET /defi/token_overview */
export interface TokenOverview {
  address: string;
  name: string;
  symbol: string;
  decimals: number;
  logoURI: string | null;
  price: number;
  priceChange24hPercent: number;
  volume24hUSD?: number;
  volume24hChangePercent?: number;
  v24hUSD?: number;
  v24hChangePercent?: number;
  marketCap: number;
  liquidity: number;
  holder: number;
  supply: number;
  createdAt: number; // unix timestamp (seconds)
  lastTradeUnixTime: number;
  uniqueWallet24h: number;
  trade24h: number;
  buy24h: number;
  sell24h: number;
  numberMarkets: number;
}

/** GET /defi/ohlcv — single candle */
export interface OHLCVItem {
  unixTime: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

/** GET /defi/txs/token — single transaction */
export interface TokenTransaction {
  txHash: string;
  blockUnixTime: number;
  side: 'buy' | 'sell';
  tokenAddress: string;
  amount: number;
  priceUsd: number;
  volumeUsd: number;
  owner: string;
}



/** GET /defi/token_holder — single holder entry */
export interface TokenHolder {
  address: string;
  amount: number;
  decimals: number;
  owner: string;
  uiAmount: number;
}

// ── Wrapper envelope (Birdeye wraps all responses) ──────────────────

export interface BirdeyeResponse<T> {
  success: boolean;
  data: T;
}

// ── Aggregated data returned by fetchAllTokenData ───────────────────

export interface TokenData {
  overview: TokenOverview;
  ohlcv: OHLCVItem[];
  transactions: TokenTransaction[];
  holders: TokenHolder[];
}

// ── Client config ───────────────────────────────────────────────────

export interface BirdeyeClientConfig {
  apiKey: string;
  baseUrl?: string;  // defaults to https://public-api.birdeye.so
  chain?: string;    // defaults to 'solana'
}
