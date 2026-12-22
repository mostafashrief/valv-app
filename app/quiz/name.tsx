import { toLatinDigits } from '../../lib/numbers';
import { resetTo } from '../../lib/nav';
import { track } from '../../lib/analytics';
import { refreshPushTokenIfGranted } from '../../lib/notifications';
import { isValidEgyptMobile, toE164 } from '../../lib/phone';
import { useTranslation } from 'react-i18next';
import React, { useEffect, useState } from 'react';
import {
  View, Text, TextInput, StyleSheet, Pressable,
} from 'react-native';
import { KeyboardScreen } from '../../components/KeyboardScreen';
import { router, useLocalSearchParams } from 'expo-router';
import { type Gender, type AcquisitionSource } from '../../lib/quiz-context';
import { useAuth } from '../../lib/auth-context';
import { supabase } from '../../lib/supabase';
import { Button } from '../../components/Button';
import { BackButton } from '../../components/BackButton';
import { colors, radii, spacing, typography } from '../../constants/theme';
import { parseUserInt } from '../../lib/numbers';

const EGYPT_CITIES = [
  'Cairo', 'Alexandria', 'Giza', 'Shubra El Kheima', 'Port Said',
  'Suez', 'Luxor', 'Mansoura', 'El Mahalla El Kubra', 'Tanta',
  'Asyut', 'Ismailia', 'Faiyum', 'Zagazig', 'Aswan',
  'Damietta', 'Damanhur', 'Al Minya', 'Beni Suef', 'Hurghada',
  'Qena', 'Sohag', 'Shibin El Kom', 'Banha', '10th of Ramadan City',
  'New Cairo', 'Sixth of October City', 'Sharm El Sheikh',
];

const GENDER_OPTIONS: { value: Gender; label: string }[] = [
  { value: 'male',              label: 'intro.male' },
  { value: 'female',            label: 'intro.female' },
  { value: 'prefer_not_to_say', label: 'intro.noSay' },
];

const ACQUISITION_OPTIONS: { value: AcquisitionSource; label: string }[] = [
  { value: 'friend',       label: 'intro.friend' },
  { value: 'social_media', label: 'intro.social' },
  { value: 'search',       label: 'intro.google' },
  { value: 'app_store',    label: 'intro.appStore' },
  { value: 'other',        label: 'intro.other' },
];

function Field({
  label, placeholder, value, onChangeText, keyboardType, autoCapitalize, optional, hint, error,
}: {
  label: string;
  placeholder: string;
  value: string;
  onChangeText: (v: string) => void;
  keyboardType?: any;
  autoCapitalize?: 'none' | 'words' | 'sentences';
  optional?: boolean;
  hint?: string;
  error?: string;
}) {
  const { t } = useTranslation();
  return (
    <View style={styles.field}>
      <View style={styles.fieldLabelRow}>
        <Text style={styles.fieldLabel}>{label}</Text>
        {optional && <Text style={styles.optionalTag}>{t('intro.optional')}</Text>}
      </View>
      <TextInput
        style={styles.input}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.textMuted}
        keyboardType={keyboardType ?? 'default'}
        autoCapitalize={autoCapitalize ?? 'words'}
      />
      {!!(error || hint) && (
        <Text style={[styles.fieldHint, !!error && { color: colors.overdue }]}>{error || hint}</Text>
      )}
    </View>
  );
}

