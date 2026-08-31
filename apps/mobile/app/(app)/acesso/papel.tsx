import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Checkbox, Divider, Switch } from 'react-native-paper';
import { apiClient } from '@/api/client';
import { endpoints, type AccessPermission } from '@/api/queries';
import { useAuth } from '@/auth/auth-provider';
import {
  AppText,
  Button,
  Card,
  ErrorState,
  Field,
  LoadingState,
  PageHeader,
  Screen
} from '@/components/ui';
import { useTheme } from '@/theme/theme-provider';

export default function AccessRoleScreen() {
  const rawId = useLocalSearchParams<{ id?: string }>().id;
  const id = rawId ? Number(rawId) : null;
  const { me } = useAuth();
  const { colors } = useTheme();
  const queryClient = useQueryClient();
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
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [active, setActive] = useState(true);
  const [selected, setSelected] = useState<string[]>([]);
  const [initialized, setInitialized] = useState(!id);
  const current = id ? roles.data?.data.find((role) => role.id === id) : null;
  const permissionItems = permissions.data?.data;
  useEffect(() => {
    if (!current || initialized) return;
    setName(current.name);
    setDescription(current.description ?? '');
    setActive(current.active);
    setSelected(current.permissions);
    setInitialized(true);
  }, [current, initialized]);
  const groups = useMemo(() => {
    const map = new Map<string, AccessPermission[]>();
    for (const permission of permissionItems ?? []) {
      const key = `${permission.module} · ${permission.permissionGroup}`;
      map.set(key, [...(map.get(key) ?? []), permission]);
    }
    return [...map.entries()];
  }, [permissionItems]);
  const save = useMutation({
    mutationFn: () =>
      apiClient.request(id ? `/api/v1/access/roles/${id}` : '/api/v1/access/roles', {
        method: id ? 'PATCH' : 'POST',
        body: {
          name: name.trim(),
          description: description.trim() || undefined,
          permissions: selected,
          ...(id ? { active } : {})
        }
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['access-roles'] });
      router.back();
    }
  });
  if (!me?.features.access) return <Redirect href="/(app)/perfil" />;
  if (!me.permissions.includes('acesso.papeis.gerenciar'))
    return <Redirect href="/(app)/acesso/papeis" />;
  if (
    roles.isPending ||
    permissions.isPending ||
    (!initialized && !roles.isError && !permissions.isError)
  )
    return (
      <Screen>
        <LoadingState />
      </Screen>
    );
  if (roles.isError || permissions.isError)
    return (
      <Screen>
        <ErrorState
          message={(roles.error ?? permissions.error)?.message ?? 'Falha ao carregar.'}
        />
      </Screen>
    );
  if (id && !current)
    return (
      <Screen>
        <ErrorState message="Papel nao encontrado." />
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
          eyebrow="Papel"
          title={id ? 'Editar papel' : 'Novo papel'}
          description="Selecione somente capabilities conhecidas pela aplicação."
        />
        <Card style={styles.card} elevation={1}>
          <Field label="Nome" value={name} onChangeText={setName} />
          <Field
            label="Descrição"
            value={description}
            onChangeText={setDescription}
            multiline
          />
          {id ? (
            <View style={styles.between}>
              <View>
                <AppText style={{ fontWeight: '800' }}>Papel ativo</AppText>
                <AppText muted style={{ fontSize: 12 }}>
                  Papéis inativos não concedem permissões.
                </AppText>
              </View>
              <Switch value={active} onValueChange={setActive} color={colors.primary} />
            </View>
          ) : null}
        </Card>
        <Card style={styles.card} elevation={1}>
          <AppText style={styles.title}>Permissões</AppText>
          {groups.map(([group, items], index) => (
            <View key={group}>
              {index ? <Divider style={{ backgroundColor: colors.border }} /> : null}
              <AppText style={styles.group}>{group}</AppText>
              {items.map((permission) => (
                <Checkbox.Item
                  key={permission.slug}
                  label={permission.name}
                  status={selected.includes(permission.slug) ? 'checked' : 'unchecked'}
                  color={colors.primary}
                  labelStyle={{ color: colors.text, fontSize: 14 }}
                  onPress={() =>
                    setSelected((currentValues) =>
                      currentValues.includes(permission.slug)
                        ? currentValues.filter((slug) => slug !== permission.slug)
                        : [...currentValues, permission.slug]
                    )
                  }
                />
              ))}
            </View>
          ))}
          <Button
            label="Salvar papel"
            disabled={name.trim().length < 2}
            loading={save.isPending}
            onPress={() => save.mutate()}
          />
          {save.error ? (
            <AppText style={{ color: colors.danger }}>{save.error.message}</AppText>
          ) : null}
        </Card>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, gap: 16, paddingBottom: 48 },
  card: { gap: 14 },
  title: { fontSize: 18, fontWeight: '900' },
  group: {
    marginTop: 14,
    marginBottom: 4,
    fontSize: 13,
    fontWeight: '900',
    textTransform: 'uppercase',
    letterSpacing: 0.5
  },
  between: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12
  }
});
