import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import * as AppleAuthentication from 'expo-apple-authentication';
import * as Google from 'expo-auth-session/providers/google';
import * as WebBrowser from 'expo-web-browser';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from './supabase';
import { clearPhotoLinks } from './photos';
import i18n from './i18n';
import { track } from './analytics';
import { forgetPushToken } from './notifications';

/** Plain words for the person; the technical reason goes to analytics (no personal data). */
function friendly(method: string, reason: unknown, message: string): string {
  console.error(`[auth] ${method} failed:`, reason);
  track('sign_in_failed', { method, reason: String(reason ?? 'unknown').slice(0, 80) });
  return message;
}

const GOOGLE_IOS_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID;

interface AuthContextValue {
  session: Session | null;
  initializing: boolean;
  /** Error from the Google sign-in that finishes in the background, shown by the auth screen. */
  googleError: string | null;
  googleLoading: boolean;
  signUp: (email: string, password: string) => Promise<{ error: string | null }>;
  signIn: (email: string, password: string) => Promise<{ error: string | null; session?: any }>;
  signInWithApple: () => Promise<{ error: string | null }>;
  signInWithGoogle: () => Promise<{ error: string | null }>;
  signInWithPhone: (e164Phone: string) => Promise<{ error: string | null }>;
  verifyOtp: (e164Phone: string, code: string) => Promise<{ error: string | null }>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [initializing, setInitializing] = useState(true);
  const [googleError, setGoogleError] = useState<string | null>(null);
  const [googleLoading, setGoogleLoading] = useState(false);

  // Must be inside component, not module level — calling native modules at
  // module load time can crash before the bridge is fully ready.
  WebBrowser.maybeCompleteAuthSession();

  // useAuthRequest throws an invariant if iosClientId is undefined/empty.
  // Fall back to a placeholder so the hook never throws at render time;
  // signInWithGoogle guards against a missing real client ID before prompting.
  const [_googleRequest, googleResponse, promptGoogleAsync] = Google.useAuthRequest({
    iosClientId: GOOGLE_IOS_CLIENT_ID || 'placeholder',
    webClientId: 'placeholder', // web preview only (Google sign-in is iOS-only); keeps the hook from throwing
  });

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setInitializing(false);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, newSession) => {
      setSession(newSession);
    });

    return () => listener.subscription.unsubscribe();
  }, []);

  // expo-auth-session's code exchange has no error path: if it fails, no second
  // response ever arrives. Stop the spinner and tell the user after 20 s.
  useEffect(() => {
    if (!googleLoading) return;
    const timer = setTimeout(() => {
      setGoogleLoading(false);
      setGoogleError('Google sign-in timed out. Please try again.');
    }, 20_000);
    return () => clearTimeout(timer);
  }, [googleLoading]);

  // Resolve the Google token once the auth session (and the automatic code
  // exchange) completes. The ID token arrives either in params or in
  // `authentication`, depending on the response type. Every failure is surfaced:
  // a silent failure here looks like "Google finishes and nothing happens".
  useEffect(() => {
    if (!googleResponse) return;
    if (googleResponse.type === 'error') {
      setGoogleLoading(false);
      setGoogleError(googleResponse.error?.message ?? 'Google sign-in failed.');
      return;
    }
    if (googleResponse.type !== 'success') { setGoogleLoading(false); return; }

    const idToken =
      googleResponse.authentication?.idToken || (googleResponse.params as any)?.id_token;
    if (!idToken) {
      // Code exchange still running: the hook re-emits with the token.
      if ((googleResponse.params as any)?.code && !googleResponse.authentication) return;
      setGoogleLoading(false);
      setGoogleError('Google did not return an ID token. Please try again.');
      return;
    }
    supabase.auth
      .signInWithIdToken({ provider: 'google', token: idToken })
      .then(({ error }) => {
        if (error) {
          console.error('[auth] Google signInWithIdToken failed:', error.message);
          setGoogleError(error.message);
        }
      })
      .catch((e) => setGoogleError(String(e?.message ?? e)))
      .finally(() => setGoogleLoading(false));
  }, [googleResponse]);

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      initializing,
      googleError,
      googleLoading,
      signUp: async (email, password) => {
        const { error } = await supabase.auth.signUp({ email, password });
        return { error: error?.message ?? null };
      },
      signIn: async (email, password) => {
        const { data, error } = await supabase.auth.signInWithPassword({ email, password });
        const wrong = error?.code === 'invalid_credentials';
        return { error: wrong ? i18n.t('auth.wrongPassword') : error?.message ?? null, session: data.session };
      },
      signInWithApple: async () => {
        try {
          const credential = await AppleAuthentication.signInAsync({
            requestedScopes: [
              AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
              AppleAuthentication.AppleAuthenticationScope.EMAIL,
            ],
          });
          if (!credential.identityToken) return { error: friendly('apple', 'no_token', i18n.t('auth.appleFailed')) };
          const { data, error } = await supabase.auth.signInWithIdToken({
            provider: 'apple',
            token: credential.identityToken,
          });
          if (error) return { error: friendly('apple', error.code ?? error.message, i18n.t('auth.appleFailed')) };
          // Apple only shares the name on the very first sign-in: store it now.
          const given = credential.fullName?.givenName;
          const family = credential.fullName?.familyName;
          if (data.user && (given || family)) {
            await supabase.auth.updateUser({
              data: { first_name: given ?? undefined, last_name: family ?? undefined },
            }).catch(() => {});
          }
          return { error: null };
        } catch (e: any) {
          if (e.code === 'ERR_REQUEST_CANCELED') return { error: null };
          return { error: friendly('apple', e.code ?? e.message, i18n.t('auth.appleFailed')) };
        }
      },
      signInWithGoogle: async () => {
        if (!GOOGLE_IOS_CLIENT_ID) return { error: friendly('google', 'no_client_id', i18n.t('auth.googleFailed')) };
        setGoogleError(null);
        try {
          const result = await promptGoogleAsync();
          if (result.type === 'cancel' || result.type === 'dismiss') return { error: null };
          if (result.type === 'error') return { error: friendly('google', result.error?.message, i18n.t('auth.googleFailed')) };
          // Success: the googleResponse effect above exchanges the token with Supabase.
          setGoogleLoading(true);
          return { error: null };
        } catch (e: any) {
          return { error: friendly('google', e.code ?? e.message, i18n.t('auth.googleFailed')) };
        }
      },
      signInWithPhone: async (e164Phone) => {
        const { error } = await supabase.auth.signInWithOtp({ phone: e164Phone });
        return { error: error?.message ?? null };
      },
      verifyOtp: async (e164Phone, code) => {
        const { error } = await supabase.auth.verifyOtp({
          phone: e164Phone,
          token: code,
          type: 'sms',
        });
        return { error: error?.message ?? null };
      },
      signOut: async () => {
        // 'local' always clears the session on this device, even offline or when
        // the server call fails. The default ('global') keeps the session on a
        // network error, and AuthGate then routes the user straight back in.
        if (session?.user) await forgetPushToken(session.user.id);
        const { error } = await supabase.auth.signOut({ scope: 'local' });
        if (error) console.error('[auth] signOut failed:', error.message);
        setSession(null);
        clearPhotoLinks();
        await AsyncStorage.removeItem('active_car_id').catch(() => {});
      },
    }),
    [session, initializing, googleError, googleLoading, promptGoogleAsync],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
