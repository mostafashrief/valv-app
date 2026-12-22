import React, { useCallback, useState } from 'react';
import {
  View, Text, StyleSheet, SectionList, ActivityIndicator, Pressable,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';
import { colors, radii, spacing, tracking, typography } from '../../constants/theme';
import { supabase } from '../../lib/supabase';
import { useCar } from '../../lib/car-context';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { calcItemStatus, sortByUrgency, toItem, type MaintenanceItemStatus } from '../../lib/maintenance';
import { PartIcon } from '../../components/PartIcon';
import { displayItemName, isAdditive } from '../../lib/itemNames';

const MILESTONE_STEP = 10000;
const fmt = (n: number) => Math.abs(n).toLocaleString('en-US');

interface Section {
  key: 'overdue' | 'next' | 'after';
  title: string;
  subtitle: string;
  accent: string;
  data: MaintenanceItemStatus[];
}

/**
 * The next two 10,000 km stops. Km and dates both count (whichever comes first), and "overdue"
 * is decided by the same function as Home, so the two screens can never disagree.
 */
function buildSections(items: MaintenanceItemStatus[], currentKm: number, t: TFunction): Section[] {
  const nextStop = Math.floor(currentKm / MILESTONE_STEP) * MILESTONE_STEP + MILESTONE_STEP;
  const stopAfter = nextStop + MILESTONE_STEP;
  const within = (s: MaintenanceItemStatus, km: number, days: number) =>
    (s.kmRemaining != null && currentKm + s.kmRemaining <= km) || (s.daysRemaining != null && s.daysRemaining <= days);

  const overdue = items.filter((s) => s.status === 'overdue');
  const next = items.filter((s) => s.status !== 'overdue' && within(s, nextStop, 60));
  const after = items.filter((s) => s.status !== 'overdue' && !next.includes(s) && within(s, stopAfter, 180));

  const all: Section[] = [
    { key: 'overdue', title: t('home.statusOverdue'), subtitle: t('upcoming.overdueSub'), accent: colors.overdue, data: overdue },
    { key: 'next', title: t('upcoming.atKm', { km: fmt(nextStop) }), subtitle: t('upcoming.nextSub', { km: fmt(nextStop - currentKm) }), accent: colors.orange, data: next },
    { key: 'after', title: t('upcoming.atKm', { km: fmt(stopAfter) }), subtitle: t('upcoming.afterSub'), accent: colors.textMuted, data: after },
  ];
  return all.filter((s) => s.data.length > 0);
}

export default function PitStop() {
  const { t } = useTranslation();
  const router = useRouter();
  const { activeCar } = useCar();
  const [items, setItems] = useState<MaintenanceItemStatus[]>([]);
  const [loading, setLoading] = useState(true);

  const currentKm = activeCar?.current_mileage_km ?? 0;
  const sections = buildSections(items, currentKm, t);
  // Same answer as Home: the first km at which something is due.
  const ahead = items.map((s) => s.kmRemaining).filter((k): k is number => k != null && k > 0);
  const kmToNext = ahead.length ? Math.min(...ahead) : null;

  const load = useCallback(async () => {
    if (!activeCar) return;
    setLoading(true);
    const { data } = await supabase
      .from('maintenance_items')
      .select('*')
      .eq('car_id', activeCar.id);
    setItems(sortByUrgency((data ?? []).map((r) => calcItemStatus(toItem(r), activeCar.current_mileage_km))));
    setLoading(false);
  }, [activeCar, t]);

  // Also when coming back from an item: a service logged there changes this list.
  useFocusEffect(useCallback(() => { load(); }, [load]));

  if (!activeCar) {
    return (
      <SafeAreaView style={[styles.container, styles.center]}>
        <Text style={styles.empty}>{t('upcoming.noCar')}</Text>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <SectionList
        sections={sections}
        keyExtractor={(s) => s.item.id}
        contentContainerStyle={styles.list}
        showsVerticalScrollIndicator={false}
        onRefresh={load}
        refreshing={loading}
        stickySectionHeadersEnabled={false}
        ListHeaderComponent={
          <View style={styles.header}>
            <Text style={styles.label}>{t('upcoming.label')}</Text>
            <Text style={styles.title}>
              {activeCar.brand} {activeCar.model}
            </Text>
            <View style={styles.meterRow}>
              <View style={styles.meterBlock}>
                <Text style={styles.meterValue}>{fmt(currentKm)}</Text>
                <Text style={styles.meterLabel}>{t('upcoming.currentKm')}</Text>
              </View>
              <View style={styles.meterDivider} />
              <View style={styles.meterBlock}>
                <Text style={[styles.meterValue, { color: colors.orange }]}>
                  {kmToNext != null ? fmt(currentKm + kmToNext) : '—'}
                </Text>
                <Text style={styles.meterLabel}>{t('upcoming.nextStop')}</Text>
              </View>
              <View style={styles.meterDivider} />
              <View style={styles.meterBlock}>
                <Text style={[styles.meterValue, { color: colors.orange }]}>
                  {kmToNext != null ? fmt(kmToNext) : '—'}
                </Text>
                <Text style={styles.meterLabel}>{t('upcoming.kmAway')}</Text>
              </View>
            </View>
          </View>
        }
        renderSectionHeader={({ section }) => (
          <View style={styles.sectionWrap}>
            <View style={styles.sectionHeader}>
              <View style={[styles.sectionDot, { backgroundColor: section.accent }]} />
              <Text style={[styles.sectionTitle, { color: section.accent }]}>
                {section.title}
              </Text>
              <Text style={styles.sectionCount}>{section.data.length}</Text>
            </View>
            <Text style={styles.sectionSub}>{section.subtitle}</Text>
          </View>
        )}
        renderItem={({ item: s, section }) => (
          <Pressable
            style={[styles.card, { borderStartColor: section.accent }]}
            onPress={() => router.push(`/item/${s.item.id}`)}
            accessibilityRole="button"
          >
            <PartIcon name={s.item.name} />
            <View style={styles.cardLeft}>
              <Text style={[styles.actionTag, { color: s.action === 'inspect' ? colors.actionInspect : colors.actionReplace }]}>
                {s.action === 'inspect' ? t('home.actionInspect') : isAdditive(s.item.name) ? t('home.actionAdd') : t('home.actionReplace')}
              </Text>
              <Text style={[styles.cardName, s.action === 'inspect' && { fontWeight: '500' }]}>{displayItemName(s.item.name)}</Text>
              <Text style={[styles.cardDue, s.status === 'overdue' && { color: colors.overdue }]}>{s.overdueLine}</Text>
            </View>
            {s.kmRemaining != null && (
              <Text style={[styles.cardKm, { color: section.accent }]}>
                {fmt(currentKm + s.kmRemaining)} {t('common.km')}
              </Text>
            )}
          </Pressable>
        )}
        ListEmptyComponent={
          <View style={styles.emptyWrap}>
            {loading
              ? <ActivityIndicator color={colors.orange} size="large" />
              : <Text style={styles.empty}>{t('upcoming.allClear')}</Text>
            }
          </View>
        }
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  actionTag: { ...typography.label, fontSize: 10, letterSpacing: tracking(0.4), marginBottom: 2 },
  container: { flex: 1, backgroundColor: colors.background },
  center:    { justifyContent: 'center', alignItems: 'center' },
  list:      { paddingBottom: spacing.xxl },

  header: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
    paddingBottom: spacing.md,
  },
  label: { ...typography.label, color: colors.orange, letterSpacing: tracking(1.5) },
  title: { ...typography.title, color: colors.text, marginTop: 4, marginBottom: spacing.md },

  meterRow: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: spacing.md,
  },
  meterBlock: { flex: 1, alignItems: 'center' },
  meterDivider: { width: 1, backgroundColor: colors.border },
  meterValue: { ...typography.mono, color: colors.text, fontSize: 18, fontWeight: '700' },
  meterLabel: { ...typography.label, color: colors.textMuted, fontSize: 10, marginTop: 2 },

  sectionWrap: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.xl,
    paddingBottom: spacing.sm,
  },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: 4 },
  sectionDot:   { width: 6, height: 6, borderRadius: 3 },
  sectionTitle: { ...typography.label, fontSize: 11, letterSpacing: tracking(1), flex: 1 },
  sectionCount: {
    ...typography.label,
    fontSize: 11,
    color: colors.textMuted,
    backgroundColor: colors.surface,
    borderRadius: radii.pill,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  sectionSub: { ...typography.body, color: colors.textMuted, fontSize: 12 },

  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    borderStartWidth: 3,
    padding: spacing.md,
    marginHorizontal: spacing.lg,
    marginBottom: spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  cardLeft:  { flex: 1 },
  cardName:  { ...typography.body, color: colors.text, fontWeight: '600', fontSize: 15 },
  cardDue:   { ...typography.body, color: colors.textMuted, fontSize: 12, marginTop: 3 },
  cardKm:    { ...typography.mono, fontSize: 13, fontWeight: '700', marginLeft: spacing.sm },

  emptyWrap: { paddingTop: spacing.xxl, paddingHorizontal: spacing.lg },
  empty:     { ...typography.body, color: colors.textMuted, textAlign: 'center' },
});
