import React from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { theme } from '@/constants/theme'
import type { SafetyCheckItem } from '@/src/types/radar'

export function SafetyChecklist({ checks }: { checks: SafetyCheckItem[] }) {
  return (
    <View style={styles.list}>
      {checks.map((item) => {
        const badgeColor =
          item.status === 'pass' ? theme.solanaGreen : item.status === 'warn' ? theme.amber : theme.danger
        const badgeLabel = item.status === 'pass' ? 'PASS' : item.status === 'warn' ? 'WARN' : 'RISK'

        return (
          <View key={item.id} style={styles.row}>
            <View style={[styles.badge, { borderColor: badgeColor }]}>
              <Text style={[styles.badgeText, { color: badgeColor }]}>{badgeLabel}</Text>
            </View>
            <View style={styles.body}>
              <Text style={styles.label}>{item.label}</Text>
              <Text style={styles.detail}>{item.detail}</Text>
            </View>
          </View>
        )
      })}
    </View>
  )
}

const styles = StyleSheet.create({
  badge: {
    borderRadius: 6,
    borderWidth: 1,
    minWidth: 46,
    paddingHorizontal: 6,
    paddingVertical: 3,
  },
  badgeText: {
    fontSize: 10,
    fontWeight: '700',
    textAlign: 'center',
  },
  body: {
    flex: 1,
  },
  detail: {
    color: theme.textSecondary,
    fontSize: 12,
    lineHeight: 17,
    marginTop: 2,
  },
  label: {
    color: theme.text,
    fontSize: 13,
    fontWeight: '600',
  },
  list: {
    gap: 10,
  },
  row: {
    alignItems: 'flex-start',
    backgroundColor: theme.surface,
    borderColor: theme.borderSubtle,
    borderRadius: theme.radiusSm,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 10,
    padding: 10,
  },
})
