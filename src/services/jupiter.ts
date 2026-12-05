import { SOL_MINT } from '@/src/services/portfolio-analyzer'
import type { JupiterQuotePreview } from '@/src/types/radar'

const JUPITER_LITE_QUOTE_URL = 'https://lite-api.jup.ag/swap/v1/quote'
const LAMPORTS_PER_SOL = 1_000_000_000

export function buildJupiterSwapUrl(outputMint: string, inputMint: string = SOL_MINT): string {
  return `https://jup.ag/swap/${encodeURIComponent(inputMint)}-${encodeURIComponent(outputMint)}`
}

interface RawJupiterQuote {
  outAmount?: string
  priceImpactPct?: string
  routePlan?: { swapInfo?: { label?: string } }[]
}

export async function fetchJupiterQuotePreview(
  outputMint: string,
  inAmountSol: number = 0.1,
  outputDecimals: number = 6,
  fetchImpl: typeof fetch = fetch,
): Promise<JupiterQuotePreview> {
  const safeSol = Math.max(0.01, inAmountSol)
  const amountLamports = Math.round(safeSol * LAMPORTS_PER_SOL)
  const url = `${JUPITER_LITE_QUOTE_URL}?inputMint=${encodeURIComponent(SOL_MINT)}&outputMint=${encodeURIComponent(outputMint)}&amount=${amountLamports}&slippageBps=100`

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 12_000)

  try {
    const res = await fetchImpl(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    })

    if (!res.ok) {
      throw new Error(`Jupiter quote unavailable (HTTP ${res.status})`)
    }

    const data = (await res.json()) as RawJupiterQuote
    const outRaw = data.outAmount ?? '0'
    const outNumeric = Number(outRaw) / Math.pow(10, Math.max(0, outputDecimals))
    const outAmountFormatted = Number.isFinite(outNumeric)
      ? outNumeric >= 1000
        ? outNumeric.toLocaleString(undefined, { maximumFractionDigits: 1 })
        : outNumeric.toPrecision(5)
      : '0'

    const routeLabels = [
      ...new Set(
        (data.routePlan ?? [])
          .map((step) => step.swapInfo?.label)
          .filter((label): label is string => Boolean(label)),
      ),
    ]

    return {
      inputMint: SOL_MINT,
      outputMint,
      inAmountSol: safeSol,
      outAmountRaw: outRaw,
      outAmountFormatted,
      priceImpactPct: Number((Number(data.priceImpactPct ?? 0) * 100).toFixed(3)),
      routeCount: (data.routePlan ?? []).length,
      routeLabels,
      swapUrl: buildJupiterSwapUrl(outputMint),
    }
  } finally {
    clearTimeout(timer)
  }
}
