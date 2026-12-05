import AsyncStorage from '@react-native-async-storage/async-storage'
import type {
  CoinGeckoApiSettings,
  PriceAlertRule,
  TriggeredAlert,
  WatchlistItem,
} from '@/src/types/radar'

const WATCHLIST_KEY = 'longtail_radar:watchlist:v1'
const ALERTS_KEY = 'longtail_radar:alerts:v1'
const TRIGGERED_KEY = 'longtail_radar:triggered:v1'
const API_SETTINGS_KEY = 'longtail_radar:api_settings:v1'

export const DEFAULT_API_SETTINGS: CoinGeckoApiSettings = {
  mode: 'public',
  proxyUrl: '',
  byoApiKey: '',
  byoKeyTier: 'analyst',
}

async function readJson<T>(key: string, fallback: T): Promise<T> {
  try {
    const raw = await AsyncStorage.getItem(key)
    if (!raw) return fallback
    return JSON.parse(raw) as T
  } catch {
    return fallback
  }
}

async function writeJson<T>(key: string, value: T): Promise<void> {
  await AsyncStorage.setItem(key, JSON.stringify(value))
}

export async function loadWatchlist(): Promise<WatchlistItem[]> {
  return readJson<WatchlistItem[]>(WATCHLIST_KEY, [])
}

export async function saveWatchlist(items: WatchlistItem[]): Promise<void> {
  await writeJson(WATCHLIST_KEY, items)
}

export async function loadAlertRules(): Promise<PriceAlertRule[]> {
  return readJson<PriceAlertRule[]>(ALERTS_KEY, [])
}

export async function saveAlertRules(rules: PriceAlertRule[]): Promise<void> {
  await writeJson(ALERTS_KEY, rules)
}

export async function loadTriggeredAlerts(): Promise<TriggeredAlert[]> {
  return readJson<TriggeredAlert[]>(TRIGGERED_KEY, [])
}

export async function saveTriggeredAlerts(alerts: TriggeredAlert[]): Promise<void> {
  await writeJson(TRIGGERED_KEY, alerts.slice(0, 30))
}

export async function loadApiSettings(): Promise<CoinGeckoApiSettings> {
  const stored = await readJson<Partial<CoinGeckoApiSettings>>(API_SETTINGS_KEY, {})
  const mode =
    stored.mode === 'proxy' || stored.mode === 'byo_key' || stored.mode === 'public'
      ? stored.mode
      : 'public'
  const byoKeyTier = stored.byoKeyTier === 'demo' ? 'demo' : 'analyst'
  return {
    mode,
    proxyUrl: typeof stored.proxyUrl === 'string' ? stored.proxyUrl.trim() : '',
    byoApiKey: typeof stored.byoApiKey === 'string' ? stored.byoApiKey.trim() : '',
    byoKeyTier,
  }
}

export async function saveApiSettings(settings: CoinGeckoApiSettings): Promise<void> {
  await writeJson(API_SETTINGS_KEY, {
    mode: settings.mode,
    proxyUrl: settings.proxyUrl.trim().replace(/\/+$/, ''),
    byoApiKey: settings.byoApiKey.trim(),
    byoKeyTier: settings.byoKeyTier,
  })
}
