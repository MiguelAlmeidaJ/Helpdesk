import DateTimePicker, {
  type DateTimePickerEvent
} from '@react-native-community/datetimepicker';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { TextInput } from 'react-native-paper';
import { useTheme } from '@/theme/theme-provider';
import { radius } from '@/theme/tokens';

export function DateField({
  label,
  value,
  onChange,
  maximumDate,
  minimumDate
}: {
  label: string;
  value: Date;
  onChange: (value: Date) => void;
  maximumDate?: Date;
  minimumDate?: Date;
}) {
  const [open, setOpen] = useState(false);
  const { colors } = useTheme();
  const select = (event: DateTimePickerEvent, selected?: Date) => {
    setOpen(false);
    if (event.type === 'set' && selected) onChange(selected);
  };
  return (
    <>
      <Pressable onPress={() => setOpen(true)} style={{ flex: 1 }}>
        <View pointerEvents="none">
          <TextInput
            mode="outlined"
            label={label}
            value={new Intl.DateTimeFormat('pt-BR').format(value)}
            editable={false}
            outlineColor={colors.border}
            activeOutlineColor={colors.primary}
            style={{ backgroundColor: colors.control, minHeight: 56 }}
            outlineStyle={{ borderRadius: radius.md }}
            right={<TextInput.Icon icon="calendar" color={colors.primary} />}
          />
        </View>
      </Pressable>
      {open ? (
        <DateTimePicker
          value={value}
          mode="date"
          {...(minimumDate ? { minimumDate } : {})}
          {...(maximumDate ? { maximumDate } : {})}
          onChange={select}
        />
      ) : null}
    </>
  );
}
