import { router } from 'expo-router';

/**
 * Go to a screen and forget everything before it. Use at every "point of no return"
 * (signed in, car saved, profile done, trial started, signed out): a back swipe must
 * never return to a finished setup screen, where "Save" would create a duplicate car.
 */
export function resetTo(path: string) {
  try { if (router.canDismiss()) router.dismissAll(); } catch {}
  router.replace(path as any);
}
