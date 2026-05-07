import type {
  BirdeyeClientConfig,
  BirdeyeResponse,
  OHLCVItem,
  TokenData,
  TokenHolder,
  TokenOverview,
  TokenTransaction,
} from './types';

const DEFAULT_BASE_URL = 'https://public-api.birdeye.so';

export class BirdeyeClient {
  private readonly apiKey: string;
  private readonly baseUrl: string;
  private readonly chain: string;

  constructor(config: BirdeyeClientConfig) {
    this.apiKey = config.apiKey;
    this.baseUrl = (config.baseUrl ?? DEFAULT_BASE_URL).replace(/\/+$/, '');
    this.chain = config.chain ?? 'solana';
  }

  // ── Private helpers ─────────────────────────────────────────────────

  private async get<T>(path: string, params?: Record<string, string>): Promise<T> {
    const url = new URL(`${this.baseUrl}${path}`);
    if (params) {
      for (const [k, v] of Object.entries(params)) {
        url.searchParams.set(k, v);
      }
    }

    const maxRetries = 3;
    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      const res = await fetch(url.toString(), {
        headers: {
          'X-API-KEY': this.apiKey,
          'x-chain': this.chain,
          'Accept': 'application/json',
        },
      });

      // Retry on 429 with exponential backoff
      if (res.status === 429 && attempt < maxRetries) {
        const waitMs = 1000 * Math.pow(2, attempt); // 1s, 2s, 4s
        console.log(`⏳ Rate limited on ${path}, retrying in ${waitMs}ms...`);
        await new Promise((r) => setTimeout(r, waitMs));
        continue;
      }

      if (!res.ok) {
        const body = await res.text().catch(() => '');
        throw new BirdeyeApiError(
          `Birdeye ${path} responded ${res.status}: ${body}`,
          res.status,
        );
      }

      const json = (await res.json()) as BirdeyeResponse<T>;
      if (!json.success) {
        throw new BirdeyeApiError(`Birdeye ${path} returned success=false`, 422);
      }
      return json.data;
    }

    throw new BirdeyeApiError(`Birdeye ${path}: rate limited after ${maxRetries} retries`, 429);
  }

  // ── Public endpoint methods ─────────────────────────────────────────

  async getTokenOverview(address: string): Promise<TokenOverview> {
    return this.get<TokenOverview>('/defi/token_overview', { address });
  }

  async getOHLCV(
    address: string,
    timeFrom: number,
    timeTo: number,
    type = '1H',
  ): Promise<OHLCVItem[]> {
    const data = await this.get<{ items: OHLCVItem[] }>('/defi/ohlcv', {
      address,
      type,
      time_from: String(timeFrom),
      time_to: String(timeTo),
    });
    return data.items ?? [];
  }

  async getTokenTransactions(address: string, limit = 50): Promise<TokenTransaction[]> {
    const data = await this.get<{ items: TokenTransaction[] }>('/defi/txs/token', {
      address,
      limit: String(limit),
    });
    return data.items ?? [];
  }

  async getTokenHolders(address: string): Promise<TokenHolder[]> {
    const data = await this.get<{ items: TokenHolder[] }>('/v3/token/holder', {
      address,
    });
    return data.items ?? [];
  }

  // ── Aggregate: fetch everything in parallel ─────────────────────────

  async fetchAllTokenData(address: string): Promise<TokenData & { endpointStatus: Record<string, string> }> {
    const now = Math.floor(Date.now() / 1000);
    const oneDayAgo = now - 86_400;

    const labels = ['token_overview', 'ohlcv', 'txs/token'] as const;

    const results = await Promise.allSettled([
      this.getTokenOverview(address),
      this.getOHLCV(address, oneDayAgo, now),
      this.getTokenTransactions(address),
    ]);

    // Log status of each endpoint
    const endpointStatus: Record<string, string> = {};
    results.forEach((r, i) => {
      const label = labels[i];
      if (r.status === 'fulfilled') {
        endpointStatus[label] = '✓ ok';
      } else {
        endpointStatus[label] = `✗ ${r.reason?.message ?? 'unknown error'}`;
      }
    });

    console.log('\n📡 Birdeye endpoint status:');
    for (const [endpoint, status] of Object.entries(endpointStatus)) {
      console.log(`   ${endpoint}: ${status}`);
    }

    // Overview is required — if it fails, throw
    if (results[0].status === 'rejected') {
      throw results[0].reason;
    }

    const overview = results[0].value;
    const ohlcv = results[1].status === 'fulfilled' ? results[1].value : [];
    const transactions = results[2].status === 'fulfilled' ? results[2].value : [];
    const holders: TokenHolder[] = []; // holder endpoint not available on free tier

    return { overview, ohlcv, transactions, holders, endpointStatus };
  }
}

// ── Custom error class ──────────────────────────────────────────────

export class BirdeyeApiError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number,
  ) {
    super(message);
    this.name = 'BirdeyeApiError';
  }
}
