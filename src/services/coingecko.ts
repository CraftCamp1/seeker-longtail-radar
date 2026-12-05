import { scorePool } from '@/src/services/scoring'
import type {
  CoinGeckoApiSettings,
  CoinGeckoConnectionCheck,
  LongTailPool,
  MarketBenchmark,
  TokenSafetyReport,
} from '@/src/types/radar'

const DEFAULT_COINGECKO_BASE = 'https://api.coingecko.com/api/v3'
const PRO_COINGECKO_BASE = 'https://pro-api.coingecko.com/api/v3'
const PRO_ONCHAIN_BASE = 'https://pro-api.coingecko.com/api/v3/onchain'
const DEFAULT_GECKOTERMINAL_BASE = 'https://api.geckoterminal.com/api/v2'
const GECKOTERMINAL_ACCEPT = 'application/json;version=20230302'
const REQUEST_TIMEOUT_MS = 14_000

export interface ApiClientOptions {
  /**
   * Optional self-hosted proxy base URL (see `/proxy`).
   * IMPORTANT: CoinGecko Analyst/Pro API keys stay strictly on the proxy server,
   * never embedded in the Android APK.
   */
  proxyBaseUrl?: string
  /** Optional runtime override (e.g., from local on-device settings or tests). */
  apiSettings?: CoinGeckoApiSettings
  fetchImpl?: typeof fetch
  bypassCache?: boolean
}

let runtimeApiSettings: CoinGeckoApiSettings = {
  mode: 'public',
  proxyUrl: '',
  byoApiKey: '',
  byoKeyTier: 'analyst',
}

interface CacheEntry<T> {
  value: T
  expiresAt: number
}

const memoryCache = new Map<string, CacheEntry<unknown>>()

export function clearApiCache(): void {
  memoryCache.clear()
}

export function setRuntimeApiSettings(next: CoinGeckoApiSettings): void {
  runtimeApiSettings = {
    mode: next.mode,
    proxyUrl: next.proxyUrl.trim().replace(/\/+$/, ''),
    byoApiKey: next.byoApiKey.trim(),
    byoKeyTier: next.byoKeyTier === 'demo' ? 'demo' : 'analyst',
  }
  clearApiCache()
}

export function getRuntimeApiSettings(): CoinGeckoApiSettings {
  return { ...runtimeApiSettings }
}

export function resolveConfiguredProxyUrl(): string | undefined {
  const envUrl = process.env.EXPO_PUBLIC_COINGECKO_PROXY_URL?.trim()
  if (!envUrl) return undefined
  return envUrl.replace(/\/+$/, '')
}

