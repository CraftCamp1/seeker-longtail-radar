import Clipboard from '@react-native-clipboard/clipboard'
import { createMemoInstruction } from '@solana/spl-memo'
import { TransactionMessage, VersionedTransaction } from '@solana/web3.js'
import { useQuery } from '@tanstack/react-query'
import * as Haptics from 'expo-haptics'
import { useLocalSearchParams, useRouter } from 'expo-router'
import React, { useState } from 'react'
import {
  ActivityIndicator,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native'
import { CoinGeckoAttribution } from '@/components/coingecko-attribution'
import { SafetyChecklist } from '@/components/safety-checklist'
import { riskColor, theme } from '@/constants/theme'
import { useNetwork } from '@/features/network/use-network'
import { useRadarStore } from '@/src/context/radar-store'
import { fetchTokenScanReport } from '@/src/services/coingecko'
import { formatAgeHours, formatPercent, formatTokenPrice, formatUsd } from '@/src/services/format'
import { buildJupiterSwapUrl, fetchJupiterQuotePreview } from '@/src/services/jupiter'
import type { AlertCondition } from '@/src/types/radar'
import { ellipsify } from '@/utils/ellipsify'
import { formatError } from '@/utils/format-error'
import { useMobileWallet } from '@wallet-ui/react-native-web3js'

const SOL_AMOUNTS = [0.1, 0.5, 1]

export default function TokenDetailScreen() {
  const router = useRouter()
  const params = useLocalSearchParams<{ mint: string; symbol?: string }>()
  const mint = Array.isArray(params.mint) ? params.mint[0] : params.mint
  const { account, connection, signAndSendTransactions } = useMobileWallet()
  const { getExplorerUrl } = useNetwork()
  const { isWatchlisted, toggleWatchlist, addAlertRule } = useRadarStore()

  const [solAmount, setSolAmount] = useState(0.1)
  const [alertCondition, setAlertCondition] = useState<AlertCondition>('price_above')
  const [alertThreshold, setAlertThreshold] = useState('')
  const [notice, setNotice] = useState<string | null>(null)
  const [attesting, setAttesting] = useState(false)

  const reportQuery = useQuery({
    queryKey: ['token-report', mint],
    enabled: Boolean(mint),
    queryFn: () => fetchTokenScanReport(mint),
  })

  const report = reportQuery.data

  const quoteQuery = useQuery({
    queryKey: ['jupiter-quote', mint, solAmount, report?.decimals ?? 6],
    enabled: Boolean(mint && report),
    queryFn: () => fetchJupiterQuotePreview(mint, solAmount, report?.decimals ?? 6),
  })

  const handleSaveAlert = async () => {
    if (!report) return
    const parsed = Number(alertThreshold)
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setNotice('Enter a valid positive number for the alert threshold.')
      return
    }
    await addAlertRule({
      mintAddress: report.mintAddress,
      poolAddress: report.primaryPool?.poolAddress ?? report.mintAddress,
      symbol: report.symbol,
      name: report.name,
      condition: alertCondition,
      threshold: parsed,
    })
    setAlertThreshold('')
    setNotice(`Alert saved for ${report.symbol}. Check the Alerts tab anytime.`)
  }

  const handleAttestOnChain = async () => {
    if (!report) return
    if (!account) {
      router.push('/(tabs)/wallet')
      return
    }
    setAttesting(true)
    setNotice(null)
    try {
      const {
        context: { slot: minContextSlot },
        value: latestBlockhash,
      } = await connection.getLatestBlockhashAndContext()

      const memo = `LongTailRadarScan:${report.symbol}:${report.mintAddress.slice(0, 8)}:risk=${report.riskScore}:liq=${Math.round(report.totalReserveUsd)}`
      const message = new TransactionMessage({
        payerKey: account.publicKey,
        recentBlockhash: latestBlockhash.blockhash,
        instructions: [createMemoInstruction(memo)],
      }).compileToLegacyMessage()

      const tx = new VersionedTransaction(message)
      const sig = await signAndSendTransactions(tx, minContextSlot)
      await connection.confirmTransaction({ signature: sig, ...latestBlockhash }, 'confirmed')
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined)
      setNotice(`Scan memo confirmed on-chain: ${ellipsify(sig, 8)} (${getExplorerUrl(`tx/${sig}`)})`)
    } catch (err) {
      setNotice(formatError(err))
    } finally {
      setAttesting(false)
    }
  }

  if (reportQuery.isLoading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={theme.solanaGreen} size="large" />
        <Text style={styles.muted}>Analyzing live CoinGecko on-chain data…</Text>
      </View>
    )
  }

  if (reportQuery.isError || !report) {
    return (
      <View style={styles.center}>
        <Text style={styles.errorText}>
          {reportQuery.error instanceof Error
            ? reportQuery.error.message
            : 'Token could not be loaded.'}
        </Text>
      </View>
    )
  }

  const risk = riskColor(report.riskLevel)
  const primary = report.primaryPool
  const buyPct = primary?.buyPressure1hPct ?? 50
  const watched = isWatchlisted(report.mintAddress)

  return (
    <ScrollView contentContainerStyle={styles.content} style={styles.screen}>
      <View style={styles.heroCard}>
        <View style={styles.heroTop}>
          <View style={{ flex: 1 }}>
            <Text style={styles.symbol}>{report.symbol}</Text>
            <Text style={styles.name}>{report.name}</Text>
            <Pressable
              onPress={() => {
                Clipboard.setString(report.mintAddress)
                setNotice('Copied token mint address.')
              }}
            >
              <Text style={styles.mintText}>{ellipsify(report.mintAddress, 8)} (tap to copy)</Text>
            </Pressable>
          </View>
          <View style={{ alignItems: 'flex-end', gap: 6 }}>
            <Text style={styles.price}>{formatTokenPrice(report.priceUsd)}</Text>
            <View style={[styles.riskBadge, { backgroundColor: risk.bg }]}>
              <Text style={[styles.riskText, { color: risk.fg }]}>
                {risk.label} ({report.riskScore})
              </Text>
            </View>
          </View>
        </View>

        <Text style={styles.verdict}>{report.plainLanguageVerdict}</Text>

        <View style={styles.heroActions}>
          <Pressable
            onPress={() =>
              void toggleWatchlist({
                mintAddress: report.mintAddress,
                poolAddress: primary?.poolAddress ?? report.mintAddress,
                symbol: report.symbol,
                name: report.name,
              })
            }
            style={[styles.actionBtn, watched && styles.actionBtnActive]}
          >
            <Text style={[styles.actionBtnText, watched && styles.actionBtnTextActive]}>
              {watched ? '★ Watchlisted' : '☆ Add to Watchlist'}
            </Text>
          </Pressable>

          <Pressable
            disabled={attesting}
            onPress={handleAttestOnChain}
            style={styles.attestBtn}
          >
            <Text style={styles.attestBtnText}>
              {attesting ? 'Signing…' : account ? 'Log Scan Memo (MWA)' : 'Connect MWA'}
            </Text>
          </Pressable>
        </View>
      </View>

      {notice && (
        <View style={styles.noticeBox}>
          <Text style={styles.noticeText}>{notice}</Text>
        </View>
      )}

      <View style={styles.statsCard}>
        <Text style={styles.sectionTitle}>On-Chain Pool Metrics</Text>
        <View style={styles.grid}>
          <StatCell label="Liquidity" value={formatUsd(report.totalReserveUsd)} />
          <StatCell label="24h Volume" value={formatUsd(report.volume24hUsd)} />
          <StatCell label="FDV" value={formatUsd(report.fdvUsd)} />
          <StatCell
            label="FDV / Liq"
            value={primary?.fdvToLiquidity !== null && primary?.fdvToLiquidity !== undefined ? `${primary.fdvToLiquidity}x` : '—'}
          />
          <StatCell label="1h Change" value={formatPercent(primary?.priceChange1hPct ?? 0)} />
          <StatCell label="24h Change" value={formatPercent(primary?.priceChange24hPct ?? 0)} />
          <StatCell label="Pool Age" value={formatAgeHours(primary?.poolAgeHours ?? null)} />
          <StatCell label="Anomaly Score" value={`${report.anomalyScore} / 100`} />
        </View>

        <View style={styles.pressureBlock}>
          <View style={styles.pressureLabels}>
            <Text style={[styles.pressureText, { color: theme.solanaGreen }]}>
              Buys {buyPct}% ({primary?.buys1h ?? 0})
            </Text>
            <Text style={[styles.pressureText, { color: theme.danger }]}>
              Sells {100 - buyPct}% ({primary?.sells1h ?? 0})
            </Text>
          </View>
          <View style={styles.pressureBarBg}>
            <View style={[styles.pressureBarFill, { width: `${buyPct}%` }]} />
          </View>
        </View>
      </View>

      <View style={styles.statsCard}>
        <Text style={styles.sectionTitle}>Safety &amp; Liquidity Screener</Text>
        <SafetyChecklist checks={report.checks} />
      </View>

      <View style={styles.statsCard}>
        <Text style={styles.sectionTitle}>Jupiter Swap Quote Preview</Text>
        <View style={styles.solRow}>
          {SOL_AMOUNTS.map((amt) => (
            <Pressable
              key={amt}
              onPress={() => setSolAmount(amt)}
              style={[styles.solChip, solAmount === amt && styles.solChipActive]}
            >
              <Text style={[styles.solChipText, solAmount === amt && styles.solChipTextActive]}>
                {amt} SOL
              </Text>
            </Pressable>
          ))}
        </View>

        {quoteQuery.isLoading ? (
          <ActivityIndicator color={theme.solanaGreen} />
        ) : quoteQuery.data ? (
          <View style={styles.quoteBox}>
            <Text style={styles.quoteOut}>
              ≈ {quoteQuery.data.outAmountFormatted} {report.symbol}
            </Text>
            <Text style={styles.quoteMeta}>
              Price impact: {quoteQuery.data.priceImpactPct}% · Routes:{' '}
              {quoteQuery.data.routeLabels.join(' → ') || `${quoteQuery.data.routeCount} hop(s)`}
            </Text>
          </View>
        ) : (
          <Text style={styles.muted}>
            Live Jupiter route preview unavailable for this mint (may be illiquid or non-routed).
          </Text>
        )}

        <Pressable
          onPress={() => Linking.openURL(buildJupiterSwapUrl(report.mintAddress))}
          style={styles.jupButton}
        >
          <Text style={styles.jupButtonText}>Open Swap in Jupiter →</Text>
        </Pressable>
      </View>

      <View style={styles.statsCard}>
        <Text style={styles.sectionTitle}>Set Mobile Alert</Text>
        <View style={styles.condRow}>
          {(
            [
              { key: 'price_above', label: 'Price >=' },
              { key: 'price_below', label: 'Price <=' },
              { key: 'liquidity_below', label: 'Liq <=' },
              { key: 'volume_above', label: 'Vol >=' },
            ] as const
          ).map((c) => (
            <Pressable
              key={c.key}
              onPress={() => setAlertCondition(c.key)}
              style={[styles.condChip, alertCondition === c.key && styles.condChipActive]}
            >
              <Text style={[styles.condText, alertCondition === c.key && styles.condTextActive]}>
                {c.label}
              </Text>
            </Pressable>
          ))}
        </View>
        <View style={styles.alertInputRow}>
          <TextInput
            keyboardType="decimal-pad"
            onChangeText={setAlertThreshold}
            placeholder={
              alertCondition.startsWith('price')
                ? `e.g. ${(report.priceUsd * 1.15).toPrecision(4)}`
                : 'USD threshold e.g. 50000'
            }
            placeholderTextColor={theme.textMuted}
            style={styles.alertInput}
            value={alertThreshold}
          />
          <Pressable onPress={() => void handleSaveAlert()} style={styles.saveAlertBtn}>
            <Text style={styles.saveAlertText}>Save Alert</Text>
          </Pressable>
        </View>
      </View>

      <CoinGeckoAttribution context="Token detail, safety & liquidity data" />
    </ScrollView>
  )
}

