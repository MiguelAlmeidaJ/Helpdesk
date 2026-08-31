import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Redirect } from 'expo-router';
import { FlatList, RefreshControl, StyleSheet, View } from 'react-native';
import { ProgressBar, SegmentedButtons } from 'react-native-paper';
import { endpoints, type RankingItem } from '@/api/queries';
import {
  AppText,
  Card,
  EmptyState,
  ErrorState,
  Eyebrow,
  LoadingState,
  Screen,
  SectionTitle
} from '@/components/ui';
import { areaColors, radius } from '@/theme/tokens';
import { useTheme } from '@/theme/theme-provider';
import { useAuth } from '@/auth/auth-provider';

const areas = ['ti', 'devops', 'marketing', 'qa'] as const;
type Area = (typeof areas)[number];
const labels: Record<Area, string> = { ti: 'TI', devops: 'DevOps', marketing: 'MKT', qa: 'QA' };
const icons: Record<Area, keyof typeof Ionicons.glyphMap> = {
  ti: 'hardware-chip-outline',
  devops: 'git-branch-outline',
  marketing: 'megaphone-outline',
  qa: 'shield-checkmark-outline'
};

function Ranking({ data, color }: { data: RankingItem[]; color: string }) {
  const { colors } = useTheme();
  const max = Math.max(1, ...data.map((item) => item.score));
  if (!data.length) {
    return <EmptyState title="Sem dados" description="Nenhum dado no período selecionado." />;
  }
  return (
    <View style={styles.rankingList}>
      {data.map((item, index) => (
        <View
          key={`${item.name}-${index}`}
          style={[
            styles.rankingRow,
            index === 0 ? { backgroundColor: `${color}0D`, borderColor: `${color}28` } : null
          ]}
        >
          <View style={styles.rankingTop}>
            <View
              style={[
                styles.position,
                { backgroundColor: index === 0 ? color : colors.surfaceAlt }
              ]}
            >
              {index === 0 ? (
                <Ionicons name="trophy" color="#FFFFFF" size={16} />
              ) : (
                <AppText style={{ fontSize: 12, fontWeight: '900' }}>{index + 1}</AppText>
              )}
            </View>
            <View style={{ flex: 1 }}>
              <AppText style={{ fontWeight: '800' }}>{item.name}</AppText>
              {item.attendances !== undefined || item.tasks !== undefined ? (
                <AppText muted style={{ fontSize: 12, marginTop: 2 }}>
                  {item.attendances ?? 0} atendimentos · {item.tasks ?? 0} tarefas
                </AppText>
              ) : null}
            </View>
            <View style={styles.scoreBlock}>
              <AppText style={[styles.score, { color }]}>{item.score}</AppText>
              <AppText muted style={{ fontSize: 10 }}>
                PTS
              </AppText>
            </View>
          </View>
          <ProgressBar
            progress={item.score / max}
            color={color}
            style={[styles.progress, { backgroundColor: colors.surfaceAlt }]}
          />
        </View>
      ))}
    </View>
  );
}

