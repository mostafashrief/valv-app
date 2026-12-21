import * as ImagePicker from 'expo-image-picker';
import { supabase } from './supabase';
import { CAR_BRANDS_SEED, MODEL_YEAR_RANGES } from '../data/cars-seed';
import { brandFromVin, cleanVin, isVin } from './vin';

export type ScanSource = 'camera' | 'library';
export interface ScannedCar { brand?: string; model?: string; year?: number; vin?: string }
export type ScanResult =
  | { status: 'ok'; car: ScannedCar }
  | { status: 'cancelled' | 'no_permission' | 'unreadable' | 'limit' | 'failed' };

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
  let hits = (CAR_BRANDS_SEED.find((b) => b.brand === brand)?.models ?? []);
  const strip = (m: string) => key(m).replace(new RegExp(`^${key(brand)}`), '');
  const exact = hits.filter((m) => strip(m) === k);
  hits = exact.length ? exact : hits.filter((m) => k.length >= 2 && strip(m).startsWith(k));
  if (year) hits = hits.filter((m) => {
    const r = MODEL_YEAR_RANGES.find((x) => x.brand === brand && x.model === m);
    return !r || (year >= r.yearFrom && (r.yearTo == null || year <= r.yearTo));
  });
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

/**
 * Photo of the car licence or the VIN -> brand, model, year, VIN. The photo goes straight to the
 * reader and is never saved: the licence also shows a name, a plate and an address.
 */
export async function scanCar(kind: 'licence' | 'vin', source: ScanSource): Promise<ScanResult> {
  if (source === 'camera') {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) return { status: 'no_permission' };
  }
  const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.5, base64: true };
  const picked = source === 'camera'
    ? await ImagePicker.launchCameraAsync(options)
    : await ImagePicker.launchImageLibraryAsync(options);
  const image = picked.canceled ? null : picked.assets?.[0]?.base64;
  if (picked.canceled) return { status: 'cancelled' };
  if (!image) return { status: 'failed' };

  const { data, error } = await supabase.functions.invoke('parse-car-document', { body: { kind, image_base64: image } });
  if (error) return { status: (error as any).context?.status === 429 ? 'limit' : 'failed' };
  const car = toCar(data ?? {});
  return car.brand || car.vin || car.year ? { status: 'ok', car } : { status: 'unreadable' };
}
