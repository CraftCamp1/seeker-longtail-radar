import Clipboard from '@react-native-clipboard/clipboard'
import { CameraView, useCameraPermissions } from 'expo-camera'
import * as Haptics from 'expo-haptics'
import { useRouter } from 'expo-router'
import React, { useState } from 'react'
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { CoinGeckoAttribution } from '@/components/coingecko-attribution'
import { SafetyChecklist } from '@/components/safety-checklist'
import { riskColor, theme } from '@/constants/theme'
import { fetchPoolByAddress, fetchTokenScanReport } from '@/src/services/coingecko'
import { formatTokenPrice, formatUsd } from '@/src/services/format'
import { parseSolanaScanInput } from '@/src/services/mint-parser'
import { BONK_MINT, JUP_MINT } from '@/src/services/portfolio-analyzer'
import type { TokenSafetyReport } from '@/src/types/radar'

const QUICK_MINTS: { label: string; mint: string }[] = [
  { label: 'BONK', mint: BONK_MINT },
  { label: 'JUP', mint: JUP_MINT },
  { label: 'WIF', mint: 'EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm' },
  { label: 'RAY', mint: '4k3Dyjzvzp8eMZWUXbBCjEvwSkkk59S5iCNLY3QrkX6R' },
]

export default function ScanScreen() {
  const router = useRouter()
  const [permission, requestPermission] = useCameraPermissions()
  const [cameraOpen, setCameraOpen] = useState(false)
  const [inputValue, setInputValue] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [report, setReport] = useState<TokenSafetyReport | null>(null)
  const [scanSource, setScanSource] = useState<string | null>(null)

  const runScan = async (rawValue: string) => {
    const parsed = parseSolanaScanInput(rawValue)
    if (parsed.kind === 'invalid' || !parsed.address) {
      setError('Not a valid Solana token mint, pool address, Solana Pay URI, or DEX URL.')
      return
    }

    setCameraOpen(false)
    setLoading(true)
    setError(null)
    setScanSource(parsed.source)
    setInputValue(parsed.address)

    try {
      let mintToScan = parsed.address
      if (parsed.kind === 'pool') {
        const pool = await fetchPoolByAddress(parsed.address)
        if (pool?.baseMint) {
          mintToScan = pool.baseMint
        }
      }
      const result = await fetchTokenScanReport(mintToScan)
      setReport(result)
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined)
    } catch (err) {
      setReport(null)
      setError(err instanceof Error ? err.message : 'Failed to inspect token via CoinGecko.')
    } finally {
      setLoading(false)
    }
  }

  const handleOpenCamera = async () => {
    if (!permission?.granted) {
      const granted = await requestPermission()
      if (!granted.granted) {
        setError('Camera permission denied. You can still paste any Solana mint or URL below.')
        return
      }
    }
    setError(null)
    setCameraOpen((prev) => !prev)
  }

  const handlePaste = async () => {
    const text = await Clipboard.getString()
    if (text.trim()) {
      setInputValue(text.trim())
      await runScan(text.trim())
    }
  }

  const risk = report ? riskColor(report.riskLevel) : null

  return (
    <SafeAreaView edges={['top']} style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.header}>
          <Text style={styles.title}>Scan Before You Buy</Text>
          <Text style={styles.subtitle}>
            Scan a Solana token QR / Solana Pay code with your phone camera, or paste any mint or
            DEX link for an instant CoinGecko liquidity &amp; rug-risk check.
          </Text>
        </View>

        <View style={styles.cameraActions}>
          <Pressable onPress={handleOpenCamera} style={styles.primaryButton}>
            <Text style={styles.primaryButtonText}>
              {cameraOpen ? 'Close Camera Scanner' : 'Open QR Camera Scanner'}
            </Text>
          </Pressable>
          <Pressable onPress={handlePaste} style={styles.secondaryButton}>
            <Text style={styles.secondaryButtonText}>Paste</Text>
          </Pressable>
        </View>

        {cameraOpen && (
          <View style={styles.cameraBox}>
            <CameraView
              barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
              onBarcodeScanned={({ data }) => {
                if (data) void runScan(data)
              }}
              style={styles.camera}
            />
            <View pointerEvents="none" style={styles.cameraOverlay}>
              <View style={styles.scanFrame} />
              <Text style={styles.scanHint}>Align Solana token or Solana Pay QR</Text>
            </View>
          </View>
        )}

        <View style={styles.inputRow}>
          <TextInput
            autoCapitalize="none"
            autoCorrect={false}
            onChangeText={setInputValue}
            onSubmitEditing={() => void runScan(inputValue)}
            placeholder="Mint address, solana:... QR, or Solscan/GeckoTerminal URL"
            placeholderTextColor={theme.textMuted}
            style={styles.input}
            value={inputValue}
          />
          <Pressable onPress={() => void runScan(inputValue)} style={styles.scanBtn}>
            <Text style={styles.scanBtnText}>Scan</Text>
          </Pressable>
        </View>

        <View style={styles.quickSection}>
          <Text style={styles.sectionLabel}>Quick Demo Scans (Live CoinGecko Data)</Text>
          <View style={styles.quickRow}>
            {QUICK_MINTS.map((item) => (
              <Pressable
                key={item.label}
                onPress={() => void runScan(item.mint)}
                style={styles.quickChip}
              >
                <Text style={styles.quickChipText}>{item.label}</Text>
              </Pressable>
            ))}
          </View>
        </View>

        {loading && (
          <View style={styles.loadingCard}>
            <ActivityIndicator color={theme.solanaGreen} />
            <Text style={styles.loadingText}>Querying live CoinGecko &amp; GeckoTerminal pools…</Text>
          </View>
        )}

        {error && (
          <View style={styles.errorCard}>
            <Text style={styles.errorText}>{error}</Text>
          </View>
        )}

        {report && risk && (
          <View style={styles.reportCard}>
            <View style={styles.reportTop}>
              <View style={{ flex: 1 }}>
                <Text style={styles.reportSymbol}>
                  {report.symbol} <Text style={styles.reportName}>· {report.name}</Text>
                </Text>
                <Text style={styles.reportMeta}>
                  {formatTokenPrice(report.priceUsd)} · Source: {scanSource ?? 'mint'}
                </Text>
              </View>
              <View style={[styles.riskBadge, { backgroundColor: risk.bg }]}>
                <Text style={[styles.riskBadgeText, { color: risk.fg }]}>
                  {risk.label} ({report.riskScore})
                </Text>
              </View>
            </View>

            <Text style={styles.verdict}>{report.plainLanguageVerdict}</Text>

            <View style={styles.statsGrid}>
              <View style={styles.statBox}>
                <Text style={styles.statLabel}>Total Liquidity</Text>
                <Text style={styles.statValue}>{formatUsd(report.totalReserveUsd)}</Text>
              </View>
              <View style={styles.statBox}>
                <Text style={styles.statLabel}>24h Volume</Text>
                <Text style={styles.statValue}>{formatUsd(report.volume24hUsd)}</Text>
              </View>
              <View style={styles.statBox}>
                <Text style={styles.statLabel}>FDV</Text>
                <Text style={styles.statValue}>{formatUsd(report.fdvUsd)}</Text>
              </View>
              <View style={styles.statBox}>
                <Text style={styles.statLabel}>Active Pools</Text>
                <Text style={styles.statValue}>{report.topPools.length}</Text>
              </View>
            </View>

            <SafetyChecklist checks={report.checks} />

            <Pressable
              onPress={() =>
                router.push({
                  pathname: '/token/[mint]',
                  params: { mint: report.mintAddress, symbol: report.symbol },
                })
              }
              style={styles.detailButton}
            >
              <Text style={styles.detailButtonText}>
                Open Full Intelligence, Jupiter Quote &amp; Alerts →
              </Text>
            </Pressable>
          </View>
        )}

        <CoinGeckoAttribution context="Token safety & DEX pool metrics" />
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  camera: {
    height: 250,
    width: '100%',
  },
  cameraActions: {
    flexDirection: 'row',
    gap: 8,
  },
  cameraBox: {
    borderColor: theme.solanaGreen,
    borderRadius: theme.radiusMd,
    borderWidth: 1.5,
    overflow: 'hidden',
    position: 'relative',
  },
  cameraOverlay: {
    alignItems: 'center',
    bottom: 0,
    justifyContent: 'center',
    left: 0,
    position: 'absolute',
    right: 0,
    top: 0,
  },
  content: {
    gap: 14,
    padding: 14,
    paddingBottom: 32,
  },
  detailButton: {
    alignItems: 'center',
    backgroundColor: theme.solanaPurple,
    borderRadius: theme.radiusSm,
    paddingVertical: 12,
  },
  detailButtonText: {
    color: theme.text,
    fontSize: 13,
    fontWeight: '700',
  },
  errorCard: {
    backgroundColor: theme.dangerDim,
    borderColor: theme.danger,
    borderRadius: theme.radiusSm,
    borderWidth: 1,
    padding: 12,
  },
  errorText: {
    color: '#FCA5A5',
    fontSize: 13,
  },
  header: {
    gap: 4,
  },
  input: {
    backgroundColor: theme.surface,
    borderColor: theme.border,
    borderRadius: theme.radiusSm,
    borderWidth: 1,
    color: theme.text,
    flex: 1,
    fontSize: 13,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  inputRow: {
    flexDirection: 'row',
    gap: 8,
  },
  loadingCard: {
    alignItems: 'center',
    backgroundColor: theme.card,
    borderColor: theme.border,
    borderRadius: theme.radiusMd,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 10,
    padding: 14,
  },
  loadingText: {
    color: theme.textSecondary,
    fontSize: 13,
  },
  primaryButton: {
    alignItems: 'center',
    backgroundColor: theme.solanaGreen,
    borderRadius: theme.radiusSm,
    flex: 1,
    paddingVertical: 12,
  },
  primaryButtonText: {
    color: theme.bg,
    fontSize: 14,
    fontWeight: '800',
  },
  quickChip: {
    backgroundColor: theme.card,
    borderColor: theme.border,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  quickChipText: {
    color: theme.text,
    fontSize: 12,
    fontWeight: '700',
  },
  quickRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  quickSection: {
    gap: 8,
  },
  reportCard: {
    backgroundColor: theme.card,
    borderColor: theme.border,
    borderRadius: theme.radiusMd,
    borderWidth: 1,
    gap: 12,
    padding: 14,
  },
  reportMeta: {
    color: theme.textSecondary,
    fontSize: 12,
    marginTop: 2,
  },
  reportName: {
    color: theme.textSecondary,
    fontSize: 14,
    fontWeight: '500',
  },
  reportSymbol: {
    color: theme.text,
    fontSize: 18,
    fontWeight: '800',
  },
  reportTop: {
    alignItems: 'flex-start',
    flexDirection: 'row',
    gap: 8,
  },
  riskBadge: {
    borderRadius: 8,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  riskBadgeText: {
    fontSize: 11,
    fontWeight: '800',
  },
  scanBtn: {
    backgroundColor: theme.cardElevated,
    borderColor: theme.border,
    borderRadius: theme.radiusSm,
    borderWidth: 1,
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  scanBtnText: {
    color: theme.text,
    fontWeight: '700',
  },
  scanFrame: {
    borderColor: theme.solanaGreen,
    borderRadius: 16,
    borderWidth: 2,
    height: 150,
    width: 150,
  },
  scanHint: {
    backgroundColor: 'rgba(9, 13, 22, 0.78)',
    borderRadius: 8,
    color: theme.text,
    fontSize: 12,
    marginTop: 10,
    overflow: 'hidden',
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  screen: {
    backgroundColor: theme.bg,
    flex: 1,
  },
  secondaryButton: {
    alignItems: 'center',
    backgroundColor: theme.card,
    borderColor: theme.border,
    borderRadius: theme.radiusSm,
    borderWidth: 1,
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  secondaryButtonText: {
    color: theme.text,
    fontSize: 13,
    fontWeight: '700',
  },
  sectionLabel: {
    color: theme.textSecondary,
    fontSize: 12,
    fontWeight: '600',
  },
  statBox: {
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
    marginTop: 3,
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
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
  verdict: {
    color: theme.text,
    fontSize: 13,
    lineHeight: 19,
  },
})
