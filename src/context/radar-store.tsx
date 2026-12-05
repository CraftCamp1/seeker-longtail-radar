import * as Haptics from 'expo-haptics'
import React, { createContext, PropsWithChildren, useCallback, useContext, useEffect, useState } from 'react'
import { evaluateAlerts } from '@/src/services/alerts-engine'
import { dispatchLocalAlertNotification } from '@/src/services/notifications'
import {
  loadAlertRules,
  loadTriggeredAlerts,
  loadWatchlist,
  saveAlertRules,
  saveTriggeredAlerts,
  saveWatchlist,
} from '@/src/services/storage'
import type { AlertCondition, LongTailPool, PriceAlertRule, TriggeredAlert, WatchlistItem } from '@/src/types/radar'

interface RadarStoreContextValue {
  watchlist: WatchlistItem[]
  alerts: PriceAlertRule[]
  triggeredHistory: TriggeredAlert[]
  isWatchlisted: (mintAddress: string) => boolean
  toggleWatchlist: (item: Omit<WatchlistItem, 'addedAt'>) => Promise<void>
  addAlertRule: (input: {
    mintAddress: string
    poolAddress: string
    symbol: string
    name: string
    condition: AlertCondition
    threshold: number
  }) => Promise<PriceAlertRule>
  removeAlertRule: (id: string) => Promise<void>
  toggleAlertRule: (id: string) => Promise<void>
  runAlertEvaluation: (pools: LongTailPool[]) => Promise<TriggeredAlert[]>
  clearTriggeredHistory: () => Promise<void>
}

const RadarStoreContext = createContext<RadarStoreContextValue | null>(null)

export function RadarStoreProvider({ children }: PropsWithChildren) {
  const [watchlist, setWatchlist] = useState<WatchlistItem[]>([])
  const [alerts, setAlerts] = useState<PriceAlertRule[]>([])
  const [triggeredHistory, setTriggeredHistory] = useState<TriggeredAlert[]>([])

  useEffect(() => {
    void (async () => {
      const [w, a, t] = await Promise.all([loadWatchlist(), loadAlertRules(), loadTriggeredAlerts()])
      setWatchlist(w)
      setAlerts(a)
      setTriggeredHistory(t)
    })()
  }, [])

  const isWatchlisted = useCallback(
    (mintAddress: string) => watchlist.some((item) => item.mintAddress === mintAddress),
    [watchlist],
  )

  const toggleWatchlist = useCallback(async (item: Omit<WatchlistItem, 'addedAt'>) => {
    await Haptics.selectionAsync().catch(() => undefined)
    setWatchlist((prev) => {
      const exists = prev.some((w) => w.mintAddress === item.mintAddress)
      const next = exists
        ? prev.filter((w) => w.mintAddress !== item.mintAddress)
        : [{ ...item, addedAt: new Date().toISOString() }, ...prev]
      void saveWatchlist(next)
      return next
    })
  }, [])

  const addAlertRule = useCallback(
    async (input: {
      mintAddress: string
      poolAddress: string
      symbol: string
      name: string
      condition: AlertCondition
      threshold: number
    }) => {
      const rule: PriceAlertRule = {
        id: `alert_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        mintAddress: input.mintAddress,
        poolAddress: input.poolAddress,
        symbol: input.symbol,
        name: input.name,
        condition: input.condition,
        threshold: input.threshold,
        enabled: true,
        createdAt: new Date().toISOString(),
        lastTriggeredAt: null,
      }
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined)
      setAlerts((prev) => {
        const next = [rule, ...prev]
        void saveAlertRules(next)
        return next
      })
      return rule
    },
    [],
  )

  const removeAlertRule = useCallback(async (id: string) => {
    setAlerts((prev) => {
      const next = prev.filter((r) => r.id !== id)
      void saveAlertRules(next)
      return next
    })
  }, [])

  const toggleAlertRule = useCallback(async (id: string) => {
    setAlerts((prev) => {
      const next = prev.map((r) => (r.id === id ? { ...r, enabled: !r.enabled } : r))
      void saveAlertRules(next)
      return next
    })
  }, [])

  const runAlertEvaluation = useCallback(
    async (pools: LongTailPool[]) => {
      const lookup = new Map<string, LongTailPool>()
      for (const pool of pools) {
        if (pool.baseMint) lookup.set(pool.baseMint, pool)
        if (pool.poolAddress) lookup.set(pool.poolAddress, pool)
      }

      const newlyTriggered = evaluateAlerts(alerts, lookup)
      if (newlyTriggered.length > 0) {
        const triggeredIds = new Set(newlyTriggered.map((t) => t.ruleId))
        const nowIso = new Date().toISOString()

        setAlerts((prev) => {
          const next = prev.map((r) => (triggeredIds.has(r.id) ? { ...r, lastTriggeredAt: nowIso } : r))
          void saveAlertRules(next)
          return next
        })

        setTriggeredHistory((prev) => {
          const next = [...newlyTriggered, ...prev].slice(0, 30)
          void saveTriggeredAlerts(next)
          return next
        })

        for (const alert of newlyTriggered.slice(0, 3)) {
          await dispatchLocalAlertNotification(alert)
        }
      }
      return newlyTriggered
    },
    [alerts],
  )

  const clearTriggeredHistory = useCallback(async () => {
    setTriggeredHistory([])
    await saveTriggeredAlerts([])
  }, [])

  return (
    <RadarStoreContext.Provider
      value={{
        watchlist,
        alerts,
        triggeredHistory,
        isWatchlisted,
        toggleWatchlist,
        addAlertRule,
        removeAlertRule,
        toggleAlertRule,
        runAlertEvaluation,
        clearTriggeredHistory,
      }}
    >
      {children}
    </RadarStoreContext.Provider>
  )
}

export function useRadarStore(): RadarStoreContextValue {
  const ctx = useContext(RadarStoreContext)
  if (!ctx) {
    throw new Error('useRadarStore must be used inside RadarStoreProvider')
  }
  return ctx
}
