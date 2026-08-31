import NetInfo from '@react-native-community/netinfo';
import { QueryClient, QueryClientProvider, onlineManager } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet } from 'react-native';
import { AuthProvider } from '@/auth/auth-provider';
import { ThemeProvider } from '@/theme/theme-provider';
import { AllterusPaperProvider } from '@/theme/paper-provider';
import { VersionGate } from '@/version/version-gate';

void SplashScreen.preventAutoHideAsync();

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: (count, error) => count < 2 && !('httpStatus' in (error as object))
    },
    mutations: { retry: false }
  }
});

export default function RootLayout() {
  useEffect(() => {
    return NetInfo.addEventListener((state) =>
      onlineManager.setOnline(Boolean(state.isConnected))
    );
  }, []);
  return (
    <ThemeProvider>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.app}
      >
        <AllterusPaperProvider>
          <QueryClientProvider client={queryClient}>
            <VersionGate>
              <AuthProvider>
                <Stack screenOptions={{ headerShown: false }}>
                  <Stack.Screen name="(auth)" />
                  <Stack.Screen name="(app)" />
                </Stack>
              </AuthProvider>
            </VersionGate>
          </QueryClientProvider>
        </AllterusPaperProvider>
      </KeyboardAvoidingView>
    </ThemeProvider>
  );
}

const styles = StyleSheet.create({ app: { flex: 1 } });
