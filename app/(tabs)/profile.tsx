import React, { useState, useEffect } from 'react';
import { afterSignOut, resetTo } from '../../lib/nav';
import {
  View, Text, StyleSheet, Pressable, ScrollView, Alert, ActivityIndicator, Linking, Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import * as AppleAuthentication from 'expo-apple-authentication';
import { colors, radii, spacing, typography } from '../../constants/theme';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../lib/auth-context';
import { useCar, type Car } from '../../lib/car-context';
import i18n, { setLanguage, type SupportedLanguage } from '../../lib/i18n';
import { BackChevron, Icon } from '../../components/Icon';

// The one public Carvalv address. Also on carvalv.com and the privacy policy.
const SUPPORT_EMAIL = 'carvalvapp@gmail.com';

function calcCompletion(profile: any): number {
  if (!profile) return 20; // just account, no quiz done yet
  // Only count fields the quiz actually collects
  const fields = ['first_name', 'phone', 'city', 'last_name', 'age', 'gender'];
  const filled = fields.filter((f) => profile[f] != null).length;
  return Math.round(20 + (filled / fields.length) * 80);
}

export default function Profile() {
  const { t } = useTranslation();
  const router = useRouter();
  const { session, signOut } = useAuth();
  const { cars, activeCar, setActiveCar, reloadCars } = useCar();
  const [signingOut, setSigningOut] = useState(false);
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [profile, setProfile] = useState<any>(null);
  const [completion, setCompletion] = useState(20);
  const currentLang = i18n.language as SupportedLanguage;

  // Apple "Hide My Email" gives a random @privaterelay.appleid.com address.
  // Show where the account comes from instead of a string the user doesn't recognise.
  const email = session?.user.email ?? '';
  const provider = (session?.user.app_metadata?.provider as string | undefined) ?? 'email';
  const isApplePrivateRelay = email.endsWith('@privaterelay.appleid.com');
  const accountLabel = isApplePrivateRelay
    ? t('profile.appleRelay')
    : email
      ? `${email}${provider === 'google' ? ' · Google' : provider === 'apple' ? ' · Apple' : ''}`
      : '—';

  // Separate from the car list on purpose: a problem here must never hide someone's cars.
  const [vins, setVins] = useState<Record<string, string>>({});
  useEffect(() => {
    if (!session?.user) return;
    supabase.from('cars').select('id, vin').eq('user_id', session.user.id)
      .then(({ data }) => setVins(Object.fromEntries((data ?? []).filter((c: any) => c.vin).map((c: any) => [c.id, c.vin]))));
  }, [session?.user, cars]);

  useFocusEffect(React.useCallback(() => {
    if (!session?.user) return;
    supabase.from('profiles').select('*').eq('user_id', session.user.id).single()
      .then(({ data }) => {
        setProfile(data);
        setCompletion(calcCompletion(data));
      });
  }, [session?.user]));

  const handleDeleteAccount = () => {
    Alert.alert(
      t('profile.deleteAccountTitle'),
      t('profile.deleteAccountMessage'),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('profile.deleteAccountConfirm'), style: 'destructive', onPress: async () => {
            setDeletingAccount(true);
            try {
              const { data: { session: currentSession } } = await supabase.auth.getSession();
              // Apple sign-in accounts: get a fresh authorization code so the server
              // can revoke the Apple token (required by Apple on account deletion).
              let appleCode: string | undefined;
              if (provider === 'apple' && Platform.OS === 'ios') {
                try {
                  const cred = await AppleAuthentication.signInAsync({ requestedScopes: [] });
                  appleCode = cred.authorizationCode ?? undefined;
                } catch {
                  // Cancelled: still delete the account; the token just isn't revoked.
                }
              }
              const res = await fetch(
                `${process.env.EXPO_PUBLIC_SUPABASE_URL}/functions/v1/delete-account`,
                {
                  method: 'POST',
                  headers: {
                    Authorization: `Bearer ${currentSession?.access_token}`,
                    'Content-Type': 'application/json',
                  },
                  body: JSON.stringify({ apple_authorization_code: appleCode }),
                }
              );
              if (!res.ok) throw new Error('Failed to delete account');
              afterSignOut.path = '/welcome'; // no "your record is waiting" after deleting it
              await signOut();
              resetTo('/welcome');
            } catch {
              Alert.alert(t('errors.generic'), t('profile.deleteAccountError'));
            } finally {
              setDeletingAccount(false);
            }
          },
        },
      ]
    );
  };

  const contactUs = () => {
    Linking.openURL(`mailto:${SUPPORT_EMAIL}`).catch(() =>
      Alert.alert(t('profile.contactUs'), t('profile.noEmailApp', { email: SUPPORT_EMAIL })));
  };

  const handleSignOut = async () => {
    Alert.alert(t('profile.signOutTitle'), t('profile.signOutMessage'), [
      { text: t('profile.signOutCancel'), style: 'cancel' },
      {
        text: t('profile.signOutConfirm'), style: 'destructive', onPress: async () => {
          setSigningOut(true);
          try {
            await signOut();
          } finally {
            setSigningOut(false);
            resetTo('/auth?returning=1');
          }
        },
      },
    ]);
  };

  const switchCar = (car: Car) => {
    setActiveCar(car);
  };

  const handleDeleteCar = (car: Car) => {
    Alert.alert(
      t('profile.deleteCarTitle', { car: `${car.brand} ${car.model}` }),
      t('profile.deleteCarMessage'),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('profile.deleteCarConfirm'), style: 'destructive', onPress: async () => {
            const { error } = await supabase.from('cars').delete().eq('id', car.id);
            if (error) { Alert.alert(t('errors.generic'), error.message); return; }
            const remaining = cars.filter((c) => c.id !== car.id);
            if (activeCar?.id === car.id && remaining[0]) setActiveCar(remaining[0]);
            await reloadCars();
            // No car left: the tabs have nothing to show, so start the add-car flow.
            if (remaining.length === 0) resetTo('/onboarding/car-details');
          },
        },
      ]
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>

        <Text style={styles.label}>{t('profile.label')}</Text>
        <Text style={styles.title}>{t('profile.title')}</Text>

        <View style={styles.section}>
          <Text style={styles.sectionLabel}>{t('profile.emailLabel')}</Text>
          <Text style={styles.sectionValue}>{accountLabel}</Text>
          {isApplePrivateRelay && (
            <Text style={styles.sectionHint}>{t('profile.appleRelayHint')}</Text>
          )}
        </View>

        {completion < 100 && (
          <Pressable style={styles.completionBanner} onPress={() => router.push('/quiz/name?from=profile')}>
            <View style={styles.completionTop}>
              <Text style={styles.completionTitle}>{t('profile.completionTitle', { percent: completion })}</Text>
              <Text style={styles.completionCta}>{t('profile.completionCta')}</Text>
            </View>
            <View style={styles.progressBar}>
              <View style={[styles.progressFill, { width: `${completion}%` }]} />
            </View>
            <Text style={styles.completionSub}>{t('profile.completionSub')}</Text>
          </Pressable>
        )}

        <View style={styles.divider} />

        <Text style={styles.sectionTitle}>{t('profile.myCars')}</Text>
        {cars.map((car) => {
          const isActive = activeCar?.id === car.id;
          return (
            <Pressable
              key={car.id}
              style={[styles.carCard, isActive && styles.carCardActive]}
              onPress={() => switchCar(car)}
            >
              <View style={styles.carInfo}>
                <Text style={styles.carName}>{car.brand} {car.model}</Text>
                <Text style={styles.carMeta}>{car.year} · {car.current_mileage_km.toLocaleString('en-US')} {t('common.km')}</Text>
                {vins[car.id] ? <Text style={styles.carMeta} selectable>VIN {vins[car.id]}</Text> : null}
              </View>
              <View style={styles.carActions}>
                {isActive && (
                  <View style={styles.activeBadge}>
                    <Text style={styles.activeBadgeText}>{t('profile.activeBadge')}</Text>
                  </View>
                )}
                <Pressable
                  style={styles.deleteBtn}
                  onPress={() => handleDeleteCar(car)}
                  hitSlop={8}
                >
                  <Icon name="x" size={16} color={colors.textMuted} />
                </Pressable>
              </View>
            </Pressable>
          );
        })}

        <Pressable style={styles.addCarBtn} onPress={() => router.push('/onboarding/car-details')}>
          <Text style={styles.addCarText}>{t('profile.addCar')}</Text>
        </Pressable>

        <View style={styles.divider} />

        <View style={styles.langRow}>
          <Text style={styles.langLabel}>{t('profile.language')}</Text>
          <View style={styles.langToggle}>
            {(['en', 'ar'] as SupportedLanguage[]).map((lang) => (
              <Pressable
                key={lang}
                style={[styles.langOption, currentLang === lang && styles.langOptionActive]}
                onPress={() => setLanguage(lang)}
              >
                <Text style={[styles.langOptionText, currentLang === lang && styles.langOptionTextActive]}>
                  {lang === 'en' ? 'English' : 'عربي'}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>

        <Pressable style={styles.linkRow} onPress={() => Linking.openURL('https://apps.apple.com/account/subscriptions')} accessibilityRole="link">
          <Text style={styles.langLabel}>{t('profile.manageSub')}</Text>
          <View style={{ transform: [{ scaleX: -1 }] }}><BackChevron size={16} color={colors.textMuted} /></View>
        </Pressable>

        <Pressable style={styles.linkRow} onPress={contactUs} accessibilityRole="link">
          <Text style={styles.langLabel}>{t('profile.contactUs')}</Text>
          <Text style={styles.contactEmail}>{SUPPORT_EMAIL}</Text>
        </Pressable>

        <Pressable style={styles.signOutBtn} onPress={handleSignOut} disabled={signingOut}>
          {signingOut
            ? <ActivityIndicator color={colors.overdue} size="small" />
            : <Text style={styles.signOutText}>{t('profile.signOut')}</Text>
          }
        </Pressable>

        <Pressable style={styles.deleteAccountBtn} onPress={handleDeleteAccount} disabled={deletingAccount}>
          {deletingAccount
            ? <ActivityIndicator color={colors.steel} size="small" />
            : <Text style={styles.deleteAccountText}>{t('profile.deleteAccount')}</Text>
          }
        </Pressable>

        <Pressable style={styles.privacyBtn} onPress={() => Linking.openURL('https://www.carvalv.com/privacy')}>
          <Text style={styles.privacyText}>{t('profile.privacy')}</Text>
        </Pressable>

      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  content: { paddingHorizontal: spacing.lg, paddingTop: spacing.lg, paddingBottom: spacing.xxl },

  label: { ...typography.label, color: colors.orange },
  title: { ...typography.title, color: colors.text, marginTop: 4, marginBottom: spacing.lg },

  section: { marginBottom: spacing.md },
  sectionLabel: { ...typography.label, color: colors.textMuted, marginBottom: 4 },
  sectionValue: { ...typography.body, color: colors.text },
  sectionHint: { ...typography.body, color: colors.textMuted, fontSize: 12, marginTop: 4 },

  divider: { height: 1, backgroundColor: colors.border, marginVertical: spacing.lg },

  sectionTitle: { ...typography.label, color: colors.textMuted, marginBottom: spacing.sm },

  carCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    borderWidth: 1.5,
    borderColor: colors.border,
    padding: spacing.md,
    marginBottom: spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
  },
  carCardActive: { borderColor: colors.orange },
  carInfo: { flex: 1 },
  carName: { ...typography.body, color: colors.text, fontWeight: '600' },
  carMeta: { ...typography.body, color: colors.textMuted, fontSize: 13, marginTop: 2 },
  carActions: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginStart: spacing.sm },
  deleteBtn: {
    width: 28, height: 28, borderRadius: 14,
    backgroundColor: colors.overdue + '22',
    alignItems: 'center', justifyContent: 'center',
  },
  deleteBtnText: { color: colors.overdue, fontSize: 12, fontWeight: '700' },
  activeBadge: {
    backgroundColor: colors.orange + '22',
    borderRadius: radii.pill,
    paddingVertical: 3,
    paddingHorizontal: spacing.sm,
  },
  activeBadgeText: { ...typography.label, color: colors.orange, fontSize: 10 },

  linkRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: spacing.md, marginBottom: spacing.sm },

  addCarBtn: {
    borderWidth: 1.5,
    borderColor: colors.border,
    borderStyle: 'dashed',
    borderRadius: radii.md,
    padding: spacing.md,
    alignItems: 'center',
    marginTop: spacing.sm,
  },
  addCarText: { ...typography.body, color: colors.textMuted },

  completionBanner: {
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    borderWidth: 1.5,
    borderColor: colors.orange + '55',
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  completionTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.sm },
  completionTitle: { ...typography.body, color: colors.text, fontWeight: '600' },
  completionCta: { ...typography.label, color: colors.orange },
  progressBar: { height: 4, backgroundColor: colors.border, borderRadius: 2, marginBottom: spacing.sm },
  progressFill: { height: 4, backgroundColor: colors.orange, borderRadius: 2 },
  completionSub: { ...typography.body, color: colors.textMuted, fontSize: 13 },

  langRow: {
    flexDirection: 'row', alignItems: 'center',
    justifyContent: 'space-between', marginBottom: spacing.md,
  },
  langLabel: { ...typography.label, color: colors.textMuted },
  langToggle: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  langOption: {
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
  },
  langOptionActive: { backgroundColor: colors.orange },
  langOptionText: { ...typography.label, color: colors.textMuted, fontSize: 12 },
  langOptionTextActive: { color: colors.engineBlack },

  contactEmail: { ...typography.label, color: colors.textMuted, fontSize: 12, textTransform: 'none', letterSpacing: 0 },

  signOutBtn: {
    borderWidth: 1.5,
    borderColor: colors.overdue + '44',
    borderRadius: radii.pill,
    paddingVertical: spacing.md,
    alignItems: 'center',
  },
  signOutText: { ...typography.button, color: colors.overdue },

  deleteAccountBtn: {
    alignItems: 'center',
    paddingVertical: spacing.md,
    marginTop: spacing.sm,
  },
  deleteAccountText: { ...typography.label, color: colors.steel, fontSize: 12 },

  privacyBtn: { alignItems: 'center', paddingVertical: spacing.sm },
  privacyText: { ...typography.label, color: colors.steel, fontSize: 12, textDecorationLine: 'underline' },
});
