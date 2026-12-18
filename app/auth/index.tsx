import React, { useState, useEffect } from 'react';
import { BackButton } from '../../components/BackButton';
import { View, Text, StyleSheet, Platform, Pressable, Image, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import * as AppleAuthentication from 'expo-apple-authentication';
import { Button } from '../../components/Button';
import { colors, radii, spacing, typography } from '../../constants/theme';
import { useAuth } from '../../lib/auth-context';
import { Icon } from '../../components/Icon';

export default function AuthChoice() {
  const { t } = useTranslation();
  const { signInWithApple, signInWithGoogle, googleError, googleLoading } = useAuth();
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [appleAvailable, setAppleAvailable] = useState<boolean | null>(null);

  useEffect(() => {
    if (Platform.OS === 'ios') {
      AppleAuthentication.isAvailableAsync()
        .then(setAppleAvailable)
        .catch(() => setAppleAvailable(false));
    }
  }, []);

  const handleApple = async () => {
    setError(null);
    setLoading(true);
    const { error } = await signInWithApple();
    setLoading(false);
    if (error) setError(error);
  };

  const handleGoogle = async () => {
    setError(null);
    setLoading(true);
    const { error } = await signInWithGoogle();
    setLoading(false);
    if (error) setError(error);
  };

  return (
    <SafeAreaView style={styles.container}>
      {router.canGoBack() && <BackButton />}
      <View style={styles.content}>
        <Text style={styles.wordmark}>carvalv</Text>
        <Text style={styles.title}>{t('auth.choiceTitle')}</Text>
        <Text style={styles.sub}>{t('auth.choiceSub')}</Text>
      </View>

      <View style={styles.footer}>
        {(error || googleError) ? <Text style={styles.error}>{error || googleError}</Text> : null}

        {/* Apple: the native button is required by Apple's guidelines. WHITE style,
            because a black button disappears on the app's near-black background. */}
        {Platform.OS === 'ios' && appleAvailable === true && (
          <AppleAuthentication.AppleAuthenticationButton
            buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
            buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.WHITE}
            cornerRadius={radii.md}
            style={styles.authButton}
            onPress={handleApple}
          />
        )}

        {/* Google: matches the Apple button (white, same height, radius and type size),
            with the official multicolour G as Google's branding rules require. */}
        <Pressable
          style={({ pressed }) => [styles.authButton, styles.googleButton, pressed && styles.pressed]}
          onPress={handleGoogle}
          disabled={loading || googleLoading}
          accessibilityRole="button"
          accessibilityLabel={t('auth.withGoogle')}
        >
          {googleLoading ? (
            <ActivityIndicator color="#1F1F1F" />
          ) : (
            <>
              <Image source={require('../../assets/google-g.png')} style={styles.googleLogo} />
              <Text style={styles.googleText}>{t('auth.withGoogle')}</Text>
            </>
          )}
        </Pressable>

        <View style={styles.dividerRow}>
          <View style={styles.dividerLine} />
          <Text style={styles.dividerText}>{t('common.or')}</Text>
          <View style={styles.dividerLine} />
        </View>

        {/* Email */}
        <Button
          label={t('auth.withEmail')}
          variant="secondary"
          onPress={() => router.push('/auth/email')}
        />

        <View style={styles.privacyRow}>
          <Icon name="lock" size={11} color={colors.textMuted} />
          <Text style={styles.privacy}>{t('auth.privacy')}</Text>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background, justifyContent: 'space-between' },

  content: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
  },
  wordmark: {
    fontFamily: 'ChakraPetch_700Bold',
    fontSize: 28,
    color: colors.orange,
    letterSpacing: -0.5,
    marginBottom: spacing.lg,
  },
  title: { ...typography.title, color: colors.text, marginBottom: spacing.sm },
  sub: { ...typography.body, color: colors.textMuted, fontSize: 15 },

  footer: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xl, gap: spacing.sm },

  error: { ...typography.body, color: colors.overdue, marginBottom: spacing.sm, textAlign: 'center' },

  authButton: { width: '100%', height: 52, borderRadius: radii.md },
  googleButton: {
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 10,
  },
  pressed: { opacity: 0.85 },
  googleLogo: { width: 18, height: 18 },
  // System font at the same size/weight the native Apple button uses, so the two read as a pair.
  googleText: { color: '#1F1F1F', fontSize: 19, fontWeight: '500', letterSpacing: -0.2 },

  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginVertical: spacing.xs,
  },
  dividerLine: { flex: 1, height: 1, backgroundColor: colors.border },
  dividerText: { ...typography.label, color: colors.textMuted, fontSize: 11 },

  privacyRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, marginTop: spacing.xs },
  privacy: {
    ...typography.label,
    color: colors.textMuted,
    fontSize: 11,
    textAlign: 'center',
    marginTop: spacing.xs,
  },
});
