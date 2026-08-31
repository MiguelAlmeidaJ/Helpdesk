import { useQuery } from '@tanstack/react-query';
import { router, Redirect } from 'expo-router';
import { useEffect, useState } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';
import { List, Searchbar, TouchableRipple } from 'react-native-paper';
import { endpoints } from '@/api/queries';
import { useAuth } from '@/auth/auth-provider';
import { EmptyState, ErrorState, LoadingState, PageHeader, Screen } from '@/components/ui';
import { useTheme } from '@/theme/theme-provider';
import { radius } from '@/theme/tokens';

export default function AccessUsersScreen() {
  const { me } = useAuth();
  const { colors } = useTheme();
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => setQuery(search.trim()), 300);
    return () => clearTimeout(timer);
  }, [search]);
  const users = useQuery({
    queryKey: ['access-users', query],
    queryFn: () => endpoints.accessUsers(query),
    enabled: Boolean(me?.features.access)
  });
  if (!me?.features.access) return <Redirect href="/(app)/perfil" />;
  return (
    <Screen>
      <View style={styles.header}>
        <PageHeader
          eyebrow="RBAC V2"
          title="Usuários"
          description="Contas materializadas do sistema legado."
        />
        <Searchbar
          value={search}
          onChangeText={setSearch}
          autoCapitalize="none"
          autoCorrect={false}
          spellCheck={false}
          placeholder="Buscar nome, login ou e-mail"
          style={{ backgroundColor: colors.surface }}
        />
      </View>
      {users.isPending ? (
        <LoadingState />
      ) : users.isError ? (
        <ErrorState message={users.error.message} retry={() => void users.refetch()} />
      ) : (
        <FlatList
          data={users.data.data}
          keyExtractor={(item) => String(item.id)}
          contentContainerStyle={styles.list}
          ItemSeparatorComponent={() => <View style={{ height: 8 }} />}
          ListEmptyComponent={
            <EmptyState
              title="Nenhum usuário"
              description="Execute a sincronização ou tente outra busca."
            />
          }
          renderItem={({ item }) => (
            <TouchableRipple
              borderless
              style={[
                styles.row,
                { backgroundColor: colors.surface, borderColor: colors.border }
              ]}
              onPress={() =>
                router.push({
                  pathname: '/(app)/acesso/usuario',
                  params: { id: String(item.id) }
                })
              }
            >
              <List.Item
                title={item.name}
                description={`@${item.login}${item.roles.length ? ` · ${item.roles.join(', ')}` : ' · Sem papel'}`}
                titleStyle={{ color: colors.text, fontWeight: '800' }}
                descriptionStyle={{ color: colors.textMuted }}
                left={(props) => (
                  <List.Icon
                    {...props}
                    icon={item.active ? 'account-check-outline' : 'account-off-outline'}
                    color={item.active ? colors.primary : colors.textMuted}
                  />
                )}
                right={(props) => (
                  <List.Icon {...props} icon="chevron-right" color={colors.textMuted} />
                )}
              />
            </TouchableRipple>
          )}
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { padding: 16, gap: 16 },
  list: { padding: 16, paddingTop: 0, paddingBottom: 40 },
  row: { borderWidth: 1, borderRadius: radius.md }
});
