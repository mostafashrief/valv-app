import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import * as ImagePicker from 'expo-image-picker';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { supabase } from '../lib/supabase';
import { getItemAction } from '../lib/maintenance';
import { isEngineOilItem } from '../lib/oil';
import { parseUserInt, toLatinDigits } from '../lib/numbers';
import { temporaryPhotoUrl } from '../lib/photos';
import { DateFields, EMPTY_DATE, isoToParts, toIsoDate, type DateParts } from './DateFields';
import { Icon } from './Icon';
import { PrivatePhoto } from './PrivatePhoto';
import { colors, inputStart, numberFont, radii, spacing, typography } from '../constants/theme';

/**
 * What we keep about a service, the same in every form: when, how far, how much, where,
 * and which part or oil went in. That is what an owner looks up later (or shows a buyer).
 */
export interface ServiceDraft {
  km: string;
  date: DateParts;
  cost: string;
  workshop: string;
  notes: string;
  receiptPath: string | null; // saved photo, in private storage
}

export const EMPTY_SERVICE: ServiceDraft = { km: '', date: EMPTY_DATE, cost: '', workshop: '', notes: '', receiptPath: null };

export interface ServiceDetails {
  done_at_km: number | null;
  done_at: string;
  cost_egp: number | null;
  workshop: string | null;
  notes: string | null;
  receipt_url: string | null;
}

/** The form as database values, or null after telling the user what to fix. */
export function readService(d: ServiceDraft, t: TFunction, kmRequired: boolean): ServiceDetails | null {
  const km = d.km ? parseUserInt(d.km) : null;
  if (km == null ? kmRequired : Number.isNaN(km) || km < 0) { Alert.alert(t('home.mileageInvalid')); return null; }
  const done_at = toIsoDate(d.date);
  if (!done_at) { Alert.alert(t(d.date.y ? 'itemDetail.invalidDate' : 'log.yearNeeded')); return null; }
  if (new Date(done_at).getTime() > Date.now() + 86_400_000) { Alert.alert(t('itemDetail.futureDate')); return null; }
  const cost = d.cost ? parseFloat(toLatinDigits(d.cost).replace(/[,\s٬]/g, '').replace('٫', '.')) : null;
  if (cost != null && (Number.isNaN(cost) || cost < 0)) { Alert.alert(t('itemDetail.invalidCost')); return null; }
  return {
    done_at_km: km, done_at, cost_egp: cost,
    workshop: d.workshop.trim() || null, notes: d.notes.trim() || null, receipt_url: d.receiptPath,
  };
}

/** Which example fits what was done: oil grade, tire size, battery… or what a check found. */
function partExample(names: string[]): string {
  if (names.some(isEngineOilItem)) return 'oil';
  if (names.some((n) => getItemAction(n) !== 'inspect')) {
    if (names.some((n) => /^tires?/i.test(n))) return 'tires';
    if (names.some((n) => /^battery/i.test(n))) return 'battery';
    return 'part';
  }
  return names.length ? 'check' : 'part';
}

