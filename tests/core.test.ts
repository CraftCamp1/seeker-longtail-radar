import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { evaluateAlerts } from '@/src/services/alerts-engine'
import {
  buildEndpointUrl,
  resolveRequestTarget,
  setRuntimeApiSettings,
  verifyCoinGeckoConnection,
} from '@/src/services/coingecko'
import { formatAgeHours, formatPercent, formatTokenPrice, formatUsd } from '@/src/services/format'
import { parseSolanaScanInput } from '@/src/services/mint-parser'
import {
  BONK_MINT,
  SKR_MINT,
  SOL_MINT,
  summarizePortfolio,
  USDC_MINT,
} from '@/src/services/portfolio-analyzer'
import { scorePool } from '@/src/services/scoring'
import type { PriceAlertRule } from '@/src/types/radar'

describe('scoring engine', () => {
  it('scores deep established pool as lower risk with pass checks', () => {
    const now = Date.parse('2026-12-05T12:00:00Z')
    const pool = scorePool(
      {
        id: 'solana_pool1',
        poolAddress: 'PoolDeep11111111111111111111111111111111111',
        name: 'JUP / SOL',
        baseSymbol: 'JUP',
        quoteSymbol: 'SOL',
        baseMint: 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN',
        quoteMint: SOL_MINT,
        dexName: 'Raydium CLMM',
        imageUrl: null,
        priceUsd: 0.85,
        fdvUsd: 2_500_000,
        marketCapUsd: 2_500_000,
        reserveUsd: 500_000,
        volume5mUsd: 12_000,
        volume1hUsd: 80_000,
        volume24hUsd: 900_000,
        priceChange5mPct: 1.2,
        priceChange1hPct: 3.1,
        priceChange6hPct: 5.5,
        priceChange24hPct: 8.4,
        buys1h: 65,
        sells1h: 45,
        buys24h: 800,
        sells24h: 650,
        poolCreatedAt: '2026-11-01T00:00:00Z',
      },
      now,
    )

    expect(pool.riskLevel).toBe('low')
    expect(pool.riskScore).toBeLessThan(28)
    expect(pool.fdvToLiquidity).toBe(5)
    expect(pool.buyPressure1hPct).toBe(59)
    expect(pool.checks.every((c) => c.status === 'pass')).toBe(true)
  })

  it('flags thin brand-new pool with heavy sell pressure as extreme risk and high anomaly', () => {
    const now = Date.parse('2026-12-05T12:00:00Z')
    const pool = scorePool(
      {
        id: 'solana_pool2',
        poolAddress: 'PoolRisk22222222222222222222222222222222222',
        name: 'RUGX / SOL',
        baseSymbol: 'RUGX',
        quoteSymbol: 'SOL',
        baseMint: 'Rugx111111111111111111111111111111111111111',
        quoteMint: SOL_MINT,
        dexName: 'PumpSwap',
        imageUrl: null,
        priceUsd: 0.00012,
        fdvUsd: 600_000,
        marketCapUsd: null,
        reserveUsd: 8_000,
        volume5mUsd: 25_000,
        volume1hUsd: 120_000,
        volume24hUsd: 350_000,
        priceChange5mPct: -22,
        priceChange1hPct: -48,
        priceChange6hPct: -60,
        priceChange24hPct: -65,
        buys1h: 12,
        sells1h: 88,
        buys24h: 110,
        sells24h: 290,
        poolCreatedAt: '2026-12-05T09:00:00Z',
      },
      now,
    )

    expect(pool.riskLevel).toBe('extreme')
    expect(pool.riskScore).toBeGreaterThanOrEqual(75)
    expect(pool.anomalyScore).toBeGreaterThanOrEqual(70)
    expect(pool.buyPressure1hPct).toBe(12)
    expect(pool.checks.some((c) => c.id === 'liquidity' && c.status === 'fail')).toBe(true)
    expect(pool.checks.some((c) => c.id === 'age' && c.status === 'fail')).toBe(true)
    expect(pool.checks.some((c) => c.id === 'orderflow' && c.status === 'fail')).toBe(true)
  })
})

