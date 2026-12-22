import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from './supabase';
import { OIL_DEFAULT_REMIND_KM, OIL_SOURCE, gradeForUnsure, isEngineOilItem } from './oil';
import { requestNotificationPermission, scheduleMileageReminder } from './notifications';
import { modelFilter } from './model-names';
import { estimatedSchedule } from '../data/estimated-schedules';
import type { OnboardingDraft } from '../types/car';

// Value-first setup (Launch-Plan-v2 part B): the schedule is built BEFORE sign-in
// (maintenance_schedules is public-read), shown to the user, then saved once they
// sign in. The pending car survives the sign-in hop (and an app restart) in AsyncStorage.

const TIMING_BELT_NAMES = ['timing belt', 'coolant pump drive belt'];
const DSG_NAMES    = ['dsg fluid', 's-tronic fluid', 'edc fluid'];
const CVT_NAMES    = ['cvt fluid', 'cvt oil'];
const AT_NAMES     = ['transmission fluid (at)', 'at fluid'];
const MANUAL_NAMES = ['gearbox oil', 'manual transmission oil'];

/** Automatic gearbox, exact type unknown. */
const AUTO_FLUID = 'Automatic gearbox fluid';
const GEARBOX = /transmission|gearbox|gear oil|at fluid|cvt|dsg|tronic|edc/i;
/** No cabin filter from the factory. */
const NO_CABIN_FILTER = ['Chevrolet|Lanos', 'Chevrolet|Aveo'];
const OIL_MIN_DAYS = 180;
/**
 * What every petrol car must track (founder's list, 22 Dec 2026: fluids, belts, spark plugs, tires,
 * filters, battery, wipers, brake pads & discs, injector cleaner), and the names that already cover it.
 * Gearbox oil is handled after the gearbox filter. No fuel filter: most cars have it inside the
 * tank with no change interval, so we only show it when the car's own schedule lists it.
 */
const BASICS: [string, RegExp][] = [
  ['Engine coolant', /coolant(?! pump)|cooling system/i],
  ['Timing belt or chain check', /timing (belt|chain)/i],
  ['Drive belts check', /^drive belt|serpentine|poly v|accessor/i],
  ['AC (cabin) filter', /cabin|air condition/i],
  // "Tires" alone is the replacement by age: it doesn't cover the pressure check.
  ['Tire pressure & wear check', /^tires? (pressure|rotation|condition)/i],
  ['Battery check', /battery/i],
  ['Wiper Blades', /wiper/i],
  ['Fuel Injector Cleaner', /injector|fuel additive/i],
  ['Steering & suspension check', /steering/i],
  ['Air filter', /^(engine |intake )?air filter/i],
  ['Spark plugs', /spark/i],
  ['Brake fluid', /brake fluid/i],
  ['Brake pads & discs check', /brake (pads|system)|brake,/i],
];

function keepForCar(name: string, transmission: string, timingSystem: string): boolean {
  const n = name.toLowerCase();
  if (n === 'timing belt or chain check') return true; // fits both kinds
  // Unknown timing keeps the belt item (a needless reminder beats a snapped belt).
  if (TIMING_BELT_NAMES.some((t) => n.includes(t))) return timingSystem !== 'chain';
  if (DSG_NAMES.some((t) => n.includes(t)))         return transmission === 'dsg';
  if (CVT_NAMES.some((t) => n.includes(t)))         return transmission === 'cvt';
  if (AT_NAMES.some((t) => n.includes(t)))          return transmission === 'automatic';
  if (MANUAL_NAMES.some((t) => n.includes(t)))      return transmission === 'manual';
  return true;
}

// Badge tag: official rows -> brand ("<Brand> official"), manual-based -> "manual:<Brand>",
// estimates -> "estimated", oil -> "oil" (see sourceBadge on Home).
function sourceTag(dataSource: string | null | undefined, brand: string): string {
  if (dataSource === 'manufacturer_manual') return `manual:${brand}`;
  if (dataSource === 'estimated') return 'estimated';
  return brand;
}

