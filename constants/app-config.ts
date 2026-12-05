import { clusterApiUrl } from '@solana/web3.js'
import { SolanaCluster } from '@wallet-ui/react-native-web3js'

export class AppConfig {
  static name = 'LongTail Radar'
  static tagline = 'Solana Seeker Long-Tail Token Radar & Scanner'
  static uri = 'https://github.com/CraftCamp1/seeker-longtail-radar'
  static coingeckoAttributionUrl = 'https://www.coingecko.com/en/api'
  static networks: SolanaCluster[] = [
    {
      id: 'solana:devnet',
      label: 'Devnet',
      url: clusterApiUrl('devnet'),
    },
    {
      id: 'solana:mainnet',
      label: 'Mainnet',
      url: clusterApiUrl('mainnet-beta'),
    },
    {
      id: 'solana:testnet',
      label: 'Testnet',
      url: clusterApiUrl('testnet'),
    },
  ]
}
