import { DappIdentity } from '@solana-mobile/seeker-connect-react-native'
import { createSolanaMainnet, SolanaCluster } from '@wallet-ui/react-native-kit'
import { API_BASE } from '@/lib/api'

// The wallet shows the identity host in its approval sheet, and it must be an https URL. On a hosted build that is
// the Fairshare API itself, which also serves the icon. Local dev builds talk to http://localhost, so they use a
// placeholder until the API is deployed.
const hosted = API_BASE.startsWith('https://')

export class AppConfig {
  static identity: DappIdentity = hosted
    ? { name: 'Fairshare', uri: API_BASE.replace(/\/+$/, ''), icon: 'icon.png' }
    : { name: 'Fairshare', uri: 'https://app.example.com' }
  // Tokenized stocks and their Jupiter routes exist only on mainnet, so the wallet is authorized for mainnet.
  static networks: SolanaCluster[] = [createSolanaMainnet({ url: 'https://api.mainnet-beta.solana.com' })]
}
