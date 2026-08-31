import DateTimePicker, {
  type DateTimePickerEvent
} from '@react-native-community/datetimepicker';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { TextInput } from 'react-native-paper';
import { useTheme } from '@/theme/theme-provider';
import { radius } from '@/theme/tokens';

function display(value: Date): string {
  return new Intl.DateTimeFormat('pt-BR', {
    dateStyle: 'short',
    timeStyle: 'short'
  }).format(value);
}

export function DateTimeField({
  label,
  value,
  onChange,
  minimumDate
}: {
  label: string;
  value: Date;
  onChange: (value: Date) => void;
  minimumDate?: Date;
}) {
  const { colors } = useTheme();
  const [mode, setMode] = useState<'date' | 'time' | null>(null);
  const select = (event: DateTimePickerEvent, selected?: Date) => {
    if (event.type === 'dismissed' || !selected) {
      setMode(null);
      return;
    }
    const next = new Date(value);
    if (mode === 'date') {
      next.setFullYear(selected.getFullYear(), selected.getMonth(), selected.getDate());
      onChange(next);
      setMode('time');
    } else {
      next.setHours(selected.getHours(), selected.getMinutes(), 0, 0);
      onChange(next);
      setMode(null);
    }
  };
  return (
    <>
      <Pressable onPress={() => setMode('date')}>
        <View pointerEvents="none">
          <TextInput
            mode="outlined"
            label={label}
            value={display(value)}
            editable={false}
            outlineColor={colors.border}
            activeOutlineColor={colors.primary}
            style={{ backgroundColor: colors.control, minHeight: 56 }}
            outlineStyle={{ borderRadius: radius.md }}
            right={<TextInput.Icon icon="calendar-clock" color={colors.primary} />}
          />
        </View>
      </Pressable>
      {mode ? (
        <DateTimePicker
          value={value}
          mode={mode}
          {...(mode === 'date' && minimumDate ? { minimumDate } : {})}
          is24Hour
          onChange={select}
        />
      ) : null}
    </>
  );
}
