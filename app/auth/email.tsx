import React, { useRef, useState } from 'react';
import { BackButton } from '../../components/BackButton';
import { fallbackTrial, trialLabel } from '../../lib/trial';
import {
  View, Text, TextInput, Pressable, StyleSheet, TouchableOpacity,
} from 'react-native';
import { KeyboardScreen } from '../../components/KeyboardScreen';
import { useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Button } from '../../components/Button';
import { useAuth } from '../../lib/auth-context';
import { supabase } from '../../lib/supabase';
import { routeAfterSignIn } from '../../lib/post-auth';
import { colors, inputStart, radii, spacing, typography } from '../../constants/theme';
import { Icon } from '../../components/Icon';

export default function EmailAuth() {
  const { t } = useTranslation();
  const { signUp, signIn } = useAuth();
  const [mode, setMode] = useState<'signup' | 'signin'>(useLocalSearchParams<{ mode?: string }>().mode === 'signin' ? 'signin' : 'signup');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const passwordRef = useRef<TextInput>(null);
  const isEmailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

  const handleSubmit = async () => {
    if (!isEmailValid) { setError(t('auth.errorInvalidEmail')); return; }
    if (password.length < 6) { setError(t('auth.errorShortPassword')); return; }
    setError(null);
    setLoading(true);
    if (mode === 'signup') {
      const { error: authError } = await signUp(email, password);
      setLoading(false);
      if (authError) { setError(authError); return; }
      const { data } = await supabase.auth.getSession();
      if (data.session?.user) await routeAfterSignIn(data.session.user.id);
    } else {
      const { error: authError, session } = await signIn(email, password);
      setLoading(false);
      if (authError) { setError(authError); return; }
      if (session?.user) await routeAfterSignIn(session.user.id);
    }
  };

  return (
    <KeyboardScreen
      header={<BackButton />}
      footer={
        <Button
          label={mode === 'signup' ? t('auth.signUp') : t('auth.signIn')}
          onPress={handleSubmit}
          loading={loading}
        />
      }
    >
          <Text style={styles.title}>
            {mode === 'signup' ? t('auth.signUpTitle') : t('auth.signInTitle')}
          </Text>
          <Text style={styles.sub}>
            {mode === 'signup' ? t('auth.signUpSub', { length: trialLabel(fallbackTrial()) }) : t('auth.signInSub')}
          </Text>

          <View style={styles.fieldGroup}>
            <TextInput
              style={styles.input}
              placeholder={t('auth.emailPlaceholder')}
              placeholderTextColor={colors.textMuted}
              value={email}
              onChangeText={(v) => { setEmail(v); setError(null); }}
              keyboardType="email-address"
              autoCapitalize="none"
              autoFocus
              autoCorrect={false}
              textContentType="emailAddress"
              autoComplete="email"
              returnKeyType="next"
              submitBehavior="submit"
              onSubmitEditing={() => passwordRef.current?.focus()}
            />

            <View style={styles.passwordRow}>
              <TextInput
                ref={passwordRef}
                style={styles.passwordInput}
                placeholder={t('auth.passwordPlaceholder')}
                placeholderTextColor={colors.textMuted}
                value={password}
                onChangeText={(v) => { setPassword(v); setError(null); }}
                secureTextEntry={!showPassword}
                returnKeyType="go"
                onSubmitEditing={handleSubmit}
              />
              <TouchableOpacity
                style={styles.eyeBtn}
                onPress={() => setShowPassword((v) => !v)}
                hitSlop={8}
              >
                <Icon name={showPassword ? 'eye-off' : 'eye'} size={18} color={colors.textMuted} />
              </TouchableOpacity>
            </View>
          </View>

          {error ? <Text style={styles.error}>{error}</Text> : null}

          <Pressable
            onPress={() => { setMode(mode === 'signup' ? 'signin' : 'signup'); setError(null); }}
            style={styles.switchRow}
          >
            <Text style={styles.switchText}>
              {mode === 'signup' ? t('auth.switchToSignIn') : t('auth.switchToSignUp')}
            </Text>
          </Pressable>
    </KeyboardScreen>
  );
}

const styles = StyleSheet.create({
  title: { ...typography.title, color: colors.text, marginBottom: spacing.xs },
  sub: { ...typography.body, color: colors.textMuted, fontSize: 14, marginBottom: spacing.xl },

  fieldGroup: { gap: spacing.sm },
  input: {
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    borderWidth: 1.5,
    borderColor: colors.border,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    fontSize: 16,
    color: colors.text,
    fontFamily: 'SpaceGrotesk_400Regular',
    ...inputStart,
  },
  passwordRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    borderWidth: 1.5,
    borderColor: colors.border,
  },
  passwordInput: {
    flex: 1,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    fontSize: 16,
    color: colors.text,
    fontFamily: 'SpaceGrotesk_400Regular',
    ...inputStart,
  },
  eyeBtn: { paddingHorizontal: spacing.md, paddingVertical: spacing.md },
  eyeIcon: { fontSize: 18 },

  error: { ...typography.body, color: colors.overdue, marginTop: spacing.sm, fontSize: 14 },
  switchRow: { marginTop: spacing.lg },
  switchText: { ...typography.body, color: colors.orange, fontSize: 14 },
});
