# LongTail Radar — 2.5-Minute Demo Video Script

Target length: **2:15 – 2:30** (strictly under Superteam Earn's 3-minute limit).
Device setup: Solana Seeker, any Android phone, or Android Emulator with **Solana Mobile Fake Wallet** installed + `seeker-longtail-radar-v1.0.0.apk` installed from GitHub Releases.

---

## Shot-by-Shot Timeline

### 0:00 – 0:20 | Intro & Live Long-Tail Radar (Tab 1: Radar)
- **On screen:** Open **LongTail Radar** on Android/Seeker. Show the live CoinGecko benchmark strip (`SOL`, `JUP`, `BONK`, `RAY`) and live trending Solana long-tail pools.
- **Voiceover:**
  > "This is LongTail Radar — a native Solana Seeker app powered by CoinGecko API and Mobile Wallet Adapter. Long-tail Solana tokens move fast on mobile, and traders usually get rugged because they buy from a chat link without checking liquidity depth or sell pressure. Here on the Radar tab, every trending and brand-new Solana pool is scored live for volume-to-liquidity anomalies and rug risk, with CoinGecko attribution right in the feed."
- **Action:** Tap **Anomaly Surge**, then tap **New Pools**, then pull down to refresh.

### 0:20 – 0:55 | Scan Before You Buy with Camera QR (Tab 2: Scan QR)
- **On screen:** Switch to **Scan QR**. Tap **Open QR Camera Scanner** briefly (or on emulator, show the camera prompt + tap **Paste** / tap **BONK** or scan a printed Solana token QR code).
- **Voiceover:**
  > "This is why LongTail Radar belongs on a phone. With Scan Before You Buy, you point your camera at any Solana token QR code or Solana Pay link — or paste a Solscan, Jupiter, or GeckoTerminal link — and get an instant plain-language safety verdict from CoinGecko on-chain pool data: total liquidity, FDV-to-liquidity ratio, pool age, and 1-hour buy-versus-sell orderflow."
- **Action:** Tap **Open Full Intelligence, Jupiter Quote & Alerts ->**.

### 0:55 – 1:30 | Token Intelligence, Live Jupiter Quote & Setting an Alert
- **On screen:** Show the **Token Intelligence** screen: Buy vs Sell pressure bar, Safety Checklist, and **Jupiter Swap Quote Preview** (`0.1 SOL`, tap `0.5 SOL` to show live route & price impact update).
- **Voiceover:**
  > "Inside Token Intelligence, you see the full safety checklist, a live Jupiter swap quote preview with exact price impact and DEX routing before you ever risk capital, and one-tap mobile alerts. Let's set a liquidity drop alert or price alert right here."
- **Action:** Pick `Price >=` or `Liq <=`, enter a threshold, tap **Save Alert**, and star the token (`☆ Add to Watchlist`).

### 1:30 – 2:15 | Real Mobile Wallet Adapter Flow (Tab 4: Wallet & Tab 3: Alerts)
- **On screen:** Switch to **Wallet** tab. Confirm **Devnet** is selected (works with Fake Wallet with $0 spend).
  1. Tap **Connect Wallet (MWA)** -> approve in Fake Wallet / Seeker wallet.
  2. Show connected wallet address & portfolio valuation card (mention Seeker Genesis Token / SKR badge check on Mainnet).
  3. Tap **Sign Message** -> approve MWA signature -> show green **Message Signed (MWA)** confirmation.
  4. Tap **Send Memo Tx** -> approve MWA `@solana/spl-memo` VersionedTransaction -> show **On-Chain Memo Confirmed** + tap **View on Solana Explorer**.
  5. Switch briefly to **Alerts** tab and tap **Check Alerts Live** to show native notification + haptic alert check.
- **Voiceover:**
  > "Now let's run the full Mobile Wallet Adapter flow on Devnet with Fake Wallet. One tap connects the wallet, reads native SOL and SPL holdings priced via CoinGecko, and checks for Seeker Genesis Token or SKR holdings. I can sign a watchlist attestation message via MWA, or commit a verified scan memo directly on-chain and inspect it on Solana Explorer. Back on Alerts, tapping Check Alerts Live evaluates every rule against fresh CoinGecko data and fires a native Android notification."

### 2:15 – 2:30 | Wrap & Security Callout
- **On screen:** Return to **Radar** tab showing the live feed + `"Data powered by CoinGecko API & GeckoTerminal"`.
- **Voiceover:**
  > "Zero CoinGecko API keys are bundled in the APK — an included Cloudflare Worker proxy keeps the Analyst key server-side while falling back gracefully to public endpoints out of the box. Install the signed APK from our GitHub Release and try LongTail Radar on Seeker today."

---

## Copy-Paste Answers for Superteam Earn Form

- **Public GitHub repository:** `https://github.com/CraftCamp1/seeker-longtail-radar`
- **Installable APK:** `https://github.com/CraftCamp1/seeker-longtail-radar/releases/latest`
- **Project name and one-line pitch:** `LongTail Radar — Native Solana Seeker long-tail token anomaly radar, camera QR rug-risk scanner, local alerts, and MWA portfolio tracker powered by CoinGecko API.`
- **What role does Coingecko API play in your project?**
  `CoinGecko API & GeckoTerminal On-Chain API power every core feature: live Solana ecosystem benchmarks (/simple/price), trending and brand-new Solana DEX pools (/networks/solana/trending_pools, /new_pools, /search/pools), per-mint token & pool safety analysis (/networks/solana/tokens/{mint}, /pools) driving our FDV/Liquidity, pool-age, and buy/sell pressure risk scorer, live alert threshold evaluation, and multi-token SPL wallet portfolio valuation (/networks/solana/tokens/multi/{addresses}). Zero API keys are shipped in the APK — an included Cloudflare Worker (/proxy) injects the CoinGecko Analyst key strictly server-side.`
- **How does your app use Solana (Mobile Wallet Adapter or Seeker Connect)?**
  `Scaffolded from the official npx solana-mobile@latest create Expo Web3.js template using @wallet-ui/react-native-web3js and @solana-mobile/mobile-wallet-adapter-protocol-web3js. Implements end-to-end MWA Connect, Sign In With Solana (SIWS), Sign Message (watchlist/alert attestation), and Sign & Send VersionedTransaction (@solana/spl-memo on-chain scan/watchlist memo with Solana Explorer verification) across Devnet, Mainnet, and Testnet, plus live SPL/Token-2022 portfolio reading and Seeker Genesis Token / SKR holder detection.`
