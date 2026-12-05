import * as Haptics from 'expo-haptics'
import {
  AndroidImportance,
  getPermissionsAsync,
  requestPermissionsAsync,
  scheduleNotificationAsync,
  setNotificationChannelAsync,
  setNotificationHandler,
} from 'expo-notifications'
import { Platform } from 'react-native'
import type { TriggeredAlert } from '@/src/types/radar'

let handlerConfigured = false

export function configureNotifications(): void {
  if (handlerConfigured) return
  handlerConfigured = true

  setNotificationHandler({
    handleNotification: async () => ({
      shouldPlaySound: true,
      shouldSetBadge: false,
      shouldShowBanner: true,
      shouldShowList: true,
    }),
  })
}

export async function ensureNotificationPermission(): Promise<boolean> {
  try {
    configureNotifications()
    if (Platform.OS === 'android') {
      await setNotificationChannelAsync('longtail-alerts', {
        name: 'LongTail Radar Alerts',
        importance: AndroidImportance.HIGH,
        vibrationPattern: [0, 200, 120, 200],
        lightColor: '#14F195',
      })
    }

    const existing = await getPermissionsAsync()
    if (existing.status === 'granted') return true

    const requested = await requestPermissionsAsync()
    return requested.status === 'granted'
  } catch {
    return false
  }
}

export async function dispatchLocalAlertNotification(alert: TriggeredAlert): Promise<boolean> {
  try {
    await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => undefined)
    const granted = await ensureNotificationPermission()
    if (!granted) return false

    await scheduleNotificationAsync({
      content: {
        title: `LongTail Alert: ${alert.symbol}`,
        body: alert.message,
        data: { mintAddress: alert.mintAddress, ruleId: alert.ruleId },
      },
      trigger: null,
    })
    return true
  } catch {
    return false
  }
}
