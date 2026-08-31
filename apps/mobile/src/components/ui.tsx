import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useRef, useState, type PropsWithChildren, type ReactNode } from 'react';
import {
  StyleSheet,
  Text,
  TextInput as NativeTextInput,
  View,
  type StyleProp,
  type TextProps,
  type ViewStyle
} from 'react-native';
import {
  ActivityIndicator,
  Button as PaperButton,
  Surface,
  TextInput as PaperTextInput,
  type TextInputProps as PaperTextInputProps
} from 'react-native-paper';
import type { Atendimento } from '@/api/queries';
import { useTheme } from '@/theme/theme-provider';
import { priorityColors, radius, spacing, statusColors } from '@/theme/tokens';
import { formatSla } from '@/utils/format';

export function Screen({
  children,
  style
}: PropsWithChildren<{ style?: ViewStyle | ViewStyle[] }>) {
  const { colors, scheme } = useTheme();
  return (
    <View style={[styles.screen, { backgroundColor: colors.page }, style]}>
      <LinearGradient
        pointerEvents="none"
        colors={
          scheme === 'dark'
            ? ['rgba(101,245,141,0.09)', 'rgba(8,10,11,0)']
            : ['rgba(13,110,253,0.08)', 'rgba(243,246,250,0)']
        }
        style={styles.ambient}
      />
      {children}
    </View>
  );
}

export function Card({
  children,
  style,
  elevation = 1
}: PropsWithChildren<{ style?: ViewStyle; elevation?: 0 | 1 | 2 | 3 | 4 | 5 }>) {
  const { colors } = useTheme();
  return (
    <Surface
      elevation={elevation}
      style={[
        styles.card,
        { backgroundColor: colors.surface, borderColor: colors.border },
        style
      ]}
    >
      {children}
    </Surface>
  );
}

export function AppText({ children, muted, style, ...props }: TextProps & { muted?: boolean }) {
  const { colors } = useTheme();
  return (
    <Text
      {...props}
      style={[{ color: muted ? colors.textMuted : colors.text, fontSize: 15 }, style]}
    >
      {children}
    </Text>
  );
}

export function Eyebrow({ children }: PropsWithChildren) {
  const { colors } = useTheme();
  return <AppText style={[styles.eyebrow, { color: colors.primary }]}>{children}</AppText>;
}

export function PageHeader({
  eyebrow,
  title,
  description,
  action
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <View style={styles.pageHeader}>
      <View style={{ flex: 1, gap: 5 }}>
        {eyebrow ? <Eyebrow>{eyebrow}</Eyebrow> : null}
        <AppText style={styles.pageTitle}>{title}</AppText>
        {description ? <AppText muted>{description}</AppText> : null}
      </View>
      {action}
    </View>
  );
}

export function SectionTitle({
  icon,
  title,
  caption
}: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  caption?: string;
}) {
  const { colors } = useTheme();
  return (
    <View style={styles.sectionTitle}>
      <View style={[styles.sectionIcon, { backgroundColor: colors.surfaceAlt }]}>
        <Ionicons name={icon} size={19} color={colors.primary} />
      </View>
      <View style={{ flex: 1 }}>
        <AppText style={styles.sectionLabel}>{title}</AppText>
        {caption ? (
          <AppText muted style={{ fontSize: 12, marginTop: 2 }}>
            {caption}
          </AppText>
        ) : null}
      </View>
    </View>
  );
}

