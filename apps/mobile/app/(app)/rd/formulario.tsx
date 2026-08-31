import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { apiClient } from '@/api/client';
import { endpoints, type Lookup, type RdExpense } from '@/api/queries';
import { useAuth } from '@/auth/auth-provider';
import { LookupField } from '@/components/lookup-field';
import { SelectField } from '@/components/select-field';
import {
  AppText,
  Button,
  Card,
  ErrorState,
  Field,
  LoadingState,
  PageHeader,
  Screen,
  SectionTitle
} from '@/components/ui';
import { pickAttachment } from '@/platform/attachments';
import { useTheme } from '@/theme/theme-provider';
import { spacing } from '@/theme/tokens';
import { idempotencyKey } from '@/utils/format';

function param(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

export default function RdFormScreen() {
  const params = useLocalSearchParams<{ id?: string; duplicate?: string }>();
  const editId = Number(param(params.id)) || null;
  const duplicateId = Number(param(params.duplicate)) || null;
  const sourceId = editId ?? duplicateId;
  const { me } = useAuth();
  const { colors } = useTheme();
  const queryClient = useQueryClient();
  const [amount, setAmount] = useState('');
  const [categoryId, setCategoryId] = useState(0);
  const [client, setClient] = useState<Lookup | null>(null);
  const [pixTypeId, setPixTypeId] = useState(0);
  const [pix, setPix] = useState('');
  const [remarks, setRemarks] = useState('');
  const [receipt, setReceipt] = useState<FormData | null>(null);
  const [initialized, setInitialized] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const metadata = useQuery({
    queryKey: ['rd-metadata'],
    queryFn: endpoints.rdMetadata,
    enabled: Boolean(me?.features.rd)
  });
  const source = useQuery({
    queryKey: ['rd-expense', sourceId],
    queryFn: () => endpoints.rdExpense(sourceId ?? 0),
    enabled: Boolean(sourceId && me?.features.rd)
  });

  useEffect(() => {
    if (initialized || !metadata.data) return;
    if (sourceId && !source.data) return;
    const expense = source.data;
    if (expense) {
      setAmount(expense.amount.toFixed(2).replace('.', ','));
      setCategoryId(expense.category.id);
      setClient(expense.client);
      setPixTypeId(expense.pixType?.id ?? metadata.data.defaults.pixTypeId ?? 0);
      setPix(expense.pix ?? metadata.data.defaults.pix ?? '');
      setRemarks(expense.remarks);
    } else {
      setPixTypeId(metadata.data.defaults.pixTypeId ?? 0);
      setPix(metadata.data.defaults.pix ?? '');
    }
    setInitialized(true);
  }, [initialized, metadata.data, source.data, sourceId]);

  const mutation = useMutation({
    mutationFn: async () => {
      const numericAmount = Number(amount.replace(',', '.'));
      if (!Number.isFinite(numericAmount) || numericAmount <= 0)
        throw new Error('Informe um valor maior que zero.');
      if (!categoryId) throw new Error('Selecione a categoria.');
      if (!client) throw new Error('Selecione o cliente.');
      if (!pixTypeId) throw new Error('Selecione o tipo da chave PIX.');
      if (!pix.trim()) throw new Error('Informe a chave PIX.');
      const body = {
        amount: numericAmount,
        categoryId,
        clientId: client.id,
        pixTypeId,
        pix: pix.trim(),
        remarks: remarks.trim()
      };
      const result = await apiClient.request<RdExpense>(
        editId ? `/api/v1/rd/${editId}` : '/api/v1/rd',
        {
          method: editId ? 'PATCH' : 'POST',
          headers: { 'Idempotency-Key': idempotencyKey(editId ? 'rd-edit' : 'rd-create') },
          body
        }
      );
      if (receipt) {
        await apiClient.request(`/api/v1/rd/${result.id}/anexos`, {
          method: 'POST',
          headers: { 'Idempotency-Key': idempotencyKey('rd-attachment') },
          body: receipt
        });
      }
      return result;
    },
    onSuccess: () => {
      void Promise.all([
        queryClient.invalidateQueries({ queryKey: ['rd'] }),
        queryClient.invalidateQueries({ queryKey: ['rd-summary'] }),
        queryClient.invalidateQueries({ queryKey: ['rd-expense'] })
      ]);
      router.back();
    },
    onError: (error) => setFormError(error.message)
  });

  const categoryOptions = useMemo(
    () => metadata.data?.categories.map((item) => ({ value: item.id, label: item.name })) ?? [],
    [metadata.data]
  );
  const pixOptions = useMemo(
    () => metadata.data?.pixTypes.map((item) => ({ value: item.id, label: item.name })) ?? [],
    [metadata.data]
  );

  if (me && !me.features.rd) return <Redirect href="/(app)/(tabs)/dashboard" />;
  if (
    metadata.isPending ||
    (sourceId && source.isPending) ||
    (!initialized && !metadata.isError && !source.isError)
  )
    return <LoadingState label="Preparando o cadastro…" />;
  if (metadata.isError)
    return (
      <ErrorState message={metadata.error.message} retry={() => void metadata.refetch()} />
    );
  if (source.isError)
    return <ErrorState message={source.error.message} retry={() => void source.refetch()} />;
  if (editId && source.data && !source.data.allowedActions.includes('edit')) {
    return (
      <ErrorState
        message="Esta despesa já foi processada e não pode mais ser editada."
        retry={() => router.back()}
      />
    );
  }

  const title = editId ? 'Editar despesa' : duplicateId ? 'Duplicar despesa' : 'Nova despesa';
  return (
    <Screen>
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="always"
      >
        <PageHeader
          eyebrow="Registro de despesa"
          title={title}
          description="Informe os dados de reembolso e, se necessário, anexe o comprovante."
        />
        <Card style={styles.form} elevation={2}>
          <SectionTitle
            icon="receipt-outline"
            title="Dados da RD"
            caption="Campos com informações financeiras e de classificação"
          />
          <Field
            label="Valor"
            value={amount}
            onChangeText={setAmount}
            keyboardType="decimal-pad"
            placeholder="0,00"
          />
          <SelectField
            label="Categoria"
            value={categoryId}
            options={categoryOptions}
            onChange={setCategoryId}
          />
          <LookupField
            label="Cliente"
            path="/api/v1/rd/clientes"
            value={client}
            onChange={setClient}
          />
          <SelectField
            label="Tipo da chave PIX"
            value={pixTypeId}
            options={pixOptions}
            onChange={setPixTypeId}
          />
          <Field
            label="Chave PIX"
            value={pix}
            onChangeText={setPix}
            autoCapitalize="none"
            placeholder="Informe a chave para recebimento"
          />
          <Field
            label="Observações"
            value={remarks}
            onChangeText={setRemarks}
            multiline
            numberOfLines={4}
            maxLength={5000}
            style={{ minHeight: 110 }}
          />
        </Card>
        <Card style={styles.form} elevation={1}>
          <SectionTitle
            icon="document-attach-outline"
            title="Comprovante"
            caption="Somente PDF, respeitando o limite configurado no servidor"
          />
          <Button
            label={receipt ? 'Trocar PDF selecionado' : 'Selecionar comprovante PDF'}
            icon="document-attach-outline"
            variant="secondary"
            onPress={() => {
              void pickAttachment('application/pdf').then((file) => {
                if (file) setReceipt(file);
              });
            }}
          />
          {receipt ? (
            <View style={[styles.selected, { backgroundColor: colors.surfaceAlt }]}>
              <AppText style={{ color: colors.success, fontWeight: '800' }}>
                PDF selecionado para envio
              </AppText>
              <Button label="Remover" variant="text" compact onPress={() => setReceipt(null)} />
            </View>
          ) : null}
        </Card>
        {formError ? <AppText style={{ color: colors.danger }}>{formError}</AppText> : null}
        <View style={styles.actions}>
          <Button label="Cancelar" variant="secondary" onPress={() => router.back()} />
          <Button
            label={editId ? 'Salvar alterações' : 'Cadastrar despesa'}
            icon="checkmark-outline"
            loading={mutation.isPending}
            onPress={() => {
              setFormError(null);
              mutation.mutate();
            }}
            style={{ flex: 1 }}
          />
        </View>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.lg, paddingBottom: 60, gap: spacing.lg },
  form: { gap: spacing.lg },
  selected: {
    minHeight: 48,
    paddingHorizontal: spacing.md,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between'
  },
  actions: { flexDirection: 'row', gap: spacing.sm }
});
