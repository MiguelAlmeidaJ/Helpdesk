import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Redirect, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Checkbox, Divider, SegmentedButtons } from 'react-native-paper';
import { apiClient } from '@/api/client';
import { endpoints, type AccessPermission } from '@/api/queries';
import { useAuth } from '@/auth/auth-provider';
import {
  AppText,
  Button,
  Card,
  ErrorState,
  LoadingState,
  PageHeader,
  Screen
} from '@/components/ui';
import { useTheme } from '@/theme/theme-provider';

type OverrideState = 'NONE' | 'ALLOW' | 'DENY';

export default function AccessUserScreen() {
  const id = Number(useLocalSearchParams<{ id: string }>().id);
  const { me } = useAuth();
  const { colors } = useTheme();
  const queryClient = useQueryClient();
  const user = useQuery({
    queryKey: ['access-user', id],
    queryFn: () => endpoints.accessUser(id),
    enabled: Boolean(me?.features.access && id)
  });
  const roles = useQuery({
    queryKey: ['access-roles'],
    queryFn: endpoints.accessRoles,
    enabled: Boolean(me?.features.access)
  });
  const permissions = useQuery({
    queryKey: ['access-permissions'],
    queryFn: endpoints.accessPermissions,
    enabled: Boolean(me?.features.access)
  });
  const [selectedRoles, setSelectedRoles] = useState<number[]>([]);
  const [overrides, setOverrides] = useState<Record<string, OverrideState>>({});
  const permissionItems = permissions.data?.data;
  useEffect(() => {
    if (!user.data) return;
    setSelectedRoles(user.data.roles.map((role) => role.id));
    setOverrides(
      Object.fromEntries(user.data.overrides.map((value) => [value.permission, value.effect]))
    );
  }, [user.data]);
  const groups = useMemo(() => {
    const map = new Map<string, AccessPermission[]>();
    for (const permission of permissionItems ?? []) {
      const key = `${permission.module} · ${permission.permissionGroup}`;
      map.set(key, [...(map.get(key) ?? []), permission]);
    }
    return [...map.entries()];
  }, [permissionItems]);
  const saveRoles = useMutation({
    mutationFn: () =>
      apiClient.request(`/api/v1/access/users/${id}/roles`, {
        method: 'PUT',
        body: { roleIds: selectedRoles }
      }),
    onSuccess: () => {
      void Promise.all([
        queryClient.invalidateQueries({ queryKey: ['access-user', id] }),
        queryClient.invalidateQueries({ queryKey: ['access-users'] })
      ]);
    }
  });
  const saveOverrides = useMutation({
    mutationFn: () =>
      apiClient.request(`/api/v1/access/users/${id}/permissions`, {
        method: 'PUT',
        body: {
          overrides: Object.entries(overrides)
            .filter(([, effect]) => effect !== 'NONE')
            .map(([permission, effect]) => ({ permission, effect }))
        }
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['access-user', id] });
    }
  });
  if (!me?.features.access) return <Redirect href="/(app)/perfil" />;
  if (user.isPending || roles.isPending || permissions.isPending)
    return (
      <Screen>
        <LoadingState />
      </Screen>
    );
  if (user.isError || roles.isError || permissions.isError) {
    const error = user.error ?? roles.error ?? permissions.error;
    return (
      <Screen>
        <ErrorState message={error?.message ?? 'Falha ao carregar acesso.'} />
      </Screen>
    );
  }
  const detail = user.data;
  const canRoles = me.permissions.includes('acesso.usuarios.gerenciar');
  const canOverrides = me.permissions.includes('acesso.permissoes.atribuir');
  return (
    <Screen>
      <ScrollView contentContainerStyle={styles.content}>
        <PageHeader
          eyebrow={`LEGADO #${detail.legacyUserId}`}
          title={detail.name}
          description={`@${detail.login}${detail.email ? ` · ${detail.email}` : ''}`}
        />
        <Card style={styles.card} elevation={1}>
          <AppText style={styles.title}>Papéis</AppText>
          <AppText muted style={styles.help}>
            O usuário pode acumular vários papéis.
          </AppText>
          <View>
            {roles.data.data
              .filter((role) => role.active)
              .map((role) => (
                <Checkbox.Item
                  key={role.id}
                  label={role.name}
                  status={selectedRoles.includes(role.id) ? 'checked' : 'unchecked'}
                  disabled={!canRoles}
                  color={colors.primary}
                  labelStyle={{ color: colors.text }}
                  onPress={() =>
                    setSelectedRoles((current) =>
                      current.includes(role.id)
                        ? current.filter((idValue) => idValue !== role.id)
                        : [...current, role.id]
                    )
                  }
                />
              ))}
          </View>
          {canRoles ? (
            <Button
              label="Salvar papéis"
              loading={saveRoles.isPending}
              onPress={() => saveRoles.mutate()}
            />
          ) : null}
          {saveRoles.error ? (
            <AppText style={{ color: colors.danger }}>{saveRoles.error.message}</AppText>
          ) : null}
        </Card>

        <Card style={styles.card} elevation={1}>
          <AppText style={styles.title}>Permissões individuais</AppText>
          <AppText muted style={styles.help}>
            Negar prevalece sobre permitir e sobre todos os papéis. “Padrão” usa apenas a
            herança.
          </AppText>
          {groups.map(([group, items], groupIndex) => (
            <View key={group} style={styles.group}>
              {groupIndex ? <Divider style={{ backgroundColor: colors.border }} /> : null}
              <AppText style={styles.groupTitle}>{group}</AppText>
              {items.map((permission) => {
                const origin = detail.origins.find(
                  (item) => item.permission === permission.slug
                );
                const inherited = origin?.roles.length
                  ? `Herdada de ${origin.roles.join(', ')}`
                  : 'Sem herança';
                return (
                  <View key={permission.slug} style={styles.permissionRow}>
                    <View style={{ gap: 2 }}>
                      <AppText style={styles.permissionName}>{permission.name}</AppText>
                      <AppText muted style={styles.origin}>
                        {inherited}
                      </AppText>
                    </View>
                    <SegmentedButtons
                      value={overrides[permission.slug] ?? 'NONE'}
                      onValueChange={(value) =>
                        setOverrides((current) => ({
                          ...current,
                          [permission.slug]: value as OverrideState
                        }))
                      }
                      buttons={[
                        { value: 'NONE', label: 'Padrão', disabled: !canOverrides },
                        { value: 'ALLOW', label: 'Permitir', disabled: !canOverrides },
                        { value: 'DENY', label: 'Negar', disabled: !canOverrides }
                      ]}
                      density="small"
                    />
                  </View>
                );
              })}
            </View>
          ))}
          {canOverrides ? (
            <Button
              label="Salvar permissões"
              loading={saveOverrides.isPending}
              onPress={() => saveOverrides.mutate()}
            />
          ) : null}
          {saveOverrides.error ? (
            <AppText style={{ color: colors.danger }}>{saveOverrides.error.message}</AppText>
          ) : null}
        </Card>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, gap: 16, paddingBottom: 48 },
  card: { gap: 12 },
  title: { fontSize: 18, fontWeight: '900' },
  help: { fontSize: 13, lineHeight: 18 },
  group: { gap: 12 },
  groupTitle: {
    fontSize: 13,
    fontWeight: '900',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginTop: 8
  },
  permissionRow: { gap: 8 },
  permissionName: { fontWeight: '700', fontSize: 14 },
  origin: { fontSize: 12 }
});
