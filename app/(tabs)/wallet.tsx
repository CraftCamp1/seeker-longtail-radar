import Clipboard from '@react-native-clipboard/clipboard'
import { createMemoInstruction } from '@solana/spl-memo'
import { TransactionMessage, VersionedTransaction } from '@solana/web3.js'
import { useQuery } from '@tanstack/react-query'
import * as Haptics from 'expo-haptics'
import React, { useState } from 'react'
import {
  ActivityIndicator,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { CoinGeckoAttribution } from '@/components/coingecko-attribution'
import { theme } from '@/constants/theme'
import { useNetwork } from '@/features/network/use-network'
import { useRadarStore } from '@/src/context/radar-store'
import { formatPercent, formatTokenPrice, formatUsd } from '@/src/services/format'
import { fetchWalletPortfolio } from '@/src/services/wallet-portfolio'
import { ellipsify } from '@/utils/ellipsify'
import { formatError } from '@/utils/format-error'
import { useMobileWallet } from '@wallet-ui/react-native-web3js'

export default function WalletScreen() {
  const { account, connect, disconnect, signIn, signMessages, signAndSendTransactions, connection } =
    useMobileWallet()
  const { networks, selectedNetwork, setSelectedNetwork, getExplorerUrl } = useNetwork()
  const { watchlist, alerts } = useRadarStore()

  const [actionBusy, setActionBusy] = useState<string | null>(null)
  const [actionFeedback, setActionFeedback] = useState<{
    kind: 'success' | 'error'
    title: string
    detail: string
    explorerUrl?: string
  } | null>(null)

  const walletAddress = account?.address.toString() ?? null

  const portfolioQuery = useQuery({
    queryKey: ['wallet-portfolio', walletAddress, selectedNetwork.id],
    enabled: Boolean(walletAddress),
    queryFn: () => fetchWalletPortfolio(connection, walletAddress!, selectedNetwork.label),
  })

  const runAction = async (label: string, fn: () => Promise<void>) => {
    setActionBusy(label)
    setActionFeedback(null)
    try {
      await fn()
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined)
    } catch (err) {
      setActionFeedback({
        kind: 'error',
        title: `${label} failed`,
        detail: formatError(err),
      })
    } finally {
      setActionBusy(null)
    }
  }

  const handleConnect = () =>
    runAction('Connect Wallet', async () => {
      const connected = await connect()
      setActionFeedback({
        kind: 'success',
        title: 'Connected via Mobile Wallet Adapter',
        detail: `Active address: ${ellipsify(connected.address.toString(), 6)}`,
      })
    })

  const handleSignIn = () =>
    runAction('Sign In With Solana', async () => {
      const signed = await signIn({
        uri: 'https://github.com/CraftCamp1/seeker-longtail-radar',
        statement: 'Sign in to LongTail Radar on Solana Mobile Seeker to verify your watchlist.',
      })
      setActionFeedback({
        kind: 'success',
        title: 'SIWS Verified',
        detail: `Signed in via Mobile Wallet Adapter (${ellipsify(signed.account.address.toString(), 6)}).`,
      })
    })

  const handleSignMessage = () =>
    runAction('Sign Message', async () => {
      if (!account) throw new Error('Connect a wallet first.')
      const msg = `LongTail Radar Attestation | Wallet ${account.address.toString()} | Watchlist=${watchlist.length} | Alerts=${alerts.length} | ${new Date().toISOString()}`
      const signatureBytes = await signMessages(new TextEncoder().encode(msg))
      setActionFeedback({
        kind: 'success',
        title: 'Message Signed (MWA)',
        detail: `Signed ${signatureBytes.length}-byte attestation with ${ellipsify(account.address.toString(), 4)}.`,
      })
    })

  const handleSendMemo = () =>
    runAction('Send On-Chain Memo', async () => {
      if (!account) throw new Error('Connect a wallet first.')
      const {
        context: { slot: minContextSlot },
        value: latestBlockhash,
      } = await connection.getLatestBlockhashAndContext()

      const memoText = `LongTailRadar:v1:watchlist=${watchlist.length}:alerts=${alerts.length}:net=${selectedNetwork.label}`
      const message = new TransactionMessage({
        payerKey: account.publicKey,
        recentBlockhash: latestBlockhash.blockhash,
        instructions: [createMemoInstruction(memoText)],
      }).compileToLegacyMessage()

      const tx = new VersionedTransaction(message)
      const signature = await signAndSendTransactions(tx, minContextSlot)
      await connection.confirmTransaction({ signature, ...latestBlockhash }, 'confirmed')

      setActionFeedback({
        kind: 'success',
        title: 'On-Chain Memo Confirmed',
        detail: `Signature: ${ellipsify(signature, 10)}`,
        explorerUrl: getExplorerUrl(`tx/${signature}`),
      })
    })

  const handleDisconnect = () =>
    runAction('Disconnect', async () => {
      await disconnect()
      setActionFeedback({
        kind: 'success',
        title: 'Disconnected',
        detail: 'Wallet session cleared.',
      })
    })

  const portfolio = portfolioQuery.data

  return (
    <SafeAreaView edges={['top']} style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <Text style={styles.title}>Seeker Wallet &amp; Portfolio</Text>
          <Text style={styles.subtitle}>
            Connect with Mobile Wallet Adapter (Seeker Seed Vault, Phantom, Solflare, or Fake
            Wallet), sign attestations, and inspect live long-tail exposure.
          </Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardLabel}>Solana Cluster</Text>
          <View style={styles.clusterRow}>
            {networks.map((net) => {
              const active = net.id === selectedNetwork.id
              return (
                <Pressable
                  key={net.id}
                  onPress={() => setSelectedNetwork(net)}
                  style={[styles.clusterChip, active && styles.clusterChipActive]}
                >
                  <Text style={[styles.clusterText, active && styles.clusterTextActive]}>
                    {net.label}
                  </Text>
                </Pressable>
              )
            })}
          </View>
        </View>

        <View style={styles.card}>
          <View style={styles.walletHeader}>
            <Text style={styles.cardLabel}>Mobile Wallet Adapter</Text>
            <View style={[styles.stateDot, { backgroundColor: account ? theme.solanaGreen : theme.textMuted }]} />
          </View>

          {!account ? (
            <View style={styles.buttonStack}>
              <Pressable
                disabled={Boolean(actionBusy)}
                onPress={handleConnect}
                style={styles.primaryButton}
              >
                <Text style={styles.primaryButtonText}>
                  {actionBusy === 'Connect Wallet' ? 'Connecting…' : 'Connect Wallet (MWA)'}
                </Text>
              </Pressable>
              <Pressable
                disabled={Boolean(actionBusy)}
                onPress={handleSignIn}
                style={styles.secondaryButton}
              >
                <Text style={styles.secondaryButtonText}>
                  {actionBusy === 'Sign In With Solana' ? 'Signing In…' : 'Sign In With Solana (SIWS)'}
                </Text>
              </Pressable>
            </View>
          ) : (
            <View style={styles.connectedStack}>
              <Pressable
                onPress={() => {
                  Clipboard.setString(account.address.toString())
                  setActionFeedback({
                    kind: 'success',
                    title: 'Address Copied',
                    detail: account.address.toString(),
                  })
                }}
                style={styles.addressBox}
              >
                <Text style={styles.addressLabel}>{account.label ?? 'Connected Wallet'}</Text>
                <Text style={styles.addressText}>{ellipsify(account.address.toString(), 10)}</Text>
                <Text style={styles.copyHint}>Tap to copy</Text>
              </Pressable>

              <View style={styles.buttonGrid}>
                <Pressable
                  disabled={Boolean(actionBusy)}
                  onPress={handleSignMessage}
                  style={styles.gridBtnPrimary}
                >
                  <Text style={styles.gridBtnPrimaryText}>
                    {actionBusy === 'Sign Message' ? 'Signing…' : 'Sign Message'}
                  </Text>
                </Pressable>
                <Pressable
                  disabled={Boolean(actionBusy)}
                  onPress={handleSendMemo}
                  style={styles.gridBtnPurple}
                >
                  <Text style={styles.gridBtnText}>
                    {actionBusy === 'Send On-Chain Memo' ? 'Sending…' : 'Send Memo Tx'}
                  </Text>
                </Pressable>
              </View>

              <Pressable
                disabled={Boolean(actionBusy)}
                onPress={handleDisconnect}
                style={styles.disconnectBtn}
              >
                <Text style={styles.disconnectText}>Disconnect Wallet</Text>
              </Pressable>
            </View>
          )}

          {actionFeedback && (
            <View
              style={[
                styles.feedbackBox,
                actionFeedback.kind === 'error' ? styles.feedbackError : styles.feedbackSuccess,
              ]}
            >
              <Text style={styles.feedbackTitle}>{actionFeedback.title}</Text>
              <Text style={styles.feedbackDetail}>{actionFeedback.detail}</Text>
              {actionFeedback.explorerUrl && (
                <Pressable onPress={() => Linking.openURL(actionFeedback.explorerUrl!)}>
                  <Text style={styles.explorerLink}>View on Solana Explorer →</Text>
                </Pressable>
              )}
            </View>
          )}
        </View>

        {account && (
          <View style={styles.card}>
            <View style={styles.portfolioHeader}>
              <Text style={styles.cardLabel}>Portfolio &amp; Long-Tail Exposure</Text>
              <Pressable onPress={() => void portfolioQuery.refetch()}>
                <Text style={styles.refreshLink}>Refresh</Text>
              </Pressable>
            </View>

            {portfolioQuery.isLoading ? (
              <View style={styles.loadingRow}>
                <ActivityIndicator color={theme.solanaGreen} />
                <Text style={styles.loadingText}>Pricing SPL holdings via CoinGecko…</Text>
              </View>
            ) : portfolio ? (
              <View style={styles.portfolioBody}>
                <View style={styles.totalRow}>
                  <Text style={styles.totalUsd}>{formatUsd(portfolio.totalValueUsd)}</Text>
                  <Text
                    style={[
                      styles.pnlBadge,
                      {
                        color:
                          portfolio.estimated24hChangePct >= 0 ? theme.solanaGreen : theme.danger,
                      },
                    ]}
                  >
                    {formatPercent(portfolio.estimated24hChangePct)} (24h est.)
                  </Text>
                </View>

                <Text style={styles.solLine}>
                  SOL Balance: {portfolio.solBalance.toFixed(4)} SOL · {portfolio.networkLabel}
                </Text>

                {portfolio.hasSeekerAsset ? (
                  <View style={styles.seekerBadge}>
                    <Text style={styles.seekerBadgeText}>
                      ✓ Seeker Ecosystem Verified: {portfolio.seekerBadges.join(' · ')}
                    </Text>
                  </View>
                ) : (
                  <View style={styles.seekerMuted}>
                    <Text style={styles.seekerMutedText}>
                      Seeker Genesis Token / SKR check ready (switch to Mainnet to verify SGT/SKR
                      holdings).
                    </Text>
                  </View>
                )}

                <View style={styles.exposureRow}>
                  <View style={styles.exposureCell}>
                    <Text style={styles.exposureLabel}>Core</Text>
                    <Text style={styles.exposureVal}>{formatUsd(portfolio.coreValueUsd)}</Text>
                  </View>
                  <View style={styles.exposureCell}>
                    <Text style={styles.exposureLabel}>Mid-Cap</Text>
                    <Text style={styles.exposureVal}>{formatUsd(portfolio.midcapValueUsd)}</Text>
                  </View>
                  <View style={styles.exposureCell}>
                    <Text style={styles.exposureLabel}>Long-Tail</Text>
                    <Text style={[styles.exposureVal, { color: theme.amber }]}>
                      {portfolio.longTailSharePct}% ({formatUsd(portfolio.longTailValueUsd)})
                    </Text>
                  </View>
                </View>

                {portfolio.holdings.length === 0 ? (
                  <Text style={styles.emptyHoldings}>
                    0 funded token accounts on {portfolio.networkLabel}. Connect on Mainnet or
                    airdrop Devnet SOL to see live holdings.
                  </Text>
                ) : (
                  portfolio.holdings.slice(0, 12).map((h) => (
                    <View key={h.mintAddress} style={styles.holdingRow}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.holdingSymbol}>
                          {h.symbol}{' '}
                          <Text style={styles.holdingTier}>[{h.tier.toUpperCase()}]</Text>
                        </Text>
                        <Text style={styles.holdingSub}>
                          {h.balance.toPrecision(5)} @ {formatTokenPrice(h.priceUsd)}
                        </Text>
                      </View>
                      <Text style={styles.holdingVal}>{formatUsd(h.valueUsd)}</Text>
                    </View>
                  ))
                )}
              </View>
            ) : (
              <Text style={styles.emptyHoldings}>Unable to read RPC balances right now.</Text>
            )}
          </View>
        )}

        <CoinGeckoAttribution context="Wallet valuation & token pricing" />
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  addressBox: {
    backgroundColor: theme.surface,
    borderColor: theme.border,
    borderRadius: theme.radiusSm,
    borderWidth: 1,
    gap: 2,
    padding: 12,
  },
  addressLabel: {
    color: theme.solanaGreen,
    fontSize: 11,
    fontWeight: '700',
  },
  addressText: {
    color: theme.text,
    fontSize: 15,
    fontWeight: '700',
  },
  buttonGrid: {
    flexDirection: 'row',
    gap: 8,
  },
  buttonStack: {
    gap: 8,
  },
  card: {
    backgroundColor: theme.card,
    borderColor: theme.border,
    borderRadius: theme.radiusMd,
    borderWidth: 1,
    gap: 12,
    padding: 14,
  },
  cardLabel: {
    color: theme.text,
    fontSize: 15,
    fontWeight: '700',
  },
  clusterChip: {
    backgroundColor: theme.surface,
    borderColor: theme.border,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  clusterChipActive: {
    backgroundColor: theme.solanaGreenDim,
    borderColor: theme.solanaGreen,
  },
  clusterRow: {
    flexDirection: 'row',
    gap: 8,
  },
  clusterText: {
    color: theme.textSecondary,
    fontSize: 12,
    fontWeight: '700',
  },
  clusterTextActive: {
    color: theme.solanaGreen,
  },
  connectedStack: {
    gap: 10,
  },
  content: {
    gap: 14,
    padding: 14,
    paddingBottom: 32,
  },
  copyHint: {
    color: theme.textMuted,
    fontSize: 11,
  },
  disconnectBtn: {
    alignItems: 'center',
    borderColor: theme.border,
    borderRadius: theme.radiusSm,
    borderWidth: 1,
    paddingVertical: 10,
  },
  disconnectText: {
    color: theme.textSecondary,
    fontSize: 13,
    fontWeight: '600',
  },
  emptyHoldings: {
    color: theme.textSecondary,
    fontSize: 12,
    lineHeight: 18,
  },
  explorerLink: {
    color: theme.solanaGreen,
    fontSize: 12,
    fontWeight: '700',
    marginTop: 4,
  },
  exposureCell: {
    backgroundColor: theme.surface,
    borderRadius: theme.radiusSm,
    flex: 1,
    padding: 9,
  },
  exposureLabel: {
    color: theme.textMuted,
    fontSize: 11,
  },
  exposureRow: {
    flexDirection: 'row',
    gap: 8,
  },
  exposureVal: {
    color: theme.text,
    fontSize: 12,
    fontWeight: '700',
    marginTop: 3,
  },
  feedbackBox: {
    borderRadius: theme.radiusSm,
    borderWidth: 1,
    gap: 3,
    padding: 11,
  },
  feedbackDetail: {
    color: theme.textSecondary,
    fontSize: 12,
    lineHeight: 17,
  },
  feedbackError: {
    backgroundColor: theme.dangerDim,
    borderColor: theme.danger,
  },
  feedbackSuccess: {
    backgroundColor: theme.solanaGreenDim,
    borderColor: theme.solanaGreen,
  },
  feedbackTitle: {
    color: theme.text,
    fontSize: 13,
    fontWeight: '700',
  },
  gridBtnPrimary: {
    alignItems: 'center',
    backgroundColor: theme.solanaGreen,
    borderRadius: theme.radiusSm,
    flex: 1,
    paddingVertical: 11,
  },
  gridBtnPrimaryText: {
    color: theme.bg,
    fontSize: 13,
    fontWeight: '800',
  },
  gridBtnPurple: {
    alignItems: 'center',
    backgroundColor: theme.solanaPurple,
    borderRadius: theme.radiusSm,
    flex: 1,
    paddingVertical: 11,
  },
  gridBtnText: {
    color: theme.text,
    fontSize: 13,
    fontWeight: '800',
  },
  header: {
    gap: 4,
  },
  holdingRow: {
    alignItems: 'center',
    borderTopColor: theme.borderSubtle,
    borderTopWidth: 1,
    flexDirection: 'row',
    paddingTop: 10,
  },
  holdingSub: {
    color: theme.textSecondary,
    fontSize: 11,
    marginTop: 2,
  },
  holdingSymbol: {
    color: theme.text,
    fontSize: 14,
    fontWeight: '700',
  },
  holdingTier: {
    color: theme.textMuted,
    fontSize: 10,
    fontWeight: '600',
  },
  holdingVal: {
    color: theme.text,
    fontSize: 14,
    fontWeight: '700',
  },
  loadingRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 10,
  },
  loadingText: {
    color: theme.textSecondary,
    fontSize: 13,
  },
  pnlBadge: {
    fontSize: 13,
    fontWeight: '700',
  },
  portfolioBody: {
    gap: 10,
  },
  portfolioHeader: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  primaryButton: {
    alignItems: 'center',
    backgroundColor: theme.solanaGreen,
    borderRadius: theme.radiusSm,
    paddingVertical: 12,
  },
  primaryButtonText: {
    color: theme.bg,
    fontSize: 14,
    fontWeight: '800',
  },
  refreshLink: {
    color: theme.solanaGreen,
    fontSize: 12,
    fontWeight: '700',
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
    paddingVertical: 12,
  },
  secondaryButtonText: {
    color: '#DDD6FE',
    fontSize: 14,
    fontWeight: '700',
  },
  seekerBadge: {
    backgroundColor: theme.solanaGreenDim,
    borderColor: theme.solanaGreen,
    borderRadius: theme.radiusSm,
    borderWidth: 1,
    padding: 9,
  },
  seekerBadgeText: {
    color: theme.solanaGreen,
    fontSize: 12,
    fontWeight: '700',
  },
  seekerMuted: {
    backgroundColor: theme.surface,
    borderColor: theme.borderSubtle,
    borderRadius: theme.radiusSm,
    borderWidth: 1,
    padding: 9,
  },
  seekerMutedText: {
    color: theme.textSecondary,
    fontSize: 11,
    lineHeight: 16,
  },
  solLine: {
    color: theme.textSecondary,
    fontSize: 12,
  },
  stateDot: {
    borderRadius: 5,
    height: 10,
    width: 10,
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
  totalRow: {
    alignItems: 'baseline',
    flexDirection: 'row',
    gap: 10,
  },
  totalUsd: {
    color: theme.text,
    fontSize: 28,
    fontWeight: '800',
  },
  walletHeader: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
})
