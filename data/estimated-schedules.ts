import type { CarBrandSeed, ModelYearRange } from './cars-seed';

// Brands sold in Egypt that we have no official schedule for yet (founder decision 21 Dec 2026:
// nobody should be stuck at "my car isn't here"). They get a general petrol-car schedule and every
// item is labelled "Estimate" in the app. Rows added later to maintenance_schedules win automatically.
// Petrol / hybrid only: no electric models here, they need a different schedule.
export const ESTIMATED_BRANDS: CarBrandSeed[] = [
  { brand: 'BMW', models: ['1 Series', '2 Series', '3 Series', '4 Series', '5 Series', '6 Series', '7 Series', 'X1', 'X2', 'X3', 'X4', 'X5', 'X6', 'X7', 'Z4'] },
  { brand: 'Mercedes-Benz', models: ['A-Class', 'B-Class', 'C-Class', 'CLA', 'CLS', 'E-Class', 'S-Class', 'GLA', 'GLB', 'GLC', 'GLK', 'GLE', 'GLS', 'G-Class'] },
  { brand: 'BYD', models: ['F3', 'S5', 'L3', 'Song Plus DM-i', 'Qin Plus DM-i'] },
  { brand: 'Subaru', models: ['Impreza', 'XV', 'Crosstrek', 'Forester', 'Legacy', 'Outback'] },
  { brand: 'Mazda', models: ['Mazda 2', 'Mazda 3', 'Mazda 6', 'CX-3', 'CX-30', 'CX-5', 'CX-9'] },
  { brand: 'Ford', models: ['Fiesta', 'Focus', 'Fusion', 'EcoSport', 'Kuga', 'Escape', 'Territory', 'Explorer'] },
  { brand: 'Jeep', models: ['Renegade', 'Compass', 'Cherokee', 'Grand Cherokee', 'Wrangler'] },
  { brand: 'Volvo', models: ['S40', 'S60', 'S90', 'XC40', 'XC60', 'XC90'] },
  { brand: 'Land Rover', models: ['Defender', 'Discovery', 'Discovery Sport', 'Freelander', 'Range Rover', 'Range Rover Evoque', 'Range Rover Sport', 'Range Rover Velar'] },
  { brand: 'Porsche', models: ['911', 'Boxster / Cayman', 'Cayenne', 'Macan', 'Panamera'] },
  { brand: 'MINI', models: ['Cooper', 'Clubman', 'Countryman'] },
  { brand: 'Citroën', models: ['C3', 'C3 Aircross', 'C4', 'C4 X', 'C4 Picasso', 'C5 Aircross', 'C-Elysée'] },
  { brand: 'Lexus', models: ['ES', 'IS', 'NX', 'RX', 'UX', 'LX'] },
  { brand: 'Jaguar', models: ['XE', 'XF', 'XJ', 'E-Pace', 'F-Pace'] },
  { brand: 'Alfa Romeo', models: ['Giulietta', 'Giulia', 'Stelvio', 'Tonale', 'MiTo'] },
  { brand: 'DS', models: ['DS 3', 'DS 4', 'DS 7'] },
  { brand: 'Dodge', models: ['Charger', 'Durango', 'Journey', 'Neon'] },
  { brand: 'BAIC', models: ['D20', 'U5 Plus', 'X3', 'X35', 'X55', 'X7', 'BJ40'] },
  { brand: 'Changan', models: ['Alsvin', 'Eado', 'CS15', 'CS35 Plus', 'CS55 Plus', 'CS75 Plus', 'UNI-T'] },
  { brand: 'GAC', models: ['Empow', 'Emkoo', 'Emzoom', 'GS3', 'GS4', 'GS8'] },
  { brand: 'Exeed', models: ['LX', 'TXL', 'VX', 'RX'] },
  { brand: 'Bestune', models: ['B70', 'T33', 'T55', 'T77', 'T99'] },
  { brand: 'Soueast', models: ['DX3', 'DX7', 'S06', 'S07'] },
  { brand: 'Brilliance', models: ['FRV', 'FSV', 'Galena', 'Splendor', 'V5'] },
  { brand: 'Speranza', models: ['A113', 'A516', 'A620', 'Envy', 'M11', 'M12', 'Tiggo'] },
  { brand: 'Proton', models: ['Gen-2', 'Persona', 'Preve', 'Saga', 'Waja', 'X70'] },
  { brand: 'Daewoo', models: ['Lanos', 'Leganza', 'Matiz', 'Nubira'] },
  { brand: 'Lada', models: ['2107', 'Granta', 'Kalina', 'Niva'] },
  { brand: 'Daihatsu', models: ['Gran Max', 'Materia', 'Sirion', 'Terios'] },
  { brand: 'Infiniti', models: ['Q30', 'Q50', 'QX50', 'QX70'] },
];

