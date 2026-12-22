import React, { useRef } from 'react';
import { Platform, StyleSheet, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import i18n from '../lib/i18n';
import { toLatinDigits } from '../lib/numbers';
import { colors, numberFont, radii, spacing } from '../constants/theme';

export interface DateParts { d: string; m: string; y: string }

export function toParts(date = new Date()): DateParts {
  return { d: String(date.getDate()), m: String(date.getMonth() + 1), y: String(date.getFullYear()) };
}

export const EMPTY_DATE: DateParts = { d: '', m: '', y: '' };

/** 'YYYY-MM-DD', or null when it isn't a real date. Day (or day and month) can be left empty: the 1st. */
export function toIsoDate(p: DateParts): string | null {
  if (p.d && !p.m) return null;
  const [d, m, y] = [p.d || '1', p.m || '1', p.y].map((v) => parseInt(v, 10));
  if (![d, m, y].every(Number.isFinite) || y < 1980) return null;
  const date = new Date(Date.UTC(y, m - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return null;
  return date.toISOString().split('T')[0];
}

/** '2026-03-01…' -> the three boxes. Anything unreadable -> empty boxes. */
export function isoToParts(iso?: string | null): DateParts {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso ?? '');
  return m ? { d: String(+m[3]), m: String(+m[2]), y: m[1] } : EMPTY_DATE;
}

export function formatDate(iso: string): string {
  // iPhones ignore the "-latn" part and write ٢٢, while every other number in the app is 22.
  return toLatinDigits(new Date(iso).toLocaleDateString(i18n.language?.startsWith('ar') ? 'ar-EG-u-nu-latn' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric' }));
}

/** Day / month / year on the number pad; jumps to the next box when one is full. */
export function DateFields({ value, onChange }: { value: DateParts; onChange: (v: DateParts) => void }) {
  const { t } = useTranslation();
  const month = useRef<TextInput>(null);
  const year = useRef<TextInput>(null);
  const digits = (v: string) => toLatinDigits(v).replace(/\D/g, '');
  const common = { style: styles.box, keyboardType: 'number-pad' as const, selectTextOnFocus: true, placeholderTextColor: colors.steel };
  return (
    <View style={styles.row}>
      <TextInput {...common} value={value.d} maxLength={2} placeholder={t('log.day')} accessibilityLabel={t('log.day')}
        onChangeText={(v) => { const d = digits(v); onChange({ ...value, d }); if (d.length === 2) month.current?.focus(); }} />
      <TextInput {...common} ref={month} value={value.m} maxLength={2} placeholder={t('log.month')} accessibilityLabel={t('log.month')}
        onChangeText={(v) => { const m = digits(v); onChange({ ...value, m }); if (m.length === 2) year.current?.focus(); }} />
      <TextInput {...common} ref={year} style={[styles.box, { flex: 1.6 }]} value={value.y} maxLength={4} placeholder={t('log.year')} accessibilityLabel={t('log.year')}
        onChangeText={(v) => onChange({ ...value, y: digits(v) })} />
    </View>
  );
}

const styles = StyleSheet.create({
  // Dates read day / month / year in both languages.
  row: { flexDirection: 'row', gap: spacing.sm, ...(Platform.OS === 'web' ? null : { direction: 'ltr' as const }) },
  box: {
    flex: 1, minWidth: 0, textAlign: 'center', backgroundColor: colors.background, color: colors.text, borderRadius: radii.md,
    borderWidth: 1.5, borderColor: colors.border, paddingVertical: 12, fontSize: 18, fontFamily: numberFont,
  },
});
