// error-capture must be the first import — registers the fatal error handler
// before any other module's initialization code runs.
import '../lib/error-capture';
import '../lib/i18n';
import { initLanguage } from '../lib/i18n';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useFonts } from 'expo-font';
import {
  SpaceGrotesk_400Regular,
  SpaceGrotesk_500Medium,
  SpaceGrotesk_600SemiBold,
} from '@expo-google-fonts/space-grotesk';
import {
  ChakraPetch_600SemiBold,
  ChakraPetch_700Bold,
} from '@expo-google-fonts/chakra-petch';
import {
  SpaceMono_400Regular,
} from '@expo-google-fonts/space-mono';
import { View, Platform } from 'react-native';
import { useEffect, useRef } from 'react';
import * as Notifications from 'expo-notifications';
import {
  initNotificationHandler,
  refreshPushTokenIfGranted,
} from '../lib/notifications';
import { AuthProvider, useAuth } from '../lib/auth-context';
import { OnboardingProvider } from '../lib/onboarding-context';
import { CarProvider } from '../lib/car-context';
import { QuizProvider } from '../lib/quiz-context';
import { RevenueCatProvider, useRevenueCat } from '../lib/revenue-cat';
import { colors } from '../constants/theme';
import { router, useSegments } from 'expo-router';
import { afterSignOut, resetTo } from '../lib/nav';
import { routeAfterSignIn } from '../lib/post-auth';
import { identifyUser, screen } from '../lib/analytics';


// Routes every session change to the right screen.
// Runs once on mount (cold launch) and again whenever the user signs in or out.
function AuthGate() {
  const { session, initializing } = useAuth();
  const segments = useSegments();

  // Analytics: who (user id only) and which screen.
  useEffect(() => { if (!initializing) identifyUser(session?.user?.id ?? null); }, [session?.user?.id, initializing]);
  // On launch and after every sign-in: point this phone's reminders at the signed-in account.
  useEffect(() => { if (session?.user?.id) refreshPushTokenIfGranted(); }, [session?.user?.id]);
  const screenPath = '/' + segments.filter((x) => !x.startsWith('(')).join('/');
  useEffect(() => { screen(screenPath); }, [screenPath]);
  const didRoute = useRef(false);
  const hadSession = useRef(false);

  useEffect(() => {
    if (initializing) return;

    const inAuthGroup = segments[0] === 'auth';
    const inOnboarding = segments[0] === 'onboarding';
    const inQuiz = segments[0] === 'quiz';
    const inTabs = segments[0] === '(tabs)';

    if (!session) {
      // Not signed in: welcome, auth and the car setup (value-first: schedule before sign-in)
      // are open; everything else goes to welcome.
      // Signed out, or the session ran out: straight to sign-in. Never signed in: welcome.
      const first = segments[0] as string | undefined;
      if (!inAuthGroup && !inOnboarding && first !== undefined && first !== 'index' && first !== 'welcome') {
        resetTo(hadSession.current ? afterSignOut.path : '/welcome');
      }
      hadSession.current = false;
      afterSignOut.path = '/auth?returning=1';
      didRoute.current = false;
      return;
    }

    hadSession.current = true;

    // Signed in — figure out where to send them
    // Only reroute if we haven't already done so for this session, or they're
    // stuck on a screen they shouldn't be on (welcome, auth)
    const onPublicScreen = !inTabs && !inOnboarding && !inQuiz && segments[0] !== 'item' && segments[0] !== 'paywall';
    if (!onPublicScreen) return;

    routeAfterSignIn(session.user.id);
  }, [session, initializing]);

  return null;
}

// Redirects expired users to /paywall whenever they land on the tabs.
// Runs inside RevenueCatProvider so it has access to subscription status.
function PaywallGate() {
  const { status } = useRevenueCat();
  const segments = useSegments();

  useEffect(() => {
    if (status === 'loading') return;
    // Profile stays reachable without a subscription: users must always be able
    // to sign out and delete their account (App Review Guideline 5.1.1(v)).
    const onProfile = (segments as string[])[1] === 'profile';
    if (status === 'expired' && segments[0] === '(tabs)' && !onProfile) {
      router.replace('/paywall');
    }
  }, [status, segments[0], (segments as string[])[1]]);

  return null;
}

function AppProviders({ children }: { children: React.ReactNode }) {
  const { session } = useAuth();
  return (
    <RevenueCatProvider userId={session?.user.id ?? ''}>
      {children}
    </RevenueCatProvider>
  );
}

function routeFromNotification(response: Notifications.NotificationResponse) {
  const type = (response.notification.request.content.data as any)?.type;
  if (type === 'maintenance') {
    router.push('/(tabs)/upcoming');
  } else if (type === 'mileage') {
    router.push('/(tabs)');
  }
}

export default function RootLayout() {
  useEffect(() => {
    // Show and clear any fatal error saved from the previous session
    try {
      const FileSystem = require('expo-file-system');
      const path = FileSystem.documentDirectory + 'fatal_error.txt';
      FileSystem.readAsStringAsync(path)
        .then((content: string) => {
          // Debug aid from the crash hunt: never show a raw stack trace to real users.
          if (__DEV__) {
            const { Alert } = require('react-native');
            Alert.alert('Previous crash error', content.substring(0, 800));
          } else {
            console.error('[crash] previous session:', content.substring(0, 2000));
          }
          FileSystem.deleteAsync(path, { idempotent: true }).catch(() => {});
        })
        .catch(() => {});
    } catch {}

    initNotificationHandler();
    initLanguage().catch(() => {});
    // Notification permission is asked after the user adds a car (onboarding/schedule),
    // when the reminder has a reason. Asking on first launch got reflexive "Don't allow".

    if (Platform.OS === 'web') return;

    // Gap 2: cold launch — app was closed and opened via notification tap
    try {
      Notifications.getLastNotificationResponseAsync()
        .then((response) => { if (response) routeFromNotification(response); })
        .catch(() => {});
    } catch {}

    let tapSub: { remove: () => void } | null = null;
    try {
      // Gap 1: tap handler while app is running or backgrounded
      tapSub = Notifications.addNotificationResponseReceivedListener(routeFromNotification);
    } catch {}

    return () => {
      tapSub?.remove();
    };
  }, []);

  const [fontsLoaded] = useFonts({
    SpaceGrotesk_400Regular,
    SpaceGrotesk_500Medium,
    SpaceGrotesk_600SemiBold,
    ChakraPetch_600SemiBold,
    ChakraPetch_700Bold,
    SpaceMono_400Regular,
  });

  if (!fontsLoaded) {
    return <View style={{ flex: 1, backgroundColor: colors.background }} />;
  }

  return (
    <SafeAreaProvider>
      <AuthProvider>
        <CarProvider>
          <OnboardingProvider>
            <QuizProvider>
              <AppProviders>
                <AuthGate />
                <PaywallGate />
                <StatusBar style="light" />
                <Stack
                  screenOptions={{
                    headerShown: false,
                    contentStyle: { backgroundColor: colors.background },
                  }}
                />
              </AppProviders>
            </QuizProvider>
          </OnboardingProvider>
        </CarProvider>
      </AuthProvider>
    </SafeAreaProvider>
  );
}