export function buildEndpointUrl(
  source: 'coingecko' | 'geckoterminal',
  path: string,
  proxyBaseUrl?: string,
): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`
  const cleanProxy = proxyBaseUrl?.trim().replace(/\/+$/, '')
  if (cleanProxy) {
    const prefix = source === 'coingecko' ? '/cg' : '/gt'
    return `${cleanProxy}${prefix}${normalizedPath}`
  }
  const base = source === 'coingecko' ? DEFAULT_COINGECKO_BASE : DEFAULT_GECKOTERMINAL_BASE
  return `${base}${normalizedPath}`
}

export interface ResolvedRequestTarget {
  url: string
  headers: Record<string, string>
  cacheScope: string
  effectiveMode: CoinGeckoApiSettings['mode']
}

export function resolveRequestTarget(
  source: 'coingecko' | 'geckoterminal',
  path: string,
  options?: ApiClientOptions,
): ResolvedRequestTarget {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`
  const baseAccept = source === 'geckoterminal' ? GECKOTERMINAL_ACCEPT : 'application/json'

  if (options?.proxyBaseUrl) {
    const cleanProxy = options.proxyBaseUrl.trim().replace(/\/+$/, '')
    return {
      url: buildEndpointUrl(source, normalizedPath, cleanProxy),
      headers: { Accept: baseAccept },
      cacheScope: `proxy:${cleanProxy}`,
      effectiveMode: 'proxy',
    }
  }

  const active = options?.apiSettings ?? runtimeApiSettings

  if (active.mode === 'proxy' && /^https?:\/\//i.test(active.proxyUrl.trim())) {
    const cleanProxy = active.proxyUrl.trim().replace(/\/+$/, '')
    return {
      url: buildEndpointUrl(source, normalizedPath, cleanProxy),
      headers: { Accept: baseAccept },
      cacheScope: `proxy:${cleanProxy}`,
      effectiveMode: 'proxy',
    }
  }

  if (active.mode === 'byo_key' && active.byoApiKey.trim().length > 0) {
    const key = active.byoApiKey.trim()
    const keySuffix = key.slice(-4)
    if (active.byoKeyTier === 'analyst') {
      const base = source === 'coingecko' ? PRO_COINGECKO_BASE : PRO_ONCHAIN_BASE
      return {
        url: `${base}${normalizedPath}`,
        headers: {
          Accept: 'application/json',
          'x-cg-pro-api-key': key,
        },
        cacheScope: `byo:analyst:${keySuffix}`,
        effectiveMode: 'byo_key',
      }
    }
    return {
      url: buildEndpointUrl(source, normalizedPath),
      headers:
        source === 'coingecko'
          ? { Accept: 'application/json', 'x-cg-demo-api-key': key }
          : { Accept: GECKOTERMINAL_ACCEPT },
      cacheScope: `byo:demo:${keySuffix}`,
      effectiveMode: 'byo_key',
    }
  }

  const envProxy = resolveConfiguredProxyUrl()
  if (envProxy) {
    return {
      url: buildEndpointUrl(source, normalizedPath, envProxy),
      headers: { Accept: baseAccept },
      cacheScope: `proxy:${envProxy}`,
      effectiveMode: 'proxy',
    }
  }

  return {
    url: buildEndpointUrl(source, normalizedPath),
    headers: { Accept: baseAccept },
    cacheScope: 'public',
    effectiveMode: 'public',
  }
}

export async function verifyCoinGeckoConnection(
  settings?: CoinGeckoApiSettings,
  fetchImpl?: typeof fetch,
): Promise<CoinGeckoConnectionCheck> {
  const active = settings ?? runtimeApiSettings
  const startedAt = Date.now()
  const fetchFn = fetchImpl ?? fetch

  if (active.mode === 'proxy' && !/^https?:\/\//i.test(active.proxyUrl.trim())) {
    return {
      ok: false,
      mode: 'proxy',
      latencyMs: 0,
      tierLabel: 'Analyst Proxy',
      detail: 'Enter a valid https:// Cloudflare Worker proxy URL (see /proxy).',
    }
  }

  if (active.mode === 'byo_key' && active.byoApiKey.trim().length < 8) {
    return {
      ok: false,
      mode: 'byo_key',
      latencyMs: 0,
      tierLabel: active.byoKeyTier === 'analyst' ? 'BYO Analyst' : 'BYO Demo',
      detail: 'Paste your personal CoinGecko API key first (stored locally on-device only).',
    }
  }

  const target = resolveRequestTarget(
    'coingecko',
    '/simple/price?ids=solana&vs_currencies=usd',
    { apiSettings: active },
  )

  try {
    let proxyTierSuffix = ''
    if (active.mode === 'proxy') {
      const cleanProxy = active.proxyUrl.trim().replace(/\/+$/, '')
      const healthRes = await fetchFn(`${cleanProxy}/health`, { headers: { Accept: 'application/json' } }).catch(
        () => null,
      )
      if (healthRes?.ok) {
        const healthJson = (await healthRes.json().catch(() => null)) as { tier?: string } | null
        if (healthJson?.tier) proxyTierSuffix = ` (${healthJson.tier})`
      }
    }

    const payload = await fetchJsonWithCache<Record<string, { usd?: number }>>(
      `verify:${target.cacheScope}`,
      target.url,
      1_000,
      target.headers,
      { bypassCache: true, fetchImpl: fetchFn },
    )
    const solPrice = toNum(payload.solana?.usd)
    const latencyMs = Date.now() - startedAt
    const tierLabel =
      active.mode === 'proxy'
        ? `Analyst Proxy${proxyTierSuffix}`
        : active.mode === 'byo_key'
          ? active.byoKeyTier === 'analyst'
            ? 'BYO Analyst (Pro)'
            : 'BYO Demo Key'
          : 'Public API'

    return {
      ok: solPrice > 0,
      mode: active.mode,
      latencyMs,
      solPriceUsd: solPrice > 0 ? solPrice : undefined,
      tierLabel,
      detail:
        solPrice > 0
          ? `${tierLabel} connected in ${latencyMs}ms · SOL = $${solPrice.toFixed(2)}`
          : `${tierLabel} responded in ${latencyMs}ms without SOL price data.`,
    }
  } catch (err) {
    return {
      ok: false,
      mode: active.mode,
      latencyMs: Date.now() - startedAt,
      tierLabel: active.mode === 'proxy' ? 'Analyst Proxy' : active.mode === 'byo_key' ? 'BYO Key' : 'Public API',
      detail: err instanceof Error ? err.message : 'Connection verification failed.',
    }
  }
}

