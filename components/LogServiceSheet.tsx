import React, { useEffect, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { supabase } from '../lib/supabase';
import { track } from '../lib/analytics';
import { displayItemName } from '../lib/itemNames';
import { getItemAction } from '../lib/maintenance';
import { applyLatestRecords } from '../lib/service-records';
import type { Car } from '../lib/car-context';
import { Button } from './Button';
import { toParts } from './DateFields';
import { Icon } from './Icon';
import { KeyboardSheet } from './KeyboardScreen';
import { PartIcon } from './PartIcon';
import { EMPTY_SERVICE, ServiceFields, readService, type ServiceDraft } from './ServiceFields';
import { colors, radii, spacing, typography } from '../constants/theme';

export interface LoggableItem { id: string; name: string }

/**
 * One form for every garage visit, today's or a past one: tap the parts that were done,
 * then the details. Used by Home ("Log this service") and Records.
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
  const [draft, setDraft] = useState<ServiceDraft>(EMPTY_SERVICE);
  const [reading, setReading] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setPicked(preselected);
    // "Log this service" is today; a past one must not silently get today's date.
    setDraft(preselected.length ? { ...EMPTY_SERVICE, km: String(car.current_mileage_km), date: toParts() } : EMPTY_SERVICE);
  }, [visible]);

  // Picked ones first, then parts that get changed, then checks.
  const sorted = [...items].sort((a, b) =>
    Number(preselected.includes(b.id)) - Number(preselected.includes(a.id))
    || Number(getItemAction(a.name) === 'inspect') - Number(getItemAction(b.name) === 'inspect'));

  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));

  const save = async () => {
    if (!picked.length) { Alert.alert(t('log.pickOne')); return; }
    const details = readService(draft, t, true);
    if (!details) return;
    const doneKm = details.done_at_km!;

    setSaving(true);
    const { error } = await supabase.from('service_logs').insert(picked.map((id, i) => ({
      car_id: car.id,
      item_id: id,
      ...details,
      // The visit total sits on the first part, so sums are right.
      cost_egp: i === 0 ? details.cost_egp : null,
    })));
    if (error) { setSaving(false); Alert.alert(t('errors.generic'), error.message); return; }

    const itemErr = await applyLatestRecords(picked, car.current_mileage_km);
    if (doneKm > car.current_mileage_km) {
      const now = new Date().toISOString();
      await supabase.from('cars').update({ current_mileage_km: doneKm, mileage_updated_at: now }).eq('id', car.id);
    }
    setSaving(false);
    if (itemErr) { Alert.alert(t('errors.generic'), itemErr); return; }
    track('service_logged', { via, items: picked.length, has_cost: details.cost_egp != null, has_receipt: !!details.receipt_url, has_workshop: !!details.workshop });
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
          <Button label={t('common.save')} onPress={save} loading={saving || reading} style={{ flex: 2 }} />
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
      <View style={{ height: spacing.md }} />
      <ServiceFields
        value={draft}
        onChange={(patch) => setDraft((d) => ({ ...d, ...patch }))}
        onBusy={setReading}
        names={items.filter((i) => picked.includes(i.id)).map((i) => i.name)}
        carId={car.id}
        past={!preselected.length}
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
});
