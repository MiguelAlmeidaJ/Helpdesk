import type { components } from '@/api/generated/schema';
import { apiClient } from '@/api/client';
import { endpoints, type Lookup } from '@/api/queries';
import {
  Button,
  Card,
  Field,
  Screen,
  AppText,
  PageHeader,
  SectionTitle,
  LoadingState
} from '@/components/ui';
import { DateTimeField } from '@/components/date-time-field';
import { LookupField } from '@/components/lookup-field';
import { SelectField } from '@/components/select-field';
import { idempotencyKey } from '@/utils/format';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { ProgressBar, Switch } from 'react-native-paper';
import { useTheme } from '@/theme/theme-provider';
import { useAuth } from '@/auth/auth-provider';
import { radius } from '@/theme/tokens';

type Create = components['schemas']['CreateAtendimento'];
const writableTypes = new Set([2, 3, 4, 6]);
const steps = [
  { title: 'Solicitante', icon: 'people-outline' },
  { title: 'Classificação', icon: 'options-outline' },
  { title: 'Atendimento', icon: 'document-text-outline' },
  { title: 'Revisão', icon: 'checkmark-done-outline' }
] as const;

function optionLabel(options: { code: number; label: string }[], code: number): string {
  return options.find((option) => option.code === code)?.label ?? `Código ${code}`;
}

