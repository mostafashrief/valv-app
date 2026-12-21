import { router } from 'expo-router';
import { resetTo } from './nav';
import { supabase } from './supabase';
import { getPendingCar } from './schedule';

async function userHasCar(userId: string): Promise<boolean> {
  const { data } = await supabase.from('cars').select('id').eq('user_id', userId).limit(1);
  return (data?.length ?? 0) > 0;
}

let routing: Promise<void> | null = null;

/** The auth gate and the email screen both call this after sign-in: only the first one navigates. */
export function routeAfterSignIn(userId: string): Promise<void> {
  routing ??= route(userId).finally(() => setTimeout(() => { routing = null; }, 1500));
  return routing;
}

/** Where a user goes right after signing in (value-first setup, Launch-Plan-v2 part B). */
async function route(userId: string) {
  if (await getPendingCar()) { resetTo('/onboarding/save'); return; }
  resetTo((await userHasCar(userId)) ? '/(tabs)' : '/onboarding/car-details');
}
