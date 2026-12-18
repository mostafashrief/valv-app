import React, { useState } from 'react';
import { TextInput, StyleSheet } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { OnboardingShell } from '../../components/OnboardingShell';
import { Button } from '../../components/Button';
import { useOnboarding } from '../../lib/onboarding-context';
import { inferEngineConfig } from '../../lib/engine-inference';
import { asksGearbox } from '../../data/cars-seed';
import { colors, radii, spacing, typography } from '../../constants/theme';
import { parseUserInt } from '../../lib/numbers';


export default function MileageStep() {
  const { t } = useTranslation();
  const { draft, setDraft } = useOnboarding();
  const [value, setValue] = useState('');
  const [loading, setLoading] = useState(false);

  const mileage = parseUserInt(value);
  const isValid = !Number.isNaN(mileage) && mileage >= 0;

  const handleNext = async () => {
    if (!isValid) return;
    setLoading(true);
    setDraft({ mileageKm: mileage });

    const inferred = draft.brand && draft.model
      ? await inferEngineConfig(draft.brand, draft.model, draft.year)
      : { transmission: 'automatic' as const };
    setDraft({ mileageKm: mileage, ...inferred });
    setLoading(false);
    router.push(asksGearbox(draft.brand, draft.model) ? '/onboarding/gearbox' : '/onboarding/oil');
  };

  return (
    <OnboardingShell
      step={4}
      totalSteps={4}
      title={t('onboarding.mileageTitle')}
      subtitle={t('onboarding.mileageSubtitle')}
      footer={<Button label={t('common.next')} onPress={handleNext} disabled={!isValid} loading={loading} />}
    >
      <TextInput
        style={styles.input}
        keyboardType="number-pad"
        placeholder={t('onboarding.mileagePlaceholder')}
        placeholderTextColor={colors.steel}
        value={value}
        onChangeText={setValue}
        autoFocus
      />
    </OnboardingShell>
  );
}

const styles = StyleSheet.create({
  input: {
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    color: colors.text,
    ...typography.monoLarge,
  },
});
