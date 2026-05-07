import type { LifecycleResult, Stage } from '../../scorer/src/index';

// ── Formatting helpers ──────────────────────────────────────────────

function fmt(n: number | undefined | null): string {
  const v = n ?? 0;
  if (Math.abs(v) >= 1_000_000) return `${(v / 1_000_000).toFixed(1)}M`;
  if (Math.abs(v) >= 1_000) return `${(v / 1_000).toFixed(1)}K`;
  return v.toFixed(1);
}

function pct(n: number | undefined | null): string {
  const v = n ?? 0;
  const sign = v >= 0 ? '+' : '';
  return `${sign}${v.toFixed(1)}%`;
}

// ── Templates per stage ─────────────────────────────────────────────

const templates: Record<Stage, (r: LifecycleResult) => string> = {
  launch: (r) =>
    `This token just launched with ${r.signals.holderCount} holders and $${fmt(r.signals.volume24h)} in 24h volume. ` +
    `Buy/sell ratio sits at ${r.signals.buySellRatio}x — ${r.signals.buySellRatio > 1 ? 'early buyers are accumulating' : 'no clear demand yet'}. ` +
    `Extremely early stage — high risk, high potential.`,

  accumulation: (r) =>
    `Smart money is loading up. Buy/sell ratio at ${r.signals.buySellRatio}x with ${r.signals.holderCount.toLocaleString()} holders ${r.signals.holderTrend === 'growing' ? 'steadily growing' : 'holding steady'}. ` +
    `Price has only moved ${pct(r.signals.priceChange24h)} in 24h while volume is $${fmt(r.signals.volume24h)} — classic accumulation pattern. ` +
    `Watch for a breakout if holder growth accelerates.`,

  hype: (r) =>
    `Full send mode — price is ${pct(r.signals.priceChange24h)} in 24h with $${fmt(r.signals.volume24h)} volume. ` +
    `Holders are ${r.signals.holderTrend === 'growing' ? 'flooding in' : 'plateauing'} at ${r.signals.holderCount.toLocaleString()} and buy pressure dominates at ${r.signals.buySellRatio}x ratio. ` +
    `Peak FOMO territory — momentum is strong but distribution often follows.`,

  distribution: (r) =>
    `Distribution phase detected. Buy/sell ratio has flipped to ${r.signals.buySellRatio}x and liquidity is ${pct(r.signals.liquidityChange24h)} over 24h. ` +
    `${r.signals.alphaWalletFlow === 'selling' ? 'Alpha wallets are actively exiting' : 'Smart money flow is neutral'} with ${r.signals.holderCount.toLocaleString()} holders ${r.signals.holderTrend === 'declining' ? 'starting to leave' : 'still holding'}. ` +
    `Insiders may be taking profits — proceed with caution.`,

  bleed: (r) =>
    `This token is bleeding. Price down ${pct(r.signals.priceChange24h)} with volume shrinking to $${fmt(r.signals.volume24h)}. ` +
    `Holders are ${r.signals.holderTrend === 'declining' ? 'actively leaving' : 'stagnant'} at ${r.signals.holderCount.toLocaleString()} and rug risk score is ${r.signals.rugRiskScore}/100. ` +
    `Trend reversal unlikely without a major catalyst.`,

  dead: (r) =>
    `Flatline. 24h volume is just $${fmt(r.signals.volume24h)} with ${r.signals.holderCount.toLocaleString()} remaining holders showing ${r.signals.holderTrend === 'declining' ? 'continued exodus' : 'no growth'}. ` +
    `Price has cratered ${pct(r.signals.priceChange24h)} and buy/sell ratio is ${r.signals.buySellRatio}x. ` +
    `This token has effectively stopped trading.`,
};

// ── Main export ─────────────────────────────────────────────────────

export function generateSummary(result: LifecycleResult): string {
  return templates[result.stage](result);
}
