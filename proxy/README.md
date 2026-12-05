# LongTail Radar — CoinGecko Analyst API Proxy

This Cloudflare Worker keeps your complimentary **CoinGecko Analyst API key** strictly on the server so **no API key is ever bundled inside the Android APK**.

## Deploy in 3 Commands ($0 Cloudflare Workers Free Tier)

```bash
cd proxy
npx wrangler login
npx wrangler secret put COINGECKO_API_KEY
npx wrangler deploy
```

## Point the Mobile App at Your Proxy

Set `EXPO_PUBLIC_COINGECKO_PROXY_URL` in your local `.env` before building a custom APK:

```env
EXPO_PUBLIC_COINGECKO_PROXY_URL=https://longtail-radar-proxy.<your-subdomain>.workers.dev
```

When left unset, the app automatically falls back to live public CoinGecko v3 and GeckoTerminal v2 endpoints so judges can install and test the release APK immediately with zero configuration.

## Security Controls
- Allowlists read-only CoinGecko (`/cg/simple/price`, `/cg/search/trending`, `/cg/coins/*`) and Solana on-chain (`/gt/networks/solana/*`, `/gt/search/pools`, `/gt/simple/networks/solana/*`) routes only.
- Injects `x-cg-pro-api-key` strictly server-side from Cloudflare Worker secrets.
- Applies edge `Cache-Control: public, max-age=20` to protect rate limits.