export function ServiceFields({ value, onChange, onBusy, names, carId, past }: {
  value: ServiceDraft;
  onChange: (patch: Partial<ServiceDraft>) => void;
  /** True while a receipt is uploading: saving then would lose it. */
  onBusy: (busy: boolean) => void;
  names: string[];
  carId: string;
  past?: boolean;
}) {
  const { t } = useTranslation();
  const [reading, setReading] = useState(false);
  const [places, setPlaces] = useState<string[]>([]);
  const example = partExample(names);

  // Most people go back to the same one or two workshops: one tap instead of typing.
  useEffect(() => {
    let current = true;
    supabase.from('service_logs').select('workshop, done_at').eq('car_id', carId).order('done_at', { ascending: false }).limit(40)
      .then(({ data }) => {
        if (current) setPlaces([...new Set((data ?? []).map((r: any) => r.workshop as string | null).filter((w): w is string => !!w))].slice(0, 3));
      });
    return () => { current = false; };
  }, [carId]);

  const readReceipt = async (asset: ImagePicker.ImagePickerAsset) => {
    setReading(true);
    onBusy(true);
    let saved = false;
    try {
      const rawExt = (asset.uri.split('.').pop() ?? 'jpg').toLowerCase();
      const ext = rawExt === 'jpg' ? 'jpeg' : rawExt; // "image/jpg" is not a valid MIME type
      const { data: { session } } = await supabase.auth.getSession();
      const url = process.env.EXPO_PUBLIC_SUPABASE_URL!;
      // Scoped to the user's folder so receipts never collide or mix between accounts.
      const path = `${session?.user.id ?? 'anon'}/receipts/${Date.now()}.${rawExt}`;
      const upload = await FileSystem.uploadAsync(`${url}/storage/v1/object/receipts/${path}`, asset.uri, {
        httpMethod: 'POST',
        uploadType: FileSystem.FileSystemUploadType.MULTIPART,
        fieldName: 'file',
        mimeType: `image/${ext}`,
        headers: { Authorization: `Bearer ${session?.access_token}` },
      });
      if (upload.status >= 400) throw new Error(upload.body);
      onChange({ receiptPath: path });
      saved = true;

      const image_url = await temporaryPhotoUrl(path);
      if (!image_url) throw new Error('no photo link');
      const res = await fetch(`${url}/functions/v1/parse-receipt`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session?.access_token}` },
        body: JSON.stringify({ image_url }),
      });
      if (!res.ok) throw new Error(`parse ${res.status}`);
      const r = await res.json();
      // Saved but unreadable used to look like nothing happened.
      if (!r.done_at_km && !r.done_at_date && !r.cost_egp) throw new Error('nothing read');
      onChange({
        ...(r.done_at_km ? { km: String(r.done_at_km) } : {}),
        ...(r.done_at_date ? { date: isoToParts(r.done_at_date) } : {}),
        ...(r.cost_egp ? { cost: String(r.cost_egp) } : {}),
        ...(r.workshop ? { workshop: String(r.workshop) } : {}),
        ...(r.notes ? { notes: String(r.notes) } : {}),
      });
    } catch (err) {
      console.error('[receipt] upload/parse failed:', err);
      Alert.alert(
        saved ? t('itemDetail.receiptSavedTitle') : t('itemDetail.uploadFailed'),
        saved ? t('itemDetail.uploadFailedMessage') : t('itemDetail.uploadRetry'),
      );
    } finally {
      setReading(false);
      onBusy(false);
    }
  };

  const pick = async (from: 'camera' | 'library') => {
    const camera = from === 'camera';
    const perm = await (camera ? ImagePicker.requestCameraPermissionsAsync() : ImagePicker.requestMediaLibraryPermissionsAsync());
    if (!perm.granted) {
      if (camera) Alert.alert(t('scan.openSettings'), t('scan.no_permission'));
      else Alert.alert(t('itemDetail.photoPermissionTitle'), t('itemDetail.photoPermission'));
      return;
    }
    const options = { mediaTypes: ['images' as const], quality: 0.7 };
    const result = await (camera ? ImagePicker.launchCameraAsync(options) : ImagePicker.launchImageLibraryAsync(options));
    if (!result.canceled && result.assets[0]) await readReceipt(result.assets[0]);
  };

  const addReceipt = () => Alert.alert(t('service.receipt'), undefined, [
    { text: t('scan.takePhoto'), onPress: () => pick('camera') },
    { text: t('scan.choosePhoto'), onPress: () => pick('library') },
    { text: t('common.cancel'), style: 'cancel' },
  ]);

  return (
    <View style={styles.fields}>
      <Pressable style={styles.receipt} onPress={addReceipt} disabled={reading} accessibilityRole="button" accessibilityLabel={t('service.receipt')}>
        {reading ? (
          <>
            <ActivityIndicator color={colors.orange} size="small" />
            <Text style={styles.receiptText}>{t('service.reading')}</Text>
          </>
        ) : value.receiptPath ? (
          <PrivatePhoto path={value.receiptPath} style={styles.photo} />
        ) : (
          <>
            <Icon name="paperclip" size={18} color={colors.orange} />
            <Text style={styles.receiptText}>{t('addService.receiptUpload')}</Text>
          </>
        )}
      </Pressable>

      <Field label={t('itemDetail.doneAtKm')}>
        <TextInput
          style={[styles.input, styles.number]} value={value.km} onChangeText={(km) => onChange({ km })}
          keyboardType="number-pad" maxLength={9} accessibilityLabel={t('itemDetail.doneAtKm')}
          placeholder={t('log.kmPlaceholder')} placeholderTextColor={colors.steel}
        />
      </Field>

      <Field label={t('log.date')} hint={past ? t('log.dateHint') : undefined}>
        <DateFields value={value.date} onChange={(date) => onChange({ date })} />
      </Field>

      <Field label={t('next.costLabel')}>
        <TextInput
          style={[styles.input, styles.number]} value={value.cost} onChangeText={(cost) => onChange({ cost })}
          keyboardType="decimal-pad" maxLength={12} accessibilityLabel={t('next.costLabel')}
          placeholder={t('next.costPlaceholder')} placeholderTextColor={colors.steel}
        />
      </Field>

      <Field label={t('service.workshop')}>
        <TextInput
          style={styles.input} value={value.workshop} onChangeText={(workshop) => onChange({ workshop })}
          maxLength={80} accessibilityLabel={t('service.workshop')}
          placeholder={t('service.workshopExample')} placeholderTextColor={colors.steel}
        />
        {!value.workshop && places.length > 0 && (
          <View style={styles.places}>
            {places.map((p) => (
              <Pressable key={p} style={styles.place} onPress={() => onChange({ workshop: p })} accessibilityRole="button">
                <Text style={styles.placeText} numberOfLines={1}>{p}</Text>
              </Pressable>
            ))}
          </View>
        )}
      </Field>

      <Field label={t(example === 'check' ? 'service.found' : 'service.parts')}>
        <TextInput
          style={[styles.input, styles.notes]} value={value.notes} onChangeText={(notes) => onChange({ notes })}
          multiline maxLength={500} accessibilityLabel={t(example === 'check' ? 'service.found' : 'service.parts')}
          placeholder={t(`service.example_${example}`)} placeholderTextColor={colors.steel}
        />
      </Field>
    </View>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <View>
      <Text style={styles.label}>{label}</Text>
      {children}
      {hint ? <Text style={styles.hint}>{hint}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  // One gap between fields, so no label can end up stuck to the box above it.
  fields: { gap: spacing.lg, paddingTop: spacing.sm, paddingBottom: spacing.md },
  label: { ...typography.body, color: colors.textMuted, fontSize: 14, marginBottom: spacing.sm },
  hint: { ...typography.body, color: colors.textMuted, fontSize: 12, marginTop: 6 },
  input: {
    ...typography.body, fontSize: 16, color: colors.text, backgroundColor: colors.background,
    borderRadius: radii.md, borderWidth: 1.5, borderColor: colors.border, paddingVertical: 12, paddingHorizontal: spacing.md,
    ...inputStart,
  },
  number: { fontSize: 18, fontFamily: numberFont },
  notes: { minHeight: 76, textAlignVertical: 'top' },
  places: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.sm },
  place: { maxWidth: '100%', borderRadius: radii.pill, borderWidth: 1, borderColor: colors.border, paddingVertical: 8, paddingHorizontal: spacing.md },
  placeText: { ...typography.body, color: colors.text, fontSize: 13 },
  receipt: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm, minHeight: 56, padding: spacing.md,
    borderWidth: 1.5, borderColor: colors.border, borderStyle: 'dashed', borderRadius: radii.md,
  },
  receiptText: { ...typography.body, color: colors.text, flexShrink: 1 },
  photo: { flex: 1, height: 140, borderRadius: radii.sm },
});
