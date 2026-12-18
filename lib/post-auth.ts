import { router } from 'expo-router';
import { resetTo } from './nav';
import { supabase } from './supabase';
import { getPendingCar } from './schedule';

async function userHasCar(userId: string): Promise<boolean> {
  const { data } = await supabase.from('cars').select('id').eq('user_id', userId).limit(1);
  return (data?.length ?? 0) > 0;
}

/** Where a user goes right after signing in (value-first setup, Launch-Plan-v2 part B). */
export async function routeAfterSignIn(userId: string) {
  if (await getPendingCar()) { resetTo('/onboarding/save'); return; }
  resetTo((await userHasCar(userId)) ? '/(tabs)' : '/onboarding/car-details');
}
