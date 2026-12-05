export type RiskLevel = 'low' | 'medium' | 'high' | 'extreme'

export type PoolFeedKind = 'trending' | 'new' | 'search'

export interface SafetyCheckItem {
  id: string
  label: string
  status: 'pass' | 'warn' | 'fail'
  detail: string
}

export interface LongTailPool {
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
  poolAgeHours: number | null
  fdvToLiquidity: number | null
  volumeToLiquidity24h: number
  buyPressure1hPct: number
  buyPressure24hPct: number
  anomalyScore: number
  riskScore: number
  riskLevel: RiskLevel
  checks: SafetyCheckItem[]
  plainLanguageVerdict: string
}

export interface MarketBenchmark {
  id: string
  symbol: string
  name: string
  priceUsd: number
  change24hPct: number
  volume24hUsd: number
  marketCapUsd: number
}

export interface TokenSafetyReport {
  mintAddress: string
  symbol: string
  name: string
  imageUrl: string | null
  decimals: number
  priceUsd: number
  fdvUsd: number | null
  totalReserveUsd: number
  volume24hUsd: number
  gtScore: number | null
  topPools: LongTailPool[]
  primaryPool: LongTailPool | null
  riskScore: number
  riskLevel: RiskLevel
  anomalyScore: number
  checks: SafetyCheckItem[]
  plainLanguageVerdict: string
  fetchedAt: string
}

export interface JupiterQuotePreview {
  inputMint: string
  outputMint: string
  inAmountSol: number
  outAmountRaw: string
  outAmountFormatted: string
  priceImpactPct: number
  routeCount: number
  routeLabels: string[]
  swapUrl: string
}

export type AlertCondition = 'price_above' | 'price_below' | 'liquidity_below' | 'volume_above'

export interface PriceAlertRule {
  id: string
  mintAddress: string
  poolAddress: string
  symbol: string
  name: string
  condition: AlertCondition
  threshold: number
  enabled: boolean
  createdAt: string
  lastTriggeredAt: string | null
}

export interface TriggeredAlert {
  ruleId: string
  symbol: string
  mintAddress: string
  condition: AlertCondition
  threshold: number
  observedValue: number
  message: string
  triggeredAt: string
}

export interface WatchlistItem {
  mintAddress: string
  poolAddress: string
  symbol: string
  name: string
  addedAt: string
}

export type ExposureTier = 'core' | 'midcap' | 'longtail'

export interface PortfolioHolding {
  mintAddress: string
  symbol: string
  name: string
  balance: number
  decimals: number
  priceUsd: number
  valueUsd: number
  change24hPct: number | null
  fdvUsd: number | null
  tier: ExposureTier
  isSeekerAsset: boolean
}

export interface PortfolioSummary {
  walletAddress: string
  networkLabel: string
  solBalance: number
  totalValueUsd: number
  estimated24hChangeUsd: number
  estimated24hChangePct: number
  coreValueUsd: number
  midcapValueUsd: number
  longTailValueUsd: number
  longTailSharePct: number
  hasSeekerAsset: boolean
  seekerBadges: string[]
  holdings: PortfolioHolding[]
  fetchedAt: string
}

export type CoinGeckoSourceMode = 'public' | 'proxy' | 'byo_key'

export type CoinGeckoKeyTier = 'analyst' | 'demo'

export interface CoinGeckoApiSettings {
  mode: CoinGeckoSourceMode
  proxyUrl: string
  byoApiKey: string
  byoKeyTier: CoinGeckoKeyTier
}

export interface CoinGeckoConnectionCheck {
  ok: boolean
  mode: CoinGeckoSourceMode
  latencyMs: number
  solPriceUsd?: number
  tierLabel: string
  detail: string
}
