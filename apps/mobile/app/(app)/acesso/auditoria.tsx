import { useQuery } from '@tanstack/react-query';
import { Redirect } from 'expo-router';
import { FlatList, StyleSheet, View } from 'react-native';
import { endpoints } from '@/api/queries';
import { useAuth } from '@/auth/auth-provider';
import { AppText, EmptyState, ErrorState, LoadingState, PageHeader, Screen } from '@/components/ui';
import { useTheme } from '@/theme/theme-provider';
import { formatDate } from '@/utils/format';

const labels: Record<string, string> = {
  'role.created': 'criou um papel',
  'role.updated': 'alterou um papel',
  'user.roles.replaced': 'alterou os papéis de um usuário',
  'user.permissions.replaced': 'alterou permissões individuais',
};

export default function AccessAuditScreen() {
  const { me } = useAuth();
  const { colors } = useTheme();
  const audit = useQuery({ queryKey: ['access-audit'], queryFn: endpoints.accessAudit, enabled: Boolean(me?.permissions.includes('acesso.auditoria.visualizar')) });
  if (!me?.permissions.includes('acesso.auditoria.visualizar')) return <Redirect href="/(app)/acesso" />;
  return (
    <Screen>
      <View style={styles.header}><PageHeader eyebrow="Rastreabilidade" title="Auditoria" description="Alterações de papéis e permissões." /></View>
      {audit.isPending ? <LoadingState /> : audit.isError ? <ErrorState message={audit.error.message} retry={() => void audit.refetch()} /> : (
        <FlatList
          data={audit.data.data}
          keyExtractor={(item) => String(item.id)}
          contentContainerStyle={styles.list}
          ItemSeparatorComponent={() => <View style={{ height: 1, backgroundColor: colors.border }} />}
          ListEmptyComponent={<EmptyState title="Sem alterações" description="A auditoria aparecerá quando os acessos forem administrados." />}
          renderItem={({ item }) => (
            <View style={styles.row}>
              <AppText style={{ fontWeight: '800' }}>{item.actorName ?? 'Sistema'} {labels[item.action] ?? item.action}</AppText>
              <AppText muted style={{ fontSize: 12 }}>{item.targetType} #{item.targetId} · {formatDate(item.createdAt)}</AppText>
            </View>
          )}
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({ header: { padding: 16 }, list: { paddingHorizontal: 16, paddingBottom: 40 }, row: { paddingVertical: 14, gap: 4 } });
