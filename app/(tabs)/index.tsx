import { useQuery } from '@tanstack/react-query'
import * as Haptics from 'expo-haptics'
import { useRouter } from 'expo-router'
import React, { useMemo, useState } from 'react'
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { CoinGeckoAttribution } from '@/components/coingecko-attribution'
import { PoolCard } from '@/components/pool-card'
import { theme } from '@/constants/theme'
import { useRadarStore } from '@/src/context/radar-store'
import {
  fetchNewSolanaPools,
  fetchSolanaBenchmarks,
  fetchTrendingSolanaPools,
  searchSolanaPools,
} from '@/src/services/coingecko'
import { formatPercent, formatTokenPrice } from '@/src/services/format'
import type { LongTailPool } from '@/src/types/radar'
import { ellipsify } from '@/utils/ellipsify'
import { useMobileWallet } from '@wallet-ui/react-native-web3js'

type RadarFilter = 'trending' | 'new' | 'anomaly' | 'safer'

export default function RadarScreen() {
  const router = useRouter()
  const { account } = useMobileWallet()
  const { isWatchlisted, toggleWatchlist, runAlertEvaluation } = useRadarStore()
  const [filter, setFilter] = useState<RadarFilter>('trending')
  const [searchText, setSearchText] = useState('')
  const [submittedSearch, setSubmittedSearch] = useState('')

  const benchmarksQuery = useQuery({
    queryKey: ['coingecko-benchmarks'],
    queryFn: () => fetchSolanaBenchmarks(),
  })

  const poolsQuery = useQuery({
    queryKey: ['solana-pools', filter === 'new' ? 'new' : 'trending', submittedSearch],
    queryFn: async () => {
      if (submittedSearch.trim().length > 0) {
        return searchSolanaPools(submittedSearch.trim())
      }
      if (filter === 'new') {
        return fetchNewSolanaPools()
      }
      return fetchTrendingSolanaPools()
    },
  })

  const visiblePools = useMemo(() => {
    const raw = poolsQuery.data ?? []
    if (submittedSearch.trim().length > 0) return raw
    if (filter === 'anomaly') {
      return [...raw].sort((a, b) => b.anomalyScore - a.anomalyScore)
    }
    if (filter === 'safer') {
      return [...raw]
        .filter((p) => p.reserveUsd >= 25_000)
        .sort((a, b) => a.riskScore - b.riskScore)
    }
    return raw
  }, [filter, poolsQuery.data, submittedSearch])

  const handleRefresh = async () => {
    await Haptics.selectionAsync().catch(() => undefined)
    const [, poolRes] = await Promise.all([benchmarksQuery.refetch(), poolsQuery.refetch()])
    if (poolRes.data && poolRes.data.length > 0) {
      await runAlertEvaluation(poolRes.data)
    }
  }

  const handleOpenPool = (pool: LongTailPool) => {
    if (!pool.baseMint) return
    router.push({
      pathname: '/token/[mint]',
      params: { mint: pool.baseMint, symbol: pool.baseSymbol },
    })
  }

  return (
    <SafeAreaView edges={['top']} style={styles.screen}>
      <View style={styles.topBar}>
        <View>
          <Text style={styles.brandTitle}>LongTail Radar</Text>
          <Text style={styles.brandSub}>Solana on-chain anomaly &amp; liquidity screener</Text>
        </View>
        <Pressable
          onPress={() => router.push('/(tabs)/wallet')}
          style={[styles.walletChip, account ? styles.walletChipConnected : null]}
        >
          <Text style={[styles.walletChipText, account ? styles.walletChipTextConnected : null]}>
            {account ? ellipsify(account.address.toString(), 4) : 'Connect MWA'}
          </Text>
        </Pressable>
      </View>

      <ScrollView
        contentContainerStyle={styles.benchmarkStrip}
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.benchmarkContainer}
      >
        {(benchmarksQuery.data ?? []).map((item) => {
          const positive = item.change24hPct >= 0
          return (
            <View key={item.id} style={styles.benchmarkPill}>
              <Text style={styles.benchmarkSymbol}>{item.symbol}</Text>
              <Text style={styles.benchmarkPrice}>{formatTokenPrice(item.priceUsd)}</Text>
              <Text
                style={[
                  styles.benchmarkChange,
                  { color: positive ? theme.solanaGreen : theme.danger },
                ]}
              >
                {formatPercent(item.change24hPct)}
              </Text>
            </View>
          )
        })}
      </ScrollView>

      <View style={styles.searchRow}>
        <TextInput
          autoCapitalize="none"
          autoCorrect={false}
          onChangeText={setSearchText}
          onSubmitEditing={() => setSubmittedSearch(searchText)}
          placeholder="Search any Solana token or mint..."
          placeholderTextColor={theme.textMuted}
          returnKeyType="search"
          style={styles.searchInput}
          value={searchText}
        />
        {submittedSearch.length > 0 ? (
          <Pressable
            onPress={() => {
              setSearchText('')
              setSubmittedSearch('')
            }}
            style={styles.searchButton}
          >
            <Text style={styles.searchButtonText}>Clear</Text>
          </Pressable>
        ) : (
          <Pressable onPress={() => setSubmittedSearch(searchText)} style={styles.searchButton}>
            <Text style={styles.searchButtonText}>Search</Text>
          </Pressable>
        )}
      </View>

      <View style={styles.filterRow}>
        {(
          [
            { key: 'trending', label: 'Trending' },
            { key: 'new', label: 'New Pools' },
            { key: 'anomaly', label: 'Anomaly Surge' },
            { key: 'safer', label: 'Safer Depth' },
          ] as const
        ).map((tab) => {
          const active = filter === tab.key && submittedSearch.length === 0
          return (
            <Pressable
              key={tab.key}
              onPress={() => {
                setSubmittedSearch('')
                setFilter(tab.key)
              }}
              style={[styles.filterChip, active && styles.filterChipActive]}
            >
              <Text style={[styles.filterChipText, active && styles.filterChipTextActive]}>
                {tab.label}
              </Text>
            </Pressable>
          )
        })}
      </View>

      <FlatList
        contentContainerStyle={styles.listContent}
        data={visiblePools}
        keyExtractor={(item) => item.id}
        ListEmptyComponent={
          poolsQuery.isLoading ? (
            <View style={styles.centerState}>
              <ActivityIndicator color={theme.solanaGreen} size="large" />
              <Text style={styles.stateText}>Loading live Solana pools from CoinGecko…</Text>
            </View>
          ) : poolsQuery.isError ? (
            <View style={styles.centerState}>
              <Text style={styles.errorTitle}>Could not load live pools</Text>
              <Text style={styles.stateText}>
                {poolsQuery.error instanceof Error ? poolsQuery.error.message : 'Network error'}
              </Text>
              <Pressable onPress={handleRefresh} style={styles.retryButton}>
                <Text style={styles.retryText}>Retry</Text>
              </Pressable>
            </View>
          ) : (
            <View style={styles.centerState}>
              <Text style={styles.stateText}>No matching Solana pools found.</Text>
            </View>
          )
        }
        ListFooterComponent={
          <View style={styles.footer}>
            <CoinGeckoAttribution context="Live Solana DEX & market feed" />
          </View>
        }
        refreshControl={
          <RefreshControl
            onRefresh={handleRefresh}
            refreshing={poolsQuery.isRefetching}
            tintColor={theme.solanaGreen}
          />
        }
        renderItem={({ item }) => (
          <PoolCard
            isWatchlisted={isWatchlisted(item.baseMint)}
            onPress={() => handleOpenPool(item)}
            onToggleWatchlist={() =>
              void toggleWatchlist({
                mintAddress: item.baseMint,
                poolAddress: item.poolAddress,
                symbol: item.baseSymbol,
                name: item.name,
              })
            }
            pool={item}
          />
        )}
      />
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  benchmarkChange: {
    fontSize: 11,
    fontWeight: '700',
  },
  benchmarkContainer: {
    flexGrow: 0,
    marginBottom: 10,
  },
  benchmarkPill: {
    alignItems: 'center',
    backgroundColor: theme.surface,
    borderColor: theme.borderSubtle,
    borderRadius: 999,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 6,
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  benchmarkPrice: {
    color: theme.text,
    fontSize: 12,
    fontWeight: '600',
  },
  benchmarkStrip: {
    gap: 8,
    paddingHorizontal: 14,
  },
  benchmarkSymbol: {
    color: theme.textSecondary,
    fontSize: 11,
    fontWeight: '700',
  },
  brandSub: {
    color: theme.textSecondary,
    fontSize: 12,
    marginTop: 2,
  },
  brandTitle: {
    color: theme.text,
    fontSize: 21,
    fontWeight: '800',
  },
  centerState: {
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 24,
    paddingVertical: 48,
  },
  errorTitle: {
    color: theme.danger,
    fontSize: 15,
    fontWeight: '700',
  },
  filterChip: {
    backgroundColor: theme.surface,
    borderColor: theme.border,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  filterChipActive: {
    backgroundColor: theme.solanaGreenDim,
    borderColor: theme.solanaGreen,
  },
  filterChipText: {
    color: theme.textSecondary,
    fontSize: 12,
    fontWeight: '600',
  },
  filterChipTextActive: {
    color: theme.solanaGreen,
  },
  filterRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    paddingBottom: 10,
    paddingHorizontal: 14,
  },
  footer: {
    marginTop: 8,
    paddingBottom: 24,
  },
  listContent: {
    gap: 10,
    paddingHorizontal: 14,
  },
  retryButton: {
    backgroundColor: theme.solanaGreen,
    borderRadius: theme.radiusSm,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  retryText: {
    color: theme.bg,
    fontWeight: '700',
  },
  screen: {
    backgroundColor: theme.bg,
    flex: 1,
  },
  searchButton: {
    backgroundColor: theme.cardElevated,
    borderColor: theme.border,
    borderRadius: theme.radiusSm,
    borderWidth: 1,
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  searchButtonText: {
    color: theme.text,
    fontSize: 13,
    fontWeight: '600',
  },
  searchInput: {
    backgroundColor: theme.surface,
    borderColor: theme.border,
    borderRadius: theme.radiusSm,
    borderWidth: 1,
    color: theme.text,
    flex: 1,
    fontSize: 14,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  searchRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 10,
    paddingHorizontal: 14,
  },
  stateText: {
    color: theme.textSecondary,
    fontSize: 13,
    textAlign: 'center',
  },
  topBar: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingBottom: 10,
    paddingHorizontal: 14,
    paddingTop: 6,
  },
  walletChip: {
    backgroundColor: theme.solanaPurpleDim,
    borderColor: theme.solanaPurple,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  walletChipConnected: {
    backgroundColor: theme.solanaGreenDim,
    borderColor: theme.solanaGreen,
  },
  walletChipText: {
    color: '#DDD6FE',
    fontSize: 12,
    fontWeight: '700',
  },
  walletChipTextConnected: {
    color: theme.solanaGreen,
  },
})
