import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  appId: 'com.streetfoodidle.game',
  appName: 'Street Food Idle',
  webDir: 'dist',
  // Matches the sidewalk colour so launch and overscroll never flash white.
  backgroundColor: '#e9c9a6',
  ios: {
    // The HUD handles safe areas itself with env(safe-area-inset-*).
    contentInset: 'never',
    scrollEnabled: false,
  },
}

export default config