async function fetchJsonWithCache<T>(
  cacheKey: string,
  url: string,
  ttlMs: number,
  headers: Record<string, string>,
  options?: ApiClientOptions,
): Promise<T> {
  const now = Date.now()
  if (!options?.bypassCache) {
    const cached = memoryCache.get(cacheKey)
    if (cached && cached.expiresAt > now) {
      return cached.value as T
    }
  }

  const fetchFn = options?.fetchImpl ?? fetch
  const maxAttempts = 3

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)

    try {
      const response = await fetchFn(url, {
        method: 'GET',
        headers,
        signal: controller.signal,
      })

      if (response.status === 429 && attempt < maxAttempts) {
        const retryHeader = Number(response.headers.get('retry-after') ?? 0)
        const waitMs =
          Number.isFinite(retryHeader) && retryHeader > 0
            ? Math.min(retryHeader * 1000, 6000)
            : 1800 * attempt
        await new Promise((resolve) => setTimeout(resolve, waitMs))
        continue
      }

      if (!response.ok) {
        const bodyPreview = await response.text().catch(() => '')
        throw new Error(`HTTP ${response.status} from ${url}: ${bodyPreview.slice(0, 140)}`)
      }

      const data = (await response.json()) as T
      memoryCache.set(cacheKey, { value: data, expiresAt: now + ttlMs })
      return data
    } finally {
      clearTimeout(timeout)
    }
  }

  throw new Error(`Request failed after ${maxAttempts} attempts: ${url}`)
}

interface GeckoTerminalResource {
  id: string
  type: string
  attributes?: Record<string, unknown>
  relationships?: Record<string, { data?: { id?: string; type?: string } }>
}

interface GeckoTerminalPoolResponse {
  data: GeckoTerminalResource[] | GeckoTerminalResource
  included?: GeckoTerminalResource[]
}

function toNum(value: unknown): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value === 'string') {
    const n = Number(value)
    return Number.isFinite(n) ? n : 0
  }
  return 0
}

function toNullableNum(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null
  const n = Number(value)
  return Number.isFinite(n) && n > 0 ? n : null
}

function stripNetworkPrefix(id: string | undefined): string {
  if (!id) return ''
  const idx = id.indexOf('_')
  return idx >= 0 ? id.slice(idx + 1) : id
}

