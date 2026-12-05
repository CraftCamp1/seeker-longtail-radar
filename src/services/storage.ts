import AsyncStorage from '@react-native-async-storage/async-storage'
import type { PriceAlertRule, TriggeredAlert, WatchlistItem } from '@/src/types/radar'

const WATCHLIST_KEY = 'longtail_radar:watchlist:v1'
const ALERTS_KEY = 'longtail_radar:alerts:v1'
const TRIGGERED_KEY = 'longtail_radar:triggered:v1'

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
