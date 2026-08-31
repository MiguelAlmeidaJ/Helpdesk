import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useState } from 'react';
import { router } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';
import {
  Avatar,
  Button as PaperButton,
  Dialog,
  Portal,
  SegmentedButtons
} from 'react-native-paper';
import { useAuth } from '@/auth/auth-provider';
import { AppText, Button, Card, Screen, SectionTitle } from '@/components/ui';
import { useTheme, type ThemePreference } from '@/theme/theme-provider';
import { radius } from '@/theme/tokens';

const themeLabels: Record<ThemePreference, string> = {
  light: 'Claro',
  dark: 'Escuro',
  system: 'Sistema'
};

export default function ProfileScreen() {
  const { user, me, signOut } = useAuth();
  const theme = useTheme();
  const [confirmAll, setConfirmAll] = useState(false);
  const initials =
    user?.name
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0])
      .join('')
      .toUpperCase() ?? 'AL';

  return (
    <Screen>
      <ScrollView contentContainerStyle={styles.content}>
        <LinearGradient
          colors={
            theme.scheme === 'dark' ? ['#173A25', '#101416'] : [theme.colors.primary, '#3C8DFF']
          }
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.hero}
        >
          <View style={styles.heroGlow} />
          <Avatar.Text
            size={70}
            label={initials}
            style={styles.avatar}
            labelStyle={{ color: '#FFFFFF', fontWeight: '900' }}
          />
          <View style={{ flex: 1, gap: 3 }}>
            <AppText style={styles.heroName}>{user?.name}</AppText>
            <AppText style={styles.heroLogin}>@{user?.login}</AppText>
            {user?.email ? (
              <View style={styles.emailRow}>
                <Ionicons name="mail-outline" size={14} color="rgba(255,255,255,.72)" />
                <AppText numberOfLines={1} style={styles.heroEmail}>
                  {user.email}
                </AppText>
              </View>
            ) : null}
          </View>
        </LinearGradient>

        <Card style={styles.card} elevation={2}>
          <SectionTitle
            icon="color-palette-outline"
            title="Aparência"
            caption="Escolha como o Helpdesk deve parecer"
          />
          <SegmentedButtons
            value={theme.preference}
            onValueChange={(value) => void theme.setPreference(value as ThemePreference)}
            buttons={(['light', 'dark', 'system'] as ThemePreference[]).map((value) => ({
              value,
              label: themeLabels[value],
              icon:
                value === 'light'
                  ? 'white-balance-sunny'
                  : value === 'dark'
                    ? 'weather-night'
                    : 'theme-light-dark'
            }))}
            style={styles.segmented}
          />
        </Card>

        <Card style={styles.card} elevation={1}>
          <SectionTitle
            icon="shield-checkmark-outline"
            title="Sessão e segurança"
            caption="Gerencie o acesso à sua conta"
          />
          <AppText muted style={{ fontSize: 13 }}>
            Use a saída geral se você acessou o Helpdesk em um dispositivo que não reconhece.
          </AppText>
          <Button
            label="Sair deste dispositivo"
            variant="secondary"
            icon="log-out-outline"
            onPress={() => void signOut()}
          />
          <Button
            label="Sair de todos os dispositivos"
            variant="text"
            icon="shield-outline"
            onPress={() => setConfirmAll(true)}
          />
        </Card>

        {me?.features.access ? (
          <Card style={styles.card} elevation={1}>
            <SectionTitle
              icon="key-outline"
              title="Administração de acesso"
              caption="Papéis, permissões individuais e auditoria"
            />
            <Button
              label="Gerenciar acessos"
              variant="secondary"
              icon="shield-outline"
              onPress={() => router.push('/(app)/acesso')}
            />
          </Card>
        ) : null}
      </ScrollView>
      <Portal>
        <Dialog visible={confirmAll} onDismiss={() => setConfirmAll(false)}>
          <Dialog.Icon icon="shield-alert-outline" />
          <Dialog.Title style={{ textAlign: 'center' }}>
            Encerrar todas as sessões?
          </Dialog.Title>
          <Dialog.Content>
            <AppText muted style={{ textAlign: 'center', lineHeight: 21 }}>
              Você precisará entrar novamente em todos os dispositivos conectados à sua conta.
            </AppText>
          </Dialog.Content>
          <Dialog.Actions>
            <PaperButton onPress={() => setConfirmAll(false)}>Cancelar</PaperButton>
            <PaperButton
              textColor={theme.colors.danger}
              onPress={() => {
                setConfirmAll(false);
                void signOut(true);
              }}
            >
              Encerrar sessões
            </PaperButton>
          </Dialog.Actions>
        </Dialog>
      </Portal>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, gap: 18, paddingBottom: 40 },
  hero: {
    minHeight: 162,
    borderRadius: radius.xl,
    padding: 22,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    overflow: 'hidden'
  },
  heroGlow: {
    position: 'absolute',
    width: 180,
    height: 180,
    borderRadius: 90,
    backgroundColor: 'rgba(255,255,255,.10)',
    right: -60,
    top: -70
  },
  avatar: {
    backgroundColor: 'rgba(255,255,255,.2)',
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,.46)'
  },
  heroName: {
    color: '#FFFFFF',
    fontSize: 23,
    lineHeight: 27,
    fontWeight: '900',
    letterSpacing: -0.4
  },
  heroLogin: { color: 'rgba(255,255,255,.78)', fontWeight: '700' },
  emailRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 7 },
  heroEmail: { color: 'rgba(255,255,255,.78)', fontSize: 12, flex: 1 },
  card: { gap: 16 },
  segmented: { borderRadius: radius.md, overflow: 'hidden' }
});