export function mapGeckoTerminalPool(
  item: GeckoTerminalResource,
  includedIndex: Map<string, GeckoTerminalResource>,
): LongTailPool {
  const attrs = item.attributes ?? {}
  const rels = item.relationships ?? {}

  const baseTokenId = rels.base_token?.data?.id
  const quoteTokenId = rels.quote_token?.data?.id
  const dexId = rels.dex?.data?.id

  const baseToken = baseTokenId ? includedIndex.get(baseTokenId) : undefined
  const quoteToken = quoteTokenId ? includedIndex.get(quoteTokenId) : undefined
  const dex = dexId ? includedIndex.get(dexId) : undefined

  const poolName = String(attrs.name ?? 'Unknown / SOL')
  const [fallbackBase, fallbackQuote] = poolName.split('/').map((s) => s.trim())

  const baseSymbol = String(baseToken?.attributes?.symbol ?? fallbackBase ?? 'TOKEN')
  const quoteSymbol = String(quoteToken?.attributes?.symbol ?? fallbackQuote ?? 'SOL')
  const baseMint = String(baseToken?.attributes?.address ?? stripNetworkPrefix(baseTokenId))
  const quoteMint = String(quoteToken?.attributes?.address ?? stripNetworkPrefix(quoteTokenId))
  const dexName = String(dex?.attributes?.name ?? dexId ?? 'Solana DEX')
  const imageUrlRaw = baseToken?.attributes?.image_url
  const imageUrl = typeof imageUrlRaw === 'string' && imageUrlRaw.startsWith('http') ? imageUrlRaw : null

  const volumeUsd = (attrs.volume_usd as Record<string, unknown> | undefined) ?? {}
  const priceChanges = (attrs.price_change_percentage as Record<string, unknown> | undefined) ?? {}
  const txns = (attrs.transactions as Record<string, { buys?: unknown; sells?: unknown }> | undefined) ?? {}

  return scorePool({
    id: item.id,
    poolAddress: String(attrs.address ?? stripNetworkPrefix(item.id)),
    name: poolName,
    baseSymbol,
    quoteSymbol,
    baseMint,
    quoteMint,
    dexName,
    imageUrl,
    priceUsd: toNum(attrs.base_token_price_usd),
    fdvUsd: toNullableNum(attrs.fdv_usd),
    marketCapUsd: toNullableNum(attrs.market_cap_usd),
    reserveUsd: toNum(attrs.reserve_in_usd),
    volume5mUsd: toNum(volumeUsd.m5),
    volume1hUsd: toNum(volumeUsd.h1),
    volume24hUsd: toNum(volumeUsd.h24),
    priceChange5mPct: toNum(priceChanges.m5),
    priceChange1hPct: toNum(priceChanges.h1),
    priceChange6hPct: toNum(priceChanges.h6),
    priceChange24hPct: toNum(priceChanges.h24),
    buys1h: toNum(txns.h1?.buys),
    sells1h: toNum(txns.h1?.sells),
    buys24h: toNum(txns.h24?.buys),
    sells24h: toNum(txns.h24?.sells),
    poolCreatedAt: typeof attrs.pool_created_at === 'string' ? attrs.pool_created_at : null,
  })
}

function indexIncluded(included: GeckoTerminalResource[] | undefined): Map<string, GeckoTerminalResource> {
  const map = new Map<string, GeckoTerminalResource>()
  for (const res of included ?? []) {
    map.set(res.id, res)
  }
  return map
}

const BENCHMARK_META: { id: string; symbol: string; name: string }[] = [
  { id: 'solana', symbol: 'SOL', name: 'Solana' },
  { id: 'jupiter-exchange-solana', symbol: 'JUP', name: 'Jupiter' },
  { id: 'bonk', symbol: 'BONK', name: 'Bonk' },
  { id: 'raydium', symbol: 'RAY', name: 'Raydium' },
]

export async function fetchSolanaBenchmarks(options?: ApiClientOptions): Promise<MarketBenchmark[]> {
  const ids = BENCHMARK_META.map((m) => m.id).join(',')
  const target = resolveRequestTarget(
    'coingecko',
    `/simple/price?ids=${encodeURIComponent(ids)}&vs_currencies=usd&include_24hr_change=true&include_24hr_vol=true&include_market_cap=true`,
    options,
  )

  const payload = await fetchJsonWithCache<
    Record<string, { usd?: number; usd_24h_change?: number; usd_24h_vol?: number; usd_market_cap?: number }>
  >(`benchmarks:${target.cacheScope}`, target.url, 45_000, target.headers, options)

  return BENCHMARK_META.map((meta) => {
    const row = payload[meta.id] ?? {}
    return {
      id: meta.id,
      symbol: meta.symbol,
      name: meta.name,
      priceUsd: toNum(row.usd),
      change24hPct: toNum(row.usd_24h_change),
      volume24hUsd: toNum(row.usd_24h_vol),
      marketCapUsd: toNum(row.usd_market_cap),
    }
  })
}

