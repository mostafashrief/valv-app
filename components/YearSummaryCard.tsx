import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { supabase } from '../lib/supabase';
import { getItemAction } from '../lib/maintenance';
import type { Car } from '../lib/car-context';
import { BackChevron } from './Icon';
import { PartIcon } from './PartIcon';
import { colors, radii, spacing, typography } from '../constants/theme';

/** Home: what this car cost this year and which parts were changed. Opens Records. */
export function YearSummaryCard({ car, onLogPast }: { car: Car; onLogPast: () => void }) {
  const { t } = useTranslation();
  const year = new Date().getFullYear();
  const [data, setData] = useState<{ spent: number; parts: string[]; any: boolean } | null>(null);

  useEffect(() => {
    let live = true;
    supabase
      .from('service_logs')
      .select('cost_egp, done_at, maintenance_items(name)')
      .eq('car_id', car.id)
      .order('done_at', { ascending: false })
      .then(({ data: rows }) => {
        if (!live || !rows) return;
        const mine = rows.filter((r: any) => String(r.done_at).startsWith(String(year)));
        setData({
          spent: mine.reduce((s: number, r: any) => s + Number(r.cost_egp ?? 0), 0),
          parts: mine.map((r: any) => r.maintenance_items?.name).filter((n: any): n is string => !!n && getItemAction(n) === 'replace'),
          any: rows.length > 0,
        });
      });
    return () => { live = false; };
  }, [car, year]);

  if (!data) return null;
  return (
    <View style={styles.card}>
      {data.any ? (
        <Pressable onPress={() => router.push('/(tabs)/records')} accessibilityRole="button">
          <View style={styles.top}>
            <View style={{ flex: 1.4 }}>
              <Text style={styles.label}>{t('summary.spent', { year })}</Text>
              <Text style={styles.amount} numberOfLines={1} adjustsFontSizeToFit>{t('common.egp', { amount: Math.round(data.spent).toLocaleString('en-US') })}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>{t('summary.parts')}</Text>
              <Text style={styles.amount}>{data.parts.length}</Text>
            </View>
            <View style={{ transform: [{ scaleX: -1 }] }}><BackChevron size={18} color={colors.textMuted} /></View>
          </View>
          {data.parts.length > 0 && (
            <View style={styles.icons}>
              {data.parts.slice(0, 6).map((n, i) => <PartIcon key={`${n}${i}`} name={n} size={40} />)}
              {data.parts.length > 6 && <Text style={styles.more}>+{data.parts.length - 6}</Text>}
            </View>
          )}
        </Pressable>
      ) : (
        <Text style={styles.empty}>{t('summary.empty')}</Text>
      )}
      <Pressable style={styles.btn} onPress={onLogPast} accessibilityRole="button">
        <Text style={styles.btnText}>{t('log.addPast')}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderRadius: radii.lg, padding: spacing.lg, marginBottom: spacing.lg, gap: spacing.md },
  top: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  label: { ...typography.body, color: colors.textMuted, fontSize: 13 },
  amount: { ...typography.title, color: colors.text, fontSize: 21, marginTop: 2 },
  icons: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.md },
  more: { ...typography.body, color: colors.textMuted },
  empty: { ...typography.body, color: colors.text, lineHeight: 21 },
  btn: { minHeight: 44, borderRadius: radii.pill, borderWidth: 1.5, borderColor: colors.orange, alignItems: 'center', justifyContent: 'center' },
  btnText: { ...typography.button, color: colors.orange, fontSize: 15 },
});
