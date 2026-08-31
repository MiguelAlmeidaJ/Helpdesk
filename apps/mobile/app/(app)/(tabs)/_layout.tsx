import { Ionicons } from '@expo/vector-icons';
import { Tabs, router } from 'expo-router';
import { Image, Pressable, View } from 'react-native';
import { useTheme } from '@/theme/theme-provider';
import { useAuth } from '@/auth/auth-provider';

export default function TabsLayout() {
  const { colors, scheme } = useTheme();
  const { me } = useAuth();
  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: colors.surface },
        headerTintColor: colors.text,
        headerTitleStyle: { fontWeight: '900' },
        headerTitle: () => (
          <Image
            source={
              scheme === 'dark'
                ? require('../../../assets/images/allterus-wordmark-light.png')
                : require('../../../assets/images/allterus-wordmark-dark.png')
            }
            resizeMode="cover"
            style={{ width: 124, height: 30 }}
          />
        ),
        headerShadowVisible: false,
        tabBarStyle: {
          backgroundColor: colors.surface,
          borderTopColor: colors.border,
          minHeight: 72,
          paddingTop: 7,
          paddingBottom: 8
        },
        tabBarLabelStyle: { fontSize: 11, fontWeight: '800' },
        tabBarItemStyle: { borderRadius: 16, marginHorizontal: 8 },
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textMuted,
        headerRight: () => (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Abrir perfil"
            hitSlop={12}
            onPress={() => router.push('/(app)/perfil')}
            style={{ marginRight: 16 }}
          >
            <View
              style={{
                width: 38,
                height: 38,
                borderRadius: 14,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: colors.surfaceAlt
              }}
            >
              <Ionicons name="person-outline" size={21} color={colors.primary} />
            </View>
          </Pressable>
        )
      }}
    >
      <Tabs.Screen
        name="dashboard"
        options={{
          title: 'Dashboard',
          ...(me?.features.dashboard ? {} : { href: null }),
          tabBarIcon: ({ color, size, focused }) => (
            <Ionicons name={focused ? 'podium' : 'podium-outline'} color={color} size={size} />
          )
        }}
      />
      <Tabs.Screen
        name="atendimentos/index"
        options={{
          title: 'Atendimentos',
          ...(me?.features.atendimentos ? {} : { href: null }),
          tabBarIcon: ({ color, size, focused }) => (
            <Ionicons
              name={focused ? 'headset' : 'headset-outline'}
              color={color}
              size={size}
            />
          )
        }}
      />
      <Tabs.Screen
        name="rd/index"
        options={{
          title: 'RD',
          ...(me?.features.rd ? {} : { href: null }),
          tabBarIcon: ({ color, size, focused }) => (
            <Ionicons
              name={focused ? 'receipt' : 'receipt-outline'}
              color={color}
              size={size}
            />
          )
        }}
      />
    </Tabs>
  );
}
