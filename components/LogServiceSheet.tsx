import React, { useEffect, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { supabase } from '../lib/supabase';
import { track } from '../lib/analytics';
import { displayItemName } from '../lib/itemNames';
import { getItemAction } from '../lib/maintenance';
import { parseUserInt, toLatinDigits } from '../lib/numbers';
import type { Car } from '../lib/car-context';
import { Button } from './Button';
import { DateFields, EMPTY_DATE, toIsoDate, toParts, type DateParts } from './DateFields';
import { Icon } from './Icon';
import { KeyboardSheet } from './KeyboardScreen';
import { PartIcon } from './PartIcon';
import { colors, radii, spacing, typography } from '../constants/theme';

export interface LoggableItem { id: string; name: string }

/**
 * One form for every garage visit, today's or a past one: tap the parts that were done,
 * then km, date and the total paid. Used by Home ("Log this service") and Records.
 */
export function LogServiceSheet({ visible, onClose, onSaved, car, items, preselected = [], via }: {
  visible: boolean;
  onClose: () => void;
  onSaved: () => void;
  car: Car;
  items: LoggableItem[];
  preselected?: string[];
  via: 'next_card' | 'home' | 'records';
}) {
  const { t } = useTranslation();
  const [picked, setPicked] = useState<string[]>([]);
  const [km, setKm] = useState('');
  const [date, setDate] = useState<DateParts>(toParts());
  const [cost, setCost] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setPicked(preselected);
    setKm(preselected.length ? String(car.current_mileage_km) : '');
    // "Log this service" is today; a past one must not silently get today's date.
    setDate(preselected.length ? toParts() : EMPTY_DATE);
    setCost('');
  }, [visible]);

  // Picked ones first, then parts that get changed, then checks.
  const sorted = [...items].sort((a, b) =>
    Number(preselected.includes(b.id)) - Number(preselected.includes(a.id))
    || Number(getItemAction(a.name) === 'inspect') - Number(getItemAction(b.name) === 'inspect'));

  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));

  const save = async () => {
    if (!picked.length) { Alert.alert(t('log.pickOne')); return; }
    const doneKm = parseUserInt(km);
    if (Number.isNaN(doneKm) || doneKm < 0) { Alert.alert(t('home.mileageInvalid')); return; }
    const iso = toIsoDate(date);
    if (!iso) { Alert.alert(t('itemDetail.invalidDate')); return; }
    if (new Date(iso).getTime() > Date.now() + 86_400_000) { Alert.alert(t('itemDetail.futureDate')); return; }
    const total = cost ? parseFloat(toLatinDigits(cost).replace(/[,\s٬]/g, '').replace('٫', '.')) : null;
    if (total != null && (Number.isNaN(total) || total < 0)) { Alert.alert(t('itemDetail.invalidCost')); return; }

    setSaving(true);
    const { error } = await supabase.from('service_logs').insert(picked.map((id, i) => ({
      car_id: car.id,
      item_id: id,
      done_at_km: doneKm,
      done_at: iso,
      // The visit total sits on the first part, so sums are right.
      cost_egp: i === 0 ? total : null,
      notes: null,
      receipt_url: null,
    })));
    if (error) { setSaving(false); Alert.alert(t('errors.generic'), error.message); return; }

    // A past service must never pull a part's countdown backwards.
    const { error: itemErr } = await supabase.from('maintenance_items')
      .update({ last_done_at_km: doneKm, last_done_at: new Date(iso).toISOString() })
      .in('id', picked)
      .or(`last_done_at_km.is.null,last_done_at_km.lte.${doneKm}`);
    if (doneKm > car.current_mileage_km) {
      const now = new Date().toISOString();
      await supabase.from('cars').update({ current_mileage_km: doneKm, mileage_updated_at: now }).eq('id', car.id);
    }
    setSaving(false);
    if (itemErr) { Alert.alert(t('errors.generic'), itemErr.message); return; }
    track('service_logged', { via, items: picked.length, has_cost: total != null });
    onClose();
    onSaved();
  };

  return (
    <KeyboardSheet
      visible={visible}
      onClose={onClose}
      title={preselected.length ? t('next.logTitle') : t('log.title')}
      subtitle={preselected.length ? undefined : t('log.sub')}
      footer={
        <>
          <Button label={t('common.cancel')} variant="ghost" onPress={onClose} style={{ flex: 1 }} />
          <Button label={t('common.save')} onPress={save} loading={saving} style={{ flex: 2 }} />
        </>
      }
    >
      <Text style={styles.label}>{t('log.what')}</Text>
      <View style={styles.grid}>
        {sorted.map((i) => {
          const on = picked.includes(i.id);
          return (
            <Pressable
              key={i.id}
              style={[styles.part, on && styles.partOn]}
              onPress={() => toggle(i.id)}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: on }}
            >
              <PartIcon name={i.name} size={34} bare />
              <Text style={styles.partText} numberOfLines={2}>{displayItemName(i.name)}</Text>
              {on && <Icon name="check" size={16} color={colors.orange} />}
            </Pressable>
          );
        })}
      </View>
      <Text style={styles.label}>{t('next.kmLabel')}</Text>
      <TextInput
        style={styles.input} value={km} onChangeText={setKm} keyboardType="number-pad" maxLength={9}
        placeholder={t('log.kmPlaceholder')} placeholderTextColor={colors.steel}
      />
      <Text style={styles.label}>{t('log.date')}</Text>
      <DateFields value={date} onChange={setDate} />
      {!preselected.length && <Text style={styles.hint}>{t('log.dateHint')}</Text>}
      <Text style={styles.label}>{t('next.costLabel')}</Text>
      <TextInput
        style={styles.input} value={cost} onChangeText={setCost} keyboardType="decimal-pad" maxLength={12}
        placeholder={t('next.costPlaceholder')} placeholderTextColor={colors.steel}
      />
    </KeyboardSheet>
  );
}

const styles = StyleSheet.create({
  label: { ...typography.body, color: colors.textMuted, fontSize: 14, marginTop: spacing.md, marginBottom: spacing.sm },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: spacing.sm },
  part: {
    width: '48.7%', minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: spacing.sm,
    backgroundColor: colors.background, borderRadius: radii.md, borderWidth: 1.5, borderColor: colors.background,
    paddingHorizontal: spacing.sm, paddingVertical: 6,
  },
  partOn: { borderColor: colors.orange },
  partText: { ...typography.body, color: colors.text, fontSize: 13, lineHeight: 17, flex: 1 },
  hint: { ...typography.body, color: colors.textMuted, fontSize: 12, marginTop: 6 },
  input: {
    backgroundColor: colors.background, color: colors.text, borderRadius: radii.md, borderWidth: 1.5, borderColor: colors.border,
    paddingVertical: 12, paddingHorizontal: spacing.md, fontSize: 18, fontFamily: 'SpaceMono_400Regular',
  },
});
