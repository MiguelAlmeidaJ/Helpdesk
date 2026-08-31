import { apiClient } from '@/api/client';
import { useAuth } from '@/auth/auth-provider';
import { endpoints } from '@/api/queries';
import { SelectField } from '@/components/select-field';
import {
  AppText,
  Button,
  Card,
  ErrorState,
  Field,
  LoadingState,
  PageHeader,
  SectionTitle,
  Screen
} from '@/components/ui';
import { idempotencyKey } from '@/utils/format';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet } from 'react-native';

export default function EditAttendanceScreen() {
  const { me } = useAuth();
  const id = Number(useLocalSearchParams<{ id: string }>().id);
  const queryClient = useQueryClient();
  const detail = useQuery({
    queryKey: ['atendimento', id],
    queryFn: () => endpoints.attendance(id),
    enabled: Boolean(me?.permissions.includes('atendimentos.editar'))
  });
  const [description, setDescription] = useState('');
  const [initialized, setInitialized] = useState(false);
  const metadata = useQuery({
    queryKey: ['atendimento-metadados'],
    queryFn: endpoints.metadata,
    enabled: Boolean(me?.permissions.includes('atendimentos.editar'))
  });
  const [priority, setPriority] = useState(1);
  const [level, setLevel] = useState(1);
  useEffect(() => {
    if (detail.data && !initialized) {
      setDescription(detail.data.description);
      setPriority(detail.data.priority ?? 1);
      setLevel(detail.data.level ?? 1);
      setInitialized(true);
    }
  }, [detail.data, initialized]);
  const mutation = useMutation({
    mutationFn: () =>
      apiClient.request(`/api/v1/atendimentos/${id}`, {
        method: 'PATCH',
        headers: { 'Idempotency-Key': idempotencyKey('edit') },
        body: {
          version: detail.data?.version,
          description,
          priority,
          level
        }
      }),
    onSuccess: () => {
      void Promise.all([
        queryClient.invalidateQueries({ queryKey: ['atendimento', id] }),
        queryClient.invalidateQueries({ queryKey: ['atendimentos'] })
      ]);
      router.back();
    }
  });
  if (me && !me.permissions.includes('atendimentos.editar')) {
    return <Redirect href="/(app)/(tabs)/atendimentos" />;
  }
  if (detail.isPending || (!detail.isError && !initialized))
    return (
      <Screen>
        <LoadingState />
      </Screen>
    );
  if (detail.isError)
    return (
      <Screen>
        <ErrorState message={detail.error.message} />
      </Screen>
    );
  return (
    <Screen>
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="always"
      >
        <PageHeader
          eyebrow="Atualização de chamado"
          title={`Editar #${detail.data.protocol}`}
          description="Revise os campos permitidos e salve as alterações"
        />
        <Card style={styles.card} elevation={2}>
          <SectionTitle
            icon="create-outline"
            title="Dados editáveis"
            caption="Atualize somente as informações necessárias"
          />
          <Field
            label="Descrição"
            value={description}
            onChangeText={setDescription}
            multiline
            style={{ minHeight: 120, textAlignVertical: 'top' }}
          />
          <SelectField
            label="Prioridade"
            value={priority}
            options={(metadata.data?.priorities ?? []).map((entry) => ({
              value: entry.code,
              label: entry.label
            }))}
            onChange={setPriority}
            disabled={metadata.isPending}
          />
          <SelectField
            label="Nível"
            value={level}
            options={(metadata.data?.levels ?? []).map((entry) => ({
              value: entry.code,
              label: entry.label
            }))}
            onChange={setLevel}
            disabled={metadata.isPending}
          />
          {mutation.error ? (
            <AppText style={styles.error}>{mutation.error.message}</AppText>
          ) : null}
          <Button
            label="Salvar alterações"
            loading={mutation.isPending}
            onPress={() => mutation.mutate()}
          />
        </Card>
      </ScrollView>
    </Screen>
  );
}
const styles = StyleSheet.create({
  content: { padding: 16, gap: 18, paddingBottom: 40 },
  card: { gap: 16 },
  error: {
    color: '#DC3545',
    borderRadius: 12,
    padding: 12,
    backgroundColor: 'rgba(220,53,69,.10)'
  }
});
