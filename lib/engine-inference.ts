import { supabase } from './supabase';
import { modelFilter } from './model-names';
import type { TransmissionType, TimingSystemType } from '../types/car';

/**
 * Work out gearbox + timing from the car's schedule (any level: official, manual-based, estimated), so onboarding never asks
 * (founder decision 16 Dec: most users don't know, and the question confused them).
 *
 * - Gearbox: the type the schedule lists. If it lists several (Nissan lists CVT fluid
 *   and manual gearbox oil) we take the automatic one: most cars sold in Egypt are
 *   automatic. No gearbox item in the schedule -> 'automatic' (nothing gets filtered).
 * - Timing: 'belt' if the schedule has a timing-belt item, else 'chain'.
 * - No official schedule -> timing stays undefined: the belt item is KEPT with a
 *   "check if your engine has one" note. A needless reminder is cheap; a missed belt
 *   can wreck the engine.
 */
export async function inferEngineConfig(
  brand: string,
  model: string,
  year?: number,
): Promise<{ transmission: TransmissionType; timingSystem?: TimingSystemType }> {
  const { data: rows } = await supabase
    .from('maintenance_schedules')
    .select('name, year_from, year_to')
    .eq('brand', brand)
    .or(modelFilter(model));
  // Generations share a model name (Elantra HD/MD/AD/CN7): only this car's years count.
  const data = (rows ?? []).filter((r: any) =>
    year == null || ((r.year_from == null || r.year_from <= year) && (r.year_to == null || r.year_to >= year)));

  if (!data || data.length === 0) return { transmission: 'automatic' };
  const names = data.map((r: any) => String(r.name).toLowerCase());
  const any = (...keys: string[]) => names.some((n) => keys.some((k) => n.includes(k)));

  let transmission: TransmissionType = 'automatic';
  if (any('dsg', 'dct')) transmission = 'dsg';
  else if (any('cvt')) transmission = 'cvt';
  else if (any('transmission fluid (at)', 'at fluid')) transmission = 'automatic';
  else if (any('gearbox oil', 'manual transmission oil')) transmission = 'manual';

  const timingSystem: TimingSystemType = any('timing belt') ? 'belt' : 'chain';
  return { transmission, timingSystem };
}