export interface ScheduleItem {
  name: string;
  interval_km: number | null;
  interval_days: number | null;
  source: string;
}

export interface PendingCar {
  brand: string;
  model: string;
  year: number;
  mileageKm: number;
  transmission?: string;
  timingSystem?: string;
  vin?: string;
  items: ScheduleItem[];
  /** Item names the user says were NOT done at their last service (become overdue). */
  notDone: string[];
}

const LAST_SERVICE_STEP = 10000;

/** km of the last regular service before currentKm (0 if none). */
export function lastServiceKm(currentKm: number): number {
  return Math.floor(currentKm / LAST_SERVICE_STEP) * LAST_SERVICE_STEP;
}

/** Last km checkpoint for an interval (assumes the schedule was followed). */
export function lastCheckpoint(currentKm: number, intervalKm: number): number {
  return Math.floor(currentKm / intervalKm) * intervalKm;
}

/**
 * Where the item was last done, assuming the schedule was followed. Oil follows the
 * user's own reminder km (8,000 / 4,000…), which doesn't sit on the 10,000 grid, but in
 * real life it's changed at the regular service: so oil counts as done at the last
 * regular service when that's within one oil interval.
 */
export function assumedLastDoneKm(item: ScheduleItem, currentKm: number): number {
  const km = item.interval_km!;
  if (item.source === OIL_SOURCE) {
    const last = lastServiceKm(currentKm);
    if (last > 0 && currentKm - last < km) return last;
  }
  return lastCheckpoint(currentKm, km);
}

export async function buildSchedule(draft: OnboardingDraft): Promise<ScheduleItem[]> {
  if (!draft.brand || !draft.model || !draft.year) return [];
  const { data, error } = await supabase
    .from('maintenance_schedules')
    .select('*')
    .eq('brand', draft.brand)
    .or(`${modelFilter(draft.model)},model.is.null`)
    .or('engine_type.eq.petrol,engine_type.is.null');
  if (error) throw error;

  const km = draft.mileageKm ?? 0;
  const oilKm = draft.oilRemindKm ?? OIL_DEFAULT_REMIND_KM[gradeForUnsure(km)];
  const seen = new Set<string>();
  // No schedule for this car yet: a general one, every item labelled "Estimate".
  const sourced = (data ?? []).filter((s: any) =>
      (s.year_from == null || s.year_from <= draft.year!) &&
      (s.year_to   == null || s.year_to   >= draft.year!));
  const rows: any[] = (sourced.length
    ? sourced
    : estimatedSchedule(draft.brand).map((r) => ({ ...r, data_source: 'estimated' })))
    // Nothing to count down = nothing to remind about: it would sit on "OK" forever.
    .filter((s: any) => s.interval_km || s.interval_days)
    // One-off first services ("Engine oil — Initial", 3,000 km) would repeat forever.
    .filter((s: any) => !s.name.toLowerCase().includes('initial'));

  // A sourced schedule can still miss a basic (dealer sheets for Audi and VW skip tires and
  // battery). Fill it, labelled "Estimate".
  const general = estimatedSchedule(draft.brand);
  for (const [name, covered] of BASICS) {
    if (rows.some((s: any) => covered.test(s.name))) continue;
    if (name === 'AC (cabin) filter' && NO_CABIN_FILTER.includes(`${draft.brand}|${draft.model}`)) continue;
    const g = general.find((r) => r.name === name);
    if (g) rows.push({ ...g, data_source: 'estimated' });
  }
  // "Engine Oil" alone (Audi, VW...): the filter is changed with it, so say so.
  if (!rows.some((s: any) => /oil (& )?filter|& filter/i.test(s.name) && /oil/i.test(s.name) && !/cvt|dsg/i.test(s.name))) {
    const oil = rows.findIndex((s: any) => /^engine oil( & inspection)?$/i.test(s.name));
    if (oil >= 0) rows[oil] = { ...rows[oil], name: 'Engine oil & oil filter' };
  }

  // Toyota lists both a classic automatic and a CVT for Corolla and Yaris. We can't know which
  // one this car has, and the wrong fluid ruins a gearbox: one reminder, no fluid type.
  const lower = rows.map((s: any) => s.name.toLowerCase());
  if (lower.includes('at fluid') && lower.includes('cvt fluid') && draft.transmission !== 'manual') {
    rows.splice(lower.indexOf('at fluid'), 1);
    const cvt = rows.findIndex((s: any) => s.name.toLowerCase() === 'cvt fluid');
    rows[cvt] = { ...rows[cvt], name: AUTO_FLUID };
  }
  const kept = rows.filter((s: any) => keepForCar(s.name, draft.transmission ?? 'automatic', draft.timingSystem ?? 'unknown'));
  // Some manuals call the gearbox oil "lifetime" or skip it. Every car still gets a reminder.
  if (!kept.some((s: any) => GEARBOX.test(s.name))) {
    const manual = draft.transmission === 'manual';
    const g = general.find((r) => r.name === (manual ? 'Manual transmission oil' : 'Transmission fluid (AT)'));
    if (g) kept.push({ ...g, name: manual ? g.name : AUTO_FLUID, data_source: 'estimated' });
  }
  return kept
    .filter((s: any) => { const k = s.name.toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; })
    .map((s: any) => {
      const oil = isEngineOilItem(s.name);
      return {
        name: s.name,
        interval_km: oil ? oilKm : s.interval_km ?? null,
        // Some severe-use rows say 90 days; with 8,000 km oil that would nag every season.
        interval_days: oil && s.interval_days ? Math.max(s.interval_days, OIL_MIN_DAYS) : s.interval_days ?? null,
        source: oil ? OIL_SOURCE : sourceTag(s.data_source, draft.brand!),
      };
    });
}

