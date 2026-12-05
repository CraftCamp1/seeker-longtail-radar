import React from 'react'
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native'
import { AppConfig } from '@/constants/app-config'
import { theme } from '@/constants/theme'

interface CoinGeckoAttributionProps {
  compact?: boolean
  context?: string
}

export function CoinGeckoAttribution({ compact = false, context }: CoinGeckoAttributionProps) {
  return (
    <Pressable
      accessibilityRole="link"
      onPress={() => Linking.openURL(AppConfig.coingeckoAttributionUrl)}
      style={[styles.container, compact && styles.compact]}
    >
      <View style={styles.dot} />
      <Text style={styles.text}>
        {context ? `${context} · ` : ''}
        Data powered by <Text style={styles.brand}>CoinGecko API</Text> &amp; GeckoTerminal
      </Text>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  brand: {
    color: theme.solanaGreen,
    fontWeight: '700',
  },
  compact: {
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  container: {
    alignItems: 'center',
    backgroundColor: theme.surface,
    borderColor: theme.borderSubtle,
    borderRadius: theme.radiusSm,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  dot: {
    backgroundColor: theme.solanaGreen,
    borderRadius: 4,
    height: 7,
    width: 7,
  },
  text: {
    color: theme.textSecondary,
    flexShrink: 1,
    fontSize: 12,
  },
})
