import React, { useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Button } from '../../components/Button';
import { useAuth } from '../../lib/auth-context';
import { useCar } from '../../lib/car-context';
import { OIL_DEFAULT_REMIND_KM, OIL_SOURCE, gradeForUnsure, isEngineOilItem } from '../../lib/oil';
import { useOnboarding } from '../../lib/onboarding-context';
import { useQuiz } from '../../lib/quiz-context';
import { supabase } from '../../lib/supabase';
import { setPendingItems } from '../../lib/pending-items';
import { requestNotificationPermission } from '../../lib/notifications';
import { colors, radii, spacing, typography } from '../../constants/theme';
import { Icon, CarIcon } from '../../components/Icon';

const TIMING_BELT_NAMES = ['timing belt', 'coolant pump drive belt'];
const DSG_NAMES   = ['dsg fluid', 's-tronic fluid', 'edc fluid'];
const CVT_NAMES   = ['cvt fluid', 'cvt oil'];
const AT_NAMES    = ['transmission fluid (at)'];
const MANUAL_NAMES = ['gearbox oil', 'manual transmission oil'];

// Item badge: official rows show "<Brand> official", manual-based rows
// "Based on <Brand> manual", estimates "Estimate" (see sourceBadge on Home).
function scheduleSourceTag(dataSource: string | null | undefined, brand: string): string {
  if (dataSource === 'manufacturer_manual') return `manual:${brand}`;
  if (dataSource === 'estimated') return 'estimated';
  return brand;
}

function filterItem(name: string, transmission: string, timingSystem: string): boolean {
  const n = name.toLowerCase();
  // Unknown timing keeps the belt item (a needless reminder beats a snapped belt).
  if (TIMING_BELT_NAMES.some((t) => n.includes(t))) return timingSystem !== 'chain';
  if (DSG_NAMES.some((t) => n.includes(t)))         return transmission === 'dsg';
  if (CVT_NAMES.some((t) => n.includes(t)))         return transmission === 'cvt';
  if (AT_NAMES.some((t) => n.includes(t)))          return transmission === 'automatic';
  if (MANUAL_NAMES.some((t) => n.includes(t)))      return transmission === 'manual';
  return true;
}

export default function DoneStep() {
  const { t } = useTranslation();
  const { draft } = useOnboarding();
  const { session } = useAuth();
  const { setActiveCar } = useCar();
  const { draft: quizDraft } = useQuiz();
  const isInitialQuiz = !!quizDraft.firstName;
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleFinish = async () => {
    if (!session?.user || !draft.brand || !draft.model || !draft.year) {
      router.replace('/(tabs)');
      return;
    }

    setLoading(true);
    setError(null);

    const { data: car, error: carError } = await supabase
      .from('cars')
      .insert({
        user_id: session.user.id,
        brand: draft.brand,
        model: draft.model,
        year: draft.year,
        current_mileage_km: draft.mileageKm ?? 0,
        transmission: draft.transmission ?? null,
        timing_system: draft.timingSystem ?? null,
      })
      .select()
      .single();

    if (carError || !car) {
      setLoading(false);
      setError(carError?.message ?? t('errors.generic'));
      return;
    }

    await setActiveCar(car as any);

    const { data: schedule } = await supabase
      .from('maintenance_schedules')
      .select('*')
      .eq('brand', draft.brand)
      .or(`model.eq.${draft.model},model.is.null`)
      .or('engine_type.eq.petrol,engine_type.is.null');

    const items = (schedule ?? [])
      .filter((s) =>
        (s.year_from == null || s.year_from <= draft.year!) &&
        (s.year_to   == null || s.year_to   >= draft.year!)
      )
      .filter((s) => filterItem(s.name, draft.transmission ?? 'automatic', draft.timingSystem ?? 'unknown'));

    const currentKm = draft.mileageKm ?? 0;
    const now = new Date().toISOString();
    const lastCheckpoint = (km: number) => Math.floor(currentKm / km) * km;

    const oilKm = draft.oilRemindKm ?? OIL_DEFAULT_REMIND_KM[gradeForUnsure(currentKm)];
    const itemsToInsert = items.map((s) => {
      const oil = isEngineOilItem(s.name);
      const intervalKm = oil ? oilKm : s.interval_km;
      return {
      car_id: car.id,
      name: s.name,
      interval_km: intervalKm ?? null,
      interval_days: s.interval_days ?? null,
      last_done_at_km: intervalKm ? lastCheckpoint(intervalKm) : null,
      last_done_at: s.interval_days ? now : null,
      source: oil ? OIL_SOURCE : scheduleSourceTag(s.data_source, draft.brand as string),
    };
    });

    setLoading(false);
    setPendingItems(itemsToInsert as any, currentKm);
    // Ask for notifications now: the user has just seen their schedule load,
    // so "we'll remind you before your next service" makes sense.
    await requestNotificationPermission().catch(() => false);
    router.replace(isInitialQuiz ? '/quiz/records' : '/onboarding/services');
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.content}>
        {/* Car identity */}
        <View style={styles.carBadge}>
          <CarIcon name="car-outline" size={40} color={colors.orange} />
        </View>
        <Text style={styles.carBrand}>{draft.brand}</Text>
        <Text style={styles.carModel}>{draft.model} · {draft.year}</Text>
        <Text style={styles.mileage}>{draft.mileageKm?.toLocaleString()} km</Text>

        {/* What's ready */}
        <View style={styles.readyCard}>
          <View style={styles.readyRow}>
            <Icon name="check" size={16} color={colors.healthy} />
            <Text style={styles.readyText}>{t('setup.doneSchedule')}</Text>
          </View>
          <View style={styles.readyRow}>
            <Icon name="check" size={16} color={colors.healthy} />
            <Text style={styles.readyText}>{t('setup.doneIntervals')}</Text>
          </View>
          <View style={styles.readyRow}>
            <Icon name="check" size={16} color={colors.healthy} />
            <Text style={styles.readyText}>{t('setup.doneReminders')}</Text>
          </View>
        </View>

        {error ? <Text style={styles.error}>{error}</Text> : null}
      </View>

      <View style={styles.footer}>
        <Button label={loading ? t('setup.settingUp') : t('setup.openPlan')} onPress={handleFinish} loading={loading} />
        <Text style={styles.hint}>{t('setup.doneHistory')}</Text>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background, justifyContent: 'space-between' },
  content: { flex: 1, justifyContent: 'center', paddingHorizontal: spacing.lg, alignItems: 'center' },

  carBadge: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: colors.orange + '20',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.md,
  },
  carIcon: { fontSize: 36 },

  carBrand: {
    ...typography.label,
    color: colors.orange,
    fontSize: 12,
    marginBottom: 4,
  },
  carModel: {
    ...typography.title,
    color: colors.text,
    fontSize: 24,
    marginBottom: spacing.sm,
  },
  mileage: {
    ...typography.mono,
    color: colors.textMuted,
    fontSize: 18,
    marginBottom: spacing.xl,
  },

  readyCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    padding: spacing.md,
    gap: spacing.sm,
    width: '100%',
  },
  readyRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  readyCheck: { color: colors.healthy, fontSize: 16, fontWeight: '700', width: 24 },
  readyText: { ...typography.body, color: colors.text, fontSize: 14, flex: 1 },

  error: { ...typography.body, color: colors.overdue, marginTop: spacing.md, textAlign: 'center' },
  footer: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xl, gap: spacing.sm },
  hint: { ...typography.label, color: colors.textMuted, textAlign: 'center', fontSize: 12 },
});
