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

// Call this once at app startup (in _layout.tsx) to load the saved language
export async function initLanguage() {
  try {
    // Apply RTL here (not at module level) to avoid a bridge restart during init.
    I18nManager.allowRTL(true);
    const targetRTL = cachedLanguage === 'ar';
    if (I18nManager.isRTL !== targetRTL) {
      I18nManager.forceRTL(targetRTL);
    }

    const saved = await AsyncStorage.getItem(LANG_KEY) as SupportedLanguage | null;
    if (saved && SUPPORTED_LANGUAGES.includes(saved)) {
      cachedLanguage = saved;
      await i18n.changeLanguage(saved);
      if (I18nManager.isRTL !== isRTL(saved)) {
        I18nManager.forceRTL(isRTL(saved));
      }
    }
  } catch {}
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
  if (needsRTLChange) {
    I18nManager.forceRTL(isRTL(lang));
    // RTL layout change requires a full JS bundle reload
    try {
      const Updates = require('expo-updates');
      await Updates.reloadAsync();
    } catch {
      // In Expo Go or dev client, reloadAsync may not work — fall back to a no-op;
      // the user will see RTL apply on next cold launch.
    }
  }
}

export default i18n;
