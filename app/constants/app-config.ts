import { DappIdentity } from '@solana-mobile/seeker-connect-react-native'
import { createSolanaMainnet, SolanaCluster } from '@wallet-ui/react-native-kit'

// The wallet shows this identity in its approval sheet and checks the site's reputation, so it is Fairshare's own
// public page (GitHub Pages, serving docs/), not the API host: wallets flag shared hosting subdomains such as
// *.up.railway.app as possible scams. Must be https; the icon path is relative to it.
const APP_URL = (process.env.EXPO_PUBLIC_APP_URL ?? 'https://rohitamalraj.github.io/Fairshare').replace(/\/+$/, '')

export class AppConfig {
  static identity: DappIdentity = { name: 'Fairshare', uri: APP_URL, icon: 'icon.png' }
  // Tokenized stocks and their Jupiter routes exist only on mainnet, so the wallet is authorized for mainnet.
  static networks: SolanaCluster[] = [createSolanaMainnet({ url: 'https://api.mainnet-beta.solana.com' })]
}