export default function NewAttendanceScreen() {
  const { me } = useAuth();
  const { colors } = useTheme();
  const [client, setClient] = useState<Lookup | null>(null);
  const [requester, setRequester] = useState<Lookup | null>(null);
  const [location, setLocation] = useState<Lookup | null>(null);
  const [category, setCategory] = useState<Lookup | null>(null);
  const [subcategory, setSubcategory] = useState<Lookup | null>(null);
  const [item, setItem] = useState<Lookup | null>(null);
  const [technician, setTechnician] = useState<Lookup | null>(null);
  const [step, setStep] = useState(1);
  const [description, setDescription] = useState('');
  const [type, setType] = useState(2);
  const [level, setLevel] = useState(1);
  const [priority, setPriority] = useState(1);
  const [serviceMode, setServiceMode] = useState(1);
  const [scheduled, setScheduled] = useState(false);
  const [scheduledAt, setScheduledAt] = useState(() => new Date(Date.now() + 60 * 60 * 1000));
  const [recurrent, setRecurrent] = useState(false);
  const [recurrenceAt, setRecurrenceAt] = useState(
    () => new Date(Date.now() + 24 * 60 * 60 * 1000)
  );
  const [recurrenceInterval, setRecurrenceInterval] = useState(0);
  const [recurrenceTimes, setRecurrenceTimes] = useState('1');
  const [recurrenceName, setRecurrenceName] = useState('');
  const [continuousRecurrence, setContinuousRecurrence] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const metadata = useQuery({
    queryKey: ['atendimento-metadados'],
    queryFn: endpoints.metadata,
    enabled: Boolean(me?.permissions.includes('atendimentos.criar'))
  });
  const queryClient = useQueryClient();

  const validateStep = (current: number): string | null => {
    if (current === 1 && (!client || !requester || !location))
      return 'Selecione cliente, solicitante e local.';
    if (current === 2 && (!category || !subcategory || !item))
      return 'Selecione categoria, subcategoria e item.';
    if (current === 3) {
      if (!description.trim()) return 'Descreva o atendimento.';
      if (scheduled && scheduledAt.getTime() <= Date.now())
        return 'O agendamento precisa estar no futuro.';
      const times = Number(recurrenceTimes);
      if (recurrent && !recurrenceName.trim()) return 'Informe um nome para a recorrência.';
      if (recurrent && recurrenceInterval < 1) return 'Selecione o período da recorrência.';
      if (
        recurrent &&
        !continuousRecurrence &&
        (!Number.isInteger(times) || times < 1 || times > 31)
      )
        return 'A recorrência deve repetir entre 1 e 31 vezes.';
      if (recurrent && recurrenceAt.getTime() <= Date.now())
        return 'A próxima recorrência precisa estar no futuro.';
    }
    return null;
  };

  const mutation = useMutation({
    mutationFn: async () => {
      const error = [1, 2, 3].map(validateStep).find(Boolean);
      if (error || !client || !requester || !location || !category || !subcategory || !item)
        throw new Error(error ?? 'Preencha os campos obrigatórios.');
      const body: Create = {
        clientId: client.id,
        requesterId: requester.id,
        locationId: location.id,
        type: type as Create['type'],
        categoryId: category.id,
        subcategoryId: subcategory.id,
        itemId: item.id,
        level,
        priority,
        serviceMode,
        description: description.trim(),
        technicianId: technician?.id ?? null,
        ...(scheduled ? { scheduledFor: scheduledAt.toISOString() } : {}),
        recurrent,
        ...(recurrent
          ? {
              recurrenceData: {
                name: recurrenceName.trim(),
                nextAt: recurrenceAt.toISOString(),
                intervalCode: recurrenceInterval,
                mode: continuousRecurrence ? 'continuous' : 'fixed',
                ...(!continuousRecurrence ? { times: Number(recurrenceTimes) } : {}),
                week: recurrenceInterval === 7 ? Math.ceil(recurrenceAt.getDate() / 7) : 0
              }
            }
          : {})
      };
      return apiClient.request<{ id: number }>('/api/v1/atendimentos', {
        method: 'POST',
        headers: { 'Idempotency-Key': idempotencyKey('create') },
        body
      });
    },
    onSuccess: (result) => {
      void queryClient.invalidateQueries({ queryKey: ['atendimentos'] });
      router.replace({ pathname: '/(app)/atendimentos/[id]', params: { id: result.id } });
    }
  });

  const meta = metadata.data;
  const typeOptions =
    meta?.types
      .filter((entry) => writableTypes.has(entry.code))
      .map((entry) => ({
        value: entry.code,
        label: entry.label
      })) ?? [];
  const levelOptions =
    meta?.levels.map((entry) => ({ value: entry.code, label: entry.label })) ?? [];
  const priorityOptions =
    meta?.priorities
      .filter((entry) => entry.code > 0)
      .map((entry) => ({ value: entry.code, label: entry.label })) ?? [];
  const modeOptions =
    meta?.serviceModes.map((entry) => ({ value: entry.code, label: entry.label })) ?? [];
  const intervalOptions =
    meta?.recurrenceIntervals.map((entry) => ({ value: entry.code, label: entry.label })) ?? [];

  const advance = () => {
    const error = validateStep(step);
    setFormError(error);
    if (!error) setStep((value) => value + 1);
  };

  if (me && !me.permissions.includes('atendimentos.criar')) {
    return <Redirect href="/(app)/(tabs)/atendimentos" />;
  }

  return (
    <Screen>
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="always"
      >
        <PageHeader
          eyebrow="Abertura de chamado"
          title="Novo atendimento"
          description={`Etapa ${step} de 4 · ${steps[step - 1]?.title}`}
        />
        <Card style={styles.stepperCard} elevation={1}>
          <View style={styles.stepperTop}>
            {steps.map((entry, index) => {
              const active = index + 1 <= step;
              return (
                <View key={entry.title} style={styles.stepItem}>
                  <View
                    style={[
                      styles.stepDot,
                      {
                        backgroundColor: active ? colors.primary : colors.surfaceAlt,
                        borderColor: active ? colors.primary : colors.border
                      }
                    ]}
                  >
                    <AppText
                      style={{
                        color: active ? colors.page : colors.textMuted,
                        fontWeight: '900',
                        fontSize: 12
                      }}
                    >
                      {index + 1}
                    </AppText>
                  </View>
                  <AppText
                    numberOfLines={1}
                    style={{
                      color: active ? colors.text : colors.textMuted,
                      fontSize: 10,
                      fontWeight: active ? '800' : '600'
                    }}
                  >
                    {entry.title}
                  </AppText>
                </View>
              );
            })}
          </View>
          <ProgressBar
            progress={step / 4}
            color={colors.primary}
            style={[styles.progress, { backgroundColor: colors.surfaceAlt }]}
          />
        </Card>
        <Card style={styles.formCard} elevation={2}>
          <SectionTitle
            icon={steps[step - 1]?.icon ?? 'document-outline'}
            title={steps[step - 1]?.title ?? 'Atendimento'}
            caption={
              step === 1
                ? 'Identifique quem precisa do atendimento'
                : step === 2
                  ? 'Organize o chamado para o fluxo correto'
                  : step === 3
                    ? 'Descreva e programe o atendimento'
                    : 'Confira as informações antes de enviar'
            }
          />
          {metadata.isPending && step > 1 ? <LoadingState label="Carregando opções…" /> : null}
          {step === 1 ? (
            <>
              <LookupField
                label="Cliente"
                path="/api/v1/clientes"
                value={client}
                onChange={(value) => {
                  setClient(value);
                  setRequester(null);
                  setLocation(null);
                }}
              />
              <LookupField
                label="Solicitante"
                path={`/api/v1/clientes/${client?.id ?? 0}/solicitantes`}
                disabled={!client}
                value={requester}
                onChange={setRequester}
              />
              <LookupField
                label="Local"
                path={`/api/v1/clientes/${client?.id ?? 0}/locais`}
                disabled={!client}
                value={location}
                onChange={setLocation}
              />
            </>
          ) : null}
          {step === 2 && meta ? (
            <>
              <SelectField
                label="Tipo de atendimento"
                value={type}
                options={typeOptions}
                onChange={setType}
              />
              <LookupField
                label="Categoria"
                path="/api/v1/categorias"
                value={category}
                onChange={(value) => {
                  setCategory(value);
                  setSubcategory(null);
                  setItem(null);
                }}
              />
              <LookupField
                label="Subcategoria"
                path={`/api/v1/categorias/${category?.id ?? 0}/subcategorias`}
                disabled={!category}
                value={subcategory}
                onChange={setSubcategory}
              />
              <LookupField
                label="Item"
                path={`/api/v1/subcategorias/${subcategory?.id ?? 0}/itens`}
                disabled={!subcategory}
                value={item}
                onChange={setItem}
              />
              <SelectField
                label="Nível"
                value={level}
                options={levelOptions}
                onChange={setLevel}
              />
              <SelectField
                label="Prioridade"
                value={priority}
                options={priorityOptions}
                onChange={setPriority}
              />
              <SelectField
                label="Forma de atendimento"
                value={serviceMode}
                options={modeOptions}
                onChange={setServiceMode}
              />
            </>
          ) : null}
          {step === 3 ? (
            <>
              <Field
                label="Descrição de abertura"
                value={description}
                onChangeText={setDescription}
                multiline
                style={{ minHeight: 120, textAlignVertical: 'top' }}
              />
              <LookupField
                label="Técnico responsável"
                path="/api/v1/tecnicos"
                value={technician}
                onChange={setTechnician}
                allowClear
              />
              <ToggleRow
                label="Agendar atendimento"
                caption="Defina uma data futura para iniciar como agendado"
                value={scheduled}
                onChange={setScheduled}
              />
              {scheduled ? (
                <DateTimeField
                  label="Data de abertura"
                  value={scheduledAt}
                  onChange={setScheduledAt}
                  minimumDate={new Date()}
                />
              ) : null}
              <ToggleRow
                label="Atendimento recorrente"
                caption="Reabra o atendimento conforme um período definido"
                value={recurrent}
                onChange={setRecurrent}
              />
              {recurrent ? (
                <View
                  style={[
                    styles.advancedBlock,
                    { backgroundColor: colors.surfaceAlt, borderColor: colors.border }
                  ]}
                >
                  <Field
                    label="Nome da recorrência"
                    value={recurrenceName}
                    onChangeText={setRecurrenceName}
                    maxLength={180}
                  />
                  <DateTimeField
                    label="Próxima reabertura"
                    value={recurrenceAt}
                    onChange={setRecurrenceAt}
                    minimumDate={new Date()}
                  />
                  <SelectField
                    label="Período"
                    value={recurrenceInterval}
                    options={intervalOptions}
                    onChange={setRecurrenceInterval}
                  />
                  <ToggleRow
                    label="Recorrência contínua"
                    caption="Continuará até ser desativada manualmente"
                    value={continuousRecurrence}
                    onChange={setContinuousRecurrence}
                  />
                  {!continuousRecurrence ? (
                    <Field
                      label="Quantidade de repetições (1 a 31)"
                      value={recurrenceTimes}
                      onChangeText={setRecurrenceTimes}
                      keyboardType="number-pad"
                    />
                  ) : null}
                </View>
              ) : null}
            </>
          ) : null}
          {step === 4 && meta ? (
            <View style={{ gap: 12 }}>
              <ReviewBlock
                label="SOLICITANTE"
                lines={[`${client?.name} · ${requester?.name}`, location?.name ?? '']}
              />
              <ReviewBlock
                label="CLASSIFICAÇÃO"
                lines={[
                  `${category?.name} / ${subcategory?.name} / ${item?.name}`,
                  `${optionLabel(meta.types, type)} · ${optionLabel(meta.levels, level)}`,
                  `${optionLabel(meta.priorities, priority)} · ${optionLabel(meta.serviceModes, serviceMode)}`
                ]}
              />
              <ReviewBlock
                label="ATENDIMENTO"
                lines={[
                  description,
                  technician?.name ?? 'Não direcionado',
                  scheduled
                    ? `Agendado para ${scheduledAt.toLocaleString('pt-BR')}`
                    : 'Abertura imediata',
                  recurrent
                    ? `Recorrente · ${continuousRecurrence ? 'contínua' : `${recurrenceTimes} vez(es)`}`
                    : 'Não recorrente'
                ]}
              />
            </View>
          ) : null}
          {formError || mutation.error || metadata.error ? (
            <View style={styles.errorBox}>
              <AppText style={{ color: colors.danger }}>
                {formError ?? mutation.error?.message ?? metadata.error?.message}
              </AppText>
            </View>
          ) : null}
        </Card>
        <View style={styles.actions}>
          {step > 1 ? (
            <Button
              label="Voltar"
              variant="secondary"
              onPress={() => {
                setFormError(null);
                setStep((value) => value - 1);
              }}
            />
          ) : null}
          {step < 4 ? (
            <Button
              label="Continuar"
              disabled={metadata.isPending && step > 1}
              onPress={advance}
            />
          ) : (
            <Button
              label="Criar atendimento"
              loading={mutation.isPending}
              onPress={() => mutation.mutate()}
            />
          )}
        </View>
      </ScrollView>
    </Screen>
  );
}

