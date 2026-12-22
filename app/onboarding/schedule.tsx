import React, { useEffect, useMemo, useState } from 'react';
import { BackButton } from '../../components/BackButton';
import { resetTo } from '../../lib/nav';
import { track } from '../../lib/analytics';
import { View, Text, StyleSheet, ScrollView, Pressable, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Button } from '../../components/Button';
import { Icon } from '../../components/Icon';
import { useAuth } from '../../lib/auth-context';
import { useCar } from '../../lib/car-context';
import { useOnboarding } from '../../lib/onboarding-context';
import { PartIcon, byFamiliarity } from '../../components/PartIcon';
import { displayItemName } from '../../lib/itemNames';
import {
  buildSchedule, itemsAtLastService, lastServiceKm, nextService, savePendingCar, setPendingCar,
  type ScheduleItem,
} from '../../lib/schedule';
import { colors, radii, spacing, typography } from '../../constants/theme';

/** The setup screen opens on this many parts, best known first; the rest is one tap away. */
const SHOWN = 12;

const fmt = (n: number) => n.toLocaleString('en-US');

// The "aha" screen: the user sees THEIR schedule before any sign-in or paywall.
// Shows the next service, asks what was done at the last one (unticked = overdue),
// then "Save my schedule" -> sign in (if needed) -> saved.
export default function ScheduleReveal() {
  const { t } = useTranslation();
  const { draft } = useOnboarding();
  const { session } = useAuth();
  const { reloadCars } = useCar();
  const [items, setItems] = useState<ScheduleItem[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [notDone, setNotDone] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);
  const km = draft.mileageKm ?? 0;

  useEffect(() => {
    buildSchedule(draft).then(setItems).catch(() => setLoadError(true));
  }, [draft.brand, draft.model, draft.year, draft.mileageKm, draft.oilRemindKm, draft.transmission]);

  const lastItems = useMemo(() => (items ? itemsAtLastService(items, km) : []), [items, km]);
  const next = useMemo(() => (items ? nextService(items, km) : null), [items, km]);
  const tracked = useMemo(() => [...(items ?? [])].sort((a, b) => byFamiliarity(a.name, b.name)), [items]);
  const sourceLine = useMemo(() => {
    const tags = (items ?? []).map((i) => i.source).filter((s) => s !== 'oil');
    if (tags.some((s) => s.startsWith('manual:'))) return t('home.sourceManual', { brand: draft.brand });
    if (tags.length && tags.every((s) => s === 'estimated')) return t('reveal.sourceEstimated');
    return t('home.sourceOfficial', { brand: draft.brand });
  }, [items, draft.brand, t]);

  // Once per screen visit, when the schedule has loaded.
  const viewed = React.useRef(false);
  useEffect(() => {
    if (!items || viewed.current) return;
    viewed.current = true;
    const tags = items.map((i) => i.source);
    track('schedule_viewed', {
      brand: draft.brand ?? null, model: draft.model ?? null, items: items.length,
      level: tags.some((s) => s.startsWith('manual:')) ? 'manual' : tags.filter((s) => s !== 'oil').every((s) => s === 'estimated') ? 'estimated' : 'official',
      next_in_km: next ? next.km - km : null,
    });
  }, [items]);

  const toggle = (name: string) =>
    setNotDone((prev) => (prev.includes(name) ? prev.filter((n) => n !== name) : [...prev, name]));

  const save = async () => {
    if (!items || !draft.brand || !draft.model || !draft.year) return;
    setSaving(true);
    setSaveError(null);
    await setPendingCar({
      brand: draft.brand, model: draft.model, year: draft.year, mileageKm: km,
      transmission: draft.transmission, timingSystem: draft.timingSystem, vin: draft.vin,
      items, notDone,
    });
    track('schedule_save_tapped', { signed_in: !!session?.user, unticked: notDone.length });
    if (!session?.user) {
      setSaving(false);
      router.push('/auth'); // AuthGate sends them to /onboarding/save after sign-in
      return;
    }
    const res = await savePendingCar(session.user.id);
    setSaving(false);
    if ('error' in res) { setSaveError(res.error); return; }
    track('car_saved', { brand: draft.brand ?? null, model: draft.model ?? null, overdue: notDone.length, additional_car: true });
    await reloadCars();
    resetTo('/(tabs)');
  };

  if (loadError) {
    return (
      <SafeAreaView style={[styles.container, styles.center]}>
        <Text style={styles.muted}>{t('errors.generic')}</Text>
        <Button label={t('common.tryAgain')} variant="secondary" onPress={() => { setLoadError(false); buildSchedule(draft).then(setItems).catch(() => setLoadError(true)); }} />
      </SafeAreaView>
    );
  }
  if (!items) {
    return (
      <SafeAreaView style={[styles.container, styles.center]}>
        <ActivityIndicator color={colors.orange} size="large" />
        <Text style={[styles.muted, { marginTop: spacing.md }]}>{t('reveal.loading')}</Text>
      </SafeAreaView>
    );
  }

  const overdue = notDone.length;

  return (
    <SafeAreaView style={styles.container}>
      <BackButton />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <Text style={styles.kicker}>{t('reveal.kicker')}</Text>
        <Text style={styles.title}>{draft.brand} {draft.model}</Text>
        <Text style={styles.muted}>{draft.year} · {fmt(km)} {t('common.km')} · {sourceLine}</Text>

        {next && (
          <View style={styles.nextCard}>
            <Text style={styles.nextLabel}>{t('reveal.nextService')}</Text>
            <Text style={styles.nextKm}>{fmt(next.km)} {t('common.km')}</Text>
            <Text style={styles.nextIn}>{t('reveal.inKm', { km: fmt(next.km - km) })}</Text>
            {next.items.slice(0, 6).map((i) => (
              <View key={i.name} style={styles.nextRow}>
                <PartIcon name={i.name} size={32} bare />
                <Text style={styles.nextItem}>{displayItemName(i.name)}</Text>
              </View>
            ))}
            {next.items.length > 6 && <Text style={styles.muted}>{t('reveal.more', { count: next.items.length - 6 })}</Text>}
          </View>
        )}

        {/* Everything we track, before the question about the last service: that list only holds what
            was due then, and it read as "the app doesn't track my battery". */}
        {items.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>{t('reveal.tracked', { count: items.length })}</Text>
            <View style={styles.grid}>
              {(showAll ? tracked : tracked.slice(0, SHOWN)).map((i) => (
                <View key={i.name} style={styles.part}>
                  <PartIcon name={i.name} size={30} bare />
                  <Text style={styles.partText} numberOfLines={2}>{displayItemName(i.name)}</Text>
                </View>
              ))}
            </View>
            {!showAll && tracked.length > SHOWN && (
              <Pressable onPress={() => setShowAll(true)} style={styles.showAll} accessibilityRole="button">
                <Text style={styles.showAllText}>{t('reveal.showAll', { count: tracked.length })}</Text>
              </Pressable>
            )}
          </View>
        )}

        {lastItems.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>{t('reveal.lastTitle', { km: fmt(lastServiceKm(km)) })}</Text>
            <Text style={styles.muted}>{t('reveal.lastSub')}</Text>
            {lastItems.map((i) => {
              const done = !notDone.includes(i.name);
              return (
                <Pressable key={i.name} style={styles.checkRow} onPress={() => toggle(i.name)}>
                  <View style={[styles.box, done && styles.boxOn]}>
                    {done && <Icon name="check" size={14} color={colors.engineBlack} />}
                  </View>
                  <Text style={[styles.checkText, !done && { color: colors.overdue }]}>{displayItemName(i.name)}</Text>
                </Pressable>
              );
            })}
            {overdue > 0 && (
              <View style={styles.overdueChip}>
                <Text style={styles.overdueText}>{t('reveal.overdue', { count: overdue })}</Text>
              </View>
            )}
          </View>
        )}

        {items.length === 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>{t('reveal.emptyTitle')}</Text>
            <Text style={styles.muted}>{t('reveal.emptySub')}</Text>
          </View>
        )}
        {saveError ? <Text style={styles.error}>{saveError}</Text> : null}
      </ScrollView>

      <View style={styles.footer}>
        {items.length === 0 ? (
          <Button label={t('setup.suggestIt')} onPress={() => router.push('/onboarding/suggest')} />
        ) : (
          <>
            <Button label={session ? t('reveal.saveToGarage') : t('reveal.save')} onPress={save} loading={saving} />
            {!session && <Text style={styles.hint}>{t('reveal.saveHint')}</Text>}
          </>
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  center: { justifyContent: 'center', alignItems: 'center', padding: spacing.lg, gap: spacing.md },
  scroll: { padding: spacing.lg, paddingBottom: spacing.xl },
  kicker: { ...typography.label, color: colors.orange, marginBottom: spacing.xs },
  title: { ...typography.title, color: colors.text },
  muted: { ...typography.body, color: colors.textMuted, fontSize: 14, marginTop: 2 },
  nextCard: {
    marginTop: spacing.lg, backgroundColor: colors.surface, borderRadius: radii.lg,
    padding: spacing.lg, borderStartWidth: 4, borderStartColor: colors.orange,
  },
  nextLabel: { ...typography.label, color: colors.textMuted },
  nextKm: { ...typography.title, color: colors.text, fontSize: 34, marginTop: 4 },
  nextIn: { ...typography.body, color: colors.orange, marginBottom: spacing.md },
  nextRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: 3 },
  nextItem: { ...typography.body, color: colors.text },
  section: { marginTop: spacing.xl },
  sectionTitle: { ...typography.body, color: colors.text, fontSize: 17, fontFamily: 'SpaceGrotesk_600SemiBold' },
  checkRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.sm },
  box: { width: 24, height: 24, borderRadius: 6, borderWidth: 2, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  boxOn: { backgroundColor: colors.healthy, borderColor: colors.healthy },
  checkText: { ...typography.body, color: colors.text, flex: 1 },
  overdueChip: { alignSelf: 'flex-start', marginTop: spacing.sm, backgroundColor: colors.overdue + '22', borderRadius: radii.pill, paddingVertical: 4, paddingHorizontal: 12 },
  overdueText: { ...typography.label, color: colors.overdue, fontSize: 12 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: spacing.sm, marginTop: spacing.md },
  part: {
    width: '48.7%', minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: spacing.sm,
    backgroundColor: colors.surface, borderRadius: radii.md, paddingHorizontal: spacing.sm, paddingVertical: 6,
  },
  partText: { ...typography.body, color: colors.text, fontSize: 13, lineHeight: 17, flex: 1 },
  showAll: { minHeight: 44, justifyContent: 'center', alignItems: 'center', marginTop: spacing.xs },
  showAllText: { ...typography.button, color: colors.orange, fontSize: 14 },
  error: { ...typography.body, color: colors.overdue, marginTop: spacing.md },
  footer: { paddingHorizontal: spacing.lg, paddingBottom: spacing.lg, gap: spacing.sm },
  hint: { ...typography.body, color: colors.textMuted, fontSize: 13, textAlign: 'center' },
});