function ChipRow<T extends string>({
  label,
  options,
  selected,
  onSelect,
  optional,
}: {
  label: string;
  options: { value: T; label: string }[];
  selected: T | undefined;
  onSelect: (v: T) => void;
  optional?: boolean;
}) {
  const { t } = useTranslation();
  return (
    <View style={styles.field}>
      <View style={styles.fieldLabelRow}>
        <Text style={styles.fieldLabel}>{label}</Text>
        {optional && <Text style={styles.optionalTag}>{t('intro.optional')}</Text>}
      </View>
      <View style={styles.chips}>
        {options.map((o) => (
          <Pressable
            key={o.value}
            style={[styles.chip, selected === o.value && styles.chipActive]}
            onPress={() => onSelect(o.value)}
          >
            <Text style={[styles.chipText, selected === o.value && styles.chipTextActive]}>
              {t(o.label)}
            </Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

function CityPicker({ value, onSelect }: { value: string; onSelect: (c: string) => void }) {
  const { t } = useTranslation();
  const [query, setQuery] = useState(value);
  // Filled in from the saved profile after the first render.
  useEffect(() => { if (value) setQuery(value); }, [value]);
  const [open, setOpen] = useState(false);

  const filtered = query.trim()
    ? EGYPT_CITIES.filter((c) => c.toLowerCase().includes(query.toLowerCase()))
    : EGYPT_CITIES;

  return (
    <View style={styles.field}>
      <View style={styles.fieldLabelRow}><Text style={styles.fieldLabel}>{t('intro.city')}</Text></View>
      <TextInput
        style={styles.input}
        value={query}
        onChangeText={(v) => { setQuery(v); setOpen(true); if (v !== value) onSelect(''); }}
        onFocus={() => setOpen(true)}
        placeholder={t('intro.searchCity')}
        placeholderTextColor={colors.textMuted}
        autoCapitalize="words"
      />
      {open && query.trim().length > 0 && (
        <View style={styles.cityDropdown}>
          {filtered.slice(0, 5).map((c) => (
            <Pressable
              key={c}
              style={styles.cityOption}
              onPress={() => { onSelect(c); setQuery(c); setOpen(false); }}
            >
              <Text style={styles.cityOptionText}>{c}</Text>
            </Pressable>
          ))}
          {filtered.length === 0 && (
            <Pressable
              style={styles.cityOption}
              onPress={() => { onSelect(query.trim()); setOpen(false); }}
            >
              <Text style={styles.cityOptionText}>{t('intro.useCity', { city: query.trim() })}</Text>
            </Pressable>
          )}
        </View>
      )}
    </View>
  );
}

export default function QuizName() {
  const { from } = useLocalSearchParams<{ from?: string }>();
  const { t } = useTranslation();
  const { session } = useAuth();
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const [firstName,         setFirstName]         = useState('');
  const [lastName,          setLastName]           = useState('');
  const [age,               setAge]               = useState('');
  const [city,              setCity]              = useState('');
  const [phone,             setPhone]             = useState('');
  const [gender,            setGender]            = useState<Gender | undefined>();
  const [acquisitionSource, setAcquisitionSource] = useState<AcquisitionSource | undefined>();

  // Apple and Google already gave us the name: never ask for it twice (App Review 4.0 / 5.1.1).
  // Apple may also send none (they can hide it), so it's optional for Apple accounts.
  const viaApple = session?.user?.app_metadata?.provider === 'apple';
  useEffect(() => {
    const m = session?.user?.user_metadata ?? {};
    const [first = '', ...rest] = String(m.full_name ?? m.name ?? '').trim().split(/\s+/);
    setFirstName((v) => v || m.first_name || m.given_name || first);
    setLastName((v) => v || m.last_name || m.family_name || rest.join(' '));
  }, [session?.user?.id, session?.user?.user_metadata?.first_name]);

  // "Finish your profile" from Profile: show what we already have instead of an empty form.
  useEffect(() => {
    if (from !== 'profile' || !session?.user) return;
    supabase.from('profiles').select('first_name, last_name, age, city, phone, gender, acquisition_source')
      .eq('user_id', session.user.id).maybeSingle()
      .then(({ data }) => {
        if (!data) return;
        setFirstName((v) => v || (data.first_name ?? ''));
        setLastName((v) => v || (data.last_name ?? ''));
        setAge((v) => v || (data.age != null ? String(data.age) : ''));
        setCity((v) => v || (data.city ?? ''));
        setPhone((v) => v || (data.phone ?? '').replace(/^\+20/, '0'));
        setGender((v) => v ?? data.gender ?? undefined);
        setAcquisitionSource((v) => v ?? data.acquisition_source ?? undefined);
      });
  }, [from, session?.user?.id]);

  const ageNum = parseUserInt(age);
  const isFilled = (viaApple || firstName.trim().length > 0) && city.trim().length > 0;
  const phoneLocal = toLatinDigits(phone);
  const phoneDigits = phoneLocal.replace(/\D/g, '');
  // Optional (founder decision 22 Dec), but a number that is typed must be a real one.
  const phoneOk = phoneDigits.length === 0 || isValidEgyptMobile(phoneLocal);
  // Don't nag while they're still typing: the button says what's wrong instead.
  const phoneError = phoneDigits.length >= 11 && !phoneOk ? t('intro.phoneInvalid') : undefined;
  const isValid = isFilled && phoneOk;

  // Last setup step (value-first order: car -> schedule -> sign in -> you -> trial).
  const handleNext = async () => {
    if (!isValid || saving) return;
    if (!session?.user) { resetTo('/'); return; }
    setSaving(true);
    setSaveError(null);
    const { error: err } = await supabase.from('profiles').upsert({
      user_id:                    session.user.id,
      first_name:                 firstName.trim() || null,
      last_name:                  lastName.trim() || null,
      age:                        (!Number.isNaN(ageNum) && ageNum >= 16 && ageNum <= 100) ? ageNum : null,
      city:                       city.trim(),
      phone:                      phoneDigits.length ? toE164(phoneLocal) : null,
      gender:                     gender ?? null,
      acquisition_source:         acquisitionSource ?? null,
      mileage_reminder_frequency: 'weekly',
      quiz_completed_at:          new Date().toISOString(),
    }, { onConflict: 'user_id' });
    setSaving(false);
    if (err) { setSaveError(err.message); return; }
    track('profile_completed');
    // The profile row exists only now, so this is the first moment the push token can be saved.
    refreshPushTokenIfGranted();
    // Opened from Profile (finish your profile): just go back there.
    if (from === 'profile') { router.back(); return; }
    resetTo('/paywall');
  };

  return (
    <KeyboardScreen
      header={from === 'profile' ? <BackButton /> : undefined}
      footer={
        <>
          {saveError ? <Text style={styles.saveError}>{saveError}</Text> : null}
          <Button
            label={isValid ? t('intro.nextFinish') : isFilled ? t('intro.phoneFix') : t('intro.fillRequired')}
            onPress={handleNext}
            disabled={!isValid}
            loading={saving}
          />
        </>
      }
    >
          <Text style={styles.title}>{t('intro.nameTitle')}</Text>
          <Text style={styles.sub}>{t('intro.nameSub')}</Text>

          {/* Required fields */}
          <View style={styles.section}>
            <Field
              label={t('intro.firstName')}
              placeholder={t('intro.firstNameEg')}
              value={firstName}
              onChangeText={setFirstName}
              optional={viaApple}
            />

            <CityPicker value={city} onSelect={setCity} />

            <Field
              label={t('intro.phone')}
              placeholder="01012345678"
              value={phone}
              onChangeText={setPhone}
              keyboardType="phone-pad"
              autoCapitalize="none"
              optional
              hint={t('intro.phoneWhy')}
              error={phoneError}
            />
          </View>

          {/* Optional section */}
          <View style={styles.optionalSection}>
            <Text style={styles.optionalSectionLabel}>{t('intro.moreHelps')}</Text>

            <Field
              label={t('intro.lastName')}
              placeholder={t('intro.lastNameEg')}
              value={lastName}
              onChangeText={setLastName}
              optional
            />
            <Field
              label={t('intro.age')}
              placeholder="e.g. 28"
              value={age}
              onChangeText={setAge}
              keyboardType="number-pad"
              autoCapitalize="none"
              optional
            />

            <ChipRow
              label={t('intro.gender')}
              options={GENDER_OPTIONS}
              selected={gender}
              onSelect={setGender}
              optional
            />

            <ChipRow
              label={t('intro.heard')}
              options={ACQUISITION_OPTIONS}
              selected={acquisitionSource}
              onSelect={setAcquisitionSource}
              optional
            />
          </View>
    </KeyboardScreen>
  );
}

const styles = StyleSheet.create({
  saveError:  { ...typography.body, color: colors.overdue, marginTop: 8, textAlign: 'center' },
  step:       { ...typography.label, color: colors.orange, marginBottom: spacing.sm },
  title:      { ...typography.title, color: colors.text, fontSize: 26, marginBottom: 6 },
  sub:        { ...typography.body, color: colors.textMuted, fontSize: 14, marginBottom: spacing.lg, lineHeight: 20 },

  section:    { marginBottom: spacing.lg },
  optionalSection: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    padding: spacing.md,
    gap: spacing.sm,
    marginBottom: spacing.lg,
  },
  optionalSectionLabel: {
    ...typography.label,
    color: colors.textMuted,
    fontSize: 11,
    marginBottom: spacing.xs,
  },

  field:      { marginBottom: spacing.md },
  fieldHint:  { ...typography.body, color: colors.textMuted, fontSize: 12, marginTop: 6, lineHeight: 17 },
  fieldLabelRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: 6 },
  fieldLabel: { ...typography.label, color: colors.textMuted, fontSize: 11 },
  optionalTag: {
    ...typography.label,
    color: colors.textMuted,
    fontSize: 10,
    backgroundColor: colors.border,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    overflow: 'hidden',
  },
  input: {
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    borderWidth: 1.5,
    borderColor: colors.border,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    ...typography.body,
    color: colors.text,
    fontSize: 16,
  },

  chips:    { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: {
    paddingVertical: 8,
    paddingHorizontal: spacing.md,
    borderRadius: radii.pill,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  chipActive:     { borderColor: colors.orange, backgroundColor: colors.orange + '18' },
  chipText:       { ...typography.body, color: colors.textMuted, fontSize: 13 },
  chipTextActive: { color: colors.orange, fontWeight: '600' },

  cityDropdown: {
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    marginTop: 4,
    overflow: 'hidden',
    zIndex: 10,
  },
  cityOption: {
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  cityOptionText: { ...typography.body, color: colors.text, fontSize: 15 },

});
