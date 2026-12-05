import { useRouter } from 'expo-router'
import React, { useState } from 'react'
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { CoinGeckoAttribution } from '@/components/coingecko-attribution'
import { theme } from '@/constants/theme'
import { useRadarStore } from '@/src/context/radar-store'
import { fetchTokenScanReport } from '@/src/services/coingecko'
import { formatUsd } from '@/src/services/format'
import type { AlertCondition, LongTailPool } from '@/src/types/radar'
import { useMobileWallet } from '@wallet-ui/react-native-web3js'

function conditionLabel(condition: AlertCondition): string {
  switch (condition) {
    case 'price_above':
      return 'Price >='
    case 'price_below':
      return 'Price <='
    case 'liquidity_below':
      return 'Liquidity <='
    case 'volume_above':
      return '24h Vol >='
  }
}

export default function AlertsScreen() {
  const router = useRouter()
  const { account, signMessages } = useMobileWallet()
  const {
    watchlist,
    alerts,
    triggeredHistory,
    toggleWatchlist,
    toggleAlertRule,
    removeAlertRule,
    runAlertEvaluation,
    clearTriggeredHistory,
  } = useRadarStore()

  const [checking, setChecking] = useState(false)
  const [statusMessage, setStatusMessage] = useState<string | null>(null)

  const handleCheckNow = async () => {
    if (alerts.length === 0) {
      setStatusMessage('No active alerts yet. Open any token from Radar or Scan to add one.')
      return
    }
    setChecking(true)
    setStatusMessage(null)
    try {
      const uniqueMints = [...new Set(alerts.filter((a) => a.enabled).map((a) => a.mintAddress))]
      const reports = await Promise.all(
        uniqueMints.map((mint) => fetchTokenScanReport(mint, { bypassCache: true }).catch(() => null)),
      )
      const livePools: LongTailPool[] = reports
        .map((r) => r?.primaryPool)
        .filter((p): p is LongTailPool => Boolean(p))

      const triggered = await runAlertEvaluation(livePools)
      if (triggered.length > 0) {
        setStatusMessage(`Triggered ${triggered.length} alert(s) and sent native notification.`)
      } else {
        setStatusMessage(`Checked ${uniqueMints.length} token(s) live via CoinGecko — no thresholds crossed.`)
      }
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : 'Alert check failed.')
    } finally {
      setChecking(false)
    }
  }

  const handleSignWatchlist = async () => {
    if (!account) {
      router.push('/(tabs)/wallet')
      return
    }
    try {
      const payload = `LongTail Radar Alert Snapshot\nWallet: ${account.address.toString()}\nWatchlist: ${watchlist.map((w) => w.symbol).join(', ') || 'none'}\nActive Alerts: ${alerts.length}\nTimestamp: ${new Date().toISOString()}`
      await signMessages(new TextEncoder().encode(payload))
      setStatusMessage('Signed watchlist & alert commitment via Mobile Wallet Adapter.')
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : 'Wallet signature cancelled.')
    }
  }

  return (
    <SafeAreaView edges={['top']} style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <Text style={styles.title}>Alerts &amp; Watchlist</Text>
          <Text style={styles.subtitle}>
            Track long-tail tokens and get native Android notifications when price, liquidity, or
            24h volume crosses your threshold.
          </Text>
        </View>

        <View style={styles.actionsRow}>
          <Pressable disabled={checking} onPress={handleCheckNow} style={styles.primaryButton}>
            {checking ? (
              <ActivityIndicator color={theme.bg} size="small" />
            ) : (
              <Text style={styles.primaryButtonText}>Check Alerts Live</Text>
            )}
          </Pressable>
          <Pressable onPress={handleSignWatchlist} style={styles.secondaryButton}>
            <Text style={styles.secondaryButtonText}>
              {account ? 'Sign Snapshot (MWA)' : 'Connect MWA'}
            </Text>
          </Pressable>
        </View>

        {statusMessage && (
          <View style={styles.statusBanner}>
            <Text style={styles.statusText}>{statusMessage}</Text>
          </View>
        )}

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Active Alert Rules ({alerts.length})</Text>
          {alerts.length === 0 ? (
            <View style={styles.emptyCard}>
              <Text style={styles.emptyText}>
                No alerts configured. Tap any token on Radar or Scan QR to set a price, liquidity,
                or volume surge alert.
              </Text>
            </View>
          ) : (
            alerts.map((rule) => (
              <View key={rule.id} style={styles.itemCard}>
                <View style={styles.itemHeader}>
                  <Pressable
                    onPress={() =>
                      router.push({
                        pathname: '/token/[mint]',
                        params: { mint: rule.mintAddress, symbol: rule.symbol },
                      })
                    }
                    style={{ flex: 1 }}
                  >
                    <Text style={styles.itemTitle}>{rule.symbol}</Text>
                    <Text style={styles.itemSub}>
                      {conditionLabel(rule.condition)}{' '}
                      {rule.condition === 'price_above' || rule.condition === 'price_below'
                        ? `$${rule.threshold}`
                        : formatUsd(rule.threshold)}
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => void toggleAlertRule(rule.id)}
                    style={[styles.toggleChip, rule.enabled && styles.toggleChipOn]}
                  >
                    <Text style={[styles.toggleText, rule.enabled && styles.toggleTextOn]}>
                      {rule.enabled ? 'ON' : 'PAUSED'}
                    </Text>
                  </Pressable>
                  <Pressable onPress={() => void removeAlertRule(rule.id)} style={styles.deleteBtn}>
                    <Text style={styles.deleteBtnText}>✕</Text>
                  </Pressable>
                </View>
              </View>
            ))
          )}
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Watchlist ({watchlist.length})</Text>
          {watchlist.length === 0 ? (
            <View style={styles.emptyCard}>
              <Text style={styles.emptyText}>Star tokens on the Radar tab to keep them pinned here.</Text>
            </View>
          ) : (
            watchlist.map((item) => (
              <View key={item.mintAddress} style={styles.itemCard}>
                <View style={styles.itemHeader}>
                  <Pressable
                    onPress={() =>
                      router.push({
                        pathname: '/token/[mint]',
                        params: { mint: item.mintAddress, symbol: item.symbol },
                      })
                    }
                    style={{ flex: 1 }}
                  >
                    <Text style={styles.itemTitle}>{item.symbol}</Text>
                    <Text numberOfLines={1} style={styles.itemSub}>
                      {item.name} · {item.mintAddress.slice(0, 8)}…
                    </Text>
                  </Pressable>
                  <Pressable onPress={() => void toggleWatchlist(item)} style={styles.deleteBtn}>
                    <Text style={styles.deleteBtnText}>Remove</Text>
                  </Pressable>
                </View>
              </View>
            ))
          )}
        </View>

        {triggeredHistory.length > 0 && (
          <View style={styles.section}>
            <View style={styles.sectionRow}>
              <Text style={styles.sectionTitle}>Triggered History ({triggeredHistory.length})</Text>
              <Pressable onPress={() => void clearTriggeredHistory()}>
                <Text style={styles.clearLink}>Clear</Text>
              </Pressable>
            </View>
            {triggeredHistory.map((item, idx) => (
              <View key={`${item.ruleId}-${idx}`} style={styles.triggeredCard}>
                <Text style={styles.triggeredTitle}>{item.symbol} Alert Fired</Text>
                <Text style={styles.triggeredMsg}>{item.message}</Text>
              </View>
            ))}
          </View>
        )}

        <CoinGeckoAttribution context="Alert threshold evaluation" />
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  actionsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  clearLink: {
    color: theme.textSecondary,
    fontSize: 12,
    fontWeight: '600',
  },
  content: {
    gap: 16,
    padding: 14,
    paddingBottom: 32,
  },
  deleteBtn: {
    backgroundColor: theme.surface,
    borderColor: theme.border,
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  deleteBtnText: {
    color: theme.textSecondary,
    fontSize: 12,
    fontWeight: '600',
  },
  emptyCard: {
    backgroundColor: theme.surface,
    borderColor: theme.borderSubtle,
    borderRadius: theme.radiusMd,
    borderWidth: 1,
    padding: 14,
  },
  emptyText: {
    color: theme.textSecondary,
    fontSize: 13,
    lineHeight: 19,
  },
  header: {
    gap: 4,
  },
  itemCard: {
    backgroundColor: theme.card,
    borderColor: theme.border,
    borderRadius: theme.radiusMd,
    borderWidth: 1,
    padding: 12,
  },
  itemHeader: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 8,
  },
  itemSub: {
    color: theme.textSecondary,
    fontSize: 12,
    marginTop: 2,
  },
  itemTitle: {
    color: theme.text,
    fontSize: 15,
    fontWeight: '700',
  },
  primaryButton: {
    alignItems: 'center',
    backgroundColor: theme.solanaGreen,
    borderRadius: theme.radiusSm,
    flex: 1,
    justifyContent: 'center',
    paddingVertical: 11,
  },
  primaryButtonText: {
    color: theme.bg,
    fontSize: 13,
    fontWeight: '800',
  },
  screen: {
    backgroundColor: theme.bg,
    flex: 1,
  },
  secondaryButton: {
    alignItems: 'center',
    backgroundColor: theme.solanaPurpleDim,
    borderColor: theme.solanaPurple,
    borderRadius: theme.radiusSm,
    borderWidth: 1,
    justifyContent: 'center',
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  secondaryButtonText: {
    color: '#DDD6FE',
    fontSize: 12,
    fontWeight: '700',
  },
  section: {
    gap: 8,
  },
  sectionRow: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  sectionTitle: {
    color: theme.text,
    fontSize: 15,
    fontWeight: '700',
  },
  statusBanner: {
    backgroundColor: theme.infoDim,
    borderColor: theme.info,
    borderRadius: theme.radiusSm,
    borderWidth: 1,
    padding: 11,
  },
  statusText: {
    color: theme.text,
    fontSize: 12,
    lineHeight: 18,
  },
  subtitle: {
    color: theme.textSecondary,
    fontSize: 13,
    lineHeight: 19,
  },
  title: {
    color: theme.text,
    fontSize: 21,
    fontWeight: '800',
  },
  toggleChip: {
    backgroundColor: theme.surface,
    borderColor: theme.border,
    borderRadius: 6,
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  toggleChipOn: {
    backgroundColor: theme.solanaGreenDim,
    borderColor: theme.solanaGreen,
  },
  toggleText: {
    color: theme.textMuted,
    fontSize: 11,
    fontWeight: '700',
  },
  toggleTextOn: {
    color: theme.solanaGreen,
  },
  triggeredCard: {
    backgroundColor: theme.amberDim,
    borderColor: theme.amber,
    borderRadius: theme.radiusSm,
    borderWidth: 1,
    gap: 3,
    padding: 11,
  },
  triggeredMsg: {
    color: theme.text,
    fontSize: 12,
    lineHeight: 17,
  },
  triggeredTitle: {
    color: theme.amber,
    fontSize: 13,
    fontWeight: '700',
  },
})
