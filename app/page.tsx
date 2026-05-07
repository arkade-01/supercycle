"use client";

import { useState, useCallback } from "react";

// ── Types ───────────────────────────────────────────────────────────

type Stage =
  | "launch"
  | "accumulation"
  | "hype"
  | "distribution"
  | "bleed"
  | "dead";

interface StageHistoryEntry {
  stage: Stage;
  label: string;
  status: "past" | "active" | "future";
}

interface Signals {
  priceChange24h: number;
  volume24h: number;
  holderCount: number;
  holderTrend: "growing" | "stable" | "declining";
  buySellRatio: number;
  liquidityChange24h: number;
  alphaWalletFlow: "buying" | "neutral" | "selling";
  rugRiskScore: number;
}

interface TokenResponse {
  stage: Stage;
  confidence: number;
  signals: Signals;
  stageHistory: StageHistoryEntry[];
  summary: string;
  raw: {
    overview: {
      name: string;
      symbol: string;
      address: string;
      price: number;
      logoURI: string | null;
    };
  };
}

// ── Constants ───────────────────────────────────────────────────────

const STAGE_COLORS: Record<Stage, string> = {
  launch: "#3b82f6",
  accumulation: "#14b8a6",
  hype: "#22c55e",
  distribution: "#f59e0b",
  bleed: "#ef4444",
  dead: "#6b7280",
};

const STAGE_BG: Record<Stage, string> = {
  launch: "rgba(59,130,246,0.12)",
  accumulation: "rgba(20,184,166,0.12)",
  hype: "rgba(34,197,94,0.12)",
  distribution: "rgba(245,158,11,0.12)",
  bleed: "rgba(239,68,68,0.12)",
  dead: "rgba(107,114,128,0.12)",
};

// ── Helpers ─────────────────────────────────────────────────────────

function fmt(n: number | undefined | null): string {
  const v = n ?? 0;
  if (Math.abs(v) >= 1_000_000) return `$${(v / 1_000_000).toFixed(2)}M`;
  if (Math.abs(v) >= 1_000) return `$${(v / 1_000).toFixed(1)}K`;
  return `$${v.toFixed(2)}`;
}

function pct(n: number | undefined | null): string {
  const v = n ?? 0;
  const sign = v >= 0 ? "+" : "";
  return `${sign}${v.toFixed(1)}%`;
}

function truncAddr(addr: string): string {
  return `${addr.slice(0, 6)}...${addr.slice(-4)}`;
}

// ── Icons (inline SVG) ──────────────────────────────────────────────

function SearchIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="11" cy="11" r="8" />
      <path d="m21 21-4.3-4.3" />
    </svg>
  );
}

function SparklesIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z" />
      <path d="M19 15l.9 2.1L22 18l-2.1.9L19 21l-.9-2.1L16 18l2.1-.9z" />
    </svg>
  );
}

function TrendUpIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#22c55e" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="22 7 13.5 15.5 8.5 10.5 2 17" />
      <polyline points="16 7 22 7 22 13" />
    </svg>
  );
}

function TrendDownIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#ef4444" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="22 17 13.5 8.5 8.5 13.5 2 7" />
      <polyline points="16 17 22 17 22 11" />
    </svg>
  );
}

