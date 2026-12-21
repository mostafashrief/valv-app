import React, { useState } from 'react';
import { View, Text, TextInput, StyleSheet } from 'react-native';
import { BackButton } from '../../components/BackButton';
import { KeyboardScreen } from '../../components/KeyboardScreen';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Button } from '../../components/Button';
import { useAuth } from '../../lib/auth-context';
import { isValidEgyptMobile, toE164, EGYPT_COUNTRY_CODE } from '../../lib/phone';
import { colors, radii, spacing, typography } from '../../constants/theme';

export default function PhoneStep() {
  const { t } = useTranslation();
  const { signInWithPhone } = useAuth();
  const [localNumber, setLocalNumber] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSend = async () => {
    if (!isValidEgyptMobile(localNumber)) {
      setError(t('auth.invalidPhone'));
      return;
    }
    setError(null);
    setLoading(true);
    const e164 = toE164(localNumber);
    const { error: signInError } = await signInWithPhone(e164);
    setLoading(false);
    if (signInError) { setError(signInError); return; }
    router.push({ pathname: '/auth/verify', params: { phone: e164 } });
  };

  return (
    <KeyboardScreen header={<BackButton />} footer={<Button label={t('auth.sendCode')} onPress={handleSend} loading={loading} />}>
          <Text style={styles.title}>{t('auth.phoneTitle')}</Text>
          <Text style={styles.subtitle}>{t('auth.phoneSubtitle')}</Text>

          <View style={styles.inputRow}>
            <Text style={styles.countryCode}>{EGYPT_COUNTRY_CODE}</Text>
            <TextInput
              style={styles.input}
              keyboardType="phone-pad"
              placeholder={t('auth.phonePlaceholder')}
              placeholderTextColor={colors.textMuted}
              value={localNumber}
              onChangeText={(v) => { setLocalNumber(v); setError(null); }}
              autoFocus
              maxLength={11}
              returnKeyType="go"
              onSubmitEditing={handleSend}
            />
          </View>
          {error ? <Text style={styles.error}>{error}</Text> : null}
    </KeyboardScreen>
  );
}

const styles = StyleSheet.create({
  title: { ...typography.title, color: colors.textLight },
  subtitle: { ...typography.body, color: colors.textMuted, marginTop: spacing.sm },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: spacing.xl,
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.lg,
  },
  countryCode: { ...typography.body, fontSize: 20, color: colors.textMuted, marginRight: spacing.sm },
  input: { flex: 1, paddingVertical: spacing.md, fontSize: 20, color: colors.textLight },
  error: { ...typography.body, color: colors.overdue, marginTop: spacing.sm },
});
