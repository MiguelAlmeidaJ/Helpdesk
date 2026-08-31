import type { ExpoConfig, ConfigContext } from 'expo/config';

const androidPackage = process.env.EAS_ANDROID_APPLICATION_ID ?? 'br.com.nivel3ti.helpdesk';

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: 'Helpdesk',
  slug: 'apk-allterus',
  version: '1.1.0',
  orientation: 'portrait',
  icon: './store-assets/helpdesk-app-store-1024.png',
  scheme: 'allterus',
  userInterfaceStyle: 'automatic',
  newArchEnabled: true,
  ios: {
    supportsTablet: true,
    requireFullScreen: true,
    bundleIdentifier: 'br.com.nivel3ti.n3helpdesk',
    buildNumber: '1',
    infoPlist: {
      CFBundleDisplayName: 'N3 Helpdesk',
      ITSAppUsesNonExemptEncryption: false,
      NSAppTransportSecurity: {
        NSAllowsArbitraryLoads: false
      }
    }
  },
  android: {
    package: androidPackage,
    versionCode: 10,
    allowBackup: false,
    blockedPermissions: ['android.permission.RECORD_AUDIO'],
    softwareKeyboardLayoutMode: 'resize',
    edgeToEdgeEnabled: true,
    predictiveBackGestureEnabled: false,
    adaptiveIcon: {
      foregroundImage: './assets/images/helpdesk-icon-foreground.png',
      backgroundColor: '#080A0B'
    }
  },
  plugins: [
    'expo-router',
    'expo-asset',
    [
      'expo-navigation-bar',
      {
        backgroundColor: '#080A0B',
        borderColor: '#080A0B',
        barStyle: 'light',
        visibility: 'hidden',
        position: 'absolute',
        behavior: 'overlay-swipe'
      }
    ],
    '@react-native-community/datetimepicker',
    ['expo-secure-store', { configureAndroidBackup: true, faceIDPermission: false }],
    [
      'expo-image-picker',
      {
        photosPermission: 'Permita ao Helpdesk selecionar imagens para anexar ao atendimento.',
        cameraPermission: 'Permita ao Helpdesk usar a câmera para anexar uma imagem.'
      }
    ],
    [
      'expo-splash-screen',
      {
        image: './assets/images/helpdesk-icon-foreground.png',
        imageWidth: 180,
        resizeMode: 'contain',
        backgroundColor: '#080A0B'
      }
    ]
  ],
  experiments: { typedRoutes: true },
  extra: {
    environment: process.env.EXPO_PUBLIC_ENVIRONMENT ?? 'development',
    eas: {
      projectId: '6b68dd17-42d2-4e5e-8cba-01f0df84d417'
    }
  }
});
