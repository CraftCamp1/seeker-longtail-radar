import { describe, expect, it } from 'vitest'
import {
  clearApiCache,
  fetchNewSolanaPools,
  fetchSolanaBenchmarks,
  fetchTokenScanReport,
  fetchTrendingSolanaPools,
} from '@/src/services/coingecko'
import { fetchJupiterQuotePreview } from '@/src/services/jupiter'
import { BONK_MINT } from '@/src/services/portfolio-analyzer'

const runLive = process.env.RUN_LIVE_TESTS === '1'

describe.skipIf(!runLive)('live CoinGecko, GeckoTerminal & Jupiter API integration', () => {
  it('fetches live Solana ecosystem benchmarks from CoinGecko public API', async () => {
    clearApiCache()
    const benchmarks = await fetchSolanaBenchmarks({ bypassCache: true })
    expect(benchmarks.length).toBeGreaterThanOrEqual(4)
    const sol = benchmarks.find((b) => b.symbol === 'SOL')
    expect(sol).toBeDefined()
    expect(sol!.priceUsd).toBeGreaterThan(1)
  })

  it('fetches live trending & new Solana pools and computes safety/anomaly scores', async () => {
    clearApiCache()
    const [trending, newest] = await Promise.all([
      fetchTrendingSolanaPools({ bypassCache: true }),
      fetchNewSolanaPools({ bypassCache: true }),
    ])

    expect(trending.length).toBeGreaterThan(0)
    expect(newest.length).toBeGreaterThan(0)
    expect(trending[0].baseMint.length).toBeGreaterThanOrEqual(32)
    expect(trending[0].checks.length).toBeGreaterThanOrEqual(4)
    expect(trending[0].riskScore).toBeGreaterThanOrEqual(0)
    expect(trending[0].riskScore).toBeLessThanOrEqual(100)
  })

  it('scans a live Solana token mint (BONK) and returns safety checklist + Jupiter quote preview', async () => {
    clearApiCache()
    const [report, quote] = await Promise.all([
      fetchTokenScanReport(BONK_MINT, { bypassCache: true }),
      fetchJupiterQuotePreview(BONK_MINT, 0.1, 5),
    ])

    expect(report.symbol.toUpperCase()).toContain('BONK')
    expect(report.totalReserveUsd).toBeGreaterThan(10_000)
    expect(report.topPools.length).toBeGreaterThan(0)
    expect(Number(quote.outAmountRaw)).toBeGreaterThan(0)
  })
})