describe('mint & QR scan input parser', () => {
  it('parses raw mints, Solana Pay URIs, and DEX URLs accurately', () => {
    expect(parseSolanaScanInput(BONK_MINT)).toEqual({
      kind: 'mint',
      address: BONK_MINT,
      source: 'raw-address',
    })

    expect(
      parseSolanaScanInput(
        `solana:7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU?amount=1&spl-token=${BONK_MINT}`,
      ),
    ).toEqual({
      kind: 'mint',
      address: BONK_MINT,
      source: 'solana-pay-spl-token',
    })

    expect(parseSolanaScanInput(`https://solscan.io/token/${BONK_MINT}`)).toEqual({
      kind: 'mint',
      address: BONK_MINT,
      source: 'solscan.io-url',
    })

    expect(parseSolanaScanInput(`https://jup.ag/swap/SOL-${BONK_MINT}`)).toEqual({
      kind: 'mint',
      address: BONK_MINT,
      source: 'jupiter-swap-url',
    })

    expect(
      parseSolanaScanInput(
        'https://www.geckoterminal.com/solana/pools/6QBZTrQjWFe5o57yVivdHbjizXoWRV4pw5nZ9iCSgBby',
      ),
    ).toEqual({
      kind: 'pool',
      address: '6QBZTrQjWFe5o57yVivdHbjizXoWRV4pw5nZ9iCSgBby',
      source: 'geckoterminal-pool-url',
    })

    expect(parseSolanaScanInput('not-a-solana-address').kind).toBe('invalid')
  })
})

describe('alerts evaluator', () => {
  it('triggers matching price and liquidity rules while skipping paused rules', () => {
    const pool = scorePool({
      id: 'solana_test',
      poolAddress: 'Pool111111111111111111111111111111111111111',
      name: 'BONK / SOL',
      baseSymbol: 'BONK',
      quoteSymbol: 'SOL',
      baseMint: BONK_MINT,
      quoteMint: SOL_MINT,
      dexName: 'Raydium',
      imageUrl: null,
      priceUsd: 0.000025,
      fdvUsd: 1_500_000,
      marketCapUsd: 1_500_000,
      reserveUsd: 42_000,
      volume5mUsd: 2_000,
      volume1hUsd: 20_000,
      volume24hUsd: 260_000,
      priceChange5mPct: 1,
      priceChange1hPct: 4,
      priceChange6hPct: 7,
      priceChange24hPct: 12,
      buys1h: 40,
      sells1h: 25,
      buys24h: 400,
      sells24h: 300,
      poolCreatedAt: '2026-06-01T00:00:00Z',
    })

    const rules: PriceAlertRule[] = [
      {
        id: 'r1',
        mintAddress: BONK_MINT,
        poolAddress: pool.poolAddress,
        symbol: 'BONK',
        name: 'Bonk',
        condition: 'price_above',
        threshold: 0.00002,
        enabled: true,
        createdAt: '2026-12-05T00:00:00Z',
        lastTriggeredAt: null,
      },
      {
        id: 'r2',
        mintAddress: BONK_MINT,
        poolAddress: pool.poolAddress,
        symbol: 'BONK',
        name: 'Bonk',
        condition: 'liquidity_below',
        threshold: 50_000,
        enabled: true,
        createdAt: '2026-12-05T00:00:00Z',
        lastTriggeredAt: null,
      },
      {
        id: 'r3',
        mintAddress: BONK_MINT,
        poolAddress: pool.poolAddress,
        symbol: 'BONK',
        name: 'Bonk',
        condition: 'volume_above',
        threshold: 100_000,
        enabled: false,
        createdAt: '2026-12-05T00:00:00Z',
        lastTriggeredAt: null,
      },
    ]

    const fired = evaluateAlerts(rules, new Map([[BONK_MINT, pool]]), '2026-12-05T12:00:00Z')
    expect(fired.map((f) => f.ruleId)).toEqual(['r1', 'r2'])
  })
})

describe('portfolio analyzer & Seeker detection', () => {
  it('computes core vs long-tail exposure and detects SKR Seeker badge', () => {
    const summary = summarizePortfolio('Wallet1111111111111111111111111111111111111', 'Mainnet', 2, [
      {
        mintAddress: SOL_MINT,
        symbol: 'SOL',
        name: 'Solana',
        balance: 2,
        decimals: 9,
        priceUsd: 100,
        change24hPct: 10,
        fdvUsd: 50_000_000_000,
      },
      {
        mintAddress: USDC_MINT,
        symbol: 'USDC',
        name: 'USD Coin',
        balance: 100,
        decimals: 6,
        priceUsd: 1,
        change24hPct: 0,
        fdvUsd: 35_000_000_000,
      },
      {
        mintAddress: SKR_MINT,
        symbol: 'SKR',
        name: 'Seeker Token',
        balance: 1000,
        decimals: 6,
        priceUsd: 0.1,
        change24hPct: 25,
        fdvUsd: 10_000_000,
      },
    ])

    expect(summary.totalValueUsd).toBe(400)
    expect(summary.coreValueUsd).toBe(300)
    expect(summary.longTailValueUsd).toBe(100)
    expect(summary.longTailSharePct).toBe(25)
    expect(summary.hasSeekerAsset).toBe(true)
    expect(summary.seekerBadges).toContain('SKR Holder')
  })
})

