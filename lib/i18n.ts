import { useSyncExternalStore } from 'react';
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import * as Localization from 'expo-localization';
import { I18nManager } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

import en from '../locales/en.json';
import ar from '../locales/ar.json';

export const SUPPORTED_LANGUAGES = ['ar', 'en'] as const;
export type SupportedLanguage = (typeof SUPPORTED_LANGUAGES)[number];

const LANG_KEY = 'app_language';

// Arabic is the default for all new users.
// If the device is explicitly set to English, respect that — otherwise Arabic.
let deviceLocale = 'ar';
try { deviceLocale = Localization.getLocales()[0]?.languageCode ?? 'ar'; } catch {}
const fallbackLanguage: SupportedLanguage = deviceLocale === 'en' ? 'en' : 'ar';

// Read persisted language synchronously from a module-level cache
// (AsyncStorage is async; we prime the cache in initLanguage below)
let cachedLanguage: SupportedLanguage = fallbackLanguage;

// null = still reading storage, false = never picked: the first screen asks.
let chosen: boolean | null = null;
const watchers = new Set<() => void>();
const setChosen = (v: boolean) => { chosen = v; watchers.forEach((w) => w()); };

/** Has this person picked a language yet? Drives the first screen. */
export function useLanguageChosen() {
  return useSyncExternalStore((w) => { watchers.add(w); return () => { watchers.delete(w); }; }, () => chosen, () => chosen);
}

export const isRTL = (lang: SupportedLanguage) => lang === 'ar';

// RTL setup is deferred to initLanguage() to avoid triggering a bridge
// restart at module load time (I18nManager.forceRTL at module level can
// cause the JS bundle to reload mid-init, producing a fatal JS error).

try {
  i18n.use(initReactI18next).init({
    resources: {
      en: { translation: en },
      ar: { translation: ar },
    },
    lng: cachedLanguage,
    fallbackLng: 'ar',
    interpolation: { escapeValue: false },
    compatibilityJSON: 'v4',
  });
} catch {}

// forceRTL(false) alone isn't enough: on a phone set to Arabic, iOS still mirrors the app
// while RTL is allowed, so English came out right-to-left. Allow it only for Arabic.
function applyDirection(lang: SupportedLanguage) {
  I18nManager.allowRTL(isRTL(lang));
  I18nManager.forceRTL(isRTL(lang));
}

// Call this once at app startup (in _layout.tsx) to load the saved language
export async function initLanguage() {
  try {
    const saved = await AsyncStorage.getItem(LANG_KEY) as SupportedLanguage | null;
    if (saved && SUPPORTED_LANGUAGES.includes(saved)) {
      cachedLanguage = saved;
      if (i18n.language !== saved) await i18n.changeLanguage(saved);
    }
    applyDirection(cachedLanguage);
    setChosen(!!saved);
  } catch { setChosen(false); }
}

export async function setLanguage(lang: SupportedLanguage) {
  await AsyncStorage.setItem(LANG_KEY, lang);
  await i18n.changeLanguage(lang);
  // Remember the language on the server so push reminders arrive in it.
  try {
    const { supabase } = require('./supabase');
    const { data: { user } } = await supabase.auth.getUser();
    if (user) await supabase.from('profiles').update({ language: lang }).eq('user_id', user.id);
  } catch {}
  const needsRTLChange = I18nManager.isRTL !== isRTL(lang);
  applyDirection(lang);
  if (needsRTLChange) {
    // RTL layout change requires a full JS bundle reload
    try {
      const Updates = require('expo-updates');
      await Updates.reloadAsync();
      return; // the app restarts on the next screen, already in the right direction
    } catch {
      // In Expo Go or dev client, reloadAsync may not work — fall back to a no-op;
      // the user will see RTL apply on next cold launch.
    }
  }
  setChosen(true);
}

export default i18n;