export async function fetchTrendingSolanaPools(options?: ApiClientOptions): Promise<LongTailPool[]> {
  const target = resolveRequestTarget(
    'geckoterminal',
    '/networks/solana/trending_pools?include=base_token,quote_token,dex&page=1',
    options,
  )

  const payload = await fetchJsonWithCache<GeckoTerminalPoolResponse>(
    `gt:trending:${target.cacheScope}`,
    target.url,
    30_000,
    target.headers,
    options,
  )

  const included = indexIncluded(payload.included)
  const list = Array.isArray(payload.data) ? payload.data : []
  return list.map((item) => mapGeckoTerminalPool(item, included))
}

export async function fetchNewSolanaPools(options?: ApiClientOptions): Promise<LongTailPool[]> {
  const target = resolveRequestTarget(
    'geckoterminal',
    '/networks/solana/new_pools?include=base_token,quote_token,dex&page=1',
    options,
  )

  const payload = await fetchJsonWithCache<GeckoTerminalPoolResponse>(
    `gt:new:${target.cacheScope}`,
    target.url,
    30_000,
    target.headers,
    options,
  )

  const included = indexIncluded(payload.included)
  const list = Array.isArray(payload.data) ? payload.data : []
  return list.map((item) => mapGeckoTerminalPool(item, included))
}

export async function searchSolanaPools(query: string, options?: ApiClientOptions): Promise<LongTailPool[]> {
  const clean = query.trim()
  if (!clean) return []
  const target = resolveRequestTarget(
    'geckoterminal',
    `/search/pools?query=${encodeURIComponent(clean)}&network=solana&include=base_token,quote_token,dex&page=1`,
    options,
  )

  const payload = await fetchJsonWithCache<GeckoTerminalPoolResponse>(
    `gt:search:${clean.toLowerCase()}:${target.cacheScope}`,
    target.url,
    25_000,
    target.headers,
    options,
  )

  const included = indexIncluded(payload.included)
  const list = Array.isArray(payload.data) ? payload.data : []
  return list.map((item) => mapGeckoTerminalPool(item, included))
}

export async function fetchPoolByAddress(
  poolAddress: string,
  options?: ApiClientOptions,
): Promise<LongTailPool | null> {
  const target = resolveRequestTarget(
    'geckoterminal',
    `/networks/solana/pools/${encodeURIComponent(poolAddress)}?include=base_token,quote_token,dex`,
    options,
  )

  const payload = await fetchJsonWithCache<GeckoTerminalPoolResponse>(
    `gt:pool:${poolAddress}:${target.cacheScope}`,
    target.url,
    20_000,
    target.headers,
    options,
  )

  if (!payload.data || Array.isArray(payload.data)) return null
  const included = indexIncluded(payload.included)
  return mapGeckoTerminalPool(payload.data, included)
}

interface GeckoTerminalTokenResponse {
  data?: GeckoTerminalResource
}

