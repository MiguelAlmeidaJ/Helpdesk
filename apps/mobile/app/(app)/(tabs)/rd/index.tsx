import { Ionicons } from '@expo/vector-icons';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Redirect, router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Alert, FlatList, Pressable, RefreshControl, StyleSheet, View } from 'react-native';
import { IconButton } from 'react-native-paper';
import { apiClient } from '@/api/client';
import { endpoints, type RdExpense } from '@/api/queries';
import { useAuth } from '@/auth/auth-provider';
import { DateField } from '@/components/date-field';
import {
  AppText,
  Button,
  Card,
  EmptyState,
  ErrorState,
  LoadingState,
  PageHeader,
  Screen
} from '@/components/ui';
import { downloadAttachmentFile, pickAttachment } from '@/platform/attachments';
import { useTheme } from '@/theme/theme-provider';
import { radius, spacing } from '@/theme/tokens';
import { formatDate, idempotencyKey } from '@/utils/format';

function isoDate(value: Date) {
  const year = value.getFullYear();
  const month = String(value.getMonth() + 1).padStart(2, '0');
  const day = String(value.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function initialPeriod() {
  const now = new Date();
  return {
    start: new Date(now.getFullYear(), now.getMonth(), 1),
    end: new Date(now.getFullYear(), now.getMonth() + 1, 0)
  };
}

function money(value: number) {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value);
}

function RdCard({
  expense,
  onDelete,
  onUpload,
  onDeleteAttachment
}: {
  expense: RdExpense;
  onDelete: () => void;
  onUpload: () => void;
  onDeleteAttachment: (index: number) => void;
}) {
  const { colors } = useTheme();
  const editable = expense.allowedActions.includes('edit');
  const statusColor =
    expense.status.code === 4
      ? colors.success
      : expense.status.code === 3
        ? colors.danger
        : expense.status.code === 2
          ? colors.info
          : colors.warning;
  return (
    <Card style={styles.expenseCard} elevation={2}>
      <View style={styles.cardTop}>
        <View style={{ flex: 1, gap: 5 }}>
          <AppText style={styles.amount}>{money(expense.amount)}</AppText>
          <AppText muted style={styles.meta}>
            {expense.category.name} · {formatDate(expense.createdAt)}
          </AppText>
        </View>
        <View style={[styles.status, { backgroundColor: `${statusColor}18` }]}>
          <AppText style={{ color: statusColor, fontWeight: '900', fontSize: 11 }}>
            {expense.status.label}
          </AppText>
        </View>
      </View>
      <View style={[styles.client, { backgroundColor: colors.surfaceAlt }]}>
        <Ionicons name="business-outline" size={17} color={colors.primary} />
        <AppText style={{ flex: 1, fontWeight: '800', fontSize: 13 }}>
          {expense.client?.name ?? 'Cliente indisponível'}
        </AppText>
      </View>
      {expense.remarks ? <AppText style={{ lineHeight: 21 }}>{expense.remarks}</AppText> : null}
      {expense.attachments.length ? (
        <View style={styles.attachments}>
          {expense.attachments.map((file) => (
            <View key={file.id} style={[styles.attachment, { borderColor: colors.border }]}>
              <Pressable
                style={styles.attachmentLink}
                onPress={() => void downloadAttachmentFile(file.downloadPath, file.name)}
              >
                <Ionicons name="document-text-outline" size={18} color={colors.primary} />
                <AppText numberOfLines={1} style={{ flex: 1, fontSize: 12, fontWeight: '700' }}>
                  {file.name}
                </AppText>
              </Pressable>
              {editable ? (
                <IconButton
                  icon="delete-outline"
                  size={18}
                  accessibilityLabel={`Excluir ${file.name}`}
                  onPress={() => onDeleteAttachment(file.id)}
                />
              ) : null}
            </View>
          ))}
        </View>
      ) : null}
      <View style={styles.actions}>
        {editable ? (
          <Button
            compact
            label="Editar"
            icon="create-outline"
            variant="secondary"
            onPress={() =>
              router.push({ pathname: '/(app)/rd/formulario', params: { id: expense.id } })
            }
          />
        ) : null}
        {expense.allowedActions.includes('attach') ? (
          <Button
            compact
            label="Comprovante"
            icon="document-attach-outline"
            variant="secondary"
            onPress={onUpload}
          />
        ) : null}
        <Button
          compact
          label="Duplicar"
          icon="copy-outline"
          variant="text"
          onPress={() =>
            router.push({ pathname: '/(app)/rd/formulario', params: { duplicate: expense.id } })
          }
        />
        {expense.allowedActions.includes('delete') ? (
          <IconButton
            icon="delete-outline"
            iconColor={colors.danger}
            accessibilityLabel="Excluir despesa"
            onPress={onDelete}
          />
        ) : null}
      </View>
    </Card>
  );
}

export default function RdScreen() {
  const { me } = useAuth();
  const { colors } = useTheme();
  const queryClient = useQueryClient();
  const defaults = useMemo(initialPeriod, []);
  const [start, setStart] = useState(defaults.start);
  const [end, setEnd] = useState(defaults.end);
  const startValue = isoDate(start);
  const endValue = isoDate(end);
  const summary = useQuery({
    queryKey: ['rd-summary', startValue, endValue],
    queryFn: () => endpoints.rdSummary(startValue, endValue),
    enabled: Boolean(me?.features.rd)
  });
  const list = useInfiniteQuery({
    queryKey: ['rd', startValue, endValue],
    queryFn: ({ pageParam }) => {
      const params = new URLSearchParams({
        start: startValue,
        end: endValue,
        page: String(pageParam),
        limit: '20'
      });
      return endpoints.rd(params);
    },
    initialPageParam: 1,
    getNextPageParam: (page) =>
      page.pagination.hasMore ? page.pagination.page + 1 : undefined,
    enabled: Boolean(me?.features.rd)
  });
  const expenses = list.data?.pages.flatMap((page) => page.data) ?? [];
  const refresh = async () => {
    await Promise.all([summary.refetch(), list.refetch()]);
  };
  const invalidate = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['rd'] }),
      queryClient.invalidateQueries({ queryKey: ['rd-summary'] })
    ]);
  };
  const remove = useMutation({
    mutationFn: (id: number) =>
      apiClient.request<void>(`/api/v1/rd/${id}`, {
        method: 'DELETE',
        headers: { 'Idempotency-Key': idempotencyKey('rd-delete') }
      }),
    onSuccess: invalidate
  });
  const upload = useMutation({
    mutationFn: async (id: number) => {
      const form = await pickAttachment('application/pdf');
      if (!form) return;
      await apiClient.request(`/api/v1/rd/${id}/anexos`, {
        method: 'POST',
        headers: { 'Idempotency-Key': idempotencyKey('rd-attachment') },
        body: form
      });
    },
    onSuccess: invalidate
  });
  const removeAttachment = useMutation({
    mutationFn: ({ id, index }: { id: number; index: number }) =>
      apiClient.request<void>(`/api/v1/rd/${id}/anexos/${index}`, {
        method: 'DELETE',
        headers: { 'Idempotency-Key': idempotencyKey('rd-delete-attachment') }
      }),
    onSuccess: invalidate
  });

  if (me && !me.features.rd) return <Redirect href="/(app)/(tabs)/dashboard" />;
  if (list.isPending) return <LoadingState label="Carregando suas despesas…" />;
  if (list.isError)
    return <ErrorState message={list.error.message} retry={() => void list.refetch()} />;

  const totals = summary.data;
  const metrics = [
    ['Aguardando', totals?.awaiting ?? 0, colors.warning],
    ['A receber', totals?.approved ?? 0, colors.info],
    ['Recebido', totals?.received ?? 0, colors.success]
  ] as const;
  return (
    <Screen>
      <FlatList
        data={expenses}
        keyExtractor={(item) => String(item.id)}
        contentContainerStyle={styles.content}
        ItemSeparatorComponent={() => <View style={{ height: 12 }} />}
        onEndReached={() => {
          if (list.hasNextPage && !list.isFetchingNextPage) void list.fetchNextPage();
        }}
        refreshControl={
          <RefreshControl
            refreshing={list.isRefetching || summary.isRefetching}
            onRefresh={() => void refresh()}
            tintColor={colors.primary}
          />
        }
        ListHeaderComponent={
          <View style={styles.header}>
            <PageHeader
              eyebrow="Reembolso de despesas"
              title="Minhas RDs"
              description="Cadastre e acompanhe suas despesas"
              action={
                <IconButton
                  icon="plus"
                  mode="contained"
                  accessibilityLabel="Nova despesa"
                  onPress={() => router.push('/(app)/rd/formulario')}
                />
              }
            />
            <View style={styles.filters}>
              <DateField label="Início" value={start} maximumDate={end} onChange={setStart} />
              <DateField label="Fim" value={end} minimumDate={start} onChange={setEnd} />
            </View>
            <View style={styles.metrics}>
              {metrics.map(([label, value, color]) => (
                <Card key={label} style={styles.metricCard} elevation={1}>
                  <AppText style={{ color, fontSize: 12, fontWeight: '900' }}>{label}</AppText>
                  <AppText style={{ fontSize: 17, fontWeight: '900' }}>{money(value)}</AppText>
                </Card>
              ))}
            </View>
            {remove.error || upload.error || removeAttachment.error ? (
              <AppText style={{ color: colors.danger }}>
                {(remove.error ?? upload.error ?? removeAttachment.error)?.message}
              </AppText>
            ) : null}
          </View>
        }
        ListEmptyComponent={
          <EmptyState
            title="Nenhuma despesa"
            description="Não existem RDs no período selecionado."
            action={
              <Button
                label="Cadastrar despesa"
                icon="add"
                onPress={() => router.push('/(app)/rd/formulario')}
              />
            }
          />
        }
        ListFooterComponent={list.isFetchingNextPage ? <LoadingState /> : null}
        renderItem={({ item }) => (
          <RdCard
            expense={item}
            onUpload={() => upload.mutate(item.id)}
            onDeleteAttachment={(index) =>
              Alert.alert('Excluir comprovante?', 'O arquivo será removido permanentemente.', [
                { text: 'Cancelar', style: 'cancel' },
                {
                  text: 'Excluir',
                  style: 'destructive',
                  onPress: () => removeAttachment.mutate({ id: item.id, index })
                }
              ])
            }
            onDelete={() =>
              Alert.alert('Excluir despesa?', 'Essa operação não pode ser desfeita.', [
                { text: 'Cancelar', style: 'cancel' },
                {
                  text: 'Excluir',
                  style: 'destructive',
                  onPress: () => remove.mutate(item.id)
                }
              ])
            }
          />
        )}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.lg, paddingBottom: 120 },
  header: { gap: spacing.lg, marginBottom: spacing.lg },
  filters: { flexDirection: 'row', gap: spacing.sm },
  metrics: { flexDirection: 'row', gap: spacing.sm },
  metricCard: { flex: 1, padding: spacing.md, gap: 5, minWidth: 0 },
  expenseCard: { gap: spacing.md },
  cardTop: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
  amount: { fontSize: 23, fontWeight: '900', letterSpacing: -0.4 },
  meta: { fontSize: 12 },
  status: {
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: radius.pill,
    maxWidth: '46%'
  },
  client: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 10,
    borderRadius: radius.md
  },
  attachments: { gap: 7 },
  attachment: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: radius.md
  },
  attachmentLink: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, padding: 10 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 7 }
});