// First model year, where it's clear; everything else is open from 1995.
const FROM: Record<string, number> = {
  'BMW|1 Series': 2004, 'BMW|2 Series': 2014, 'BMW|4 Series': 2013, 'BMW|X1': 2009, 'BMW|X2': 2018, 'BMW|X3': 2003,
  'BMW|X4': 2014, 'BMW|X5': 1999, 'BMW|X6': 2008, 'BMW|X7': 2019,
  'Mercedes-Benz|A-Class': 1997, 'Mercedes-Benz|B-Class': 2005, 'Mercedes-Benz|CLA': 2013, 'Mercedes-Benz|CLS': 2004,
  'Mercedes-Benz|GLA': 2014, 'Mercedes-Benz|GLB': 2019, 'Mercedes-Benz|GLC': 2015, 'Mercedes-Benz|GLK': 2008,
  'Mercedes-Benz|GLE': 2015, 'Mercedes-Benz|GLS': 2015,
};
const FIRST_YEAR = 1995;

export const ESTIMATED_YEAR_RANGES: ModelYearRange[] = ESTIMATED_BRANDS.flatMap((b) =>
  b.models.map((model) => ({ brand: b.brand, model, yearFrom: FROM[`${b.brand}|${model}`] ?? FIRST_YEAR, yearTo: null })));

/** Year range for a model the user typed themselves. */
export const TYPED_MODEL_RANGE = { yearFrom: FIRST_YEAR, yearTo: null as number | null };

interface EstimatedRow { name: string; interval_km: number | null; interval_days: number | null }

// Median interval across the petrol cars already sourced in maintenance_schedules (measured
// 21 Dec 2026: 45-78 models for the main items). Checks are rounded down to the 10,000 km service.
// Oil is a placeholder: the user's own oil choice always replaces it (lib/oil.ts).
const GENERAL: EstimatedRow[] = [
  { name: 'Engine oil & oil filter', interval_km: 10000, interval_days: 365 },
  { name: 'AC (cabin) filter', interval_km: 15000, interval_days: 365 },
  { name: 'Air filter', interval_km: 30000, interval_days: 730 },
  { name: 'Spark plugs', interval_km: 40000, interval_days: null },
  { name: 'Brake fluid', interval_km: 40000, interval_days: 730 },
  { name: 'Transmission fluid (AT)', interval_km: 80000, interval_days: null },
  // Only shown for manual cars. Sourced manuals say 60,000 (heavy use) or 120,000 km: the earlier one,
  // because a reminder that comes too late is the expensive mistake.
  { name: 'Manual transmission oil', interval_km: 60000, interval_days: null },
  { name: 'Engine coolant', interval_km: 90000, interval_days: 2190 },
  { name: 'Timing belt or chain check', interval_km: 60000, interval_days: null },
  { name: 'Drive belts check', interval_km: 30000, interval_days: 730 },
  { name: 'Brake pads & discs check', interval_km: 10000, interval_days: 365 },
  { name: 'Steering & suspension check', interval_km: 10000, interval_days: 365 },
  // Yearly too: tires, brakes and batteries also age on a car that is barely driven.
  { name: 'Tire pressure & wear check', interval_km: 10000, interval_days: 365 },
  { name: 'Battery check', interval_km: 10000, interval_days: 365 },
  { name: 'Wiper Blades', interval_km: null, interval_days: 365 },
  // Hyundai's Middle East schedule: a bottle every 10,000 km or 12 months. Most brands don't ask for it.
  { name: 'Fuel Injector Cleaner', interval_km: 10000, interval_days: 365 },
];

// BMW and Mercedes: reference sheets in 03_Maintenance-Data/OEM-Booklets, early end of each range
// (cabin filter stays at 15,000 km: both sheets say "sooner in dusty areas", which is Egypt).
const GERMAN_PREMIUM: Record<string, EstimatedRow> = {
  'Spark plugs': { name: 'Spark plugs', interval_km: 60000, interval_days: null },
  'Brake fluid': { name: 'Brake fluid', interval_km: 30000, interval_days: 730 },
  'Transmission fluid (AT)': { name: 'Transmission fluid (AT)', interval_km: 60000, interval_days: null },
  'Engine coolant': { name: 'Cooling system check', interval_km: null, interval_days: 1460 },
};

export function estimatedSchedule(brand: string): EstimatedRow[] {
  const premium = brand === 'BMW' || brand === 'Mercedes-Benz';
  return premium ? GENERAL.map((r) => GERMAN_PREMIUM[r.name] ?? r) : GENERAL;
}
