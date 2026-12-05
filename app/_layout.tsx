import { Stack } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import 'react-native-reanimated'
import { AppProviders } from '@/components/app-providers'
import { theme } from '@/constants/theme'

export default function RootLayout() {
  return (
    <AppProviders>
      <Stack
        screenOptions={{
          contentStyle: { backgroundColor: theme.bg },
          headerStyle: { backgroundColor: theme.surface },
          headerTintColor: theme.text,
          headerShadowVisible: false,
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen
          name="token/[mint]"
          options={{
            title: 'Token Intelligence',
            headerBackTitle: 'Back',
          }}
        />
      </Stack>
      <StatusBar style="light" />
    </AppProviders>
  )
}
