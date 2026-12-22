import * as ImagePicker from 'expo-image-picker';
import { supabase } from './supabase';
import { CAR_BRANDS_SEED, MODEL_YEAR_RANGES } from '../data/cars-seed';
import { brandFromVin, cleanVin, isVin } from './vin';

export type ScanSource = 'camera' | 'library';
export interface ScannedCar { brand?: string; model?: string; year?: number; vin?: string }
export type ScanResult =
  | { status: 'ok'; car: ScannedCar }
  | { status: 'unreadable' | 'limit' | 'failed' };

const key = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '');

const BRAND_ALIASES: Record<string, string> = {
  mercedes: 'Mercedes-Benz', mercedesbenz: 'Mercedes-Benz', vw: 'Volkswagen', citroen: 'Citroën', morrisgarages: 'MG',
  greatwall: 'Haval', gwm: 'Haval', rangerover: 'Land Rover', landrover: 'Land Rover', faw: 'Bestune',
};

export function matchBrand(raw?: string | null): string | undefined {
  if (!raw) return undefined;
  const k = key(raw);
  return CAR_BRANDS_SEED.find((b) => key(b.brand) === k)?.brand ?? BRAND_ALIASES[k];
}

/** Only when exactly one model of this brand fits: a wrong guess is worse than one tap. */
export function matchModel(brand: string, raw?: string | null, year?: number): string | undefined {
  if (!raw) return undefined;
  const k = key(raw).replace(new RegExp(`^${key(brand)}`), '') || key(raw);
  const strip = (m: string) => key(m).replace(new RegExp(`^${key(brand)}`), '');
  // Years first: "Accent, 2015" must not stop at the older model that is called just "Accent".
  let hits = (CAR_BRANDS_SEED.find((b) => b.brand === brand)?.models ?? []).filter((m) => {
    const r = year ? MODEL_YEAR_RANGES.find((x) => x.brand === brand && x.model === m) : undefined;
    return !r || (year! >= r.yearFrom && (r.yearTo == null || year! <= r.yearTo));
  });
  const exact = hits.filter((m) => strip(m) === k);
  hits = exact.length ? exact : hits.filter((m) => k.length >= 2 && strip(m).startsWith(k));
  return hits.length === 1 ? hits[0] : undefined;
}

export function toCar(raw: { brand?: string | null; model?: string | null; year?: number | null; vin?: string | null }): ScannedCar {
  const cleaned = cleanVin(raw.vin ?? '');
  const vin = isVin(cleaned) ? cleaned : undefined;
  const brand = matchBrand(raw.brand) ?? (vin ? brandFromVin(vin) : undefined);
  const now = new Date().getFullYear();
  const year = raw.year && raw.year >= 1980 && raw.year <= now + 1 ? raw.year : undefined;
  return { brand, year, vin, model: brand ? matchModel(brand, raw.model, year) : undefined };
}

/** Photos from the library: a licence can be two (front and back). null = cancelled. */
export async function pickScanPhotos(kind: 'licence' | 'vin'): Promise<string[] | null> {
  const picked = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'], quality: 0.7, base64: true,
    allowsMultipleSelection: kind === 'licence', selectionLimit: kind === 'licence' ? 2 : 1,
  });
  if (picked.canceled) return null;
  return (picked.assets ?? []).map((a) => a.base64).filter((b): b is string => !!b);
}

type Raw = Parameters<typeof toCar>[0];
/** Each side holds different facts: take every fact from whichever side has it. */
export function mergeSides(sides: Raw[]): Raw {
  const first = <K extends keyof Raw>(k: K, ok: (v: NonNullable<Raw[K]>) => boolean = () => true) =>
    sides.map((s) => s[k]).find((v) => v != null && ok(v as NonNullable<Raw[K]>)) ?? null;
  // Brand and model stay together, so one side's brand never gets the other side's model.
  const named = sides.find((s) => s.brand && s.model);
  return {
    brand: named?.brand ?? first('brand'), model: named?.model ?? first('model'),
    year: first('year'), vin: first('vin', (v) => isVin(cleanVin(v))),
  };
}

/**
 * Photos of the car licence or the VIN -> brand, model, year, VIN. They go straight to the
 * reader and are never saved: the licence also shows a name, a plate and an address.
 */
export async function readCarPhotos(kind: 'licence' | 'vin', images: string[]): Promise<ScanResult> {
  if (!images.length) return { status: 'failed' };
  const answers = await Promise.all(images.map((image_base64) =>
    supabase.functions.invoke('parse-car-document', { body: { kind, image_base64 } })));
  const read = answers.filter((a) => !a.error).map((a) => (a.data ?? {}) as Raw);
  // One side is enough to continue; only stop when every side failed.
  if (!read.length) return { status: answers.some((a) => (a.error as any)?.context?.status === 429) ? 'limit' : 'failed' };
  const car = toCar(mergeSides(read));
  return car.brand || car.vin || car.year ? { status: 'ok', car } : { status: 'unreadable' };
}
