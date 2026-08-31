import { useQuery } from '@tanstack/react-query';
import { Redirect, router } from 'expo-router';
import { FlatList, StyleSheet, View } from 'react-native';
import { List, TouchableRipple } from 'react-native-paper';
import { endpoints } from '@/api/queries';
import { useAuth } from '@/auth/auth-provider';
import { Button, EmptyState, ErrorState, LoadingState, PageHeader, Screen } from '@/components/ui';
import { useTheme } from '@/theme/theme-provider';
import { radius } from '@/theme/tokens';

export default function AccessRolesScreen() {
  const { me } = useAuth();
  const { colors } = useTheme();
  const roles = useQuery({ queryKey: ['access-roles'], queryFn: endpoints.accessRoles, enabled: Boolean(me?.features.access) });
  if (!me?.features.access) return <Redirect href="/(app)/perfil" />;
  return (
    <Screen>
      <View style={styles.header}>
        <PageHeader eyebrow="RBAC V2" title="Papéis" description="Conjuntos reutilizáveis de permissões." action={me.permissions.includes('acesso.papeis.gerenciar') ? <Button compact label="Novo" icon="add" onPress={() => router.push('/(app)/acesso/papel')} /> : undefined} />
      </View>
      {roles.isPending ? <LoadingState /> : roles.isError ? <ErrorState message={roles.error.message} retry={() => void roles.refetch()} /> : (
        <FlatList
          data={roles.data.data}
          keyExtractor={(item) => String(item.id)}
          contentContainerStyle={styles.list}
          ItemSeparatorComponent={() => <View style={{ height: 8 }} />}
          ListEmptyComponent={<EmptyState title="Nenhum papel" description="Crie o primeiro conjunto de permissões." />}
          renderItem={({ item }) => (
            <TouchableRipple borderless style={[styles.row, { backgroundColor: colors.surface, borderColor: colors.border }]} onPress={() => router.push({ pathname: '/(app)/acesso/papel', params: { id: String(item.id) } })}>
              <List.Item
                title={item.name}
                description={`${item.permissions.length} permissões · ${item.userCount} usuários${item.active ? '' : ' · Inativo'}`}
                titleStyle={{ color: colors.text, fontWeight: '800' }}
                descriptionStyle={{ color: colors.textMuted }}
                left={(props) => <List.Icon {...props} icon="shield-account-outline" color={item.active ? colors.primary : colors.textMuted} />}
                right={(props) => <List.Icon {...props} icon="chevron-right" color={colors.textMuted} />}
              />
            </TouchableRipple>
          )}
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({ header: { padding: 16 }, list: { padding: 16, paddingTop: 0, paddingBottom: 40 }, row: { borderWidth: 1, borderRadius: radius.md } });