function StatCell({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.statCell}>
      <Text style={styles.statLabel}>{label}</Text>
      <Text style={styles.statValue}>{value}</Text>
    </View>
  )
}

const styles = StyleSheet.create({
  actionBtn: {
    alignItems: 'center',
    backgroundColor: theme.surface,
    borderColor: theme.border,
    borderRadius: theme.radiusSm,
    borderWidth: 1,
    flex: 1,
    paddingVertical: 10,
  },
  actionBtnActive: {
    backgroundColor: theme.solanaGreenDim,
    borderColor: theme.solanaGreen,
  },
  actionBtnText: {
    color: theme.text,
    fontSize: 12,
    fontWeight: '700',
  },
  actionBtnTextActive: {
    color: theme.solanaGreen,
  },
  alertInput: {
    backgroundColor: theme.surface,
    borderColor: theme.border,
    borderRadius: theme.radiusSm,
    borderWidth: 1,
    color: theme.text,
    flex: 1,
    fontSize: 13,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  alertInputRow: {
    flexDirection: 'row',
    gap: 8,
  },
  attestBtn: {
    alignItems: 'center',
    backgroundColor: theme.solanaPurple,
    borderRadius: theme.radiusSm,
    flex: 1,
    paddingVertical: 10,
  },
  attestBtnText: {
    color: theme.text,
    fontSize: 12,
    fontWeight: '700',
  },
  center: {
    alignItems: 'center',
    backgroundColor: theme.bg,
    flex: 1,
    gap: 10,
    justifyContent: 'center',
    padding: 24,
  },
  condChip: {
    backgroundColor: theme.surface,
    borderColor: theme.border,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  condChipActive: {
    backgroundColor: theme.solanaGreenDim,
    borderColor: theme.solanaGreen,
  },
  condRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  condText: {
    color: theme.textSecondary,
    fontSize: 11,
    fontWeight: '700',
  },
  condTextActive: {
    color: theme.solanaGreen,
  },
  content: {
    gap: 14,
    padding: 14,
    paddingBottom: 36,
  },
  errorText: {
    color: theme.danger,
    fontSize: 14,
    textAlign: 'center',
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  heroActions: {
    flexDirection: 'row',
    gap: 8,
  },
  heroCard: {
    backgroundColor: theme.card,
    borderColor: theme.border,
    borderRadius: theme.radiusMd,
    borderWidth: 1,
    gap: 12,
    padding: 14,
  },
  heroTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  jupButton: {
    alignItems: 'center',
    backgroundColor: theme.solanaGreen,
    borderRadius: theme.radiusSm,
    paddingVertical: 11,
  },
  jupButtonText: {
    color: theme.bg,
    fontSize: 13,
    fontWeight: '800',
  },
  mintText: {
    color: theme.textMuted,
    fontSize: 11,
    marginTop: 4,
  },
  muted: {
    color: theme.textSecondary,
    fontSize: 13,
  },
  name: {
    color: theme.textSecondary,
    fontSize: 13,
    marginTop: 2,
  },
  noticeBox: {
    backgroundColor: theme.infoDim,
    borderColor: theme.info,
    borderRadius: theme.radiusSm,
    borderWidth: 1,
    padding: 11,
  },
  noticeText: {
    color: theme.text,
    fontSize: 12,
    lineHeight: 17,
  },
  pressureBarBg: {
    backgroundColor: theme.danger,
    borderRadius: 999,
    height: 8,
    overflow: 'hidden',
  },
  pressureBarFill: {
    backgroundColor: theme.solanaGreen,
    height: '100%',
  },
  pressureBlock: {
    gap: 6,
    marginTop: 4,
  },
  pressureLabels: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  pressureText: {
    fontSize: 12,
    fontWeight: '700',
  },
  price: {
    color: theme.text,
    fontSize: 19,
    fontWeight: '800',
  },
  quoteBox: {
    backgroundColor: theme.surface,
    borderRadius: theme.radiusSm,
    gap: 4,
    padding: 12,
  },
  quoteMeta: {
    color: theme.textSecondary,
    fontSize: 12,
  },
  quoteOut: {
    color: theme.solanaGreen,
    fontSize: 17,
    fontWeight: '800',
  },
  riskBadge: {
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  riskText: {
    fontSize: 11,
    fontWeight: '800',
  },
  saveAlertBtn: {
    backgroundColor: theme.solanaGreen,
    borderRadius: theme.radiusSm,
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  saveAlertText: {
    color: theme.bg,
    fontSize: 13,
    fontWeight: '800',
  },
  screen: {
    backgroundColor: theme.bg,
    flex: 1,
  },
  sectionTitle: {
    color: theme.text,
    fontSize: 15,
    fontWeight: '700',
  },
  solChip: {
    backgroundColor: theme.surface,
    borderColor: theme.border,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  solChipActive: {
    backgroundColor: theme.solanaGreenDim,
    borderColor: theme.solanaGreen,
  },
  solChipText: {
    color: theme.textSecondary,
    fontSize: 12,
    fontWeight: '700',
  },
  solChipTextActive: {
    color: theme.solanaGreen,
  },
  solRow: {
    flexDirection: 'row',
    gap: 8,
  },
  statCell: {
    backgroundColor: theme.surface,
    borderRadius: theme.radiusSm,
    flexBasis: '47%',
    flexGrow: 1,
    padding: 10,
  },
  statLabel: {
    color: theme.textMuted,
    fontSize: 11,
  },
  statValue: {
    color: theme.text,
    fontSize: 14,
    fontWeight: '700',
    marginTop: 2,
  },
  statsCard: {
    backgroundColor: theme.card,
    borderColor: theme.border,
    borderRadius: theme.radiusMd,
    borderWidth: 1,
    gap: 10,
    padding: 14,
  },
  symbol: {
    color: theme.text,
    fontSize: 22,
    fontWeight: '800',
  },
  verdict: {
    color: theme.text,
    fontSize: 13,
    lineHeight: 19,
  },
})
