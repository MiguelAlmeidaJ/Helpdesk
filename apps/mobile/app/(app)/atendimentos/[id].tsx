import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import {
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View
} from 'react-native';
import {
  Button as PaperButton,
  Chip,
  IconButton
} from 'react-native-paper';
import { apiClient, ApiError } from '@/api/client';
import { endpoints, type Lookup } from '@/api/queries';
import { DateTimeField } from '@/components/date-time-field';
import { LookupField } from '@/components/lookup-field';
import {
  AppText,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Field,
  LoadingState,
  PriorityBadge,
  Screen,
  SectionTitle,
  SlaIndicator,
  StatusBadge
} from '@/components/ui';
import { formatDate, idempotencyKey } from '@/utils/format';
import { useTheme } from '@/theme/theme-provider';
import { downloadAttachmentFile, pickAttachment } from '@/platform/attachments';
import { useAuth } from '@/auth/auth-provider';
import {
  actionConfig,
  buildActionBody,
  holdCauses,
  isFlowAction,
  validateAction,
  type FlowAction,
  type HoldCause
} from '@/features/atendimentos/action-flow';

export default function AttendanceDetailScreen() {
  const { me } = useAuth();
  const id = Number(useLocalSearchParams<{ id: string }>().id);
  const { colors, scheme } = useTheme();
  const queryClient = useQueryClient();
  const detail = useQuery({
    queryKey: ['atendimento', id],
    queryFn: () => endpoints.attendance(id),
    enabled: Number.isSafeInteger(id) && Boolean(me?.features.atendimentos)
  });
  const history = useQuery({
    queryKey: ['historico', id],
    queryFn: () => endpoints.history(id),
    enabled: detail.isSuccess
  });
  const attachments = useQuery({
    queryKey: ['anexos', id],
    queryFn: () => endpoints.attachments(id),
    enabled: detail.isSuccess
  });
  const [selectedAction, setSelectedAction] = useState<FlowAction | null>(null);
  const [value, setValue] = useState('');
  const [selectedTechnician, setSelectedTechnician] = useState<Lookup | null>(null);
  const [resumeAt, setResumeAt] = useState(() => new Date(Date.now() + 60 * 60 * 1000));
  const [actionError, setActionError] = useState<string | null>(null);
  const [cause, setCause] = useState<HoldCause>('Terceiro');
  const mutation = useMutation({
    mutationFn: async ({ action, text }: { action: FlowAction; text: string }) => {
      const ticket = detail.data;
      if (!ticket) throw new Error('Atendimento indisponível.');
      const config = actionConfig[action];
      const body = buildActionBody(action, {
        version: ticket.version,
        text,
        technicianId: selectedTechnician?.id ?? null,
        cause,
        resumeAt
      });
      return apiClient.request(`/api/v1/atendimentos/${id}/${config.endpoint}`, {
        method: 'POST',
        headers: { 'Idempotency-Key': idempotencyKey(action) },
        body
      });
    },
    onSuccess: () => {
      setSelectedAction(null);
      setValue('');
      setSelectedTechnician(null);
      setActionError(null);
      void Promise.all([
        queryClient.invalidateQueries({ queryKey: ['atendimento', id] }),
        queryClient.invalidateQueries({ queryKey: ['historico', id] }),
        queryClient.invalidateQueries({ queryKey: ['atendimentos'] })
      ]);
    }
  });
  const upload = useMutation({
    mutationFn: async () => {
      const form = await pickAttachment();
      if (!form) return;
      await apiClient.request(`/api/v1/atendimentos/${id}/anexos`, {
        method: 'POST',
        headers: { 'Idempotency-Key': idempotencyKey('attachment') },
        body: form
      });
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['anexos', id] });
    }
  });
  const removeAttachment = useMutation({
    mutationFn: (attachmentId: string) =>
      apiClient.request(`/api/v1/atendimentos/${id}/anexos/${attachmentId}`, {
        method: 'DELETE',
        headers: { 'Idempotency-Key': idempotencyKey('delete-attachment') }
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['anexos', id] });
    }
  });
  const downloadAttachment = useMutation({
    mutationFn: async (attachment: { id: string; originalName: string }) => {
      await downloadAttachmentFile(
        `/api/v1/atendimentos/${id}/anexos/${attachment.id}/download`,
        attachment.originalName
      );
    }
  });
  if (me && !me.features.atendimentos) return <Redirect href="/(app)/perfil" />;
  if (detail.isPending)
    return (
      <Screen>
        <LoadingState label="Carregando atendimento…" />
      </Screen>
    );
  if (detail.isError)
    return (
      <Screen>
        <ErrorState message={detail.error.message} retry={() => void detail.refetch()} />
      </Screen>
    );
  const ticket = detail.data;
  const actions = ticket.allowedActions ?? [];
  const flowActions = actions.filter(
    (action): action is FlowAction =>
      isFlowAction(action) &&
      (ticket.status.code !== 1 || action === 'assume' || action === 'direct')
  );
  return (
    <Screen>
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="always"
        refreshControl={
          <RefreshControl
            refreshing={detail.isRefetching}
            onRefresh={() => void detail.refetch()}
            tintColor={colors.primary}
          />
        }
      >
        <LinearGradient
          colors={scheme === 'dark' ? ['#173A25', '#101416'] : [colors.primary, '#3C8DFF']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.hero}
        >
          <View style={styles.heroGlow} />
          <View style={styles.between}>
            <View>
              <AppText style={styles.heroEyebrow}>ATENDIMENTO</AppText>
              <AppText style={styles.heroProtocol}>#{ticket.protocol}</AppText>
            </View>
            <StatusBadge status={ticket.status} />
          </View>
          <View style={styles.heroMeta}>
            <View style={styles.heroPill}>
              <Ionicons name="layers-outline" size={15} color="#FFFFFF" />
              <AppText style={styles.heroPillText}>Nível {ticket.level ?? 'N/A'}</AppText>
            </View>
            <View style={styles.heroPill}>
              <PriorityBadge value={ticket.priority} />
            </View>
            <View style={[styles.heroPill, { backgroundColor: 'rgba(255,255,255,.92)' }]}>
              <SlaIndicator sla={ticket.sla} />
            </View>
          </View>
        </LinearGradient>
        <Card style={styles.detailCard} elevation={2}>
          <SectionTitle icon="business-outline" title="Cliente e solicitante" />
          <AppText style={{ fontWeight: '700' }}>{ticket.client.name}</AppText>
          <AppText>{ticket.requester?.name ?? 'Solicitante não informado'}</AppText>
          <AppText muted>{ticket.location?.name ?? 'Local não informado'}</AppText>
        </Card>
        <Card style={styles.detailCard} elevation={2}>
          <SectionTitle icon="document-text-outline" title="Descrição de abertura" />
          <AppText style={{ lineHeight: 22 }}>{ticket.description}</AppText>
          {ticket.closingDescription ? (
            <>
              <SectionTitle icon="checkmark-done-outline" title="Fechamento" />
              <AppText>{ticket.closingDescription}</AppText>
            </>
          ) : null}
        </Card>
        <Card style={styles.detailCard} elevation={2}>
          <SectionTitle icon="person-circle-outline" title="Responsável e datas" />
          <AppText>{ticket.technician?.name ?? 'Não direcionado'}</AppText>
          <AppText muted>Aberto em {formatDate(ticket.openedAt)}</AppText>
          {ticket.closedAt ? (
            <AppText muted>Fechado em {formatDate(ticket.closedAt)}</AppText>
          ) : null}
        </Card>
        {flowActions.length || actions.includes('edit') || actions.includes('feedback') ? (
          <Card style={styles.detailCard} elevation={2}>
            <SectionTitle
              icon="flash-outline"
              title="Próximas ações"
              caption="Escolha como deseja seguir com este atendimento"
            />
            <View style={styles.actionGrid}>
              {flowActions.map((action) => {
                const destructive = action === 'refuse';
                return (
                  <Pressable
                    key={action}
                    accessibilityRole="button"
                    accessibilityLabel={actionConfig[action].label}
                    onPress={() => {
                      mutation.reset();
                      setActionError(null);
                      setValue('');
                      setSelectedTechnician(null);
                      setResumeAt(new Date(Date.now() + 60 * 60 * 1000));
                      setSelectedAction(action);
                    }}
                    style={({ pressed }) => [
                      styles.actionTile,
                      {
                        backgroundColor: destructive ? `${colors.danger}0D` : colors.surfaceAlt,
                        borderColor: destructive ? `${colors.danger}38` : colors.border
                      },
                      pressed && styles.pressed
                    ]}
                  >
                    <View style={styles.actionTileContent}>
                      <View
                        style={[
                          styles.actionIcon,
                          {
                            backgroundColor: destructive
                              ? `${colors.danger}18`
                              : `${colors.primary}14`
                          }
                        ]}
                      >
                        <Ionicons
                          name={actionConfig[action].icon}
                          size={20}
                          color={destructive ? colors.danger : colors.primary}
                        />
                      </View>
                      <AppText style={{ flex: 1, fontWeight: '800', fontSize: 13 }}>
                        {actionConfig[action].label}
                      </AppText>
                      <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
                    </View>
                  </Pressable>
                );
              })}
              {actions.includes('edit') ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Editar atendimento"
                  onPress={() =>
                    router.push({ pathname: '/(app)/atendimentos/editar', params: { id } })
                  }
                  style={({ pressed }) => [
                    styles.actionTile,
                    { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
                    pressed && styles.pressed
                  ]}
                >
                  <View style={styles.actionTileContent}>
                    <View
                      style={[styles.actionIcon, { backgroundColor: `${colors.primary}14` }]}
                    >
                      <Ionicons name="create-outline" size={20} color={colors.primary} />
                    </View>
                    <AppText style={{ flex: 1, fontWeight: '800', fontSize: 13 }}>
                      Editar
                    </AppText>
                    <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
                  </View>
                </Pressable>
              ) : null}
              {actions.includes('feedback') && ticket.feedbackUrl ? (
                <Pressable
                  accessibilityRole="link"
                  accessibilityLabel="Solicitar feedback"
                  onPress={() => void Linking.openURL(ticket.feedbackUrl as string)}
                  style={({ pressed }) => [
                    styles.actionTile,
                    { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
                    pressed && styles.pressed
                  ]}
                >
                  <View style={styles.actionTileContent}>
                    <View
                      style={[styles.actionIcon, { backgroundColor: `${colors.primary}14` }]}
                    >
                      <Ionicons
                        name="chatbox-ellipses-outline"
                        size={20}
                        color={colors.primary}
                      />
                    </View>
                    <AppText style={{ flex: 1, fontWeight: '800', fontSize: 13 }}>
                      Solicitar feedback
                    </AppText>
                    <Ionicons name="open-outline" size={16} color={colors.textMuted} />
                  </View>
                </Pressable>
              ) : null}
            </View>
          </Card>
        ) : null}
        <Card style={styles.detailCard} elevation={2}>
          <View style={styles.between}>
            <SectionTitle icon="attach-outline" title="Anexos" />
            {actions.includes('attach') ? (
              <Button
                label="Anexar"
                icon="attach"
                variant="secondary"
                loading={upload.isPending}
                onPress={() => upload.mutate()}
              />
            ) : null}
          </View>
          {upload.error ? (
            <AppText style={{ color: colors.danger }}>{upload.error.message}</AppText>
          ) : null}
          {attachments.isPending ? (
            <LoadingState />
          ) : attachments.data?.data.length ? (
            attachments.data.data.map((item) => (
              <View key={item.id} style={[styles.line, { borderColor: colors.border }]}>
                <AppText style={{ fontWeight: '600' }}>{item.originalName}</AppText>
                <AppText muted>{item.mimeType ?? item.source}</AppText>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <Button
                    label="Abrir"
                    variant="secondary"
                    loading={downloadAttachment.isPending}
                    onPress={() => downloadAttachment.mutate(item)}
                  />
                  {actions.includes('deleteAttachment') ? (
                    <Button
                      label="Excluir"
                      variant="danger"
                      loading={removeAttachment.isPending}
                      onPress={() => removeAttachment.mutate(item.id)}
                    />
                  ) : null}
                </View>
              </View>
            ))
          ) : (
            <EmptyState title="Sem anexos" description="Nenhum arquivo foi anexado." />
          )}
        </Card>
        <Card style={styles.detailCard} elevation={2}>
          <SectionTitle
            icon="time-outline"
            title="Histórico"
            caption="Linha do tempo do atendimento"
          />
          {history.isPending ? (
            <LoadingState />
          ) : history.data?.data.length ? (
            history.data.data.map((item) => (
              <View key={item.id} style={[styles.timeline, { borderColor: colors.border }]}>
                <AppText style={{ fontWeight: '700' }}>{item.type.label}</AppText>
                <AppText muted>
                  {item.author?.name ?? 'Sistema'} · {formatDate(item.occurredAt)}
                </AppText>
                <AppText>{item.description}</AppText>
              </View>
            ))
          ) : (
            <EmptyState title="Sem histórico" description="Nenhum evento disponível." />
          )}
        </Card>
      </ScrollView>
      <Modal
        visible={selectedAction !== null}
        transparent
        animationType="fade"
        presentationStyle="overFullScreen"
        statusBarTranslucent
        onRequestClose={() => !mutation.isPending && setSelectedAction(null)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.modalRoot}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Fechar diálogo"
            style={styles.modalBackdrop}
            disabled={mutation.isPending}
            onPress={() => setSelectedAction(null)}
          />
          <View
            accessibilityViewIsModal
            style={[styles.dialog, { backgroundColor: colors.surface }]}
          >
            <View style={styles.dialogHeader}>
            <View style={{ flex: 1, gap: 3 }}>
              <AppText muted style={styles.dialogEyebrow}>
                ATENDIMENTO #{ticket.protocol}
              </AppText>
              <AppText style={styles.dialogTitle}>
                {selectedAction ? actionConfig[selectedAction].label : ''}
              </AppText>
            </View>
            <IconButton
              icon="close"
              accessibilityLabel="Fechar"
              disabled={mutation.isPending}
              onPress={() => setSelectedAction(null)}
            />
            </View>
            <View style={[styles.dialogScrollArea, { borderColor: colors.border }]}>
            <ScrollView
              contentContainerStyle={styles.dialogContent}
              keyboardDismissMode="on-drag"
              keyboardShouldPersistTaps="always"
            >
              {selectedAction === 'direct' || selectedAction === 'refuse' ? (
                <LookupField
                  label={
                    selectedAction === 'refuse'
                      ? 'Novo responsável (opcional)'
                      : 'Técnico responsável'
                  }
                  path="/api/v1/tecnicos"
                  value={selectedTechnician}
                  onChange={setSelectedTechnician}
                  allowClear={selectedAction === 'refuse'}
                />
              ) : null}
              {selectedAction &&
              selectedAction !== 'direct' &&
              actionConfig[selectedAction].field ? (
                <Field
                  label={
                    selectedAction === 'finalize'
                      ? 'Descrição de fechamento'
                      : selectedAction === 'conclude'
                        ? 'Motivo da conclusão'
                        : selectedAction === 'interact'
                          ? 'Interação'
                          : 'Motivo'
                  }
                  value={value}
                  onChangeText={setValue}
                  multiline
                  style={{ minHeight: 120, textAlignVertical: 'top' }}
                />
              ) : selectedAction !== 'direct' && selectedAction !== 'refuse' ? (
                <AppText>Confirme esta ação para o atendimento #{ticket.protocol}.</AppText>
              ) : null}
              {selectedAction === 'putOnHold' ? (
                <View style={{ gap: 9 }}>
                  <DateTimeField
                    label="Previsão de retorno"
                    value={resumeAt}
                    onChange={setResumeAt}
                    minimumDate={new Date()}
                  />
                  <AppText style={{ fontWeight: '800' }}>Causa da espera</AppText>
                  <View style={styles.causeOptions}>
                    {holdCauses.map((option) => (
                      <Chip
                        key={option.value}
                        selected={cause === option.value}
                        showSelectedCheck
                        onPress={() => setCause(option.value)}
                      >
                        {option.label}
                      </Chip>
                    ))}
                  </View>
                </View>
              ) : null}
              {mutation.error ? (
                <AppText style={{ color: colors.danger }}>
                  {mutation.error instanceof ApiError &&
                  mutation.error.code === 'VERSION_CONFLICT'
                    ? 'O atendimento foi alterado por outro usuário. Atualize o atendimento.'
                    : mutation.error.message}
                </AppText>
              ) : null}
              {actionError ? (
                <AppText style={{ color: colors.danger }}>{actionError}</AppText>
              ) : null}
            </ScrollView>
            </View>
            <View style={styles.dialogActions}>
            <PaperButton disabled={mutation.isPending} onPress={() => setSelectedAction(null)}>
              Cancelar
            </PaperButton>
            <PaperButton
              mode="contained"
              loading={mutation.isPending}
              disabled={mutation.isPending}
              buttonColor={colors.primary}
              onPress={() => {
                if (!selectedAction) return;
                const validationError = validateAction(selectedAction, {
                  text: value,
                  technicianId: selectedTechnician?.id ?? null,
                  resumeAt
                });
                if (validationError) {
                  setActionError(validationError);
                  return;
                }
                setActionError(null);
                mutation.mutate({ action: selectedAction, text: value.trim() });
              }}
            >
              Confirmar
            </PaperButton>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </Screen>
  );
}
const styles = StyleSheet.create({
  content: { padding: 16, gap: 16, paddingBottom: 40 },
  hero: { minHeight: 178, borderRadius: 26, padding: 20, gap: 18, overflow: 'hidden' },
  heroGlow: {
    position: 'absolute',
    width: 170,
    height: 170,
    borderRadius: 85,
    backgroundColor: 'rgba(255,255,255,.12)',
    right: -55,
    top: -70
  },
  heroEyebrow: {
    color: 'rgba(255,255,255,.72)',
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 1.4
  },
  heroProtocol: {
    color: '#FFFFFF',
    fontSize: 31,
    lineHeight: 36,
    fontWeight: '900',
    letterSpacing: -0.8
  },
  heroMeta: { marginTop: 'auto', flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  heroPill: {
    minHeight: 34,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,.16)',
    paddingHorizontal: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6
  },
  heroPillText: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' },
  detailCard: { gap: 13 },
  actionGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  actionTile: { flexGrow: 1, flexBasis: 210, borderWidth: 1, borderRadius: 15 },
  pressed: { opacity: 0.72 },
  actionTileContent: {
    minHeight: 64,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10
  },
  actionIcon: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center'
  },
  between: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10
  },
  protocol: { fontSize: 22, fontWeight: '800' },
  line: { paddingVertical: 12, borderBottomWidth: 1, gap: 6 },
  timeline: { borderLeftWidth: 3, paddingLeft: 14, paddingVertical: 10, gap: 5 },
  modalRoot: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
    paddingVertical: 28
  },
  modalBackdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.54)'
  },
  dialog: {
    width: '100%',
    maxWidth: 540,
    maxHeight: '92%',
    borderRadius: 24,
    overflow: 'hidden'
  },
  dialogHeader: { paddingLeft: 24, paddingRight: 10, paddingTop: 20, flexDirection: 'row' },
  dialogEyebrow: { fontSize: 11, fontWeight: '900', letterSpacing: 1.1 },
  dialogTitle: { marginTop: 1, fontSize: 24, lineHeight: 30, fontWeight: '900' },
  dialogScrollArea: { maxHeight: 380, borderTopWidth: StyleSheet.hairlineWidth },
  dialogContent: { paddingHorizontal: 24, paddingVertical: 18, gap: 16 },
  causeOptions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  dialogActions: {
    paddingHorizontal: 18,
    paddingTop: 8,
    paddingBottom: 16,
    flexDirection: 'row',
    justifyContent: 'flex-end'
  }
});
