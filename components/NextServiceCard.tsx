import React, { useEffect, useMemo, useState } from 'react';
import { track } from '../lib/analytics';
import {
  View, Text, StyleSheet, Pressable, Modal, TextInput, KeyboardAvoidingView, Platform, Alert,
} from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { supabase } from '../lib/supabase';
import { displayItemName } from '../lib/itemNames';
import { parseUserInt, toLatinDigits } from '../lib/numbers';
import type { MaintenanceItemStatus } from '../lib/maintenance';
import type { Car } from '../lib/car-context';
import { Button } from './Button';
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
  const [km, setKm] = useState('');
  const [cost, setCost] = useState('');
  const [saving, setSaving] = useState(false);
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
    ? new Date(Date.now() + ((nextKm - currentKm) / kmPerDay) * 86_400_000)
        .toLocaleDateString(i18n.language?.startsWith('ar') ? 'ar-EG' : 'en-GB', { month: 'long', year: 'numeric' })
    : null;

  const openLog = () => { setKm(String(currentKm)); setCost(''); setLogOpen(true); };

  // Logs every item in the card as done at once (that's how a garage visit works).
  const saveLog = async () => {
    const doneKm = parseUserInt(km);
    const total = cost ? parseFloat(toLatinDigits(cost).replace(/[,\s]/g, '')) : null;
    if (Number.isNaN(doneKm) || doneKm < 0) { Alert.alert(t('home.mileageInvalid')); return; }
    if (total != null && (Number.isNaN(total) || total < 0)) { Alert.alert(t('itemDetail.invalidCost')); return; }
    setSaving(true);
    const today = new Date().toISOString().split('T')[0];
    const rows = items.map((s, i) => ({
      car_id: car.id,
      item_id: s.item.id,
      done_at_km: doneKm,
      done_at: today,
      // Total goes on the first item; Records sums by service, so the visit total is right.
      cost_egp: i === 0 ? total : null,
      notes: null,
      receipt_url: null,
    }));
    const { error: logErr } = await supabase.from('service_logs').insert(rows);
    if (logErr) { setSaving(false); Alert.alert(t('errors.generic'), logErr.message); return; }
    const { error: itemErr } = await supabase.from('maintenance_items')
      .update({ last_done_at_km: doneKm, last_done_at: new Date().toISOString() })
      .in('id', items.map((s) => s.item.id));
    if (doneKm > currentKm) {
      await supabase.from('cars').update({ current_mileage_km: doneKm, mileage_updated_at: new Date().toISOString() }).eq('id', car.id);
    }
    setSaving(false);
    if (itemErr) { Alert.alert(t('errors.generic'), itemErr.message); return; }
    track('service_logged', { via: 'next_card', items: items.length, has_cost: total != null });
    setLogOpen(false);
    onChanged();
  };

  const overdue = mode === 'overdue';
  const accent = overdue ? colors.overdue : colors.orange;

  return (
    <View style={[styles.card, { borderLeftColor: accent }]}>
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
        {items.slice(0, 5).map((s) => (
          <Pressable key={s.item.id} onPress={() => router.push(`/item/${s.item.id}`)} style={styles.row}>
            <View style={[styles.dot, { backgroundColor: accent }]} />
            <Text style={styles.item}>{displayItemName(s.item.name)}</Text>
          </Pressable>
        ))}
        {items.length > 5 && <Text style={styles.sub}>{t('reveal.more', { count: items.length - 5 })}</Text>}
      </View>
      {lastCost != null && (
        <Text style={styles.sub}>{t('next.lastPaid', { amount: fmt(Math.round(lastCost)) })}</Text>
      )}
      <Pressable style={[styles.cta, { backgroundColor: accent }]} onPress={openLog}>
        <Text style={styles.ctaText}>{t('next.logAll')}</Text>
      </Pressable>

      <Modal visible={logOpen} transparent animationType="slide">
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.overlay}>
          <View style={styles.sheet}>
            <Text style={styles.sheetTitle}>{t('next.logTitle')}</Text>
            <Text style={styles.sub}>{t('next.logSub', { count: items.length })}</Text>
            <Text style={styles.fieldLabel}>{t('next.kmLabel')}</Text>
            <TextInput style={styles.input} value={km} onChangeText={setKm} keyboardType="number-pad" placeholderTextColor={colors.steel} />
            <Text style={styles.fieldLabel}>{t('next.costLabel')}</Text>
            <TextInput style={styles.input} value={cost} onChangeText={setCost} keyboardType="decimal-pad" placeholder={t('next.costPlaceholder')} placeholderTextColor={colors.steel} />
            <Button label={t('common.save')} onPress={saveLog} loading={saving} />
            <Button label={t('common.cancel')} variant="ghost" onPress={() => setLogOpen(false)} />
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface, borderRadius: radii.lg, padding: spacing.lg,
    borderLeftWidth: 4, marginHorizontal: spacing.lg, marginBottom: spacing.md,
  },
  label: { ...typography.label },
  km: { ...typography.title, color: colors.text, fontSize: 32, marginTop: 4 },
  sub: { ...typography.body, color: colors.textMuted, fontSize: 14, marginTop: 2 },
  list: { marginVertical: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: 4 },
  dot: { width: 6, height: 6, borderRadius: 3 },
  item: { ...typography.body, color: colors.text },
  cta: { marginTop: spacing.md, borderRadius: radii.pill, paddingVertical: 12, alignItems: 'center' },
  ctaText: { ...typography.button, color: colors.engineBlack },
  overlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: '#000a' },
  sheet: { backgroundColor: colors.background, padding: spacing.lg, borderTopLeftRadius: radii.lg, borderTopRightRadius: radii.lg, gap: spacing.sm },
  sheetTitle: { ...typography.title, color: colors.text, fontSize: 22 },
  fieldLabel: { ...typography.label, color: colors.textMuted, marginTop: spacing.sm },
  input: { backgroundColor: colors.surface, color: colors.text, borderRadius: radii.md, padding: spacing.md, fontSize: 18 },
});
