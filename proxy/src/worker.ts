/**
 * Cloudflare Worker proxy for LongTail Radar.
 *
 * Keeps the CoinGecko Analyst/Pro API key strictly server-side (never bundled into the Android APK).
 * Routes:
 *   GET /cg/*  -> https://pro-api.coingecko.com/api/v3/* (with x-cg-pro-api-key) or public api.coingecko.com
 *   GET /gt/*  -> https://pro-api.coingecko.com/api/v3/onchain/* (Analyst key) or public api.geckoterminal.com/api/v2/*
 *   GET /health -> { ok: true, tier: 'analyst' | 'public' }
 */

export interface Env {
  COINGECKO_API_KEY?: string
  ALLOWED_ORIGIN?: string
}

const ALLOWED_CG_PREFIXES = ['/simple/price', '/search/trending', '/coins/']
const ALLOWED_GT_PREFIXES = ['/networks/solana/', '/search/pools', '/simple/networks/solana/']

function corsHeaders(origin: string): Record<string, string> {
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Accept',
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const allowedOrigin = env.ALLOWED_ORIGIN || '*'
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders(allowedOrigin) })
    }
    if (request.method !== 'GET') {
      return new Response(JSON.stringify({ error: 'Method not allowed' }), {
        status: 405,
        headers: { 'Content-Type': 'application/json', ...corsHeaders(allowedOrigin) },
      })
    }

    const incoming = new URL(request.url)
    const hasProKey = Boolean(env.COINGECKO_API_KEY && env.COINGECKO_API_KEY.trim().length > 0)

    if (incoming.pathname === '/health') {
      return new Response(
        JSON.stringify({
          ok: true,
          service: 'longtail-radar-coingecko-proxy',
          tier: hasProKey ? 'analyst-pro' : 'public-fallback',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json', ...corsHeaders(allowedOrigin) } },
      )
    }

    let upstreamUrl: string | null = null
    const upstreamHeaders: Record<string, string> = { Accept: 'application/json' }

    if (incoming.pathname.startsWith('/cg/')) {
      const subPath = incoming.pathname.slice('/cg'.length)
      if (!ALLOWED_CG_PREFIXES.some((prefix) => subPath.startsWith(prefix))) {
        return new Response(JSON.stringify({ error: 'Endpoint not allowlisted' }), {
          status: 403,
          headers: { 'Content-Type': 'application/json', ...corsHeaders(allowedOrigin) },
        })
      }
      const base = hasProKey ? 'https://pro-api.coingecko.com/api/v3' : 'https://api.coingecko.com/api/v3'
      upstreamUrl = `${base}${subPath}${incoming.search}`
      if (hasProKey && env.COINGECKO_API_KEY) {
        upstreamHeaders['x-cg-pro-api-key'] = env.COINGECKO_API_KEY.trim()
      }
    } else if (incoming.pathname.startsWith('/gt/')) {
      const subPath = incoming.pathname.slice('/gt'.length)
      if (!ALLOWED_GT_PREFIXES.some((prefix) => subPath.startsWith(prefix))) {
        return new Response(JSON.stringify({ error: 'On-chain endpoint not allowlisted' }), {
          status: 403,
          headers: { 'Content-Type': 'application/json', ...corsHeaders(allowedOrigin) },
        })
      }
      if (hasProKey && env.COINGECKO_API_KEY) {
        upstreamUrl = `https://pro-api.coingecko.com/api/v3/onchain${subPath}${incoming.search}`
        upstreamHeaders['x-cg-pro-api-key'] = env.COINGECKO_API_KEY.trim()
      } else {
        upstreamUrl = `https://api.geckoterminal.com/api/v2${subPath}${incoming.search}`
        upstreamHeaders.Accept = 'application/json;version=20230302'
      }
    }

    if (!upstreamUrl) {
      return new Response(JSON.stringify({ error: 'Not found' }), {
        status: 404,
        headers: { 'Content-Type': 'application/json', ...corsHeaders(allowedOrigin) },
      })
    }

    const upstreamRes = await fetch(upstreamUrl, { headers: upstreamHeaders })
    const body = await upstreamRes.text()

    return new Response(body, {
      status: upstreamRes.status,
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'public, max-age=20',
        ...corsHeaders(allowedOrigin),
      },
    })
  },
}