function LoadingSpinner() {
  return (
    <svg className="animate-spin" width="20" height="20" viewBox="0 0 24 24" fill="none">
      <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" opacity="0.2" />
      <path d="M12 2a10 10 0 0 1 10 10" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

// ── Skeleton Components ─────────────────────────────────────────────

function SkeletonCard({ h = "h-24" }: { h?: string }) {
  return <div className={`skeleton ${h} w-full`} />;
}

function SkeletonDashboard() {
  return (
    <div className="space-y-6 w-full max-w-5xl mx-auto stagger">
      <SkeletonCard h="h-16" />
      <SkeletonCard h="h-20" />
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <SkeletonCard h="h-28" />
        <SkeletonCard h="h-28" />
        <SkeletonCard h="h-28" />
        <SkeletonCard h="h-28" />
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <SkeletonCard h="h-40" />
        <SkeletonCard h="h-40" />
      </div>
      <SkeletonCard h="h-28" />
    </div>
  );
}

// ── Main Page ───────────────────────────────────────────────────────

export default function Home() {
  const [address, setAddress] = useState("");
  const [data, setData] = useState<TokenResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSearch = useCallback(async () => {
    const trimmed = address.trim();
    if (!trimmed) return;

    setLoading(true);
    setError(null);
    setData(null);

    try {
      const res = await fetch(`/api/token/${trimmed}`);
      if (!res.ok) {
        const body = await res.json().catch(() => ({ message: "Unknown error" }));
        throw new Error(body.message || `API returned ${res.status}`);
      }
      const json: TokenResponse = await res.json();
      setData(json);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to fetch token data");
    } finally {
      setLoading(false);
    }
  }, [address]);

  return (
    <main className="flex-1 flex flex-col items-center px-4 py-8 md:py-12">
      {/* Header */}
      <div className="text-center mb-8 fade-in">
        <h1 className="text-3xl md:text-4xl font-bold tracking-tight mb-2">
          <span style={{ color: STAGE_COLORS.hype }}>Super</span>
          <span style={{ color: STAGE_COLORS.accumulation }}>Cycle</span>
        </h1>
        <p className="text-[var(--muted)] text-sm md:text-base">
          Solana token lifecycle intelligence — paste an address, see the stage
        </p>
      </div>

      {/* Search Bar */}
      <div className="w-full max-w-2xl mb-10 fade-in" style={{ animationDelay: "0.1s" }}>
        <div className="glass-card flex items-center gap-3 px-5 py-3 transition-all duration-200 focus-within:border-[var(--accent-blue)] focus-within:shadow-[0_0_20px_rgba(59,130,246,0.15)]">
          <SearchIcon />
          <input
            id="token-search"
            type="text"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && handleSearch()}
            placeholder="Paste Solana token address..."
            className="flex-1 bg-transparent outline-none text-[var(--foreground)] placeholder-[var(--muted)] text-base font-mono"
          />
          <button
            id="search-button"
            onClick={handleSearch}
            disabled={loading || !address.trim()}
            className="px-5 py-2 rounded-xl text-sm font-semibold transition-all duration-200 disabled:opacity-40 disabled:cursor-not-allowed"
            style={{
              background: `linear-gradient(135deg, ${STAGE_COLORS.accumulation}, ${STAGE_COLORS.hype})`,
              color: "#0b0d12",
            }}
          >
            {loading ? <LoadingSpinner /> : "Analyze"}
          </button>
        </div>
      </div>

      {/* Loading */}
      {loading && <SkeletonDashboard />}

      {/* Error */}
      {error && (
        <div className="glass-card w-full max-w-2xl p-6 text-center fade-in" style={{ borderColor: STAGE_COLORS.bleed }}>
          <p className="text-[var(--accent-red)] font-semibold mb-1">Analysis Failed</p>
          <p className="text-[var(--muted)] text-sm">{error}</p>
        </div>
      )}

      {/* Results */}
      {data && !loading && (
        <div className="w-full max-w-5xl space-y-6 stagger">
          {/* Token Header */}
          <div className="glass-card p-5 flex flex-col md:flex-row md:items-center md:justify-between gap-3">
            <div className="flex items-center gap-3">
              {data.raw.overview.logoURI && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={data.raw.overview.logoURI}
                  alt={data.raw.overview.symbol}
                  className="w-10 h-10 rounded-full"
                />
              )}
              <div>
                <h2 className="text-xl font-bold">
                  {data.raw.overview.name}{" "}
                  <span className="text-[var(--muted)] font-normal text-base">
                    {data.raw.overview.symbol}
                  </span>
                </h2>
                <p className="text-[var(--muted)] text-xs font-mono">
                  {truncAddr(data.raw.overview.address)}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <span
                className="text-2xl font-bold"
                style={{ color: STAGE_COLORS[data.stage] }}
              >
                {fmt(data.raw.overview.price)}
              </span>
              <span
                className="text-sm font-semibold flex items-center gap-1"
                style={{
                  color:
                    data.signals.priceChange24h >= 0
                      ? STAGE_COLORS.hype
                      : STAGE_COLORS.bleed,
                }}
              >
                {data.signals.priceChange24h >= 0 ? (
                  <TrendUpIcon />
                ) : (
                  <TrendDownIcon />
                )}
                {pct(data.signals.priceChange24h)}
              </span>
            </div>
          </div>

          {/* Stage Track */}
          <div className="glass-card p-5">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-semibold text-[var(--muted)] uppercase tracking-wider">
                Lifecycle Stage
              </h3>
              <span
                className="text-xs font-mono px-2 py-1 rounded-lg"
                style={{
                  background: STAGE_BG[data.stage],
                  color: STAGE_COLORS[data.stage],
                }}
              >
                {data.confidence}% confidence
              </span>
            </div>
            <div className="flex items-center gap-1 md:gap-2">
              {data.stageHistory.map((s, i) => (
                <div key={s.stage} className="flex-1 flex flex-col items-center gap-2">
                  <div
                    className={`w-full h-2 rounded-full transition-all duration-500 ${
                      s.status === "active" ? "stage-active" : ""
                    }`}
                    style={{
                      background:
                        s.status === "active"
                          ? STAGE_COLORS[s.stage]
                          : s.status === "past"
                          ? `${STAGE_COLORS[s.stage]}66`
                          : "#1e2230",
                      boxShadow:
                        s.status === "active"
                          ? `0 0 12px ${STAGE_COLORS[s.stage]}44`
                          : "none",
                    }}
                  />
                  <span
                    className="text-[10px] md:text-xs font-medium"
                    style={{
                      color:
                        s.status === "active"
                          ? STAGE_COLORS[s.stage]
                          : s.status === "past"
                          ? `${STAGE_COLORS[s.stage]}99`
                          : "#3a3e4d",
                    }}
                  >
                    {s.label}
                  </span>
                  {/* Connector dot */}
                  {i < data.stageHistory.length - 1 && (
                    <div className="hidden" /> // spacer for flex
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Metrics Grid */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <MetricCard
              label="Price"
              value={fmt(data.raw.overview.price)}
              change={data.signals.priceChange24h}
              stage={data.stage}
            />
            <MetricCard
              label="24h Volume"
              value={fmt(data.signals.volume24h)}
              change={null}
              stage={data.stage}
            />
            <MetricCard
              label="Holders"
              value={data.signals.holderCount.toLocaleString()}
              trend={data.signals.holderTrend}
              stage={data.stage}
            />
            <MetricCard
              label="Buy/Sell Ratio"
              value={`${data.signals.buySellRatio}x`}
              change={null}
              positive={data.signals.buySellRatio > 1}
              stage={data.stage}
            />
          </div>

          {/* Signals Panel */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Smart Money */}
            <div className="glass-card p-5">
              <h3 className="text-sm font-semibold text-[var(--muted)] uppercase tracking-wider mb-4">
                Smart Money Signals
              </h3>
              <div className="space-y-3">
                <SignalRow
                  label="Alpha Wallet Flow"
                  value={data.signals.alphaWalletFlow}
                  color={
                    data.signals.alphaWalletFlow === "buying"
                      ? STAGE_COLORS.hype
                      : data.signals.alphaWalletFlow === "selling"
                      ? STAGE_COLORS.bleed
                      : STAGE_COLORS.dead
                  }
                />
                <SignalRow
                  label="Holder Trend"
                  value={data.signals.holderTrend}
                  color={
                    data.signals.holderTrend === "growing"
                      ? STAGE_COLORS.hype
                      : data.signals.holderTrend === "declining"
                      ? STAGE_COLORS.bleed
                      : STAGE_COLORS.dead
                  }
                />
                <SignalRow
                  label="Buy Pressure"
                  value={
                    data.signals.buySellRatio > 1.5
                      ? "High"
                      : data.signals.buySellRatio > 1
                      ? "Moderate"
                      : "Low"
                  }
                  color={
                    data.signals.buySellRatio > 1.5
                      ? STAGE_COLORS.hype
                      : data.signals.buySellRatio > 1
                      ? STAGE_COLORS.accumulation
                      : STAGE_COLORS.bleed
                  }
                />
              </div>
            </div>

            {/* Liquidity & Pressure */}
            <div className="glass-card p-5">
              <h3 className="text-sm font-semibold text-[var(--muted)] uppercase tracking-wider mb-4">
                Liquidity & Risk
              </h3>
              <div className="space-y-3">
                <SignalRow
                  label="Liquidity Change (24h)"
                  value={pct(data.signals.liquidityChange24h)}
                  color={
                    data.signals.liquidityChange24h > 0
                      ? STAGE_COLORS.hype
                      : STAGE_COLORS.bleed
                  }
                />
                <SignalRow
                  label="Rug Risk Score"
                  value={`${data.signals.rugRiskScore}/100`}
                  color={
                    data.signals.rugRiskScore > 60
                      ? STAGE_COLORS.bleed
                      : data.signals.rugRiskScore > 30
                      ? STAGE_COLORS.distribution
                      : STAGE_COLORS.hype
                  }
                />
                <div className="flex items-center justify-between">
                  <span className="text-xs text-[var(--muted)]">Risk Level</span>
                  <div className="flex gap-1">
                    {[0, 1, 2, 3, 4].map((i) => (
                      <div
                        key={i}
                        className="w-6 h-1.5 rounded-full transition-all duration-300"
                        style={{
                          background:
                            i < Math.ceil(data.signals.rugRiskScore / 20)
                              ? data.signals.rugRiskScore > 60
                                ? STAGE_COLORS.bleed
                                : data.signals.rugRiskScore > 30
                                ? STAGE_COLORS.distribution
                                : STAGE_COLORS.accumulation
                              : "#1e2230",
                        }}
                      />
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* AI Summary */}
          <div
            className="glass-card p-5"
            style={{
              borderColor: `${STAGE_COLORS[data.stage]}33`,
              background: `linear-gradient(135deg, rgba(18,21,28,0.9), ${STAGE_BG[data.stage]})`,
            }}
          >
            <div className="flex items-center gap-2 mb-3">
              <span style={{ color: STAGE_COLORS[data.stage] }}>
                <SparklesIcon />
              </span>
              <h3 className="text-sm font-semibold uppercase tracking-wider" style={{ color: STAGE_COLORS[data.stage] }}>
                AI Analysis
              </h3>
            </div>
            <p className="text-sm leading-relaxed text-[var(--foreground)]">
              {data.summary}
            </p>
          </div>
        </div>
      )}

      {/* Empty state */}
      {!data && !loading && !error && (
        <div className="text-center text-[var(--muted)] mt-16 fade-in" style={{ animationDelay: "0.2s" }}>
          <div className="text-5xl mb-4">🔍</div>
          <p className="text-lg font-medium mb-1">Paste a Solana token address above</p>
          <p className="text-sm">See its lifecycle stage in under 2 seconds</p>
        </div>
      )}
    </main>
  );
}

// ── Sub-components ──────────────────────────────────────────────────

function MetricCard({
  label,
  value,
  change,
  trend,
  positive,
  stage,
}: {
  label: string;
  value: string;
  change?: number | null;
  trend?: "growing" | "stable" | "declining";
  positive?: boolean;
  stage: Stage;
}) {
  const isUp = change != null ? change >= 0 : positive ?? (trend === "growing");
  return (
    <div className="glass-card p-4 flex flex-col gap-1 group hover:border-[color:var(--accent-blue)] transition-colors duration-200">
      <span className="text-xs text-[var(--muted)] uppercase tracking-wider">
        {label}
      </span>
      <span className="text-xl font-bold">{value}</span>
      {change != null && (
        <span
          className="text-xs font-semibold flex items-center gap-1"
          style={{ color: isUp ? STAGE_COLORS.hype : STAGE_COLORS.bleed }}
        >
          {isUp ? <TrendUpIcon /> : <TrendDownIcon />}
          {pct(change)} 24h
        </span>
      )}
      {trend && (
        <span
          className="text-xs font-semibold capitalize"
          style={{
            color:
              trend === "growing"
                ? STAGE_COLORS.hype
                : trend === "declining"
                ? STAGE_COLORS.bleed
                : STAGE_COLORS.dead,
          }}
        >
          {trend}
        </span>
      )}
      {change == null && !trend && (
        <span
          className="text-xs font-semibold"
          style={{ color: isUp ? STAGE_COLORS.hype : STAGE_COLORS.bleed }}
        >
          {isUp ? "Bullish" : "Bearish"}
        </span>
      )}
    </div>
  );
}

function SignalRow({
  label,
  value,
  color,
}: {
  label: string;
  value: string;
  color: string;
}) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-xs text-[var(--muted)]">{label}</span>
      <span className="text-xs font-semibold capitalize" style={{ color }}>
        {value}
      </span>
    </div>
  );
}
