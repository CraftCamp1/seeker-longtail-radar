# LongTail Radar — Solana Seeker Mobile App

**LongTail Radar** is a native Android app built for **Solana Seeker** using the official Solana Mobile Expo Web3.js template, **Mobile Wallet Adapter (MWA)**, and **CoinGecko API / GeckoTerminal** on-chain market data.

> Built for the **Long Tail: Seeker Mobile Apps with CoinGecko Data** hackathon on Superteam Earn (Dec 2026).

### Download Signed Android APK & Live Preview

- **Latest Installable Release APK:** [GitHub Releases (`v1.0.0`)](https://github.com/CraftCamp1/seeker-longtail-radar/releases/latest)
- **Live Web Preview & Judge Walkthrough:** [craftcamp1.github.io/seeker-longtail-radar](https://craftcamp1.github.io/seeker-longtail-radar/)
- Built automatically from source via [`.github/workflows/build-apk.yml`](.github/workflows/build-apk.yml) (`expo prebuild` + `./gradlew assembleRelease` + signed APK).

---

## Screen Previews

<p align="center">
  <img src="docs/screenshots/radar.svg" alt="LongTail Radar Feed" width="240" />
  <img src="docs/screenshots/scan-qr.svg" alt="Scan Before You Buy QR Screener" width="240" />
  <img src="docs/screenshots/wallet-mwa.svg" alt="Seeker Wallet MWA & Portfolio" width="240" />
</p>

---

## Why This Only Makes Sense on a Phone

1. **Camera QR "Scan Before You Buy" (`expo-camera`)** — Point your phone at any Solana token QR code, Solana Pay URI (`solana:<addr>?spl-token=<mint>`), or paste a Solscan/GeckoTerminal/Jupiter link to get an instant plain-language liquidity & rug-risk verdict before touching your wallet.
2. **Native Price, Liquidity & Volume Alerts (`expo-notifications` + `expo-haptics`)** — Set threshold rules (`Price >=`, `Price <=`, `Liquidity <=`, `24h Vol >=`) on any Solana token and receive local Android notifications with tactile haptic feedback.
3. **One-Handed Seeker Long-Tail Radar** — Live Solana trending pools, brand-new pools, volume-to-liquidity anomaly scoring, FDV/Liquidity ratio checks, 1h buy-vs-sell orderflow bars, and live Jupiter swap quote previews (`0.1 / 0.5 / 1.0 SOL`).
4. **Mobile Wallet Adapter + Seeker Portfolio View** — Connect once via MWA (Seeker Seed Vault, Phantom, Solflare, or Fake Wallet), sign watchlist attestations, commit SPL Memo scan snapshots on-chain, inspect Core vs Mid-Cap vs Long-Tail wallet exposure, and detect **Seeker Genesis Token (SGT) / SKR** holdings.

---

## How CoinGecko API Is Used

CoinGecko API & GeckoTerminal On-Chain API power every data screen in LongTail Radar, with visible **"Data powered by CoinGecko API & GeckoTerminal"** attribution on every tab and detail view:

| Feature | Endpoint | Role in Product |
| --- | --- | --- |
| Solana Ecosystem Ticker | `GET /api/v3/simple/price` | Live SOL, JUP, BONK, RAY prices & 24h changes on Radar & SOL portfolio valuation |
| Trending Long-Tail Feed | `GET /api/v2/networks/solana/trending_pools` | Live Solana DEX trending pools fed into anomaly & risk scoring engine |
| New Pool Discovery | `GET /api/v2/networks/solana/new_pools` | Freshly launched Solana pools with pool-age & rug-window alerts |
| Instant Token Search | `GET /api/v2/search/pools?network=solana` | Search across CoinGecko's 51M+ on-chain tokens from mobile |
| Scan Before You Buy | `GET /api/v2/networks/solana/tokens/{mint}` & `/pools` | Deep liquidity, FDV/Liq multiple, active pools, buy/sell pressure & plain-language verdict |
| Wallet SPL Valuation | `GET /api/v2/networks/solana/tokens/multi/{addresses}` | Real-time USD valuation & Core vs Long-Tail risk breakdown for connected wallets |

### Zero API Keys in the APK (Proxy-Ready Security Architecture)

- **No CoinGecko API key is ever embedded in the client bundle or Android APK** (enforced by automated unit test in `tests/core.test.ts`).
- Out of the box, the APK runs live against CoinGecko v3 & GeckoTerminal v2 public endpoints with in-memory TTL caching and 429 backoff retry so judges can install and test immediately.
- Inside the **Wallet** tab (**CoinGecko Data Source**), switch live with zero rebuild between:
  1. **Public API** (default zero-config mode),
  2. **Analyst Proxy** (recommended for shared builds — deploy [`proxy/`](proxy/README.md) on Cloudflare Workers with `COINGECKO_API_KEY` stored strictly as a Wrangler secret, then paste the Worker URL in-app and tap **Save & Test API**), or
  3. **BYO Key (Local Device Only)** — paste your personal Dec 12 CoinGecko Analyst/Pro or Demo key into local device storage (`AsyncStorage`, never bundled in the APK) and verify live connectivity in one tap.

---

## How Solana Mobile Is Used

- **Official Solana Mobile Template:** Scaffolded with `npx solana-mobile@latest create seeker-longtail-radar --template expo-web3js-minimal`.
- **Mobile Wallet Adapter (MWA):** Uses `@wallet-ui/react-native-web3js` (`^4.4.1`) backed by `@solana-mobile/mobile-wallet-adapter-protocol-web3js` (`^3.0.1`) and `@solana/web3.js` (`^1.99.0`).
- **End-to-End Wallet Flows (Devnet, Mainnet, Testnet):**
  - `connect()` — Authorize wallet session (works on Seeker Seed Vault, Phantom, Solflare, and Solana Mobile Fake Wallet)
  - `signIn()` — Sign In With Solana (SIWS)
  - `signMessages()` — Cryptographically sign watchlist & alert commitments (0 SOL required)
  - `signAndSendTransactions()` — Build, sign, and confirm `@solana/spl-memo` `VersionedTransaction` audit memos with direct Solana Explorer links
- **Seeker-Specific Touches:** Reads SPL & Token-2022 accounts via RPC and detects **SKR** / **Seeker Genesis Token (SGT)** holdings to display a verified Seeker Ecosystem badge.

---

## Local Setup & Verification

### 1. Install dependencies
```bash
git clone https://github.com/CraftCamp1/seeker-longtail-radar.git
cd seeker-longtail-radar
cp .env.example .env
npm install
```

### 2. Run strict typecheck, lint & tests
```bash
npm run typecheck
npm run lint:check
npm test

# Run live integration tests against real CoinGecko, GeckoTerminal & Jupiter endpoints
RUN_LIVE_TESTS=1 npm test
```

### 3. Build & run natively on Android / Seeker / Emulator
```bash
npx -y solana-mobile@latest doctor
npm run android
```

To test the full MWA wallet flow without a physical Seeker device, install the official [Solana Mobile Fake Wallet](https://docs.solanamobile.com/get-started/development-setup) on any Android phone or emulator, select **Devnet** in the **Wallet** tab, and tap **Connect Wallet (MWA)** → **Sign Message** → **Send Memo Tx**.

---

## Demo Recording Guide

See [`DEMO_SCRIPT.md`](DEMO_SCRIPT.md) for the complete 2.5-minute walkthrough script covering Radar, Camera QR Scan, Jupiter Quote, Alerts, and the live MWA Connect/Sign/Send flow.

---

## License

MIT
