import { router, Redirect } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';
import { List, TouchableRipple } from 'react-native-paper';
import { useAuth } from '@/auth/auth-provider';
import { AppText, Card, PageHeader, Screen } from '@/components/ui';
import { useTheme } from '@/theme/theme-provider';
import { radius } from '@/theme/tokens';

const sections = [
  { title: 'Usuários', description: 'Papéis, permissões efetivas e exceções individuais', icon: 'account-multiple-outline', route: '/(app)/acesso/usuarios', permission: undefined },
  { title: 'Papéis', description: 'Crie combinações usando o catálogo da aplicação', icon: 'shield-account-outline', route: '/(app)/acesso/papeis', permission: undefined },
  { title: 'Auditoria', description: 'Consulte quem alterou cada autorização', icon: 'history', route: '/(app)/acesso/auditoria', permission: 'acesso.auditoria.visualizar' },
] as const;

export default function AccessHomeScreen() {
  const { me } = useAuth();
  const { colors } = useTheme();
  if (!me?.features.access) return <Redirect href="/(app)/perfil" />;
  return (
    <Screen>
      <ScrollView contentContainerStyle={styles.content}>
        <PageHeader eyebrow="Segurança" title="Acessos" description="Autorizações do aplicativo, separadas do legado." />
        <Card style={styles.list} elevation={1}>
          {sections.filter((item) => !item.permission || me.permissions.includes(item.permission)).map((item, index, visible) => (
            <View key={item.route}>
              <TouchableRipple onPress={() => router.push(item.route)} borderless style={styles.row}>
                <List.Item
                  title={item.title}
                  description={item.description}
                  titleStyle={{ color: colors.text, fontWeight: '800' }}
                  descriptionStyle={{ color: colors.textMuted }}
                  left={(props) => <List.Icon {...props} icon={item.icon} color={colors.primary} />}
                  right={(props) => <List.Icon {...props} icon="chevron-right" color={colors.textMuted} />}
                />
              </TouchableRipple>
              {index < visible.length - 1 ? <View style={{ height: 1, backgroundColor: colors.border }} /> : null}
            </View>
          ))}
        </Card>
        <AppText muted style={styles.note}>As regras de estado do atendimento continuam sendo validadas pela API, mesmo quando uma permissão é concedida individualmente.</AppText>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, gap: 18, paddingBottom: 40 },
  list: { padding: 0 },
  row: { borderRadius: radius.md },
  note: { fontSize: 13, lineHeight: 19 },
});
