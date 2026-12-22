import React, { useState, useEffect } from 'react';
import { BackButton } from '../../components/BackButton';
import Svg, { Path } from 'react-native-svg';
import { ScrollView, View, Text, StyleSheet, Platform, Pressable, Image, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import * as AppleAuthentication from 'expo-apple-authentication';
import { Button } from '../../components/Button';
import { colors, radii, spacing, typography } from '../../constants/theme';
import { useAuth } from '../../lib/auth-context';
import { Icon } from '../../components/Icon';
import { LogoStack } from '../../components/Logo';

const APPLE_LOGO = 'M12.152 6.896c-.948 0-2.415-1.078-3.96-1.04-2.04.027-3.91 1.183-4.961 3.014-2.117 3.675-.546 9.103 1.519 12.09 1.013 1.454 2.208 3.09 3.792 3.039 1.52-.065 2.09-.987 3.935-.987 1.831 0 2.35.987 3.96.948 1.637-.026 2.676-1.48 3.676-2.948 1.156-1.688 1.636-3.325 1.662-3.415-.039-.013-3.182-1.221-3.22-4.857-.026-3.04 2.48-4.494 2.597-4.559-1.429-2.09-3.623-2.324-4.39-2.376-2-.156-3.675 1.09-4.61 1.09zM15.53 3.83c.843-1.012 1.4-2.427 1.245-3.83-1.207.052-2.662.805-3.532 1.818-.78.896-1.454 2.338-1.273 3.714 1.338.104 2.715-.688 3.559-1.701';

// One layout for both providers, so logo size, text size and weight always match. Apple allows
// a custom button when it keeps the Apple logo, an approved title and equal prominence.
function ProviderButton({ logo, label, onPress, disabled, busy }: {
  logo: React.ReactNode; label: string; onPress: () => void; disabled?: boolean; busy?: boolean;
}) {
  return (
    <Pressable
      style={({ pressed }) => [styles.provider, pressed && styles.pressed]}
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      {busy ? <ActivityIndicator color="#000000" /> : (
        <>
          <View style={styles.providerLogo}>{logo}</View>
          <Text style={styles.providerText} maxFontSizeMultiplier={1.2}>{label}</Text>
        </>
      )}
    </Pressable>
  );
}


export default function AuthChoice() {
  const { t } = useTranslation();
  // Has an account (just signed out, or said so on the welcome screen): sign-in words, not sign-up.
  const returning = !!useLocalSearchParams<{ returning?: string }>().returning;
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
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false} alwaysBounceVertical={false}>
      <View style={styles.content}>
        <LogoStack size={96} />
        {returning && <Text style={styles.title}>{t('auth.signInTitle')}</Text>}
        <Text style={[styles.brandLine, returning && { marginTop: spacing.xs }]}>{t(returning ? 'auth.signInSub' : 'auth.brandLine')}</Text>
      </View>

      <View style={styles.footer}>
        <Text style={styles.sub}>{t(returning ? 'auth.sameWay' : 'auth.choiceSub')}</Text>
        {(error || googleError) ? <Text style={styles.error}>{error || t('auth.googleFailed')}</Text> : null}

        {((Platform.OS === 'ios' && appleAvailable === true) || (__DEV__ && Platform.OS === 'web')) && (
          <ProviderButton
            logo={<Svg width={24} height={24} viewBox="0 0 24 24"><Path d={APPLE_LOGO} fill="#000000" /></Svg>}
            label={t('auth.withApple')}
            onPress={handleApple}
            disabled={loading || googleLoading}
          />
        )}
        <ProviderButton
          logo={<Image source={require('../../assets/google-g.png')} style={styles.googleLogo} />}
          label={t('auth.withGoogle')}
          onPress={handleGoogle}
          disabled={loading || googleLoading}
          busy={googleLoading}
        />

        <View style={styles.dividerRow}>
          <View style={styles.dividerLine} />
          <Text style={styles.dividerText}>{t('common.or')}</Text>
          <View style={styles.dividerLine} />
        </View>

        {/* Email */}
        <Button
          label={t('auth.withEmail')}
          variant="secondary"
          onPress={() => router.push(returning ? '/auth/email?mode=signin' : '/auth/email')}
        />

        {returning && (
          <Pressable onPress={() => router.push('/onboarding/car-details')} hitSlop={8} style={styles.newHere} accessibilityRole="button">
            <Text style={styles.newHereText}>{t('auth.newHere')}</Text>
          </Pressable>
        )}

        <View style={styles.privacyRow}>
          <Icon name="lock" size={11} color={colors.textMuted} />
          <Text style={styles.privacy}>{t('auth.privacy')}</Text>
        </View>
      </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background, justifyContent: 'space-between' },

  scroll: { flexGrow: 1 },
  content: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.lg, paddingVertical: spacing.xl },
  title: { ...typography.title, color: colors.text, marginTop: spacing.lg, textAlign: 'center' },
  newHere: { alignSelf: 'center', paddingVertical: spacing.sm },
  newHereText: { ...typography.body, color: colors.orange, fontSize: 15 },
  brandLine: { ...typography.body, color: colors.text, fontSize: 18, lineHeight: 26, textAlign: 'center', marginTop: spacing.lg, maxWidth: 300 },
  sub: { ...typography.body, color: colors.textMuted, fontSize: 14, textAlign: 'center', marginBottom: spacing.sm },

  footer: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xl, gap: spacing.sm },

  error: { ...typography.body, color: colors.overdue, marginBottom: spacing.sm, textAlign: 'center' },

  provider: {
    height: 54, borderRadius: radii.md, backgroundColor: '#FFFFFF',
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10,
  },
  providerLogo: { width: 24, height: 24, alignItems: 'center', justifyContent: 'center' },
  providerText: { color: '#000000', fontSize: 19, fontWeight: '600' },
  googleLogo: { width: 24, height: 24 },
  pressed: { opacity: 0.85 },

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
