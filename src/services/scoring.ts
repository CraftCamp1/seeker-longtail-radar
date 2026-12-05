import type { LongTailPool, RiskLevel, SafetyCheckItem } from '@/src/types/radar'

export interface RawPoolMetrics {
  id: string
  poolAddress: string
  name: string
  baseSymbol: string
  quoteSymbol: string
  baseMint: string
  quoteMint: string
  dexName: string
  imageUrl: string | null
  priceUsd: number
  fdvUsd: number | null
  marketCapUsd: number | null
  reserveUsd: number
  volume5mUsd: number
  volume1hUsd: number
  volume24hUsd: number
  priceChange5mPct: number
  priceChange1hPct: number
  priceChange6hPct: number
  priceChange24hPct: number
  buys1h: number
  sells1h: number
  buys24h: number
  sells24h: number
  poolCreatedAt: string | null
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value))
}

export function computePoolAgeHours(createdAt: string | null, nowMs: number = Date.now()): number | null {
  if (!createdAt) return null
  const parsed = Date.parse(createdAt)
  if (!Number.isFinite(parsed)) return null
  return Math.max(0, (nowMs - parsed) / 3_600_000)
}

export function computeBuyPressurePct(buys: number, sells: number): number {
  const total = Math.max(0, buys) + Math.max(0, sells)
  if (total === 0) return 50
  return Math.round((Math.max(0, buys) / total) * 100)
}

export function classifyRiskLevel(riskScore: number): RiskLevel {
  if (riskScore >= 75) return 'extreme'
  if (riskScore >= 52) return 'high'
  if (riskScore >= 28) return 'medium'
  return 'low'
}