export function Button({
  label,
  onPress,
  loading,
  variant = 'primary',
  icon,
  disabled,
  onDark,
  compact = false,
  style
}: {
  label: string;
  onPress: () => void;
  loading?: boolean;
  variant?: 'primary' | 'secondary' | 'danger' | 'brand' | 'text';
  icon?: keyof typeof Ionicons.glyphMap;
  disabled?: boolean;
  onDark?: boolean;
  compact?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors } = useTheme();
  const secondary = variant === 'secondary';
  const text = variant === 'text';
  const buttonColor =
    variant === 'danger'
      ? colors.danger
      : variant === 'brand'
        ? colors.brandGreen
        : secondary
          ? onDark
            ? '#181B1D'
            : colors.surfaceAlt
          : text
            ? 'transparent'
            : colors.primary;
  const textColor =
    variant === 'brand'
      ? '#07110A'
      : secondary
        ? onDark
          ? '#F5F7F8'
          : colors.text
        : text
          ? onDark
            ? colors.brandGreen
            : colors.primary
          : colors.page;
  const paperIcon = icon
    ? ((
        {
          'log-in-outline': 'login',
          'log-out-outline': 'logout',
          'eye-outline': 'eye-outline',
          'eye-off-outline': 'eye-off-outline',
          'shield-outline': 'shield-outline',
          'cloud-download-outline': 'cloud-download-outline',
          'trash-outline': 'trash-can-outline',
          'document-attach-outline': 'paperclip',
          'create-outline': 'pencil-outline',
          'copy-outline': 'content-copy',
          'checkmark-outline': 'check',
          add: 'plus'
        } as Partial<Record<keyof typeof Ionicons.glyphMap, string>>
      )[icon] ?? icon)
    : undefined;
  return (
    <PaperButton
      accessibilityLabel={label}
      mode={secondary ? 'contained-tonal' : text ? 'text' : 'contained'}
      buttonColor={buttonColor}
      textColor={textColor}
      loading={Boolean(loading)}
      disabled={Boolean(disabled || loading)}
      {...(paperIcon ? { icon: paperIcon } : {})}
      onPress={onPress}
      compact={compact}
      contentStyle={[styles.buttonContent, compact ? styles.buttonContentCompact : null]}
      style={[styles.button, text ? styles.buttonText : null, style]}
      labelStyle={styles.buttonLabel}
    >
      {label}
    </PaperButton>
  );
}

export function Field({
  label,
  error,
  onDark,
  onFocus,
  onBlur,
  value,
  defaultValue,
  ...props
}: Omit<PaperTextInputProps, 'label' | 'error'> & {
  label: string;
  error?: string | undefined;
  onDark?: boolean;
}) {
  const { colors } = useTheme();
  const [focused, setFocused] = useState(false);
  // Keep native text as the source of truth while the user types. Sending the
  // value back through JS on every keystroke can replay stale composing events
  // from predictive keyboards, especially on slower Android devices.
  const initialValue = useRef(defaultValue ?? value).current;
  const inputBackground = onDark ? '#181B1D' : colors.control;
  return (
    <View style={{ gap: 5 }}>
      <PaperTextInput
        {...props}
        defaultValue={initialValue}
        render={(inputProps) => (
          <NativeTextInput {...inputProps} value={undefined} defaultValue={initialValue} />
        )}
        mode="outlined"
        label={label}
        error={Boolean(error)}
        textColor={onDark ? '#F5F7F8' : colors.text}
        outlineColor={onDark ? '#3D4448' : colors.border}
        activeOutlineColor={onDark ? colors.brandGreen : colors.primary}
        cursorColor={onDark ? colors.brandGreen : colors.primary}
        selectionColor={onDark ? colors.brandGreen : colors.primary}
        onFocus={(event) => {
          setFocused(true);
          onFocus?.(event);
        }}
        onBlur={(event) => {
          setFocused(false);
          onBlur?.(event);
        }}
        style={[styles.input, { backgroundColor: inputBackground }, props.style]}
        outlineStyle={styles.inputOutline}
        theme={{
          colors: {
            onSurfaceVariant: focused
              ? onDark
                ? colors.brandGreen
                : colors.primary
              : onDark
                ? '#B7BEC2'
                : colors.textMuted
          }
        }}
      />
      {error ? (
        <Text accessibilityLiveRegion="polite" style={{ color: colors.danger, fontSize: 12 }}>
          {error}
        </Text>
      ) : null}
    </View>
  );
}

function Badge({ label, color }: { label: string; color: string }) {
  return (
    <View style={[styles.badge, { backgroundColor: color }]}>
      <Text style={styles.badgeText}>{label}</Text>
    </View>
  );
}

export function StatusBadge({ status }: { status: Atendimento['status'] }) {
  return (
    <Badge
      color={statusColors[status.key] ?? statusColors.unknown!}
      label={status.key === 'unknown' ? `Status desconhecido (${status.code})` : status.label}
    />
  );
}

