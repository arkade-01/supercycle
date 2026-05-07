import { scoreToken } from './index';
import type { TokenData } from '../../birdeye/src/types';

// ── Helper to build mock TokenData ──────────────────────────────────

function makeTokenData(overrides: {
  price?: number;
  priceChange24h?: number;
  volume24h?: number;
  holders?: number;
  uniqueWallet24h?: number;
  createdAt?: number;
  buy24h?: number;
  sell24h?: number;
  top10HolderPercent?: number;
  creatorPercentage?: number;
  isMutable?: boolean;
  txs?: Array<{ side: 'buy' | 'sell' }>;
  ohlcv?: Array<{ volume: number }>;
} = {}): TokenData {
  const now = Math.floor(Date.now() / 1000);
  return {
    overview: {
      address: 'So11111111111111111111111111111111111111112',
      name: 'TestToken',
      symbol: 'TEST',
      decimals: 9,
      logoURI: null,
      price: overrides.price ?? 1.0,
      priceChange24hPercent: overrides.priceChange24h ?? 0,
      volume24hUSD: overrides.volume24h ?? 100_000,
      volume24hChangePercent: 0,
      marketCap: 1_000_000,
      liquidity: 500_000,
      holder: overrides.holders ?? 1000,
      supply: 1_000_000_000,
      createdAt: overrides.createdAt ?? now - 86400 * 30, // 30 days old by default
      lastTradeUnixTime: now,
      uniqueWallet24h: overrides.uniqueWallet24h ?? 100,
      trade24h: 500,
      buy24h: overrides.buy24h ?? 300,
      sell24h: overrides.sell24h ?? 200,
      numberMarkets: 3,
    },
    ohlcv: (overrides.ohlcv ?? [
      { volume: 50_000 },
      { volume: 50_000 },
      { volume: 50_000 },
      { volume: 50_000 },
    ]).map((o, i) => ({
      unixTime: now - (4 - i) * 3600,
      open: 1,
      high: 1.1,
      low: 0.9,
      close: 1,
      volume: o.volume,
    })),
    transactions: (overrides.txs ?? [
      { side: 'buy' as const },
      { side: 'buy' as const },
      { side: 'sell' as const },
    ]).map((t, i) => ({
      txHash: `hash${i}`,
      blockUnixTime: now - i * 60,
      side: t.side,
      tokenAddress: 'So11111111111111111111111111111111111111112',
      amount: 100,
      priceUsd: 1,
      volumeUsd: 100,
      owner: `owner${i}`,
    })),
    security: {
      creatorAddress: null,
      creatorBalance: 0,
      creatorPercentage: overrides.creatorPercentage ?? 5,
      top10HolderPercent: overrides.top10HolderPercent ?? 30,
      isMutable: overrides.isMutable ?? false,
      isToken2022: false,
      transferFeeEnable: null,
      nonTransferable: null,
    },
    holders: [],
  };
}

// ── Tests ───────────────────────────────────────────────────────────

describe('scoreToken', () => {
  test('classifies LAUNCH stage — new token, low holders, low volume', () => {
    const now = Math.floor(Date.now() / 1000);
    const data = makeTokenData({
      createdAt: now - 3600 * 6, // 6 hours old
      holders: 80,
      volume24h: 20_000,
      priceChange24h: 10,
    });
    const result = scoreToken(data);
    expect(result.stage).toBe('launch');
    expect(result.confidence).toBeGreaterThanOrEqual(50);
    expect(result.stageHistory[0].status).toBe('active');
  });

  test('classifies ACCUMULATION stage — buy pressure, growing holders, flat price', () => {
    const data = makeTokenData({
      priceChange24h: 5,
      holders: 5000,
      uniqueWallet24h: 500, // 10% of holders → growing
      volume24h: 200_000,
      txs: [
        { side: 'buy' }, { side: 'buy' }, { side: 'buy' }, { side: 'buy' },
        { side: 'buy' }, { side: 'sell' }, { side: 'sell' }, { side: 'sell' },
      ],
    });
    const result = scoreToken(data);
    expect(result.stage).toBe('accumulation');
    expect(result.confidence).toBeGreaterThanOrEqual(50);
  });

  test('classifies HYPE stage — price surging, holders spiking, heavy buys', () => {
    const data = makeTokenData({
      priceChange24h: 120,
      holders: 8000,
      uniqueWallet24h: 1500,
      volume24h: 500_000,
      txs: [
        { side: 'buy' }, { side: 'buy' }, { side: 'buy' }, { side: 'buy' },
        { side: 'buy' }, { side: 'buy' }, { side: 'buy' }, { side: 'sell' },
        { side: 'sell' },
      ],
    });
    const result = scoreToken(data);
    expect(result.stage).toBe('hype');
    expect(result.confidence).toBeGreaterThanOrEqual(60);
  });

  test('classifies DISTRIBUTION stage — sell pressure, liquidity draining', () => {
    const data = makeTokenData({
      priceChange24h: -5,
      holders: 10_000,
      uniqueWallet24h: 0,
      volume24h: 300_000,
      txs: [
        { side: 'sell' }, { side: 'sell' }, { side: 'sell' }, { side: 'sell' },
        { side: 'sell' }, { side: 'buy' }, { side: 'buy' },
      ],
      ohlcv: [
        { volume: 100_000 }, { volume: 80_000 },
        { volume: 40_000 }, { volume: 20_000 },
      ],
    });
    const result = scoreToken(data);
    expect(result.stage).toBe('distribution');
    expect(result.confidence).toBeGreaterThanOrEqual(40);
  });

  test('classifies BLEED stage — price down, volume declining, holders leaving', () => {
    const data = makeTokenData({
      priceChange24h: -35,
      holders: 3000,
      uniqueWallet24h: -100, // negative = declining
      volume24h: 30_000,
      txs: [
        { side: 'sell' }, { side: 'sell' }, { side: 'sell' },
        { side: 'buy' }, { side: 'buy' },
      ],
      ohlcv: [
        { volume: 80_000 }, { volume: 60_000 },
        { volume: 20_000 }, { volume: 10_000 },
      ],
    });
    const result = scoreToken(data);
    expect(result.stage).toBe('bleed');
    expect(result.confidence).toBeGreaterThanOrEqual(50);
  });

  test('classifies DEAD stage — near-zero volume, no holder growth', () => {
    const data = makeTokenData({
      priceChange24h: -70,
      holders: 500,
      uniqueWallet24h: 0,
      volume24h: 2_000,
      txs: [{ side: 'sell' }, { side: 'sell' }, { side: 'sell' }, { side: 'sell' }],
    });
    const result = scoreToken(data);
    expect(result.stage).toBe('dead');
    expect(result.confidence).toBeGreaterThanOrEqual(50);
  });

  test('stageHistory marks correct active/past/future statuses', () => {
    const data = makeTokenData({ priceChange24h: 120, holders: 8000, uniqueWallet24h: 1500, volume24h: 500_000 });
    const result = scoreToken(data);
    const active = result.stageHistory.find((s) => s.status === 'active');
    expect(active).toBeDefined();
    expect(active!.stage).toBe(result.stage);

    const activeIdx = result.stageHistory.findIndex((s) => s.status === 'active');
    result.stageHistory.forEach((s, i) => {
      if (i < activeIdx) expect(s.status).toBe('past');
      if (i > activeIdx) expect(s.status).toBe('future');
    });
  });
});
