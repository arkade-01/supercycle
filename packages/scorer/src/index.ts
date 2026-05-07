import type { TokenData } from '../../birdeye/src/types';

// ── Public types ────────────────────────────────────────────────────

export type Stage = 'launch' | 'accumulation' | 'hype' | 'distribution' | 'bleed' | 'dead';

export type HolderTrend = 'growing' | 'stable' | 'declining';
export type AlphaWalletFlow = 'buying' | 'neutral' | 'selling';
export type StageStatus = 'past' | 'active' | 'future';

export interface Signals {
  priceChange24h: number;
  volume24h: number;
  holderCount: number;
  holderTrend: HolderTrend;
  buySellRatio: number;
  liquidityChange24h: number;
  alphaWalletFlow: AlphaWalletFlow;
  rugRiskScore: number; // 0–100 (100 = highest risk)
}

export interface StageHistoryEntry {
  stage: Stage;
  label: string;
  status: StageStatus;
}

export interface LifecycleResult {
  stage: Stage;
  confidence: number; // 0–100
  signals: Signals;
  stageHistory: StageHistoryEntry[];
}

// ── Stage ordering ──────────────────────────────────────────────────

const STAGE_ORDER: { stage: Stage; label: string }[] = [
  { stage: 'launch', label: 'Launch' },
  { stage: 'accumulation', label: 'Accumulation' },
  { stage: 'hype', label: 'Hype' },
  { stage: 'distribution', label: 'Distribution' },
  { stage: 'bleed', label: 'Bleed' },
  { stage: 'dead', label: 'Dead' },
];

// ── Rug risk (computed locally) ─────────────────────────────────────

import type { TokenOverview, TokenHolder } from '../../birdeye/src/types';

function computeRugRisk(overview: TokenOverview, holders: TokenHolder[]): number {
  let risk = 0;

  // 1. Top-10 holder concentration (0–40 points)
  //    Sum the top 10 holders' share of total supply
  if (holders.length > 0) {
    const totalSupply = overview.supply || 1;
    const top10Amount = holders
      .slice(0, 10)
      .reduce((sum, h) => sum + (h.uiAmount || 0), 0);
    const top10Pct = (top10Amount / totalSupply) * 100;
    if (top10Pct > 80) risk += 40;
    else if (top10Pct > 60) risk += 30;
    else if (top10Pct > 40) risk += 20;
    else if (top10Pct > 25) risk += 10;
  } else {
    // No holder data available — assume moderate risk
    risk += 15;
  }

  // 2. Liquidity depth vs market cap (0–35 points)
  //    Low liquidity relative to mcap = easy to rug
  const liqRatio = overview.marketCap > 0
    ? overview.liquidity / overview.marketCap
    : 0;
  if (liqRatio < 0.02) risk += 35;
  else if (liqRatio < 0.05) risk += 25;
  else if (liqRatio < 0.1) risk += 15;
  else if (liqRatio < 0.2) risk += 5;

  // 3. Holder count (0–25 points)
  //    Very few holders = concentrated, easy manipulation
  if (overview.holder < 50) risk += 25;
  else if (overview.holder < 200) risk += 15;
  else if (overview.holder < 500) risk += 8;
  else if (overview.holder < 1000) risk += 3;

  return Math.min(100, risk);
}

// ── Signal extraction (pure) ────────────────────────────────────────

export function extractSignals(data: TokenData): Signals {
  const { overview, transactions, ohlcv, holders } = data;

  // Buy / sell ratio from recent transactions
  let buys = 0;
  let sells = 0;
  for (const tx of transactions) {
    if (tx.side === 'buy') buys++;
    else sells++;
  }
  const buySellRatio = sells === 0 ? (buys > 0 ? 10 : 1) : +(buys / sells).toFixed(2);

  // Holder trend — inferred from unique wallet change
  const holderTrend: HolderTrend =
    overview.uniqueWallet24h > overview.holder * 0.05
      ? 'growing'
      : overview.uniqueWallet24h < overview.holder * -0.02
        ? 'declining'
        : 'stable';

  // Liquidity change approximation from OHLCV volume trend
  const halfLen = Math.floor(ohlcv.length / 2);
  const firstHalfVol = ohlcv.slice(0, halfLen).reduce((s, c) => s + c.volume, 0);
  const secondHalfVol = ohlcv.slice(halfLen).reduce((s, c) => s + c.volume, 0);
  const liquidityChange24h =
    firstHalfVol === 0 ? 0 : +((secondHalfVol - firstHalfVol) / firstHalfVol * 100).toFixed(2);

  // Rug risk score — computed locally from available data
  // Factors: top-10 holder concentration, liquidity depth, holder count
  const rugRiskScore = computeRugRisk(overview, holders);

  // Alpha wallet flow — placeholder (requires wallet endpoint calls, done in API layer)
  const alphaWalletFlow: AlphaWalletFlow = 'neutral';

  return {
    priceChange24h: overview.priceChange24hPercent,
    volume24h: overview.v24hUSD ?? overview.volume24hUSD ?? 0,
    holderCount: overview.holder,
    holderTrend,
    buySellRatio,
    liquidityChange24h,
    alphaWalletFlow,
    rugRiskScore,
  };
}

