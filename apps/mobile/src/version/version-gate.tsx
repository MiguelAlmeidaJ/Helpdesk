import { Ionicons } from '@expo/vector-icons';
import Constants from 'expo-constants';
import * as Linking from 'expo-linking';
import * as SplashScreen from 'expo-splash-screen';
import { useCallback, useEffect, useState, type PropsWithChildren } from 'react';
import { AppState, Platform, StyleSheet, View } from 'react-native';
import { apiClient } from '@/api/client';
import { AppText, Button, Card, LoadingState, Screen } from '@/components/ui';
import { useTheme } from '@/theme/theme-provider';
import { radius, spacing } from '@/theme/tokens';

type VersionResponse = {
  currentVersion: string;
  minimumVersion: string;
  updateRequired: boolean;
  storeUrl: string | null;
};

type GateState =
  | { kind: 'checking' }
  | { kind: 'allowed' }
  | { kind: 'error'; message: string }
  | { kind: 'blocked'; policy: VersionResponse; openError?: string };

const appVersion = Constants.expoConfig?.version ?? '0.0.0';

export function VersionGate({ children }: PropsWithChildren) {
  const { colors } = useTheme();
  const [state, setState] = useState<GateState>({ kind: 'checking' });

  const checkVersion = useCallback(async (initial: boolean) => {
    if (Platform.OS !== 'android' && Platform.OS !== 'ios') {
      setState({ kind: 'allowed' });
      return;
    }
    if (initial) setState({ kind: 'checking' });
    try {
      const policy = await apiClient.request<VersionResponse>(
        `/api/v1/app/version?platform=${Platform.OS}&version=${encodeURIComponent(appVersion)}`,
        { auth: false }
      );
      setState(policy.updateRequired ? { kind: 'blocked', policy } : { kind: 'allowed' });
    } catch (error) {
      if (initial) {
        setState({
          kind: 'error',
          message:
            error instanceof Error
              ? error.message
              : 'Não foi possível verificar a versão instalada.'
        });
      }
    }
  }, []);

  useEffect(() => {
    void SplashScreen.hideAsync();
    void checkVersion(true);
    const subscription = AppState.addEventListener('change', (status) => {
      if (status === 'active') void checkVersion(false);
    });
    return () => subscription.remove();
  }, [checkVersion]);

  if (state.kind === 'allowed') return children;

  if (state.kind === 'checking') {
    return (
      <Screen style={styles.centered}>
        <LoadingState label="Verificando a versão do aplicativo…" />
      </Screen>
    );
  }

  if (state.kind === 'error') {
    return (
      <Screen style={styles.centered}>
        <Card style={styles.card} elevation={2}>
          <View style={[styles.icon, { backgroundColor: colors.surfaceAlt }]}>
            <Ionicons name="cloud-offline-outline" size={34} color={colors.primary} />
          </View>
          <AppText style={styles.title}>Verificação necessária</AppText>
          <AppText muted style={styles.description}>
            {state.message} Conecte-se à internet e tente novamente para acessar o Helpdesk.
          </AppText>
          <Button label="Tentar novamente" onPress={() => void checkVersion(true)} />
        </Card>
      </Screen>
    );
  }

  const openStore = async () => {
    if (!state.policy.storeUrl) return;
    try {
      await Linking.openURL(state.policy.storeUrl);
    } catch {
      setState({
        ...state,
        openError: 'Não foi possível abrir a loja. Tente novamente em alguns instantes.'
      });
    }
  };

  return (
    <Screen style={styles.centered}>
      <Card style={styles.card} elevation={2}>
        <View style={[styles.icon, { backgroundColor: colors.surfaceAlt }]}>
          <Ionicons name="download-outline" size={34} color={colors.primary} />
        </View>
        <AppText style={styles.title}>Atualização obrigatória</AppText>
        <AppText muted style={styles.description}>
          Uma nova versão do Helpdesk está disponível. Atualize o aplicativo para continuar
          usando seus atendimentos com segurança.
        </AppText>
        <View style={[styles.versionBox, { borderColor: colors.border }]}>
          <AppText muted>Versão instalada: {state.policy.currentVersion}</AppText>
          <AppText style={{ fontWeight: '800' }}>
            Versão necessária: {state.policy.minimumVersion}
          </AppText>
        </View>
        {state.openError ? (
          <AppText style={{ color: colors.danger }}>{state.openError}</AppText>
        ) : null}
        {state.policy.storeUrl ? (
          <Button
            label={
              Platform.OS === 'android' ? 'Atualizar na Google Play' : 'Atualizar na App Store'
            }
            icon="download-outline"
            onPress={() => void openStore()}
          />
        ) : (
          <AppText style={{ color: colors.danger }}>
            A atualização ainda não está disponível nesta loja. Entre em contato com o suporte.
          </AppText>
        )}
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  centered: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.lg
  },
  card: {
    width: '100%',
    maxWidth: 460,
    gap: spacing.md,
    alignItems: 'stretch'
  },
  icon: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center'
  },
  title: { fontSize: 24, fontWeight: '900', textAlign: 'center' },
  description: { textAlign: 'center', lineHeight: 22 },
  versionBox: { borderWidth: 1, borderRadius: radius.md, padding: spacing.md, gap: 4 }
});