function ToggleRow({
  label,
  caption,
  value,
  onChange
}: {
  label: string;
  caption: string;
  value: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <View style={styles.toggleRow}>
      <View style={{ flex: 1, gap: 3 }}>
        <AppText style={{ fontWeight: '800' }}>{label}</AppText>
        <AppText muted style={{ fontSize: 12 }}>
          {caption}
        </AppText>
      </View>
      <Switch value={value} onValueChange={onChange} />
    </View>
  );
}

function ReviewBlock({ label, lines }: { label: string; lines: string[] }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.reviewBlock, { backgroundColor: colors.surfaceAlt }]}>
      <AppText muted style={styles.reviewLabel}>
        {label}
      </AppText>
      {lines.filter(Boolean).map((line, index) => (
        <AppText
          key={`${label}-${index}`}
          muted={index > 0}
          style={{ fontWeight: index === 0 ? '800' : '500', fontSize: index === 0 ? 14 : 13 }}
        >
          {line}
        </AppText>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, gap: 18, paddingBottom: 40 },
  stepperCard: { gap: 13, padding: 14 },
  stepperTop: { flexDirection: 'row', justifyContent: 'space-between', gap: 4 },
  stepItem: { flex: 1, alignItems: 'center', gap: 6 },
  stepDot: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center'
  },
  progress: { height: 6, borderRadius: 999 },
  formCard: { gap: 18 },
  toggleRow: {
    minHeight: 62,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 5
  },
  advancedBlock: { borderWidth: 1, borderRadius: radius.md, padding: 14, gap: 14 },
  reviewBlock: { padding: 14, borderRadius: radius.md, gap: 5 },
  reviewLabel: { fontSize: 9, fontWeight: '900', letterSpacing: 1.1 },
  errorBox: { borderRadius: radius.md, padding: 12, backgroundColor: 'rgba(220,53,69,.10)' },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10 }
});