// ── Stage classification (pure) ─────────────────────────────────────

interface StageCandidate {
  stage: Stage;
  score: number;
}

function classifyStage(signals: Signals, tokenAgeHours: number): StageCandidate {
  const candidates: StageCandidate[] = [];

  // LAUNCH — age < 24h, holders < 200, volume < $50K
  {
    let s = 0;
    if (tokenAgeHours < 24) s += 40;
    else if (tokenAgeHours < 48) s += 15;
    if (signals.holderCount < 200) s += 30;
    else if (signals.holderCount < 500) s += 10;
    if (signals.volume24h < 50_000) s += 30;
    else if (signals.volume24h < 100_000) s += 10;
    candidates.push({ stage: 'launch', score: s });
  }

  // ACCUMULATION — buy/sell > 1.2, holders growing, price flat
  {
    let s = 0;
    if (signals.buySellRatio > 1.2) s += 30;
    else if (signals.buySellRatio > 1.0) s += 10;
    if (signals.holderTrend === 'growing') s += 30;
    if (Math.abs(signals.priceChange24h) < 15) s += 25;
    else if (Math.abs(signals.priceChange24h) < 30) s += 10;
    if (signals.alphaWalletFlow === 'buying') s += 15;
    candidates.push({ stage: 'accumulation', score: s });
  }

  // HYPE — price up 50%+, holders spiking, buy pressure high
  {
    let s = 0;
    if (signals.priceChange24h >= 50) s += 35;
    else if (signals.priceChange24h >= 30) s += 15;
    if (signals.holderTrend === 'growing') s += 25;
    if (signals.buySellRatio > 1.5) s += 25;
    else if (signals.buySellRatio > 1.2) s += 10;
    if (signals.volume24h > 100_000) s += 15;
    candidates.push({ stage: 'hype', score: s });
  }

  // DISTRIBUTION — buy/sell < 1 and falling, alpha selling, liquidity draining
  {
    let s = 0;
    if (signals.buySellRatio < 1) s += 30;
    else if (signals.buySellRatio < 1.1) s += 10;
    if (signals.alphaWalletFlow === 'selling') s += 25;
    if (signals.liquidityChange24h < -10) s += 25;
    else if (signals.liquidityChange24h < 0) s += 10;
    if (signals.holderTrend === 'stable' || signals.holderTrend === 'declining') s += 20;
    candidates.push({ stage: 'distribution', score: s });
  }

  // BLEED — price down, volume declining, holders leaving
  {
    let s = 0;
    if (signals.priceChange24h < -20) s += 30;
    else if (signals.priceChange24h < -5) s += 15;
    if (signals.liquidityChange24h < -20) s += 25;
    else if (signals.liquidityChange24h < -5) s += 10;
    if (signals.holderTrend === 'declining') s += 30;
    if (signals.volume24h < 50_000) s += 15;
    candidates.push({ stage: 'bleed', score: s });
  }

  // DEAD — volume < $5K, no holder growth, price near ATL
  {
    let s = 0;
    if (signals.volume24h < 5_000) s += 40;
    else if (signals.volume24h < 20_000) s += 15;
    if (signals.holderTrend !== 'growing') s += 25;
    if (signals.priceChange24h < -50) s += 20;
    else if (signals.priceChange24h < -20) s += 10;
    if (signals.buySellRatio < 0.5) s += 15;
    candidates.push({ stage: 'dead', score: s });
  }

  // Winner = highest score
  candidates.sort((a, b) => b.score - a.score);
  return candidates[0];
}

// ── Build stage history ─────────────────────────────────────────────

function buildStageHistory(activeStage: Stage): StageHistoryEntry[] {
  const activeIdx = STAGE_ORDER.findIndex((s) => s.stage === activeStage);
  return STAGE_ORDER.map((s, i) => ({
    stage: s.stage,
    label: s.label,
    status: i < activeIdx ? 'past' : i === activeIdx ? 'active' : 'future',
  }));
}

// ── Main entry point ────────────────────────────────────────────────

export function scoreToken(data: TokenData): LifecycleResult {
  const signals = extractSignals(data);

  // Token age in hours
  const nowSec = Math.floor(Date.now() / 1000);
  const tokenAgeHours = (nowSec - (data.overview.createdAt || nowSec)) / 3600;

  const { stage, score } = classifyStage(signals, tokenAgeHours);
  const confidence = Math.min(100, Math.max(0, score));

  return {
    stage,
    confidence,
    signals,
    stageHistory: buildStageHistory(stage),
  };
}

// Re-export types used by consumers
export type { TokenData } from '../../birdeye/src/types';
