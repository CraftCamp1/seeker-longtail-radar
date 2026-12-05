import React from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { riskColor, theme } from '@/constants/theme'
import { formatAgeHours, formatPercent, formatTokenPrice, formatUsd } from '@/src/services/format'
import type { LongTailPool } from '@/src/types/radar'

interface PoolCardProps {
  pool: LongTailPool
  isWatchlisted: boolean
  onPress: () => void
  onToggleWatchlist: () => void
}

export function PoolCard({ pool, isWatchlisted, onPress, onToggleWatchlist }: PoolCardProps) {
  const risk = riskColor(pool.riskLevel)
  const changePositive = pool.priceChange24hPct >= 0

  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.card, pressed && styles.pressed]}>
      <View style={styles.headerRow}>
        <View style={styles.titleBlock}>
          <View style={styles.symbolRow}>
            <Text numberOfLines={1} style={styles.symbol}>
              {pool.baseSymbol}
            </Text>
            <Text style={styles.pair}>/ {pool.quoteSymbol}</Text>
            <View style={styles.dexBadge}>
              <Text numberOfLines={1} style={styles.dexText}>
                {pool.dexName}
              </Text>
            </View>
          </View>
          <Text style={styles.subline}>
            Age {formatAgeHours(pool.poolAgeHours)} · Buy flow {pool.buyPressure1hPct}% (1h)
          </Text>
        </View>

        <View style={styles.priceBlock}>
          <Text style={styles.price}>{formatTokenPrice(pool.priceUsd)}</Text>
          <Text style={[styles.change, { color: changePositive ? theme.solanaGreen : theme.danger }]}>
            {formatPercent(pool.priceChange24hPct)} (24h)
          </Text>
        </View>
      </View>

      <View style={styles.metricsRow}>
        <View style={styles.metricCell}>
          <Text style={styles.metricLabel}>Liquidity</Text>
          <Text style={styles.metricValue}>{formatUsd(pool.reserveUsd)}</Text>
        </View>
        <View style={styles.metricCell}>
          <Text style={styles.metricLabel}>24h Vol</Text>
          <Text style={styles.metricValue}>{formatUsd(pool.volume24hUsd)}</Text>
        </View>
        <View style={styles.metricCell}>
          <Text style={styles.metricLabel}>FDV / Liq</Text>
          <Text style={styles.metricValue}>
            {pool.fdvToLiquidity !== null ? `${pool.fdvToLiquidity}x` : '—'}
          </Text>
        </View>
        <View style={styles.metricCell}>
          <Text style={styles.metricLabel}>Vol / Liq</Text>
          <Text style={styles.metricValue}>{pool.volumeToLiquidity24h}x</Text>
        </View>
      </View>

      <View style={styles.footerRow}>
        <View style={styles.badges}>
          <View style={[styles.pill, { backgroundColor: risk.bg }]}>
            <Text style={[styles.pillText, { color: risk.fg }]}>
              {risk.label} ({pool.riskScore})
            </Text>
          </View>
          <View style={[styles.pill, { backgroundColor: theme.solanaPurpleDim }]}>
            <Text style={[styles.pillText, { color: '#C4B5FD' }]}>
              ANOMALY {pool.anomalyScore}
            </Text>
          </View>
        </View>

        <Pressable
          accessibilityLabel={isWatchlisted ? 'Remove from watchlist' : 'Add to watchlist'}
          hitSlop={10}
          onPress={(e) => {
            e.stopPropagation()
            onToggleWatchlist()
          }}
          style={[styles.watchButton, isWatchlisted && styles.watchButtonActive]}
        >
          <Text style={[styles.watchText, isWatchlisted && styles.watchTextActive]}>
            {isWatchlisted ? '★ Watching' : '☆ Watch'}
          </Text>
        </Pressable>
      </View>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  badges: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  card: {
    backgroundColor: theme.card,
    borderColor: theme.border,
    borderRadius: theme.radiusMd,
    borderWidth: 1,
    gap: 10,
    padding: 14,
  },
  change: {
    fontSize: 12,
    fontWeight: '600',
  },
  dexBadge: {
    backgroundColor: theme.surface,
    borderColor: theme.border,
    borderRadius: 6,
    borderWidth: 1,
    maxWidth: 110,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  dexText: {
    color: theme.textSecondary,
    fontSize: 10,
    fontWeight: '600',
  },
  footerRow: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 2,
  },
  headerRow: {
    alignItems: 'flex-start',
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  metricCell: {
    flex: 1,
  },
  metricLabel: {
    color: theme.textMuted,
    fontSize: 11,
  },
  metricValue: {
    color: theme.text,
    fontSize: 13,
    fontWeight: '600',
    marginTop: 2,
  },
  metricsRow: {
    backgroundColor: theme.surface,
    borderRadius: theme.radiusSm,
    flexDirection: 'row',
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  pair: {
    color: theme.textSecondary,
    fontSize: 13,
  },
  pill: {
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  pillText: {
    fontSize: 11,
    fontWeight: '700',
  },
  pressed: {
    borderColor: theme.solanaGreen,
    opacity: 0.92,
  },
  price: {
    color: theme.text,
    fontSize: 15,
    fontWeight: '700',
  },
  priceBlock: {
    alignItems: 'flex-end',
  },
  subline: {
    color: theme.textSecondary,
    fontSize: 12,
    marginTop: 3,
  },
  symbol: {
    color: theme.text,
    fontSize: 16,
    fontWeight: '700',
    maxWidth: 120,
  },
  symbolRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 5,
  },
  titleBlock: {
    flex: 1,
    paddingRight: 10,
  },
  watchButton: {
    borderColor: theme.border,
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  watchButtonActive: {
    backgroundColor: theme.solanaGreenDim,
    borderColor: theme.solanaGreen,
  },
  watchText: {
    color: theme.textSecondary,
    fontSize: 11,
    fontWeight: '600',
  },
  watchTextActive: {
    color: theme.solanaGreen,
  },
})