describe('proxy routing, formatters & API key isolation', () => {
  it('routes cleanly between public APIs and optional server-side proxy', () => {
    expect(buildEndpointUrl('coingecko', '/simple/price?ids=solana')).toBe(
      'https://api.coingecko.com/api/v3/simple/price?ids=solana',
    )
    expect(
      buildEndpointUrl('coingecko', '/simple/price?ids=solana', 'https://proxy.example.workers.dev/'),
    ).toBe('https://proxy.example.workers.dev/cg/simple/price?ids=solana')
    expect(
      buildEndpointUrl('geckoterminal', '/networks/solana/trending_pools', 'https://proxy.example.workers.dev'),
    ).toBe('https://proxy.example.workers.dev/gt/networks/solana/trending_pools')
  })

  it('formats prices, USD values, percentages, and ages readably', () => {
    expect(formatUsd(1_250_000)).toBe('$1.25M')
    expect(formatUsd(42_500)).toBe('$42.5K')
    expect(formatTokenPrice(0.0000123)).toBe('$1.23e-5')
    expect(formatPercent(12.34)).toBe('+12.3%')
    expect(formatAgeHours(72)).toBe('3d')
  })

  it('routes runtime Analyst Proxy and BYO Analyst/Demo keys without bundling keys', async () => {
    const analystTarget = resolveRequestTarget('coingecko', '/simple/price?ids=solana', {
      apiSettings: {
        mode: 'byo_key',
        proxyUrl: '',
        byoApiKey: 'test-analyst-runtime-token',
        byoKeyTier: 'analyst',
      },
    })
    expect(analystTarget.url).toBe('https://pro-api.coingecko.com/api/v3/simple/price?ids=solana')
    expect(analystTarget.headers['x-cg-pro-api-key']).toBe('test-analyst-runtime-token')

    const onchainTarget = resolveRequestTarget('geckoterminal', '/networks/solana/trending_pools', {
      apiSettings: {
        mode: 'byo_key',
        proxyUrl: '',
        byoApiKey: 'test-analyst-runtime-token',
        byoKeyTier: 'analyst',
      },
    })
    expect(onchainTarget.url).toBe(
      'https://pro-api.coingecko.com/api/v3/onchain/networks/solana/trending_pools',
    )
    expect(onchainTarget.headers['x-cg-pro-api-key']).toBe('test-analyst-runtime-token')

    const demoTarget = resolveRequestTarget('coingecko', '/simple/price?ids=solana', {
      apiSettings: {
        mode: 'byo_key',
        proxyUrl: '',
        byoApiKey: 'test-demo-runtime-token',
        byoKeyTier: 'demo',
      },
    })
    expect(demoTarget.url).toBe('https://api.coingecko.com/api/v3/simple/price?ids=solana')
    expect(demoTarget.headers['x-cg-demo-api-key']).toBe('test-demo-runtime-token')

    setRuntimeApiSettings({
      mode: 'proxy',
      proxyUrl: 'https://worker.example.workers.dev/',
      byoApiKey: '',
      byoKeyTier: 'analyst',
    })
    expect(resolveRequestTarget('coingecko', '/simple/price?ids=solana').url).toBe(
      'https://worker.example.workers.dev/cg/simple/price?ids=solana',
    )

    const mockFetch = (async () =>
      new Response(JSON.stringify({ solana: { usd: 142.5 } }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })) as unknown as typeof fetch

    const check = await verifyCoinGeckoConnection(
      {
        mode: 'byo_key',
        proxyUrl: '',
        byoApiKey: 'test-analyst-runtime-token',
        byoKeyTier: 'analyst',
      },
      mockFetch,
    )
    expect(check.ok).toBe(true)
    expect(check.solPriceUsd).toBe(142.5)

    // Restore default runtime state for any subsequent tests
    setRuntimeApiSettings({ mode: 'public', proxyUrl: '', byoApiKey: '', byoKeyTier: 'analyst' })
  })

  it('embeds zero CoinGecko API keys in client app source files', () => {
    const roots = ['app', 'components', 'constants', 'src', 'features']
    const keyPattern = /CG-[A-Za-z0-9]{16,}/
    for (const dir of roots) {
      const fullDir = path.resolve(__dirname, '..', dir)
      if (!fs.existsSync(fullDir)) continue
      const walk = (p: string): void => {
        for (const entry of fs.readdirSync(p, { withFileTypes: true })) {
          const next = path.join(p, entry.name)
          if (entry.isDirectory()) walk(next)
          else if (/\.(ts|tsx|js|json)$/.test(entry.name)) {
            const content = fs.readFileSync(next, 'utf8')
            expect(keyPattern.test(content)).toBe(false)
            expect(content.includes('EXPO_PUBLIC_COINGECKO_API_KEY')).toBe(false)
          }
        }
      }
      walk(fullDir)
    }
  })
})
