import React, { useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { BackButton } from '../../components/BackButton';
import { Button } from '../../components/Button';
import { Icon, type FeatherName } from '../../components/Icon';
import { KeyboardScreen } from '../../components/KeyboardScreen';
import { kmBucket, track } from '../../lib/analytics';
import { pickScanPhotos, readCarPhotos, type ScannedCar, type ScanSource } from '../../lib/car-scan';
import { ScanCamera, type ScanKind } from '../../components/ScanCamera';
import { inferEngineConfig } from '../../lib/engine-inference';
import { parseUserInt } from '../../lib/numbers';
import { useOnboarding } from '../../lib/onboarding-context';
import { brandFromVin, cleanVin, isVin } from '../../lib/vin';
import { CAR_BRANDS_SEED, MODEL_YEAR_RANGES, asksGearbox } from '../../data/cars-seed';
import { TYPED_MODEL_RANGE } from '../../data/estimated-schedules';
import { colors, inputStart, numberFont, radii, spacing, typography } from '../../constants/theme';

const CURRENT_YEAR = new Date().getFullYear();

// What most people in Egypt drive comes first; the rest is alphabetical.
const POPULAR = ['Chevrolet', 'Nissan', 'Hyundai', 'Toyota', 'Kia', 'MG', 'Chery', 'Renault', 'Peugeot', 'Mercedes-Benz', 'BMW', 'Skoda', 'Volkswagen', 'Fiat', 'Opel', 'Mitsubishi'];
const BRANDS = [
  ...POPULAR,
  ...CAR_BRANDS_SEED.map((b) => b.brand).filter((b) => !POPULAR.includes(b)).sort((a, b) => a.localeCompare(b)),
];

type Step = 'brand' | 'model' | 'year' | 'km';
const plain = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

function Chip({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable style={({ pressed }) => [styles.chip, pressed && styles.chipPressed]} onPress={onPress} accessibilityRole="button">
      <Text style={styles.chipText}>{label}</Text>
    </Pressable>
  );
}

/** An answered question, folded to one line. Tap to change it. */
function Answer({ label, value, onPress }: { label: string; value: string; onPress: () => void }) {
  const { t } = useTranslation();
  return (
    <Pressable style={styles.answer} onPress={onPress} accessibilityRole="button" accessibilityHint={t('common.edit')}>
      <Text style={styles.answerLabel}>{label}</Text>
      <Text style={styles.answerValue}>{value}</Text>
      <Icon name="edit-2" size={14} color={colors.textMuted} />
    </Pressable>
  );
}

function ScanButton({ icon, label, onPress, disabled }: { icon: FeatherName; label: string; onPress: () => void; disabled: boolean }) {
  return (
    <Pressable style={({ pressed }) => [styles.scanBtn, pressed && styles.chipPressed]} onPress={onPress} disabled={disabled} accessibilityRole="button">
      <Icon name={icon} size={16} color={colors.orange} />
      <Text style={styles.scanBtnText}>{label}</Text>
    </Pressable>
  );
}

export default function CarDetailsStep() {
  const { t } = useTranslation();
  const { setDraft } = useOnboarding();
  const [brand, setBrand] = useState('');
  const [model, setModel] = useState('');
  const [year, setYear] = useState<number | null>(null);
  const [km, setKm] = useState('');
  const [vin, setVin] = useState('');
  const [step, setStep] = useState<Step>('brand');
  const [query, setQuery] = useState('');
  const [typingModel, setTypingModel] = useState(false);
  const [typedModel, setTypedModel] = useState('');
  const [scanning, setScanning] = useState<ScanKind | null>(null);
  const [camera, setCamera] = useState<ScanKind | null>(null);
  const [scanned, setScanned] = useState(false);
  const [loading, setLoading] = useState(false);

  const models = CAR_BRANDS_SEED.find((b) => b.brand === brand)?.models ?? [];
  const range = MODEL_YEAR_RANGES.find((r) => r.brand === brand && r.model === model) ?? TYPED_MODEL_RANGE;
  const yearTo = range.yearTo ?? CURRENT_YEAR + 1;
  const years = Array.from({ length: yearTo - range.yearFrom + 1 }, (_, i) => yearTo - i);
  const brands = useMemo(() => BRANDS.filter((b) => plain(b).includes(plain(query.trim()))), [query]);

  const mileage = parseUserInt(km);
  const kmOk = !Number.isNaN(mileage) && mileage >= 0 && mileage < 2_000_000;
  const vinOk = vin === '' || isVin(vin);
  const ready = !!brand && !!model && year != null && kmOk && vinOk;

  const pickBrand = (b: string) => { setBrand(b); setModel(''); setYear(null); setQuery(''); setTypingModel(false); setTypedModel(''); setStep('model'); };
  const pickModel = (m: string) => { setModel(m); setYear(null); setTypingModel(false); setStep('year'); };
  const pickYear = (y: number) => { setYear(y); setStep('km'); };

  // Fill what was read, then stop at the first thing still missing.
  const applyScan = (car: ScannedCar) => {
    if (car.vin) setVin(car.vin);
    if (!car.brand) { if (!brand) setStep('brand'); return; }
    // The VIN only knows the brand: it must not wipe a model the user already picked.
    if (car.brand === brand && !car.model) { setStep(!model ? 'model' : year == null ? 'year' : 'km'); return; }
    const r = MODEL_YEAR_RANGES.find((x) => x.brand === car.brand && x.model === car.model);
    const yearFits = !!car.model && !!car.year && !!r && car.year >= r.yearFrom && car.year <= (r.yearTo ?? CURRENT_YEAR + 1);
    setBrand(car.brand);
    setModel(car.model ?? '');
    setYear(yearFits ? car.year! : null);
    setStep(!car.model ? 'model' : yearFits ? 'km' : 'year');
  };

  const read = async (kind: ScanKind, source: ScanSource, images: string[]) => {
    setScanning(kind);
    const res = await readCarPhotos(kind, images).catch(() => ({ status: 'failed' as const }));
    setScanning(null);
    track('car_scanned', {
      kind, source, result: res.status, photos: images.length,
      got_model: res.status === 'ok' ? !!res.car.model : null,
    });
    if (res.status !== 'ok') { Alert.alert(t('scan.failedTitle'), t(`scan.${res.status}`)); return; }
    setScanned(true);
    applyScan(res.car);
  };

  const scan = async (kind: ScanKind, source: ScanSource) => {
    if (source === 'camera') { setCamera(kind); return; }
    const images = await pickScanPhotos(kind).catch(() => []);
    if (images) read(kind, source, images);
  };

  const askVinSource = () => Alert.alert(t('scan.vinTitle'), t('scan.vinWhere'), [
    { text: t('scan.takePhoto'), onPress: () => scan('vin', 'camera') },
    { text: t('scan.choosePhoto'), onPress: () => scan('vin', 'library') },
    { text: t('common.cancel'), style: 'cancel' },
  ]);

  const next = async () => {
    if (!ready || loading) return;
    setLoading(true);
    const inferred = await inferEngineConfig(brand, model, year ?? undefined).catch(() => ({}));
    // Values of a previous attempt must not leak into this car.
    setDraft({ transmission: undefined, timingSystem: undefined, brand, model, year: year!, mileageKm: mileage, vin: vin || undefined, ...inferred });
    setLoading(false);
    track('car_selected', { brand, model, year: year!, km_bucket: kmBucket(mileage), scanned, has_vin: !!vin });
    router.push(asksGearbox(brand, model) ? '/onboarding/gearbox' : '/onboarding/oil');
  };

  const back = () => {
    if (step === 'model' && typingModel) setTypingModel(false);
    else if (step === 'km') setStep('year');
    else if (step === 'year') setStep('model');
    else if (step === 'model') setStep('brand');
    else router.back();
  };

  const footer = step === 'km'
    ? <Button label={t('setup.next')} onPress={next} disabled={!ready} loading={loading} />
    : typingModel
      ? <Button label={t('setup.next')} onPress={() => pickModel(typedModel.trim())} disabled={typedModel.trim().length < 2} />
      : undefined;

  return (
    <KeyboardScreen
      header={step !== 'brand' || router.canGoBack() ? <BackButton onPress={back} /> : undefined}
      footer={footer}
    >
      <ScanCamera
        kind={camera}
        onClose={() => setCamera(null)}
        onDone={(kind, images) => { setCamera(null); read(kind, 'camera', images); }}
      />
      <Text style={styles.step}>{model ? `1/${asksGearbox(brand, model) ? 3 : 2}` : ' '}</Text>
      <Text style={styles.title}>{t(`setup.ask_${step}`)}</Text>

      {step === 'brand' && (
        <View style={styles.scanCard}>
          <View style={styles.scanHead}>
            {scanning === 'licence'
              ? <ActivityIndicator color={colors.orange} />
              : <Icon name="credit-card" size={20} color={colors.orange} />}
            <View style={{ flex: 1 }}>
              <Text style={styles.scanTitle}>{scanning === 'licence' ? t('scan.reading') : t('scan.title')}</Text>
              <Text style={styles.scanSub}>{t('scan.sub')}</Text>
            </View>
          </View>
          <View style={styles.scanRow}>
            <ScanButton icon="camera" label={t('scan.takePhoto')} onPress={() => scan('licence', 'camera')} disabled={!!scanning} />
            <ScanButton icon="image" label={t('scan.choosePhoto')} onPress={() => scan('licence', 'library')} disabled={!!scanning} />
          </View>
        </View>
      )}

      {scanned && step !== 'brand' && (
        <View style={styles.readRow}>
          <Icon name="check-circle" size={16} color={colors.healthy} />
          <Text style={styles.readText}>{t('scan.check')}</Text>
        </View>
      )}

      {step !== 'brand' && <Answer label={t('setup.brand')} value={brand} onPress={() => setStep('brand')} />}
      {(step === 'year' || step === 'km') && <Answer label={t('setup.model')} value={model} onPress={() => setStep('model')} />}
      {step === 'km' && <Answer label={t('setup.year')} value={String(year)} onPress={() => setStep('year')} />}

      {step === 'brand' && (
        <>
          <View style={styles.search}>
            <Icon name="search" size={16} color={colors.textMuted} />
            <TextInput
              style={styles.searchInput}
              value={query}
              onChangeText={setQuery}
              placeholder={t('setup.searchBrands')}
              placeholderTextColor={colors.textMuted}
              autoCorrect={false}
              returnKeyType="search"
              onSubmitEditing={() => { if (brands.length === 1) pickBrand(brands[0]); }}
            />
          </View>
          <View style={styles.chipRow}>
            {brands.map((b) => <Chip key={b} label={b} onPress={() => pickBrand(b)} />)}
            <Pressable style={[styles.chip, styles.chipDashed]} onPress={() => router.push('/onboarding/suggest')} accessibilityRole="button">
              <Text style={[styles.chipText, { color: colors.orange }]}>{t('setup.carMissingArrow')}</Text>
            </Pressable>
          </View>
        </>
      )}

      {step === 'model' && !typingModel && (
        <View style={[styles.chipRow, styles.block]}>
          {models.map((m) => <Chip key={m} label={m} onPress={() => pickModel(m)} />)}
          <Pressable style={[styles.chip, styles.chipDashed]} onPress={() => setTypingModel(true)} accessibilityRole="button">
            <Text style={[styles.chipText, { color: colors.orange }]}>{t('setup.modelMissing')}</Text>
          </Pressable>
        </View>
      )}

      {step === 'model' && typingModel && (
        <View style={styles.block}>
          <TextInput
            style={styles.input}
            value={typedModel}
            onChangeText={setTypedModel}
            placeholder={t('setup.typeModel')}
            placeholderTextColor={colors.textMuted}
            autoFocus
            autoCorrect={false}
            maxLength={40}
            returnKeyType="next"
            onSubmitEditing={() => { if (typedModel.trim().length >= 2) pickModel(typedModel.trim()); }}
          />
          <Text style={styles.hint}>{t('setup.typeModelHint')}</Text>
        </View>
      )}

      {step === 'year' && (
        <View style={[styles.chipRow, styles.block]}>
          {years.map((y) => <Chip key={y} label={String(y)} onPress={() => pickYear(y)} />)}
        </View>
      )}

      {step === 'km' && (
        <View style={styles.block}>
          <Text style={styles.fieldLabel}>{t('setup.mileage')}</Text>
          <TextInput
            style={[styles.input, styles.kmInput]}
            keyboardType="number-pad"
            placeholder="48200"
            placeholderTextColor={colors.steel}
            value={km}
            onChangeText={setKm}
            maxLength={9}
            autoFocus={!scanned}
          />

          <Text style={[styles.fieldLabel, { marginTop: spacing.lg }]}>{t('scan.vinLabel')}</Text>
          <View style={styles.vinRow}>
            <TextInput
              style={[styles.input, styles.vinInput]}
              value={vin}
              onChangeText={(v) => {
                const clean = cleanVin(v);
                setVin(clean);
                const maker = brandFromVin(clean);
                if (maker && maker !== brand) Alert.alert(t('scan.vinOtherTitle'), t('scan.vinOther', { maker, brand }));
              }}
              placeholder={t('scan.vinPlaceholder')}
              placeholderTextColor={colors.steel}
              autoCapitalize="characters"
              autoCorrect={false}
              maxLength={20}
              returnKeyType="done"
            />
            <Pressable style={styles.vinScan} onPress={askVinSource} disabled={!!scanning} accessibilityRole="button" accessibilityLabel={t('scan.vinTitle')}>
              {scanning === 'vin' ? <ActivityIndicator color={colors.orange} /> : <Icon name="camera" size={20} color={colors.orange} />}
            </Pressable>
          </View>
          <Text style={[styles.hint, !vinOk && vin.length > 0 && { color: colors.orange }]}>
            {vinOk ? t('scan.vinHint') : t('scan.vinCount', { count: vin.length })}
          </Text>
        </View>
      )}
    </KeyboardScreen>
  );
}

const styles = StyleSheet.create({
  step: { ...typography.label, color: colors.orange, marginBottom: spacing.sm },
  title: { ...typography.title, color: colors.text, fontSize: 28, marginBottom: spacing.md },
  block: { marginTop: spacing.md },

  scanCard: { backgroundColor: colors.surface, borderRadius: radii.lg, padding: spacing.md, gap: spacing.md, marginBottom: spacing.lg },
  scanHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  scanTitle: { ...typography.button, color: colors.text },
  scanSub: { ...typography.body, color: colors.textMuted, fontSize: 13, lineHeight: 18, marginTop: 2 },
  scanRow: { flexDirection: 'row', gap: spacing.sm },
  scanBtn: {
    flex: 1, minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm,
    borderRadius: radii.md, borderWidth: 1.5, borderColor: colors.orange + '66', paddingHorizontal: spacing.sm,
  },
  scanBtnText: { ...typography.button, color: colors.text, fontSize: 14 },
  readRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.md },
  readText: { ...typography.body, color: colors.text, fontSize: 14, flex: 1 },

  answer: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 48,
    borderBottomWidth: 1, borderBottomColor: colors.border,
  },
  answerLabel: { ...typography.body, color: colors.textMuted, fontSize: 14 },
  answerValue: { ...typography.button, color: colors.text, flex: 1, textAlign: 'right' },

  search: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm, backgroundColor: colors.surface,
    borderRadius: radii.md, paddingHorizontal: spacing.md, marginBottom: spacing.md,
  },
  searchInput: { ...typography.body, color: colors.text, fontSize: 16, flex: 1, paddingVertical: 14, ...inputStart },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: {
    minHeight: 44, justifyContent: 'center', paddingHorizontal: spacing.md,
    borderRadius: radii.pill, borderWidth: 1.5, borderColor: colors.border, backgroundColor: colors.surface,
  },
  chipPressed: { borderColor: colors.orange, backgroundColor: colors.orange + '18' },
  chipDashed: { borderStyle: 'dashed', backgroundColor: 'transparent' },
  chipText: { ...typography.body, color: colors.text, fontSize: 15 },

  fieldLabel: { ...typography.body, color: colors.textMuted, fontSize: 14, marginBottom: spacing.sm },
  input: {
    ...typography.body, color: colors.text, fontSize: 18, backgroundColor: colors.surface,
    borderRadius: radii.md, borderWidth: 1.5, borderColor: colors.border,
    paddingVertical: 14, paddingHorizontal: spacing.md,
    ...inputStart,
  },
  kmInput: { fontFamily: numberFont, fontSize: 24, borderColor: colors.orange },
  vinRow: { flexDirection: 'row', gap: spacing.sm },
  vinInput: { flex: 1, fontFamily: numberFont, fontSize: 15 },
  vinScan: { width: 54, borderRadius: radii.md, borderWidth: 1.5, borderColor: colors.orange + '66', alignItems: 'center', justifyContent: 'center' },
  hint: { ...typography.body, color: colors.textMuted, fontSize: 13, lineHeight: 18, marginTop: spacing.sm },
});
