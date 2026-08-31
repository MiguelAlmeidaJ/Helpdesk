import { useState } from 'react';
import { FlatList, Modal, Pressable, SafeAreaView, StyleSheet, View } from 'react-native';
import { IconButton, List, TextInput, TouchableRipple } from 'react-native-paper';
import { PageHeader } from './ui';
import { useTheme } from '@/theme/theme-provider';
import { radius } from '@/theme/tokens';

export type SelectOption<T extends string | number = number> = {
  value: T;
  label: string;
  description?: string;
};

export function SelectField<T extends string | number>({
  label,
  value,
  options,
  onChange,
  disabled
}: {
  label: string;
  value: T;
  options: SelectOption<T>[];
  onChange: (value: T) => void;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const { colors } = useTheme();
  const selected = options.find((option) => option.value === value);
  return (
    <>
      <Pressable disabled={disabled} onPress={() => setOpen(true)}>
        <View pointerEvents="none" style={{ opacity: disabled ? 0.48 : 1 }}>
          <TextInput
            mode="outlined"
            label={label}
            value={selected?.label ?? ''}
            editable={false}
            outlineColor={colors.border}
            activeOutlineColor={colors.primary}
            style={{ backgroundColor: colors.control, minHeight: 56 }}
            outlineStyle={styles.outline}
            right={<TextInput.Icon icon="chevron-down" color={colors.primary} />}
          />
        </View>
      </Pressable>
      <Modal visible={open} animationType="slide" onRequestClose={() => setOpen(false)}>
        <SafeAreaView style={[styles.modal, { backgroundColor: colors.page }]}>
          <View style={styles.header}>
            <PageHeader
              eyebrow="Seleção"
              title={label}
              description="Escolha uma das opções disponíveis"
              action={
                <IconButton
                  icon="close"
                  mode="contained-tonal"
                  accessibilityLabel="Fechar"
                  onPress={() => setOpen(false)}
                />
              }
            />
          </View>
          <FlatList
            data={options}
            keyExtractor={(item) => String(item.value)}
            contentContainerStyle={styles.list}
            ItemSeparatorComponent={() => <View style={{ height: 9 }} />}
            renderItem={({ item }) => {
              const active = item.value === value;
              return (
                <TouchableRipple
                  borderless
                  onPress={() => {
                    onChange(item.value);
                    setOpen(false);
                  }}
                  style={styles.ripple}
                >
                  <List.Item
                    title={item.label}
                    description={item.description}
                    titleStyle={{ color: colors.text, fontWeight: '800' }}
                    descriptionStyle={{ color: colors.textMuted }}
                    left={(props) => (
                      <List.Icon
                        {...props}
                        icon={active ? 'check-circle' : 'circle-outline'}
                        color={active ? colors.primary : colors.textMuted}
                      />
                    )}
                    style={[
                      styles.option,
                      {
                        backgroundColor: active ? `${colors.primary}12` : colors.surface,
                        borderColor: active ? colors.primary : colors.border
                      }
                    ]}
                  />
                </TouchableRipple>
              );
            }}
          />
        </SafeAreaView>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  outline: { borderRadius: radius.md },
  modal: { flex: 1 },
  header: { padding: 16 },
  list: { padding: 16, paddingTop: 4, paddingBottom: 36 },
  ripple: { borderRadius: radius.md },
  option: { minHeight: 68, borderRadius: radius.md, borderWidth: 1 }
});
