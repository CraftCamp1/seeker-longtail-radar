const BASE58_SOLANA_REGEX = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/

export interface ParsedScanInput {
  kind: 'mint' | 'pool' | 'invalid'
  address: string | null
  source: string
}

export function isValidSolanaAddress(value: string): boolean {
  return BASE58_SOLANA_REGEX.test(value.trim())
}

/**
 * Parses QR payloads, Solana Pay URIs, DEX explorer URLs, or pasted mint addresses.
 */
export function parseSolanaScanInput(raw: string): ParsedScanInput {
  const trimmed = raw.trim()
  if (!trimmed) {
    return { kind: 'invalid', address: null, source: 'empty' }
  }

  if (isValidSolanaAddress(trimmed)) {
    return { kind: 'mint', address: trimmed, source: 'raw-address' }
  }

  // Solana Pay URI: solana:<recipient>?spl-token=<mint>&...
  if (trimmed.toLowerCase().startsWith('solana:')) {
    const withoutScheme = trimmed.slice('solana:'.length)
    const [pathPart, queryPart = ''] = withoutScheme.split('?')
    const params = new URLSearchParams(queryPart)
    const splToken = params.get('spl-token')
    if (splToken && isValidSolanaAddress(splToken)) {
      return { kind: 'mint', address: splToken, source: 'solana-pay-spl-token' }
    }
    if (pathPart && isValidSolanaAddress(pathPart)) {
      return { kind: 'mint', address: pathPart, source: 'solana-pay-address' }
    }
  }

  // Known explorer / DEX URLs
  try {
    const url = new URL(trimmed)
    const host = url.hostname.toLowerCase()
    const segments = url.pathname.split('/').filter(Boolean)

    if (host.includes('geckoterminal.com')) {
      const poolIdx = segments.indexOf('pools')
      if (poolIdx >= 0 && segments[poolIdx + 1] && isValidSolanaAddress(segments[poolIdx + 1])) {
        return { kind: 'pool', address: segments[poolIdx + 1], source: 'geckoterminal-pool-url' }
      }
      const tokenIdx = segments.indexOf('tokens')
      if (tokenIdx >= 0 && segments[tokenIdx + 1] && isValidSolanaAddress(segments[tokenIdx + 1])) {
        return { kind: 'mint', address: segments[tokenIdx + 1], source: 'geckoterminal-token-url' }
      }
    }

    if (host.includes('jup.ag') && segments[0] === 'swap' && segments[1]) {
      const pairParts = segments[1].split('-')
      const candidate = pairParts[pairParts.length - 1]
      if (candidate && isValidSolanaAddress(candidate)) {
        return { kind: 'mint', address: candidate, source: 'jupiter-swap-url' }
      }
    }

    for (const seg of [...segments].reverse()) {
      if (isValidSolanaAddress(seg)) {
        const kind = host.includes('dexscreener.com') ? 'pool' : 'mint'
        return { kind, address: seg, source: `${host}-url` }
      }
    }
  } catch {
    // Fall through to inline base58 extraction below.
  }

  // Last resort: extract first plausible Solana address embedded in pasted text.
  const embeddedMatch = trimmed.match(/[1-9A-HJ-NP-Za-km-z]{32,44}/)
  if (embeddedMatch && isValidSolanaAddress(embeddedMatch[0])) {
    return { kind: 'mint', address: embeddedMatch[0], source: 'extracted-text' }
  }

  return { kind: 'invalid', address: null, source: 'unrecognized' }
}
