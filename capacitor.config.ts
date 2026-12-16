import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  appId: 'com.rimtang.game',
  appName: 'Rimtang',
  webDir: 'dist',
  // Matches the sidewalk colour so launch and overscroll never flash white.
  backgroundColor: '#e9c9a6',
  plugins: {
    // Native sign-in only hands back a credential; the web SDK owns the session (see src/platform/firebase.ts).
    FirebaseAuthentication: {
      skipNativeAuth: true,
      providers: ['apple.com', 'google.com'],
    },
  },
  experimental: {
    ios: {
      spm: {
        // Analytics without the advertising id; only AdMob asks for tracking.
        swiftToolsVersion: '6.1',
        // The Google SDK is opt-in: without its trait, Link Google always fails on iOS.
        packageTraits: {
          '@capacitor-firebase/analytics': ['AnalyticsWithoutAdIdSupport'],
          '@capacitor-firebase/authentication': ['Google'],
        },
      },
    },
  },
  ios: {
    // The HUD handles safe areas itself with env(safe-area-inset-*).
    contentInset: 'never',
    scrollEnabled: false,
  },
}

export default config
