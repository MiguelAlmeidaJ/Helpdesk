import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, View } from 'react-native';
import type { Atendimento } from '@/api/queries';
import { AppText, Card, PriorityBadge, SlaIndicator, StatusBadge } from '@/components/ui';
import { statusColors, radius } from '@/theme/tokens';
import { useTheme } from '@/theme/theme-provider';
import { formatDate } from '@/utils/format';

export function AtendimentoCard({ item, onPress }: { item: Atendimento; onPress: () => void }) {
  const { colors } = useTheme();
  const accent = statusColors[item.status.key] ?? statusColors.unknown!;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Abrir atendimento ${item.protocol}`}
      onPress={onPress}
      style={({ pressed }) => ({
        opacity: pressed ? 0.76 : 1,
        transform: [{ scale: pressed ? 0.992 : 1 }]
      })}
    >
      <Card style={styles.card} elevation={2}>
        <View style={[styles.accent, { backgroundColor: accent }]} />
        <View style={styles.row}>
          <View style={styles.protocolWrap}>
            <View style={[styles.ticketIcon, { backgroundColor: `${accent}18` }]}>
              <Ionicons name="ticket-outline" size={18} color={accent} />
            </View>
            <View>
              <AppText muted style={styles.overline}>
                PROTOCOLO
              </AppText>
              <AppText style={styles.protocol}>#{item.protocol}</AppText>
            </View>
          </View>
          <StatusBadge status={item.status} />
        </View>

        <View style={{ gap: 4 }}>
          <AppText style={styles.client}>{item.client.name}</AppText>
          <View style={styles.inline}>
            <Ionicons name="person-outline" size={15} color={colors.textMuted} />
            <AppText muted style={{ fontSize: 13 }}>
              {item.requester?.name ?? 'Solicitante não informado'}
            </AppText>
          </View>
        </View>

        <AppText numberOfLines={2} style={styles.description}>
          {item.description}
        </AppText>

        <View style={[styles.metaPanel, { backgroundColor: colors.surfaceAlt }]}>
          <View style={styles.tags}>
            <PriorityBadge value={item.priority} />
            <AppText muted style={styles.level}>
              Nível {item.level ?? 'N/A'}
            </AppText>
          </View>
          <SlaIndicator sla={item.sla} />
        </View>

        <View style={styles.footer}>
          <View style={[styles.inline, { flex: 1 }]}>
            <Ionicons name="construct-outline" size={15} color={colors.textMuted} />
            <AppText muted numberOfLines={1} style={{ fontSize: 12, flex: 1 }}>
              {item.technician?.name ?? 'Não direcionado'} · {formatDate(item.openedAt)}
            </AppText>
          </View>
          <Ionicons name="chevron-forward" size={19} color={colors.textMuted} />
        </View>

        {item.recurrent ? (
          <View style={styles.recurrence}>
            <Ionicons name="repeat" size={14} color={colors.danger} />
            <AppText style={{ color: colors.danger, fontWeight: '800', fontSize: 12 }}>
              Reincidente
            </AppText>
          </View>
        ) : null}
      </Card>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { gap: 14, paddingLeft: 20 },
  accent: {
    position: 'absolute',
    top: 16,
    bottom: 16,
    left: 0,
    width: 4,
    borderTopRightRadius: 4,
    borderBottomRightRadius: 4
  },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  protocolWrap: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  ticketIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center'
  },
  overline: { fontSize: 9, fontWeight: '900', letterSpacing: 1 },
  protocol: { fontSize: 17, lineHeight: 19, fontWeight: '900' },
  client: { fontSize: 17, fontWeight: '900', letterSpacing: -0.2 },
  description: { lineHeight: 21 },
  inline: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  metaPanel: {
    minHeight: 48,
    borderRadius: radius.md,
    padding: 9,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8
  },
  tags: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  level: { fontSize: 12, fontWeight: '700' },
  footer: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  recurrence: { flexDirection: 'row', alignItems: 'center', gap: 5 }
});
