// Signs release builds with the key from ~/.gradle/gradle.properties (never from the repo).
// Re-applied on every prebuild. If the properties are absent, release falls back to unsigned-by-us
// and `apksigner verify` will show it.
const { withAppBuildGradle } = require('expo/config-plugins')

const BLOCK = `
        release {
            def ksPath = findProperty("fairshareKeystorePath") ?: System.getenv("FAIRSHARE_KEYSTORE_PATH")
            if (ksPath) {
                storeFile file(ksPath)
                storePassword findProperty("fairshareKeystorePwd") ?: System.getenv("FAIRSHARE_KEYSTORE_PWD")
                keyAlias "fairshare"
                keyPassword findProperty("fairshareKeyPwd") ?: System.getenv("FAIRSHARE_KEY_PWD")
            }
        }`

module.exports = function withReleaseSigning(config) {
  return withAppBuildGradle(config, (cfg) => {
    let g = cfg.modResults.contents
    if (!g.includes('fairshareKeystorePath')) {
      g = g.replace(/signingConfigs\s*\{/, (m) => m + BLOCK)
      // In buildTypes.release, swap the debug signing line for ours.
      g = g.replace(
        /(buildTypes\s*\{[\s\S]*?release\s*\{[\s\S]*?)signingConfig signingConfigs\.debug/,
        '$1signingConfig signingConfigs.release',
      )
    }
    cfg.modResults.contents = g
    return cfg
  })
}
