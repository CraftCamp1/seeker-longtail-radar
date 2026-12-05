import type { ExposureTier, PortfolioHolding, PortfolioSummary } from '@/src/types/radar'

export const SOL_MINT = 'So11111111111111111111111111111111111111112'
export const USDC_MINT = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'
export const USDT_MINT = 'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB'
export const JUP_MINT = 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN'
export const BONK_MINT = 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263'
export const SKR_MINT = 'SKRbvo6Gf7GondiT3BbTfuRDPqLWei4j2Qy2NPGZhW3'
export const SEEKER_GENESIS_MINT_AUTHORITY = 'GT2zuHVaZQYZSyQMgJPLzvkmyztfyXg2NJunqFp4p3A4'

const CORE_MINTS = new Set<string>([
  SOL_MINT,
  USDC_MINT,
  USDT_MINT,
  'J1toso1uCk3RLmjorhTtrVwY9HJ7X8V9yYac6Y7kGCPn', // JitoSOL
  'mSoLzYCxHdYgdzU16g5QSh3i5K3z3KZK7ytfqcJm7So', // mSOL
  'bSo13r4TkiE4KumL71LsHTPpL2euBYLFx6h9HP3piy1', // bSOL
])

export interface RawWalletHolding {
  mintAddress: string
  symbol: string
  name: string
  balance: number
  decimals: number
  priceUsd: number
  change24hPct: number | null
  fdvUsd: number | null
}

export function isSeekerEcosystemMint(mintAddress: string, symbol?: string): boolean {
  if (mintAddress === SKR_MINT || mintAddress === SEEKER_GENESIS_MINT_AUTHORITY) {
    return true
  }
  const upper = (symbol ?? '').toUpperCase()
  return upper === 'SKR' || upper === 'SGT'
}

export function classifyHoldingTier(mintAddress: string, fdvUsd: number | null): ExposureTier {
  if (CORE_MINTS.has(mintAddress)) return 'core'
  if (fdvUsd !== null && fdvUsd >= 100_000_000) return 'midcap'
  return 'longtail'
}

export function summarizePortfolio(
  walletAddress: string,
  networkLabel: string,
  solBalance: number,
  rawHoldings: RawWalletHolding[],
  nowIso: string = new Date().toISOString(),
): PortfolioSummary {
  const holdings: PortfolioHolding[] = rawHoldings
    .filter((h) => h.balance > 0)
    .map((h) => {
      const valueUsd = Number((h.balance * Math.max(0, h.priceUsd)).toFixed(4))
      return {
        ...h,
        valueUsd,
        tier: classifyHoldingTier(h.mintAddress, h.fdvUsd),
        isSeekerAsset: isSeekerEcosystemMint(h.mintAddress, h.symbol),
      }
    })
    .sort((a, b) => b.valueUsd - a.valueUsd)

  let totalValueUsd = 0
  let coreValueUsd = 0
  let midcapValueUsd = 0
  let longTailValueUsd = 0
  let estimated24hChangeUsd = 0
  const seekerBadges: string[] = []

  for (const h of holdings) {
    totalValueUsd += h.valueUsd
    if (h.tier === 'core') coreValueUsd += h.valueUsd
    else if (h.tier === 'midcap') midcapValueUsd += h.valueUsd
    else longTailValueUsd += h.valueUsd

    if (h.change24hPct !== null && Number.isFinite(h.change24hPct) && h.valueUsd > 0) {
      const prevValue = h.valueUsd / (1 + h.change24hPct / 100)
      if (Number.isFinite(prevValue)) {
        estimated24hChangeUsd += h.valueUsd - prevValue
      }
    }

    if (h.isSeekerAsset) {
      if (h.mintAddress === SKR_MINT || h.symbol.toUpperCase() === 'SKR') {
        seekerBadges.push('SKR Holder')
      } else {
        seekerBadges.push('Seeker Genesis Token')
      }
    }
  }

  const prevTotal = totalValueUsd - estimated24hChangeUsd
  const estimated24hChangePct = prevTotal > 0 ? (estimated24hChangeUsd / prevTotal) * 100 : 0
  const longTailSharePct = totalValueUsd > 0 ? (longTailValueUsd / totalValueUsd) * 100 : 0

  return {
    walletAddress,
    networkLabel,
    solBalance,
    totalValueUsd: Number(totalValueUsd.toFixed(2)),
    estimated24hChangeUsd: Number(estimated24hChangeUsd.toFixed(2)),
    estimated24hChangePct: Number(estimated24hChangePct.toFixed(2)),
    coreValueUsd: Number(coreValueUsd.toFixed(2)),
    midcapValueUsd: Number(midcapValueUsd.toFixed(2)),
    longTailValueUsd: Number(longTailValueUsd.toFixed(2)),
    longTailSharePct: Number(longTailSharePct.toFixed(1)),
    hasSeekerAsset: seekerBadges.length > 0,
    seekerBadges: [...new Set(seekerBadges)],
    holdings,
    fetchedAt: nowIso,
  }
}
