import { useInfiniteQuery } from '@tanstack/react-query';
import { Redirect, router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { FlatList, RefreshControl, StyleSheet, View } from 'react-native';
import { FAB, Searchbar, SegmentedButtons } from 'react-native-paper';
import { endpoints } from '@/api/queries';
import { AtendimentoCard } from '@/features/atendimentos/atendimento-card';
import {
  Card,
  EmptyState,
  ErrorState,
  LoadingState,
  PageHeader,
  Screen,
  SectionTitle
} from '@/components/ui';
import { radius } from '@/theme/tokens';
import { useTheme } from '@/theme/theme-provider';
import { useAuth } from '@/auth/auth-provider';

const ownershipOptions = [
  { value: 'all', label: 'Todos', icon: 'format-list-bulleted' },
  { value: 'me', label: 'Meus', icon: 'account-check-outline' },
  { value: 'unassigned', label: 'Livres', icon: 'account-question-outline' }
] as const;
type Ownership = (typeof ownershipOptions)[number]['value'];

export default function AttendanceListScreen() {
  const { me } = useAuth();
  const { colors } = useTheme();
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [ownership, setOwnership] = useState<Ownership>('all');
  useEffect(() => {
    const timer = setTimeout(() => setSearch(searchInput.trim()), 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const query = useInfiniteQuery({
    queryKey: ['atendimentos', search, ownership],
    initialPageParam: 1,
    queryFn: async ({ pageParam }) => {
      const params = new URLSearchParams({
        limit: '50',
        page: String(pageParam),
        sort: 'sla',
        direction: 'asc'
      });
      if (search.trim()) params.set('q', search.trim());
      if (ownership !== 'all') params.set('technicianId', ownership);
      return endpoints.attendances(params);
    },
    placeholderData: (previous) => previous,
    getNextPageParam: (last) =>
      last.pagination.hasMore ? last.pagination.page + 1 : undefined,
    enabled: Boolean(me?.features.atendimentos)
  });
  const data = useMemo(
    () => query.data?.pages.flatMap((page) => page.data) ?? [],
    [query.data]
  );

  if (me && !me.features.atendimentos) return <Redirect href="/(app)/perfil" />;
  if (query.isPending) {
    return (
      <Screen>
        <LoadingState label="Carregando atendimentos…" />
      </Screen>
    );
  }
  if (query.isError) {
    return (
      <Screen>
        <ErrorState message={query.error.message} retry={() => void query.refetch()} />
      </Screen>
    );
  }

  return (
    <Screen>
      <FlatList
        data={data}
        keyExtractor={(item) => String(item.id)}
        contentContainerStyle={styles.content}
        ItemSeparatorComponent={() => <View style={{ height: 14 }} />}
        refreshControl={
          <RefreshControl
            refreshing={query.isRefetching}
            onRefresh={() => void query.refetch()}
            tintColor={colors.primary}
          />
        }
        onEndReached={() =>
          query.hasNextPage && !query.isFetchingNextPage && void query.fetchNextPage()
        }
        ListHeaderComponent={
          <View style={styles.headerStack}>
            <PageHeader
              eyebrow="Central de serviços"
              title="Atendimentos"
              description={`${data.length} chamados carregados`}
              action={
                me?.permissions.includes('atendimentos.criar') ? (
                  <FAB
                    label="Novo"
                    icon="plus"
                    size="small"
                    mode="elevated"
                    color={colors.page}
                    style={[styles.fab, { backgroundColor: colors.primary }]}
                    onPress={() => router.push('/(app)/atendimentos/novo')}
                  />
                ) : undefined
              }
            />

            <Card style={styles.filterCard} elevation={1}>
              <Searchbar
                accessibilityLabel="Buscar atendimentos"
                placeholder="Buscar pessoa, cliente ou protocolo"
                value={searchInput}
                onChangeText={setSearchInput}
                autoCapitalize="none"
                autoCorrect={false}
                spellCheck={false}
                iconColor={colors.primary}
                clearIcon="close-circle-outline"
                inputStyle={styles.searchInput}
                style={[styles.search, { backgroundColor: colors.surfaceAlt }]}
                elevation={0}
              />
              <SectionTitle
                icon="people-outline"
                title="Responsabilidade"
                caption="Todos, atribuídos a você ou ainda sem técnico"
              />
              <SegmentedButtons
                value={ownership}
                onValueChange={(value) => setOwnership(value as Ownership)}
                buttons={ownershipOptions.map((option) => ({
                  value: option.value,
                  label: option.label,
                  icon: option.icon,
                  checkedColor: colors.primary,
                  uncheckedColor: colors.textMuted,
                  style:
                    ownership === option.value
                      ? { backgroundColor: `${colors.primary}12` }
                      : { backgroundColor: colors.surface }
                }))}
                style={styles.segmented}
              />
            </Card>
          </View>
        }
        renderItem={({ item }) => (
          <AtendimentoCard
            item={item}
            onPress={() =>
              router.push({ pathname: '/(app)/atendimentos/[id]', params: { id: item.id } })
            }
          />
        )}
        ListEmptyComponent={
          <EmptyState
            title="Nenhum atendimento encontrado"
            description="Altere a busca ou os filtros para tentar novamente."
          />
        }
        ListFooterComponent={
          query.isFetchingNextPage ? <LoadingState label="Carregando mais…" /> : null
        }
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingBottom: 40 },
  headerStack: { gap: 18, marginBottom: 20 },
  filterCard: { padding: 16, gap: 16, borderRadius: radius.lg },
  search: { borderRadius: radius.md, height: 52 },
  searchInput: { fontSize: 14, minHeight: 52 },
  segmented: { minHeight: 44 },
  fab: { borderRadius: radius.lg }
});
