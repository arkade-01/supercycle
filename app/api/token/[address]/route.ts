import { NextRequest, NextResponse } from 'next/server';
import { BirdeyeClient, BirdeyeApiError } from '@/packages/birdeye/src/client';
import { ALPHA_WALLETS } from '@/packages/birdeye/src/alpha-wallets';
import { scoreToken } from '@/packages/scorer/src/index';
import { generateSummary } from '@/packages/ai/src/index';

// ── Config ──────────────────────────────────────────────────────────

const BIRDEYE_API_KEY = process.env.BIRDEYE_API_KEY || '';

const birdeye = new BirdeyeClient({ apiKey: BIRDEYE_API_KEY });

// ── Cache (30s TTL, module-level for serverless warm starts) ─────────

interface CacheEntry {
  data: unknown;
  expiresAt: number;
}

const cache = new Map<string, CacheEntry>();
const CACHE_TTL_MS = 30_000;

function getCached<T>(key: string): T | null {
  const entry = cache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    cache.delete(key);
    return null;
  }
  return entry.data as T;
}

function setCache(key: string, data: unknown): void {
  cache.set(key, { data, expiresAt: Date.now() + CACHE_TTL_MS });
}

// ── Solana address validation ───────────────────────────────────────

const SOLANA_ADDR_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

function isValidSolanaAddress(addr: string): boolean {
  return SOLANA_ADDR_RE.test(addr);
}

// ── Route handler ───────────────────────────────────────────────────

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ address: string }> },
) {
  const { address } = await params;

  if (!address || !isValidSolanaAddress(address)) {
    return NextResponse.json(
      {
        error: 'Invalid Solana address',
        message: 'Please provide a valid base58-encoded Solana token address.',
      },
      { status: 400 },
    );
  }

  // Check cache
  const cacheKey = `token:${address}`;
  const cached = getCached(cacheKey);
  if (cached) {
    return NextResponse.json(cached);
  }

  try {
    // Fetch all data in parallel
    const tokenData = await birdeye.fetchAllTokenData(address);

    // Score
    const result = scoreToken(tokenData);

    // Check alpha wallets (best-effort)
    try {
      let alphaHolding = 0;
      let alphaSelling = 0;
      const walletsToCheck = ALPHA_WALLETS.slice(0, 5);
      const walletChecks = walletsToCheck.map(async (wallet) => {
        const txs = tokenData.transactions.filter((tx) => tx.owner === wallet);
        const buys = txs.filter((tx) => tx.side === 'buy').length;
        const sells = txs.filter((tx) => tx.side === 'sell').length;
        if (buys > sells) alphaHolding++;
        if (sells > buys) alphaSelling++;
      });
      await Promise.all(walletChecks);

      if (alphaSelling > alphaHolding) {
        result.signals.alphaWalletFlow = 'selling';
      } else if (alphaHolding > alphaSelling) {
        result.signals.alphaWalletFlow = 'buying';
      }
    } catch {
      // Alpha wallet check is best-effort
    }

    // Generate summary
    const summary = generateSummary(result);

    const response = {
      stage: result.stage,
      confidence: result.confidence,
      signals: result.signals,
      stageHistory: result.stageHistory,
      summary,
      raw: {
        overview: tokenData.overview,
      },
    };

    setCache(cacheKey, response);
    return NextResponse.json(response);
  } catch (err) {
    if (err instanceof BirdeyeApiError) {
      return NextResponse.json(
        {
          error: 'Birdeye API error',
          message: err.message,
        },
        { status: err.statusCode >= 400 && err.statusCode < 500 ? err.statusCode : 502 },
      );
    }
    console.error('Unexpected error:', err);
    return NextResponse.json(
      {
        error: 'Internal server error',
        message: 'Failed to analyze token. Please try again.',
      },
      { status: 500 },
    );
  }
}