const checked = new Set<string>();

/**
 * Every saved car must track the basics, whatever version of the app saved it (three early cars
 * had an empty list). Adds only what is missing; true when something was added.
 */
export async function addMissingItems(carId: string, names: string[]): Promise<boolean> {
  if (checked.has(carId)) return false;
  checked.add(carId);
  const needs: RegExp[] = [/^engine oil(?! drain| filter)/i, GEARBOX, ...BASICS.map(([, r]) => r)];
  const missing = needs.filter((r) => !names.some((n) => r.test(n)));
  if (!missing.length) return false;
  const { data: car } = await supabase.from('cars').select('*').eq('id', carId).single();
  if (!car) return false;
  const km = car.current_mileage_km ?? 0;
  const items = await buildSchedule({
    brand: car.brand, model: car.model, year: car.year, mileageKm: km,
    transmission: car.transmission ?? undefined, timingSystem: car.timing_system ?? undefined,
  } as OnboardingDraft);
  const have = names.map((n) => n.toLowerCase());
  const add = items.filter((i) => !have.includes(i.name.toLowerCase()) && (names.length === 0 || missing.some((r) => r.test(i.name))));
  if (!add.length) return false;
  const { error } = await supabase.from('maintenance_items').insert(add.map((i) => ({
    car_id: carId, name: i.name, interval_km: i.interval_km, interval_days: i.interval_days, source: i.source,
    last_done_at_km: i.interval_km ? assumedLastDoneKm(i, km) : null,
    last_done_at: i.interval_days ? assumedLastDoneDate(i, km, car.year).toISOString() : null,
  })));
  return !error;
}

/** Items whose checkpoint falls on the user's last regular service: we ask if they were done. */
export function itemsAtLastService(items: ScheduleItem[], currentKm: number): ScheduleItem[] {
  const last = lastServiceKm(currentKm);
  if (last === 0) return [];
  return items.filter((i) => i.interval_km != null && assumedLastDoneKm(i, currentKm) === last);
}

/** Items due at the next regular service (the "Next service" card). */
export function nextService(items: ScheduleItem[], currentKm: number): { km: number; items: ScheduleItem[] } | null {
  const withKm = items.filter((i) => i.interval_km);
  if (withKm.length === 0) return null;
  const due = (i: ScheduleItem) => assumedLastDoneKm(i, currentKm) + i.interval_km!;
  const nextKm = Math.min(...withKm.map(due));
  return { km: nextKm, items: withKm.filter((i) => due(i) === nextKm) };
}

