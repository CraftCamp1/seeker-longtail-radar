import { Connection, LAMPORTS_PER_SOL, PublicKey } from '@solana/web3.js'
import { fetchMultiTokenSnapshots, fetchSolanaBenchmarks } from '@/src/services/coingecko'
import { SOL_MINT, summarizePortfolio, type RawWalletHolding } from '@/src/services/portfolio-analyzer'
import type { PortfolioSummary } from '@/src/types/radar'

const TOKEN_PROGRAM_ID = new PublicKey('TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA')
const TOKEN_2022_PROGRAM_ID = new PublicKey('TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb')

interface ParsedTokenInfo {
  mint: string
  tokenAmount: {
    uiAmount: number | null
    decimals: number
  }
}

export async function fetchWalletPortfolio(
  connection: Connection,
  walletAddress: string,
  networkLabel: string,
): Promise<PortfolioSummary> {
  const pubkey = new PublicKey(walletAddress)

  const [lamports, splAccounts, spl2022Accounts, benchmarks] = await Promise.all([
    connection.getBalance(pubkey, 'confirmed'),
    connection
      .getParsedTokenAccountsByOwner(pubkey, { programId: TOKEN_PROGRAM_ID }, 'confirmed')
      .catch(() => ({ value: [] })),
    connection
      .getParsedTokenAccountsByOwner(pubkey, { programId: TOKEN_2022_PROGRAM_ID }, 'confirmed')
      .catch(() => ({ value: [] })),
    fetchSolanaBenchmarks().catch(() => []),
  ])

  const solBalance = lamports / LAMPORTS_PER_SOL
  const solBench = benchmarks.find((b) => b.symbol === 'SOL')

  const parsedHoldings: { mint: string; balance: number; decimals: number }[] = []
  for (const entry of [...splAccounts.value, ...spl2022Accounts.value]) {
    const parsed = entry.account.data as { parsed?: { info?: ParsedTokenInfo } }
    const info = parsed?.parsed?.info
    const amount = info?.tokenAmount?.uiAmount ?? 0
    if (info?.mint && amount > 0) {
      parsedHoldings.push({
        mint: info.mint,
        balance: amount,
        decimals: info.tokenAmount.decimals,
      })
    }
  }

  const snapshots = await fetchMultiTokenSnapshots(parsedHoldings.map((h) => h.mint)).catch(
    () => new Map(),
  )

  const rawHoldings: RawWalletHolding[] = []
  if (solBalance > 0) {
    rawHoldings.push({
      mintAddress: SOL_MINT,
      symbol: 'SOL',
      name: 'Solana',
      balance: solBalance,
      decimals: 9,
      priceUsd: solBench?.priceUsd ?? 0,
      change24hPct: solBench?.change24hPct ?? null,
      fdvUsd: solBench?.marketCapUsd ?? null,
    })
  }

  for (const token of parsedHoldings) {
    const snap = snapshots.get(token.mint)
    rawHoldings.push({
      mintAddress: token.mint,
      symbol: snap?.symbol ?? `${token.mint.slice(0, 4)}..`,
      name: snap?.name ?? 'SPL Token',
      balance: token.balance,
      decimals: token.decimals,
      priceUsd: snap?.priceUsd ?? 0,
      change24hPct: snap?.change24hPct ?? null,
      fdvUsd: snap?.fdvUsd ?? null,
    })
  }

  return summarizePortfolio(walletAddress, networkLabel, solBalance, rawHoldings)
}
