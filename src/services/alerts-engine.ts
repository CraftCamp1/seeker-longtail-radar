import type { LongTailPool, PriceAlertRule, TriggeredAlert } from '@/src/types/radar'

export function evaluateAlertRule(
  rule: PriceAlertRule,
  pool: LongTailPool,
  nowIso: string = new Date().toISOString(),
): TriggeredAlert | null {
  if (!rule.enabled) return null

  switch (rule.condition) {
    case 'price_above':
      if (pool.priceUsd >= rule.threshold) {
        return {
          ruleId: rule.id,
          symbol: rule.symbol,
          mintAddress: rule.mintAddress,
          condition: rule.condition,
          threshold: rule.threshold,
          observedValue: pool.priceUsd,
          message: `${rule.symbol} crossed above $${rule.threshold} (now $${pool.priceUsd.toPrecision(5)}).`,
          triggeredAt: nowIso,
        }
      }
      return null
    case 'price_below':
      if (pool.priceUsd <= rule.threshold) {
        return {
          ruleId: rule.id,
          symbol: rule.symbol,
          mintAddress: rule.mintAddress,
          condition: rule.condition,
          threshold: rule.threshold,
          observedValue: pool.priceUsd,
          message: `${rule.symbol} dropped below $${rule.threshold} (now $${pool.priceUsd.toPrecision(5)}).`,
          triggeredAt: nowIso,
        }
      }
      return null
    case 'liquidity_below':
      if (pool.reserveUsd <= rule.threshold) {
        return {
          ruleId: rule.id,
          symbol: rule.symbol,
          mintAddress: rule.mintAddress,
          condition: rule.condition,
          threshold: rule.threshold,
          observedValue: pool.reserveUsd,
          message: `${rule.symbol} liquidity fell to $${Math.round(pool.reserveUsd).toLocaleString()} (alert <= $${Math.round(rule.threshold).toLocaleString()}).`,
          triggeredAt: nowIso,
        }
      }
      return null
    case 'volume_above':
      if (pool.volume24hUsd >= rule.threshold) {
        return {
          ruleId: rule.id,
          symbol: rule.symbol,
          mintAddress: rule.mintAddress,
          condition: rule.condition,
          threshold: rule.threshold,
          observedValue: pool.volume24hUsd,
          message: `${rule.symbol} 24h volume surged past $${Math.round(rule.threshold).toLocaleString()} ($${Math.round(pool.volume24hUsd).toLocaleString()}).`,
          triggeredAt: nowIso,
        }
      }
      return null
  }
}

export function evaluateAlerts(
  rules: PriceAlertRule[],
  poolsByMintOrPool: Map<string, LongTailPool>,
  nowIso: string = new Date().toISOString(),
): TriggeredAlert[] {
  const triggered: TriggeredAlert[] = []
  for (const rule of rules) {
    const pool = poolsByMintOrPool.get(rule.mintAddress) ?? poolsByMintOrPool.get(rule.poolAddress)
    if (!pool) continue
    const match = evaluateAlertRule(rule, pool, nowIso)
    if (match) triggered.push(match)
  }
  return triggered
}