export async function fetchTokenScanReport(
  mintAddress: string,
  options?: ApiClientOptions,
): Promise<TokenSafetyReport> {
  const tokenTarget = resolveRequestTarget(
    'geckoterminal',
    `/networks/solana/tokens/${encodeURIComponent(mintAddress)}`,
    options,
  )
  const poolsTarget = resolveRequestTarget(
    'geckoterminal',
    `/networks/solana/tokens/${encodeURIComponent(mintAddress)}/pools?include=base_token,quote_token,dex&page=1`,
    options,
  )

  const poolsRes = await fetchJsonWithCache<GeckoTerminalPoolResponse>(
    `gt:token-pools:${mintAddress}:${poolsTarget.cacheScope}`,
    poolsTarget.url,
    25_000,
    poolsTarget.headers,
    options,
  )

  // Secondary token metadata enrichment is optional so rate-limited public scans still succeed from pool + included base_token data.
  const tokenRes = await fetchJsonWithCache<GeckoTerminalTokenResponse>(
    `gt:token:${mintAddress}:${tokenTarget.cacheScope}`,
    tokenTarget.url,
    25_000,
    tokenTarget.headers,
    options,
  ).catch(() => ({ data: undefined }) as GeckoTerminalTokenResponse)

  const tokenAttrs = tokenRes.data?.attributes ?? {}
  const included = indexIncluded(poolsRes.included)
  const topPools = (Array.isArray(poolsRes.data) ? poolsRes.data : []).map((item) =>
    mapGeckoTerminalPool(item, included),
  )

  // Prefer deepest liquidity pool as the primary safety anchor.
  const sortedPools = [...topPools].sort((a, b) => b.reserveUsd - a.reserveUsd)
  const primaryPool = sortedPools[0] ?? null

  const symbol = String(tokenAttrs.symbol ?? primaryPool?.baseSymbol ?? 'UNKNOWN')
  const name = String(tokenAttrs.name ?? primaryPool?.name ?? mintAddress.slice(0, 8))
  const imageUrlRaw = tokenAttrs.image_url
  const imageUrl =
    typeof imageUrlRaw === 'string' && imageUrlRaw.startsWith('http')
      ? imageUrlRaw
      : (primaryPool?.imageUrl ?? null)
  const decimals = Math.max(0, Math.round(toNum(tokenAttrs.decimals) || 6))
  const priceUsd = toNum(tokenAttrs.price_usd) || primaryPool?.priceUsd || 0
  const fdvUsd = toNullableNum(tokenAttrs.fdv_usd) ?? primaryPool?.fdvUsd ?? null
  const totalReserveUsd =
    toNum(tokenAttrs.total_reserve_in_usd) ||
    topPools.reduce((sum, pool) => sum + pool.reserveUsd, 0)
  const volume24hObj = (tokenAttrs.volume_usd as Record<string, unknown> | undefined) ?? {}
  const volume24hUsd =
    toNum(volume24hObj.h24) || topPools.reduce((sum, pool) => sum + pool.volume24hUsd, 0)
  const gtScore = toNullableNum(tokenAttrs.gt_score)

  const fallbackChecks = primaryPool?.checks ?? [
    {
      id: 'no-pool',
      label: 'Active DEX pools',
      status: 'fail' as const,
      detail: 'No active Solana liquidity pool found on CoinGecko / GeckoTerminal.',
    },
  ]

  return {
    mintAddress,
    symbol,
    name,
    imageUrl,
    decimals,
    priceUsd,
    fdvUsd,
    totalReserveUsd,
    volume24hUsd,
    gtScore,
    topPools: sortedPools.slice(0, 6),
    primaryPool,
    riskScore: primaryPool?.riskScore ?? 95,
    riskLevel: primaryPool?.riskLevel ?? 'extreme',
    anomalyScore: primaryPool?.anomalyScore ?? 0,
    checks: fallbackChecks,
    plainLanguageVerdict:
      primaryPool?.plainLanguageVerdict ??
      `${symbol} has no indexed active Solana pool on CoinGecko/GeckoTerminal. Do not trade blind.`,
    fetchedAt: new Date().toISOString(),
  }
}

export interface OnChainTokenSnapshot {
  mintAddress: string
  symbol: string
  name: string
  priceUsd: number
  fdvUsd: number | null
  change24hPct: number | null
}

interface MultiTokenResponse {
  data?: GeckoTerminalResource[]
}

export async function fetchMultiTokenSnapshots(
  mints: string[],
  options?: ApiClientOptions,
): Promise<Map<string, OnChainTokenSnapshot>> {
  const unique = [...new Set(mints.filter(Boolean))].slice(0, 30)
  const result = new Map<string, OnChainTokenSnapshot>()
  if (unique.length === 0) return result

  const joined = unique.join(',')
  const target = resolveRequestTarget(
    'geckoterminal',
    `/networks/solana/tokens/multi/${encodeURIComponent(joined)}`,
    options,
  )

  const payload = await fetchJsonWithCache<MultiTokenResponse>(
    `gt:multi:${joined}:${target.cacheScope}`,
    target.url,
    30_000,
    target.headers,
    options,
  )

  for (const item of payload.data ?? []) {
    const attrs = item.attributes ?? {}
    const address = String(attrs.address ?? stripNetworkPrefix(item.id))
    if (!address) continue
    result.set(address, {
      mintAddress: address,
      symbol: String(attrs.symbol ?? address.slice(0, 5)),
      name: String(attrs.name ?? attrs.symbol ?? 'Solana Token'),
      priceUsd: toNum(attrs.price_usd),
      fdvUsd: toNullableNum(attrs.fdv_usd),
      change24hPct: null,
    })
  }

  return result
}