// ── Pending car (between "Save my schedule" and sign-in) ────────────────────
const KEY = 'pending_car_v1';
let memo: PendingCar | null = null;

export async function setPendingCar(car: PendingCar | null) {
  memo = car;
  if (car) await AsyncStorage.setItem(KEY, JSON.stringify(car));
  else await AsyncStorage.removeItem(KEY);
}

export async function getPendingCar(): Promise<PendingCar | null> {
  if (memo) return memo;
  const raw = await AsyncStorage.getItem(KEY);
  memo = raw ? (JSON.parse(raw) as PendingCar) : null;
  return memo;
}

/** Creates the car + its items for this user, then clears the pending car. */
type SaveResult = { carId: string } | { error: string };
let saving: Promise<SaveResult> | null = null;

/** Two screens can ask for this at once after sign-in: they share one save, so one car. */
export function savePendingCar(userId: string): Promise<SaveResult> {
  saving ??= doSavePendingCar(userId).finally(() => { saving = null; });
  return saving;
}

/**
 * The date that goes with assumedLastDoneKm. Yearly items count from today (a guess of a few
 * months isn't worth a wall of early reminders). Longer ones can't: "coolant, 10 years left" on a
 * 12-year-old car is wrong, so we work out when it was last due from the car's age and km.
 */
export function assumedLastDoneDate(
  i: ScheduleItem, km: number, year: number, now = new Date(),
): Date {
  if (!i.interval_days || i.interval_days <= 366) return now;
  const age = (now.getTime() - new Date(year, 6, 1).getTime()) / 86_400_000;
  if (age <= 0) return now;
  const since = i.interval_km && km > 0
    ? ((km - Math.max(0, assumedLastDoneKm(i, km))) / km) * age
    : age;
  return new Date(now.getTime() - Math.floor(since % i.interval_days) * 86_400_000);
}

async function doSavePendingCar(userId: string): Promise<SaveResult> {
  const p = await getPendingCar();
  if (!p) return { error: 'no pending car' };

  const insertCar = (vin?: string) => supabase
    .from('cars')
    .insert({
      user_id: userId,
      brand: p.brand,
      model: p.model,
      year: p.year,
      current_mileage_km: p.mileageKm,
      transmission: p.transmission ?? null,
      timing_system: p.timingSystem ?? null,
      ...(vin ? { vin } : {}),
    })
    .select()
    .single();
  let { data: car, error: carErr } = await insertCar(p.vin);
  // The VIN is a nice-to-have: never lose the car over it.
  if (carErr && p.vin) ({ data: car, error: carErr } = await insertCar());
  if (carErr || !car) return { error: carErr?.message ?? 'car insert failed' };
  // The car they just set up is the one they want to see.
  await AsyncStorage.setItem('active_car_id', car.id);

  const rows = p.items.map((i) => {
    const notDone = p.notDone.includes(i.name);
    return {
      car_id: car.id,
      name: i.name,
      interval_km: i.interval_km,
      interval_days: i.interval_days,
      // Assume the schedule was followed up to today. What the user unticked was last
      // done one interval earlier, so it shows as overdue right away.
      last_done_at_km: i.interval_km
        ? Math.max(0, assumedLastDoneKm(i, p.mileageKm) - (notDone ? i.interval_km : 0))
        : null,
      last_done_at: i.interval_days && !notDone ? assumedLastDoneDate(i, p.mileageKm, p.year).toISOString() : null,
      source: i.source,
    };
  });
  if (rows.length) {
    const { error: itemsErr } = await supabase.from('maintenance_items').insert(rows);
    if (itemsErr) {
      // Take back the half-saved car, so "Try again" doesn't leave two.
      await supabase.from('cars').delete().eq('id', car.id);
      return { error: itemsErr.message };
    }
  }
  await setPendingCar(null);
  // Reminders make sense now: they've just seen their schedule.
  await requestNotificationPermission().catch(() => false);
  await scheduleMileageReminder('weekly').catch(() => {});
  return { carId: car.id };
}
