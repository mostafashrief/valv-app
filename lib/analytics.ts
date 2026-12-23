import PostHog from 'posthog-react-native';

// PostHog (EU Cloud). The project key is public by design: it can only send events.
const KEY = process.env.EXPO_PUBLIC_POSTHOG_KEY ?? 'phc_AqW8SuhRQfvNwqNFZZ4aB58ezWTFuFUNzvqQf9pVYD4i';

let client: PostHog | null = null;
try {
  client = new PostHog(KEY, {
    host: 'https://eu.i.posthog.com',
    captureAppLifecycleEvents: true, // installs, opens, updates
    // Default waits for 20 events: people who quit setup early would vanish from the funnel.
    flushAt: 3,
    flushInterval: 5000,
  });
} catch (e) {
  console.warn('[analytics] init failed', e);
}

/**
 * The funnel, in order (build it in PostHog → Product analytics → Funnel):
 * language_chosen → setup_started → car_selected → oil_selected → schedule_viewed → schedule_save_tapped
 * → car_saved → profile_completed → paywall_viewed → trial_started
 * Usage after setup: km_logged, service_logged, oil_reminder_changed, car_suggested.
 */
export type EventName =
  | 'language_chosen' | 'setup_started' | 'car_selected' | 'oil_selected' | 'schedule_viewed' | 'schedule_save_tapped'
  | 'car_saved' | 'profile_completed' | 'paywall_viewed' | 'trial_started' | 'subscription_started' | 'purchase_cancelled' | 'purchase_failed'
  | 'restore_tapped' | 'km_logged' | 'service_logged' | 'service_deleted' | 'oil_reminder_changed' | 'car_suggested'
  | 'sign_in_failed' | 'car_scanned';

export function track(event: EventName, props?: Record<string, string | number | boolean | null>) {
  try { client?.capture(event, props ?? undefined); } catch {}
}

export function screen(name: string) {
  try { client?.screen(name); } catch {}
}

// User id only: no email, name or phone goes to PostHog.
let identified: string | null = null;
export function identifyUser(userId: string | null) {
  try {
    if (userId && userId !== identified) { client?.identify(userId); identified = userId; }
    if (!userId && identified) { client?.reset(); identified = null; }
  } catch {}
}

/** Bucket mileage so we learn the car's age profile without storing exact readings. */
export const kmBucket = (km: number) =>
  km < 20000 ? '<20k' : km < 60000 ? '20-60k' : km < 120000 ? '60-120k' : km < 200000 ? '120-200k' : '200k+';