export default function DashboardScreen() {
  const { me } = useAuth();
  const { colors } = useTheme();
  const [area, setArea] = useState<Area>('ti');
  const query = useQuery({
    queryKey: ['dashboard'],
    queryFn: () => endpoints.dashboard(),
    enabled: Boolean(me?.features.dashboard)
  });
  if (me && !me.features.dashboard) return <Redirect href="/(app)/perfil" />;
  if (query.isPending) {
    return (
      <Screen>
        <LoadingState label="Carregando rankings…" />
      </Screen>
    );
  }
  if (query.isError) {
    return (
      <Screen>
        <ErrorState message={query.error.message} retry={() => void query.refetch()} />
      </Screen>
    );
  }

  const color = areaColors[area];
  const monthly = query.data.monthly[area];
  const quarterly = query.data.quarterly[area].slice(0, 3);
  const total = monthly.reduce((sum, item) => sum + item.score, 0);
  const leader = monthly[0]?.name ?? 'Sem líder';

  return (
    <Screen>
      <FlatList
        data={[0]}
        keyExtractor={() => 'dashboard'}
        refreshControl={
          <RefreshControl
            refreshing={query.isRefetching}
            onRefresh={() => void query.refetch()}
            tintColor={colors.primary}
          />
        }
        contentContainerStyle={styles.content}
        renderItem={() => (
          <View style={styles.stack}>
            <LinearGradient
              colors={[`${color}F2`, `${color}B8`]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.hero}
            >
              <View style={styles.heroGlow} />
              <View style={styles.heroTop}>
                <View>
                  <AppText style={styles.heroEyebrow}>VISÃO DE PERFORMANCE</AppText>
                  <AppText style={styles.heroTitle}>Ranking</AppText>
                  <AppText style={styles.heroPeriod}>{query.data.period.label}</AppText>
                </View>
                <View style={styles.heroIcon}>
                  <Ionicons name={icons[area]} size={28} color="#FFFFFF" />
                </View>
              </View>
              <View style={styles.heroMetrics}>
                <View>
                  <AppText style={styles.metricLabel}>PONTOS NO MÊS</AppText>
                  <AppText style={styles.metricValue}>{total}</AppText>
                </View>
                <View style={styles.metricDivider} />
                <View style={{ flex: 1 }}>
                  <AppText style={styles.metricLabel}>LIDERANÇA</AppText>
                  <AppText numberOfLines={1} style={styles.metricLeader}>
                    {leader}
                  </AppText>
                </View>
              </View>
            </LinearGradient>

            <View style={{ gap: 8 }}>
              <Eyebrow>Área operacional</Eyebrow>
              <SegmentedButtons
                value={area}
                onValueChange={(value) => setArea(value as Area)}
                buttons={areas.map((item) => ({
                  value: item,
                  label: labels[item],
                  checkedColor: '#FFFFFF',
                  uncheckedColor: colors.textMuted,
                  style: area === item ? { backgroundColor: areaColors[item] } : undefined
                }))}
                style={styles.segmented}
              />
            </View>

            <Card style={styles.rankingCard} elevation={2}>
              <SectionTitle
                icon="calendar-outline"
                title={`Mensal · ${labels[area]}`}
                caption={`${total} pontos registrados`}
              />
              <Ranking data={monthly} color={color} />
            </Card>

            <Card style={styles.rankingCard} elevation={2}>
              <SectionTitle
                icon="podium-outline"
                title={`Pódio trimestral · ${labels[area]}`}
                caption={query.data.quarterly.period.label}
              />
              <Ranking data={quarterly} color={color} />
            </Card>
          </View>
        )}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingBottom: 36 },
  stack: { gap: 18 },
  hero: { borderRadius: radius.xl, padding: 22, minHeight: 220, overflow: 'hidden' },
  heroGlow: {
    position: 'absolute',
    width: 180,
    height: 180,
    borderRadius: 90,
    backgroundColor: 'rgba(255,255,255,0.12)',
    right: -52,
    top: -62
  },
  heroTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  heroEyebrow: {
    color: 'rgba(255,255,255,0.78)',
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 1.4
  },
  heroTitle: {
    color: '#FFFFFF',
    fontSize: 36,
    lineHeight: 42,
    fontWeight: '900',
    letterSpacing: -1.2,
    marginTop: 5
  },
  heroPeriod: { color: 'rgba(255,255,255,0.82)', marginTop: 2 },
  heroIcon: {
    width: 56,
    height: 56,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center',
    justifyContent: 'center'
  },
  heroMetrics: { marginTop: 'auto', flexDirection: 'row', alignItems: 'center', gap: 18 },
  metricLabel: {
    color: 'rgba(255,255,255,0.7)',
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 1
  },
  metricValue: { color: '#FFFFFF', fontSize: 30, fontWeight: '900', marginTop: 1 },
  metricLeader: { color: '#FFFFFF', fontSize: 17, fontWeight: '900', marginTop: 5 },
  metricDivider: { height: 42, width: 1, backgroundColor: 'rgba(255,255,255,0.28)' },
  segmented: { borderRadius: radius.md, overflow: 'hidden' },
  rankingCard: { gap: 18 },
  rankingList: { gap: 10 },
  rankingRow: {
    borderWidth: 1,
    borderColor: 'transparent',
    borderRadius: radius.md,
    padding: 12,
    gap: 10
  },
  rankingTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  position: {
    width: 34,
    height: 34,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center'
  },
  scoreBlock: { alignItems: 'flex-end' },
  score: { fontSize: 20, lineHeight: 22, fontWeight: '900' },
  progress: { height: 7, borderRadius: 999 }
});
