import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { PropsWithChildren } from 'react'
import { AppConfig } from '@/constants/app-config'
import { NetworkProvider } from '@/features/network/network-provider'
import { useNetwork } from '@/features/network/use-network'
import { RadarStoreProvider } from '@/src/context/radar-store'
import { MobileWalletProvider } from '@wallet-ui/react-native-web3js'

const identity = {
  name: AppConfig.name,
  uri: AppConfig.uri,
}

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      staleTime: 25_000,
    },
  },
})

export function AppProviders({ children }: PropsWithChildren) {
  return (
    <QueryClientProvider client={queryClient}>
      <NetworkProvider>
        <SolanaNetworkProvider>
          <RadarStoreProvider>{children}</RadarStoreProvider>
        </SolanaNetworkProvider>
      </NetworkProvider>
    </QueryClientProvider>
  )
}

function SolanaNetworkProvider({ children }: PropsWithChildren) {
  const { selectedNetwork } = useNetwork()
  return (
    <MobileWalletProvider chain={selectedNetwork.id} endpoint={selectedNetwork.url} identity={identity}>
      {children}
    </MobileWalletProvider>
  )
}
