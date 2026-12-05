export const theme = {
  bg: '#090D16',
  surface: '#111827',
  card: '#162032',
  cardElevated: '#1D2940',
  border: '#24324B',
  borderSubtle: '#1B263B',
  text: '#F8FAFC',
  textSecondary: '#94A3B8',
  textMuted: '#64748B',
  solanaGreen: '#14F195',
  solanaGreenDim: 'rgba(20, 241, 149, 0.14)',
  solanaPurple: '#9945FF',
  solanaPurpleDim: 'rgba(153, 69, 255, 0.16)',
  amber: '#F59E0B',
  amberDim: 'rgba(245, 158, 11, 0.16)',
  danger: '#EF4444',
  dangerDim: 'rgba(239, 68, 68, 0.16)',
  info: '#38BDF8',
  infoDim: 'rgba(56, 189, 248, 0.14)',
  radiusSm: 8,
  radiusMd: 12,
  radiusLg: 16,
} as const

export function riskColor(level: 'low' | 'medium' | 'high' | 'extreme'): {
  fg: string
  bg: string
  label: string
} {
  switch (level) {
    case 'low':
      return { fg: theme.solanaGreen, bg: theme.solanaGreenDim, label: 'LOWER RISK' }
    case 'medium':
      return { fg: theme.amber, bg: theme.amberDim, label: 'CAUTION' }
    case 'high':
      return { fg: '#FB923C', bg: 'rgba(251, 146, 60, 0.16)', label: 'HIGH RISK' }
    case 'extreme':
      return { fg: theme.danger, bg: theme.dangerDim, label: 'EXTREME RISK' }
  }
}