export function scorePool(raw: RawPoolMetrics, nowMs: number = Date.now()): LongTailPool {
  const reserve = Math.max(0, raw.reserveUsd)
  const vol24h = Math.max(0, raw.volume24hUsd)
  const vol1h = Math.max(0, raw.volume1hUsd)
  const fdv = raw.fdvUsd && raw.fdvUsd > 0 ? raw.fdvUsd : null
  const fdvToLiquidity = fdv !== null && reserve > 0 ? Number((fdv / reserve).toFixed(2)) : null
  const volumeToLiquidity24h = reserve > 0 ? Number((vol24h / reserve).toFixed(2)) : 0
  const buyPressure1hPct = computeBuyPressurePct(raw.buys1h, raw.sells1h)
  const buyPressure24hPct = computeBuyPressurePct(raw.buys24h, raw.sells24h)
  const poolAgeHours = computePoolAgeHours(raw.poolCreatedAt, nowMs)

  // Anomaly score (0-100): measures unusual velocity, momentum & orderflow surge.
  let anomaly = 0
  if (volumeToLiquidity24h >= 12) anomaly += 38
  else if (volumeToLiquidity24h >= 5) anomaly += 28
  else if (volumeToLiquidity24h >= 2) anomaly += 18
  else if (volumeToLiquidity24h >= 0.75) anomaly += 10

  const hourlyVelocityRatio = vol24h > 0 ? (vol1h * 24) / vol24h : 0
  if (hourlyVelocityRatio >= 3.0 && vol1h >= 5_000) anomaly += 24
  else if (hourlyVelocityRatio >= 1.8 && vol1h >= 1_000) anomaly += 15
  else if (hourlyVelocityRatio >= 1.2) anomaly += 7

  const absMove1h = Math.abs(raw.priceChange1hPct)
  if (absMove1h >= 35) anomaly += 22
  else if (absMove1h >= 15) anomaly += 14
  else if (absMove1h >= 6) anomaly += 7

  const orderflowSkew = Math.abs(buyPressure1hPct - 50)
  if (orderflowSkew >= 25 && raw.buys1h + raw.sells1h >= 20) anomaly += 16
  else if (orderflowSkew >= 12 && raw.buys1h + raw.sells1h >= 10) anomaly += 9

  const anomalyScore = clamp(Math.round(anomaly), 0, 100)

  // Risk score (0-100): higher = riskier thin liquidity, inflated FDV, young pool, or sell dump.
  let risk = 10
  const checks: SafetyCheckItem[] = []

  if (reserve >= 250_000) {
    checks.push({
      id: 'liquidity',
      label: 'Liquidity depth',
      status: 'pass',
      detail: `Deep pool liquidity ($${Math.round(reserve).toLocaleString()}).`,
    })
  } else if (reserve >= 50_000) {
    risk += 14
    checks.push({
      id: 'liquidity',
      label: 'Liquidity depth',
      status: 'warn',
      detail: `Moderate liquidity ($${Math.round(reserve).toLocaleString()}); watch slippage on >$1k trades.`,
    })
  } else if (reserve >= 15_000) {
    risk += 28
    checks.push({
      id: 'liquidity',
      label: 'Liquidity depth',
      status: 'warn',
      detail: `Thin pool ($${Math.round(reserve).toLocaleString()}); high price impact risk.`,
    })
  } else {
    risk += 42
    checks.push({
      id: 'liquidity',
      label: 'Liquidity depth',
      status: 'fail',
      detail: `Very thin liquidity ($${Math.round(reserve).toLocaleString()}); easy to rug or sandwich.`,
    })
  }

  if (fdvToLiquidity === null) {
    risk += 12
    checks.push({
      id: 'fdv-liq',
      label: 'FDV / Liquidity ratio',
      status: 'warn',
      detail: 'FDV unavailable from pool metadata; verify circulating supply.',
    })
  } else if (fdvToLiquidity <= 12) {
    checks.push({
      id: 'fdv-liq',
      label: 'FDV / Liquidity ratio',
      status: 'pass',
      detail: `Healthy ${fdvToLiquidity}x FDV-to-liquidity backing.`,
    })
  } else if (fdvToLiquidity <= 35) {
    risk += 14
    checks.push({
      id: 'fdv-liq',
      label: 'FDV / Liquidity ratio',
      status: 'warn',
      detail: `Elevated ${fdvToLiquidity}x FDV/Liquidity; valuation outpaces pool backing.`,
    })
  } else {
    risk += 26
    checks.push({
      id: 'fdv-liq',
      label: 'FDV / Liquidity ratio',
      status: 'fail',
      detail: `Stretched ${fdvToLiquidity}x FDV/Liquidity; high dilution / exit-liquidity risk.`,
    })
  }

  if (poolAgeHours === null) {
    risk += 8
    checks.push({
      id: 'age',
      label: 'Pool age',
      status: 'warn',
      detail: 'Creation timestamp unavailable.',
    })
  } else if (poolAgeHours >= 168) {
    checks.push({
      id: 'age',
      label: 'Pool age',
      status: 'pass',
      detail: `Established pool (${Math.floor(poolAgeHours / 24)}d old).`,
    })
  } else if (poolAgeHours >= 24) {
    risk += 10
    checks.push({
      id: 'age',
      label: 'Pool age',
      status: 'warn',
      detail: `Young pool (${Math.round(poolAgeHours)}h old); still in early discovery.`,
    })
  } else {
    risk += 22
    checks.push({
      id: 'age',
      label: 'Pool age',
      status: 'fail',
      detail: `Brand-new pool (${poolAgeHours.toFixed(1)}h old); highest rug window.`,
    })
  }

  const totalTx1h = raw.buys1h + raw.sells1h
  if (totalTx1h === 0) {
    risk += 8
    checks.push({
      id: 'orderflow',
      label: '1h orderflow pressure',
      status: 'warn',
      detail: 'No trades in the past hour; pool may be stale.',
    })
  } else if (buyPressure1hPct < 35) {
    risk += 18
    checks.push({
      id: 'orderflow',
      label: '1h orderflow pressure',
      status: 'fail',
      detail: `Heavy sell dominance (${buyPressure1hPct}% buys vs ${100 - buyPressure1hPct}% sells across ${totalTx1h} txns).`,
    })
  } else if (buyPressure1hPct < 45) {
    risk += 8
    checks.push({
      id: 'orderflow',
      label: '1h orderflow pressure',
      status: 'warn',
      detail: `Sellers slightly ahead (${buyPressure1hPct}% buys across ${totalTx1h} txns).`,
    })
  } else {
    checks.push({
      id: 'orderflow',
      label: '1h orderflow pressure',
      status: 'pass',
      detail: `Balanced or buyer-led flow (${buyPressure1hPct}% buys across ${totalTx1h} txns).`,
    })
  }

  if (volumeToLiquidity24h > 40 && reserve < 100_000) {
    risk += 12
    checks.push({
      id: 'turnover',
      label: 'Volume / Liquidity anomaly',
      status: 'warn',
      detail: `Extreme ${volumeToLiquidity24h}x 24h turnover on thin liquidity; inspect for bot churn.`,
    })
  } else {
    checks.push({
      id: 'turnover',
      label: 'Volume / Liquidity anomaly',
      status: 'pass',
      detail: `${volumeToLiquidity24h}x 24h volume-to-liquidity ratio.`,
    })
  }

  const riskScore = clamp(Math.round(risk), 0, 100)
  const riskLevel = classifyRiskLevel(riskScore)
  const plainLanguageVerdict = buildVerdict(raw.baseSymbol, riskLevel, anomalyScore, reserve, fdvToLiquidity)

  return {
    ...raw,
    poolAgeHours,
    fdvToLiquidity,
    volumeToLiquidity24h,
    buyPressure1hPct,
    buyPressure24hPct,
    anomalyScore,
    riskScore,
    riskLevel,
    checks,
    plainLanguageVerdict,
  }
}

function buildVerdict(
  symbol: string,
  riskLevel: RiskLevel,
  anomalyScore: number,
  reserveUsd: number,
  fdvToLiquidity: number | null,
): string {
  const liqText = `$${Math.round(reserveUsd).toLocaleString()} liquidity`
  const ratioText = fdvToLiquidity !== null ? ` and ${fdvToLiquidity}x FDV/Liq` : ''
  if (riskLevel === 'low') {
    return `${symbol} shows healthier on-chain depth (${liqText}${ratioText}).${anomalyScore >= 55 ? ' Active volume anomaly detected.' : ''}`
  }
  if (riskLevel === 'medium') {
    return `${symbol} is tradeable with caution (${liqText}${ratioText}). Size entries for slippage.`
  }
  if (riskLevel === 'high') {
    return `${symbol} carries high long-tail risk (${liqText}${ratioText}). Treat as speculative and double-check mint authority.`
  }
  return `${symbol} triggers extreme risk flags (${liqText}${ratioText}). High rug or exit-liquidity danger.`
}
