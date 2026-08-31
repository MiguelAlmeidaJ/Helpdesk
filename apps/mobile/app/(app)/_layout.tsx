import { Redirect, Stack } from 'expo-router';
import { useAuth } from '@/auth/auth-provider';
import { useTheme } from '@/theme/theme-provider';

export default function AppLayout() {
  const { user, ready } = useAuth();
  const { colors } = useTheme();
  if (ready && !user) return <Redirect href="/(auth)/login" />;
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: colors.surface },
        headerTintColor: colors.text,
        headerTitleStyle: { fontWeight: '900' },
        headerShadowVisible: false,
        contentStyle: { backgroundColor: colors.page }
      }}
    >
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="atendimentos/[id]" options={{ title: 'Atendimento' }} />
      <Stack.Screen name="atendimentos/novo" options={{ title: 'Novo atendimento' }} />
      <Stack.Screen name="atendimentos/editar" options={{ title: 'Editar atendimento' }} />
      <Stack.Screen name="rd/formulario" options={{ title: 'Despesa RD' }} />
      <Stack.Screen name="perfil" options={{ title: 'Perfil' }} />
      <Stack.Screen name="acesso/index" options={{ title: 'Administração de acesso' }} />
      <Stack.Screen name="acesso/usuarios" options={{ title: 'Usuários' }} />
      <Stack.Screen name="acesso/usuario" options={{ title: 'Acesso do usuário' }} />
      <Stack.Screen name="acesso/papeis" options={{ title: 'Papéis' }} />
      <Stack.Screen name="acesso/papel" options={{ title: 'Configurar papel' }} />
      <Stack.Screen name="acesso/auditoria" options={{ title: 'Auditoria de acesso' }} />
    </Stack>
  );
}
