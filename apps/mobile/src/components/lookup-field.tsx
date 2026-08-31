import { useInfiniteQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { FlatList, Modal, Pressable, SafeAreaView, StyleSheet, View } from 'react-native';
import {
  ActivityIndicator,
  IconButton,
  List,
  Searchbar,
  TextInput,
  TouchableRipple
} from 'react-native-paper';
import { endpoints, type Lookup } from '@/api/queries';
import { EmptyState, LoadingState, PageHeader } from './ui';
import { useTheme } from '@/theme/theme-provider';
import { radius } from '@/theme/tokens';

export function LookupField({
  label,
  path,
  value,
  onChange,
  disabled,
  allowClear = false
}: {
  label: string;
  path: string;
  value?: Lookup | null;
  onChange: (value: Lookup | null) => void;
  disabled?: boolean;
  allowClear?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const { colors } = useTheme();

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search.trim()), 300);
    return () => clearTimeout(timer);
  }, [search]);

  const query = useInfiniteQuery({
    queryKey: ['lookup', path, debouncedSearch],
    queryFn: ({ pageParam }) => endpoints.lookups(path, debouncedSearch, pageParam),
    initialPageParam: 1,
    getNextPageParam: (lastPage) =>
      lastPage.pagination.hasMore ? lastPage.pagination.page + 1 : undefined,
    enabled: open && !disabled
  });
  const data = useMemo(
    () => query.data?.pages.flatMap((page) => page.data) ?? [],
    [query.data]
  );
  const close = () => {
    setOpen(false);
    setSearch('');
    setDebouncedSearch('');
  };

  return (
    <>
      <Pressable disabled={disabled} onPress={() => setOpen(true)}>
        <View pointerEvents="none" style={{ opacity: disabled ? 0.48 : 1 }}>
          <TextInput
            mode="outlined"
            label={label}
            value={value?.name ?? ''}
            placeholder="Selecionar"
            editable={false}
            outlineColor={colors.border}
            activeOutlineColor={colors.primary}
            style={{ backgroundColor: colors.control, minHeight: 56 }}
            outlineStyle={styles.fieldOutline}
            right={<TextInput.Icon icon="chevron-down" color={colors.primary} />}
          />
        </View>
      </Pressable>

      <Modal visible={open} animationType="slide" onRequestClose={close}>
        <SafeAreaView style={[styles.modal, { backgroundColor: colors.page }]}>
          <View style={styles.modalHeader}>
            <PageHeader
              eyebrow="Seleção"
              title={label}
              description={
                query.isPending
                  ? 'Carregando opções…'
                  : `${data.length} ${data.length === 1 ? 'opção carregada' : 'opções carregadas'}`
              }
              action={
                <IconButton
                  icon="close"
                  mode="contained-tonal"
                  accessibilityLabel="Fechar"
                  onPress={close}
                />
              }
            />
            <Searchbar
              value={search}
              onChangeText={setSearch}
              autoCapitalize="none"
              autoCorrect={false}
              spellCheck={false}
              placeholder={`Buscar ${label.toLowerCase()}`}
              iconColor={colors.primary}
              style={[styles.search, { backgroundColor: colors.surface }]}
              elevation={1}
            />
          </View>
          {query.isPending ? (
            <LoadingState />
          ) : (
            <FlatList
              data={data}
              keyExtractor={(item) => String(item.id)}
              contentContainerStyle={styles.list}
              onEndReached={() => {
                if (query.hasNextPage && !query.isFetchingNextPage) void query.fetchNextPage();
              }}
              onEndReachedThreshold={0.35}
              ItemSeparatorComponent={() => <View style={{ height: 9 }} />}
              ListHeaderComponent={
                allowClear && value ? (
                  <TouchableRipple
                    borderless
                    onPress={() => {
                      onChange(null);
                      close();
                    }}
                    style={[styles.optionRipple, { marginBottom: 9 }]}
                  >
                    <List.Item
                      title="Não determinado"
                      titleStyle={{ color: colors.text, fontWeight: '800' }}
                      left={(props) => (
                        <List.Icon
                          {...props}
                          icon="account-off-outline"
                          color={colors.textMuted}
                        />
                      )}
                      style={[
                        styles.option,
                        { backgroundColor: colors.surface, borderColor: colors.border }
                      ]}
                    />
                  </TouchableRipple>
                ) : null
              }
              ListFooterComponent={
                query.isFetchingNextPage ? <ActivityIndicator style={{ margin: 20 }} /> : null
              }
              ListEmptyComponent={
                <EmptyState
                  title="Nenhuma opção"
                  description="Tente outro nome ou confira os vínculos selecionados."
                />
              }
              renderItem={({ item }) => (
                <TouchableRipple
                  borderless
                  onPress={() => {
                    onChange(item);
                    close();
                  }}
                  style={styles.optionRipple}
                >
                  <List.Item
                    title={item.name}
                    titleStyle={{ color: colors.text, fontWeight: '800' }}
                    left={(props) => (
                      <List.Icon
                        {...props}
                        icon="check-circle-outline"
                        color={colors.primary}
                      />
                    )}
                    right={(props) => (
                      <List.Icon {...props} icon="chevron-right" color={colors.textMuted} />
                    )}
                    style={[
                      styles.option,
                      { backgroundColor: colors.surface, borderColor: colors.border }
                    ]}
                  />
                </TouchableRipple>
              )}
            />
          )}
        </SafeAreaView>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  fieldOutline: { borderRadius: radius.md },
  modal: { flex: 1 },
  modalHeader: { padding: 16, gap: 18 },
  search: { borderRadius: radius.md },
  list: { padding: 16, paddingTop: 4, paddingBottom: 36 },
  optionRipple: { borderRadius: radius.md },
  option: { minHeight: 64, borderRadius: radius.md, borderWidth: 1 }
});
