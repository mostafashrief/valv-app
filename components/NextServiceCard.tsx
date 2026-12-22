import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { supabase } from '../lib/supabase';
import { displayItemName } from '../lib/itemNames';
import { toLatinDigits } from '../lib/numbers';
import type { MaintenanceItemStatus } from '../lib/maintenance';
import type { Car } from '../lib/car-context';
import { LogServiceSheet } from './LogServiceSheet';
import { PartIcon } from './PartIcon';
import { colors, radii, spacing, typography } from '../constants/theme';

const fmt = (n: number) => n.toLocaleString('en-US');

// Core feature #2 ("what's next"): one card that answers "what does my car need next,
// when, and what did it cost last time?" + one tap to log the whole service.
export function NextServiceCard({ statuses, car, onChanged }: {
  statuses: MaintenanceItemStatus[];
  car: Car;
  onChanged: () => void;
}) {
  const { t, i18n } = useTranslation();
  const [lastCost, setLastCost] = useState<number | null>(null);
  const [kmPerDay, setKmPerDay] = useState<number | null>(null);
  const [logOpen, setLogOpen] = useState(false);
  const currentKm = car.current_mileage_km;

  const { mode, items, nextKm } = useMemo(() => {
    const overdue = statuses.filter((s) => s.status === 'overdue');
    if (overdue.length) return { mode: 'overdue' as const, items: overdue, nextKm: null };
    const withKm = statuses.filter((s) => s.kmRemaining != null);
    if (!withKm.length) return { mode: 'none' as const, items: [], nextKm: null };
    const due = (s: MaintenanceItemStatus) => currentKm + (s.kmRemaining as number);
    const next = Math.min(...withKm.map(due));
    return { mode: 'next' as const, items: withKm.filter((s) => due(s) === next), nextKm: next };
  }, [statuses, currentKm]);

  const ids = items.map((s) => s.item.id).join(',');

  // What they paid last time for these items (their own data only: no price guesses).
  useEffect(() => {
    if (!items.length) { setLastCost(null); return; }
    supabase
      .from('service_logs')
      .select('item_id, cost_egp, done_at')
      .eq('car_id', car.id)
      .in('item_id', items.map((s) => s.item.id))
      .order('done_at', { ascending: false })
      .then(({ data }) => {
        const seen = new Set<string>();
        let sum = 0; let any = false;
        for (const r of data ?? []) {
          if (seen.has(r.item_id)) continue;
          seen.add(r.item_id);
          if (r.cost_egp != null) { sum += Number(r.cost_egp); any = true; }
        }
        setLastCost(any ? sum : null);
      });
  }, [car.id, ids]);

  // Their driving pace from logged km, to turn "in 6,000 km" into "around March".
  useEffect(() => {
    supabase
      .from('mileage_logs')
      .select('mileage_km, logged_at')
      .eq('car_id', car.id)
      .order('logged_at', { ascending: true })
      .then(({ data }) => {
        if (!data || data.length < 2) { setKmPerDay(null); return; }
        const a = data[0]; const b = data[data.length - 1];
        const days = (new Date(b.logged_at).getTime() - new Date(a.logged_at).getTime()) / 86_400_000;
        const kmDiff = b.mileage_km - a.mileage_km;
        setKmPerDay(days >= 14 && kmDiff > 0 ? kmDiff / days : null);
      });
  }, [car.id, currentKm]);

  if (mode === 'none') return null;

  const eta = nextKm != null && kmPerDay
    ? toLatinDigits(new Date(Date.now() + ((nextKm - currentKm) / kmPerDay) * 86_400_000)
        .toLocaleDateString(i18n.language?.startsWith('ar') ? 'ar-EG-u-nu-latn' : 'en-GB', { month: 'long', year: 'numeric' }))
    : null;

  const overdue = mode === 'overdue';
  const accent = overdue ? colors.overdue : colors.orange;

  return (
    <View style={[styles.card, { borderStartColor: accent }]}>
      <Text style={[styles.label, { color: overdue ? colors.overdue : colors.textMuted }]}>
        {overdue ? t('next.doNow', { count: items.length }) : t('next.title')}
      </Text>
      {!overdue && nextKm != null && (
        <>
          <Text style={styles.km}>{fmt(nextKm)} {t('common.km')}</Text>
          <Text style={[styles.sub, { color: colors.orange }]}>
            {t('next.inKm', { km: fmt(nextKm - currentKm) })}{eta ? ` · ${t('next.around', { when: eta })}` : ''}
          </Text>
        </>
      )}
      <View style={styles.list}>
        {items.slice(0, 6).map((s) => (
          <Pressable key={s.item.id} onPress={() => router.push(`/item/${s.item.id}`)} style={[styles.part, items.length === 1 && { width: '100%' }]} accessibilityRole="button">
            <PartIcon name={s.item.name} size={36} bare />
            <Text style={styles.item} numberOfLines={2}>{displayItemName(s.item.name)}</Text>
          </Pressable>
        ))}
        {items.length > 6 && <Text style={styles.sub}>{t('reveal.more', { count: items.length - 6 })}</Text>}
      </View>
      {lastCost != null && (
        <Text style={styles.sub}>{t('next.lastPaid', { amount: fmt(Math.round(lastCost)) })}</Text>
      )}
      <Pressable style={[styles.cta, { backgroundColor: accent }]} onPress={() => setLogOpen(true)} accessibilityRole="button">
        <Text style={styles.ctaText}>{t('next.logAll')}</Text>
      </Pressable>

      <LogServiceSheet
        visible={logOpen}
        onClose={() => setLogOpen(false)}
        onSaved={onChanged}
        car={car}
        items={statuses.map((s) => ({ id: s.item.id, name: s.item.name }))}
        preselected={items.map((s) => s.item.id)}
        via="next_card"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface, borderRadius: radii.lg, padding: spacing.lg,
    borderStartWidth: 4, marginBottom: spacing.md,
  },
  label: { ...typography.label },
  km: { ...typography.title, color: colors.text, fontSize: 32, marginTop: 4 },
  sub: { ...typography.body, color: colors.textMuted, fontSize: 14, marginTop: 2 },
  list: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: spacing.sm, marginTop: spacing.md, marginBottom: spacing.sm },
  part: {
    width: '48.5%', minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: spacing.sm,
    backgroundColor: colors.background, borderRadius: radii.md, paddingHorizontal: spacing.sm, paddingVertical: 6,
  },
  item: { ...typography.body, color: colors.text, fontSize: 13, lineHeight: 17, flex: 1 },
  cta: { marginTop: spacing.md, borderRadius: radii.pill, paddingVertical: 12, alignItems: 'center' },
  ctaText: { ...typography.button, color: colors.engineBlack },
});
