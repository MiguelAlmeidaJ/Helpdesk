import { Redirect } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import { LoadingState, Screen } from '@/components/ui';
import { useAuth } from '@/auth/auth-provider';
import { useTheme } from '@/theme/theme-provider';

export default function Index() {
  const { user, me, ready } = useAuth();
  const theme = useTheme();
  useEffect(() => {
    if (ready && theme.ready) void SplashScreen.hideAsync();
  }, [ready, theme.ready]);
  if (!ready || !theme.ready)
    return (
      <Screen>
        <LoadingState label="Preparando o Helpdesk…" />
      </Screen>
    );
  if (!user) return <Redirect href="/(auth)/login" />;
  if (me?.features.dashboard) return <Redirect href="/(app)/(tabs)/dashboard" />;
  if (me?.features.atendimentos) return <Redirect href="/(app)/(tabs)/atendimentos" />;
  if (me?.features.rd) return <Redirect href="/(app)/(tabs)/rd" />;
  return <Redirect href="/(app)/perfil" />;
}