export function PriorityBadge({ value }: { value?: number | null | undefined }) {
  const labels = ['N/A', 'Baixa', 'Média', 'Alta', 'Urgente'];
  const index = Math.max(0, Math.min(4, value ?? 0));
  return <Badge color={priorityColors[index]!} label={labels[index]!} />;
}

export function SlaIndicator({ sla }: { sla: Atendimento['sla'] }) {
  const color =
    sla.state === 'overdue'
      ? '#EF4444'
      : sla.state === 'done'
        ? '#22C55E'
        : sla.state === 'warning'
          ? '#F59E0B'
          : '#0D6EFD';
  return (
    <View style={[styles.sla, { backgroundColor: `${color}16` }]}>
      <Ionicons
        name={sla.state === 'overdue' ? 'warning' : 'time-outline'}
        color={color}
        size={17}
      />
      <AppText style={{ color, fontWeight: '800', fontSize: 12 }}>{formatSla(sla)}</AppText>
    </View>
  );
}

export function EmptyState({
  title,
  description,
  action
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  const { colors } = useTheme();
  return (
    <View style={styles.state}>
      <View style={[styles.stateIcon, { backgroundColor: colors.surfaceAlt }]}>
        <Ionicons name="file-tray-outline" size={34} color={colors.primary} />
      </View>
      <AppText style={styles.stateTitle}>{title}</AppText>
      <AppText muted style={{ textAlign: 'center', lineHeight: 21 }}>
        {description}
      </AppText>
      {action}
    </View>
  );
}

export function ErrorState({ message, retry }: { message: string; retry?: () => void }) {
  const { colors } = useTheme();
  return (
    <View style={styles.state}>
      <View style={[styles.stateIcon, { backgroundColor: `${colors.danger}15` }]}>
        <Ionicons name="cloud-offline-outline" size={34} color={colors.danger} />
      </View>
      <AppText style={styles.stateTitle}>Não foi possível carregar</AppText>
      <AppText muted style={{ textAlign: 'center', lineHeight: 21 }}>
        {message}
      </AppText>
      {retry ? <Button label="Tentar novamente" onPress={retry} variant="secondary" /> : null}
    </View>
  );
}

export function LoadingState({ label = 'Carregando…' }: { label?: string }) {
  const { colors } = useTheme();
  return (
    <View accessibilityLiveRegion="polite" style={styles.state}>
      <ActivityIndicator color={colors.primary} size="large" />
      <AppText muted>{label}</AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, overflow: 'hidden' },
  ambient: { position: 'absolute', top: 0, left: 0, right: 0, height: 250 },
  card: {
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.lg,
    overflow: 'hidden'
  },
  eyebrow: { fontSize: 12, fontWeight: '900', letterSpacing: 1.4, textTransform: 'uppercase' },
  pageHeader: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  pageTitle: { fontSize: 29, lineHeight: 34, fontWeight: '900', letterSpacing: -0.7 },
  sectionTitle: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  sectionIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center'
  },
  sectionLabel: { fontSize: 17, fontWeight: '900', letterSpacing: -0.2 },
  button: { borderRadius: radius.md, minWidth: 92 },
  buttonText: { minWidth: 0 },
  buttonContent: { minHeight: 48, paddingHorizontal: 5 },
  buttonContentCompact: { minHeight: 40, paddingHorizontal: 1 },
  buttonLabel: { fontSize: 14, fontWeight: '900', letterSpacing: 0.15 },
  input: { minHeight: 56, fontSize: 15 },
  inputOutline: { borderRadius: radius.md },
  badge: {
    borderRadius: radius.pill,
    paddingHorizontal: 10,
    minHeight: 28,
    justifyContent: 'center',
    alignSelf: 'flex-start'
  },
  badgeText: { color: '#FFFFFF', fontSize: 11, fontWeight: '900', letterSpacing: 0.1 },
  sla: {
    minHeight: 30,
    borderRadius: radius.pill,
    paddingHorizontal: 9,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5
  },
  state: { flex: 1, padding: 36, alignItems: 'center', justifyContent: 'center', gap: 12 },
  stateIcon: {
    width: 68,
    height: 68,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center'
  },
  stateTitle: { fontSize: 19, fontWeight: '900' }
});
