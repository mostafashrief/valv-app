import { EXTRA_BRANDS, EXTRA_YEAR_RANGES } from './cars-seed-extra';
import { MORE_BRANDS, MORE_YEAR_RANGES } from './more-models';
import { ESTIMATED_BRANDS, ESTIMATED_YEAR_RANGES } from './estimated-schedules';

export interface CarBrandSeed {
  brand: string;
  models: string[];
}

export interface ModelYearRange {
  brand: string;
  model: string;
  yearFrom: number;
  yearTo: number | null; // null = current year
}

// Only brands & models with a SOURCED maintenance schedule in maintenance_schedules.
// data_source levels (founder decision 16 Dec, shown to the user on every item):
//   'official_dealer'      Egyptian/Middle-East official document  -> "<Brand> official"
//   'manufacturer_manual'  owner's manual, same engine, other market -> "Based on <Brand> manual"
//   'estimated'            sourced estimate (sibling engine / service data) -> "Estimate"
// Brands without a schedule live in estimated-schedules.ts (general schedule, all "Estimate").
// Other models of the brands below: more-models.ts (also "Estimate").
// Never add a model here without its schedule rows (with sources in notes / source_url).
// Research + sources: 02_Product/Schedules-Research/ in the Carvalv workspace.
const BASE_BRANDS: CarBrandSeed[] = [
  {
    brand: 'Toyota',
    models: [
      'Corolla',
      'Yaris',
      'Fortuner',
      'Land Cruiser',
      'Land Cruiser Prado',
      'Hilux',
    ],
  },
  {
    brand: 'MG',
    models: [
      'MG 5',
      'MG 6',
      'MG 7',
      'MG ZS',
      'MG ZS FL',
      'MG HS',
      'MG One',
      'MG RX5',
      'MG RX5+',
      'MG GT',
      'MG G50 Plus',
      'MG RX9',
    ],
  },
  {
    brand: 'Nissan',
    models: ['Sunny', 'Sentra', 'Qashqai', 'X-Trail'],
  },
  {
    brand: 'Hyundai',
    models: ['Elantra', 'Tucson'],
  },
  {
    brand: 'Kia',
    models: ['Sportage', 'Cerato', 'Picanto'],
  },
  {
    brand: 'CUPRA',
    models: ['Leon', 'Terramar'],
  },
  {
    brand: 'SEAT',
    models: ['Ibiza'],
  },
  {
    brand: 'Skoda',
    models: ['Kodiaq', 'Octavia', 'Superb'],
  },
  {
    brand: 'Volkswagen',
    models: [
      'Golf MK6 · 1.6 MPI',
      'Golf MK6 · 1.4T TSI',
      'Golf MK7 · 1.6 MPI',
      'Golf MK7 · 1.2T TSI',
      'Golf MK7 · 1.4T TSI',
      'Golf MK8 · 1.6 MPI',
      'Tiguan MK2 · 1.4T DSG',
      'Tiguan MK3 · 1.4T DSG',
      'Tiguan 2024 · 1.4T DSG',
      'Jetta MK6 · 1.4T DSG',
      'Passat B7 · 1.4T DSG',
      'T-ROC · 1.4T',
      'Touareg · 2.0T',
      'Tayron · 1.4T DSG',
    ],
  },
  {
    brand: 'Audi',
    models: [
      'A3 · 1.4T TSI · DSG',
      'A4 · 2.0T TFSI · DSG',
      'A5 · 2.0T TFSI · DSG',
      'A6 · 2.0T TFSI · Automatic',
      'Q2 · 1.0T TFSI · DSG',
      'Q3 · 1.4T TFSI · DSG',
      'Q3 · 2.0T TFSI · Automatic',
      'Q5 · 2.0T TFSI · DSG',
      'Q7 · 2.0T TFSI · Automatic',
    ],
  },
];

// Year ranges covered by official maintenance schedules.
// Users can only pick years within these bounds — no schedule exists outside them.
const BASE_YEAR_RANGES: ModelYearRange[] = [
  // Nissan: Middle East Warranty & Maintenance Booklet (2021). Qashqai J11 / X-Trail T32 only.
  { brand: 'Nissan', model: 'Sunny',   yearFrom: 2014, yearTo: null },
  { brand: 'Nissan', model: 'Sentra',  yearFrom: 2013, yearTo: null },
  { brand: 'Nissan', model: 'Qashqai', yearFrom: 2014, yearTo: 2021 },
  { brand: 'Nissan', model: 'X-Trail', yearFrom: 2014, yearTo: 2022 },
  // Hyundai: owner's manual CN7 / NX4 (except Europe, Middle East rows)
  { brand: 'Hyundai', model: 'Elantra', yearFrom: 2021, yearTo: null },
  { brand: 'Hyundai', model: 'Tucson',  yearFrom: 2021, yearTo: null },
  // Kia: owner's manual NQ5 / BD / JA (except Europe, Middle East rows)
  { brand: 'Kia', model: 'Sportage', yearFrom: 2022, yearTo: null },
  { brand: 'Kia', model: 'Cerato',   yearFrom: 2019, yearTo: null },
  { brand: 'Kia', model: 'Picanto',  yearFrom: 2017, yearTo: null },
  // Toyota
  { brand: 'Toyota', model: 'Corolla',             yearFrom: 2007, yearTo: null  },
  { brand: 'Toyota', model: 'Yaris',               yearFrom: 2006, yearTo: null  },
  { brand: 'Toyota', model: 'Fortuner',            yearFrom: 2005, yearTo: null  },
  { brand: 'Toyota', model: 'Land Cruiser',        yearFrom: 2008, yearTo: null  },
  { brand: 'Toyota', model: 'Land Cruiser Prado',  yearFrom: 2010, yearTo: null  },
  { brand: 'Toyota', model: 'Hilux',               yearFrom: 2005, yearTo: 2015  },
  // MG
  { brand: 'MG', model: 'MG 5',       yearFrom: 2021, yearTo: null  },
  { brand: 'MG', model: 'MG 6',       yearFrom: 2016, yearTo: null  },
  { brand: 'MG', model: 'MG 7',       yearFrom: 2023, yearTo: null  },
  { brand: 'MG', model: 'MG ZS',      yearFrom: 2018, yearTo: 2020  },
  { brand: 'MG', model: 'MG ZS FL',   yearFrom: 2021, yearTo: null  },
  { brand: 'MG', model: 'MG HS',      yearFrom: 2019, yearTo: null  },
  { brand: 'MG', model: 'MG One',     yearFrom: 2022, yearTo: null  },
  { brand: 'MG', model: 'MG RX5',     yearFrom: 2017, yearTo: 2022  },
  { brand: 'MG', model: 'MG RX5+',    yearFrom: 2021, yearTo: null  },
  { brand: 'MG', model: 'MG GT',      yearFrom: 2016, yearTo: null  },
  { brand: 'MG', model: 'MG G50 Plus',yearFrom: 2022, yearTo: null  },
  { brand: 'MG', model: 'MG RX9',     yearFrom: 2024, yearTo: null  },
  // CUPRA
  { brand: 'CUPRA', model: 'Leon',                  yearFrom: 2024, yearTo: null  },
  { brand: 'CUPRA', model: 'Terramar',              yearFrom: 2024, yearTo: null  },
  // SEAT
  { brand: 'SEAT',   model: 'Ibiza',               yearFrom: 2008, yearTo: null  },
  // Skoda
  { brand: 'Skoda',  model: 'Kodiaq',              yearFrom: 2025, yearTo: null  },
  { brand: 'Skoda',  model: 'Octavia',             yearFrom: 2021, yearTo: null  },
  { brand: 'Skoda',  model: 'Superb',              yearFrom: 2025, yearTo: null  },
  // Volkswagen
  { brand: 'Volkswagen', model: 'Golf MK6 · 1.6 MPI',      yearFrom: 2009, yearTo: 2013 },
  { brand: 'Volkswagen', model: 'Golf MK6 · 1.4T TSI',     yearFrom: 2009, yearTo: 2011 },
  { brand: 'Volkswagen', model: 'Golf MK7 · 1.6 MPI',      yearFrom: 2013, yearTo: null },
  { brand: 'Volkswagen', model: 'Golf MK7 · 1.2T TSI',     yearFrom: 2013, yearTo: null },
  { brand: 'Volkswagen', model: 'Golf MK7 · 1.4T TSI',     yearFrom: 2013, yearTo: null },
  { brand: 'Volkswagen', model: 'Golf MK8 · 1.6 MPI',      yearFrom: 2022, yearTo: null },
  { brand: 'Volkswagen', model: 'Tiguan MK2 · 1.4T DSG',   yearFrom: 2013, yearTo: null },
  { brand: 'Volkswagen', model: 'Tiguan MK3 · 1.4T DSG',   yearFrom: 2015, yearTo: null },
  { brand: 'Volkswagen', model: 'Tiguan 2024 · 1.4T DSG',  yearFrom: 2024, yearTo: null },
  { brand: 'Volkswagen', model: 'Jetta MK6 · 1.4T DSG',    yearFrom: 2013, yearTo: null },
  { brand: 'Volkswagen', model: 'Passat B7 · 1.4T DSG',    yearFrom: 2013, yearTo: null },
  { brand: 'Volkswagen', model: 'T-ROC · 1.4T',            yearFrom: 2022, yearTo: null },
  { brand: 'Volkswagen', model: 'Touareg · 2.0T',          yearFrom: 2024, yearTo: null },
  { brand: 'Volkswagen', model: 'Tayron · 1.4T DSG',       yearFrom: 2026, yearTo: null },
  // Audi
  { brand: 'Audi', model: 'A3 · 1.4T TSI · DSG',          yearFrom: 2013, yearTo: null },
  { brand: 'Audi', model: 'A4 · 2.0T TFSI · DSG',         yearFrom: 2016, yearTo: null },
  { brand: 'Audi', model: 'A5 · 2.0T TFSI · DSG',         yearFrom: 2017, yearTo: null },
  { brand: 'Audi', model: 'A6 · 2.0T TFSI · Automatic',   yearFrom: 2016, yearTo: null },
  { brand: 'Audi', model: 'Q2 · 1.0T TFSI · DSG',         yearFrom: 2021, yearTo: null },
  { brand: 'Audi', model: 'Q3 · 1.4T TFSI · DSG',         yearFrom: 2012, yearTo: null },
  { brand: 'Audi', model: 'Q3 · 2.0T TFSI · Automatic',   yearFrom: 2015, yearTo: null },
  { brand: 'Audi', model: 'Q5 · 2.0T TFSI · DSG',         yearFrom: 2017, yearTo: null },
  { brand: 'Audi', model: 'Q7 · 2.0T TFSI · Automatic',   yearFrom: 2015, yearTo: null },
];

// Base list (hand-curated, official docs) + generated list from the Dec 2026 research.
function mergeBrands(base: CarBrandSeed[], extra: CarBrandSeed[]): CarBrandSeed[] {
  const out = base.map((b) => ({ brand: b.brand, models: [...b.models] }));
  for (const e of extra) {
    const hit = out.find((b) => b.brand === e.brand);
    if (hit) hit.models.push(...e.models.filter((m) => !hit.models.includes(m)));
    else out.push({ brand: e.brand, models: [...e.models] });
  }
  return out.sort((a, b) => a.brand.localeCompare(b.brand));
}

export const CAR_BRANDS_SEED: CarBrandSeed[] = [EXTRA_BRANDS, ESTIMATED_BRANDS, MORE_BRANDS].reduce(mergeBrands, BASE_BRANDS);
// One range per model: older generations researched in Dec 2026 share the model name
// (Elantra 2007+ = HD/MD/AD/CN7); each schedule row keeps its own year bounds.
function mergeRanges(all: ModelYearRange[]): ModelYearRange[] {
  const out: ModelYearRange[] = [];
  for (const r of all) {
    const hit = out.find((o) => o.brand === r.brand && o.model === r.model);
    if (!hit) { out.push({ ...r }); continue; }
    hit.yearFrom = Math.min(hit.yearFrom, r.yearFrom);
    hit.yearTo = hit.yearTo == null || r.yearTo == null ? null : Math.max(hit.yearTo, r.yearTo);
  }
  return out;
}
export const MODEL_YEAR_RANGES: ModelYearRange[] = mergeRanges([...BASE_YEAR_RANGES, ...EXTRA_YEAR_RANGES, ...ESTIMATED_YEAR_RANGES, ...MORE_YEAR_RANGES]);

// Older / budget models often sold MANUAL in Egypt: only these get the one
// "Automatic or manual?" question in setup (founder decision 18 Dec: target users
// drive newer automatics; everything else is assumed automatic, CVT/DSG inferred).
// Keys: "Brand|Model" exactly as in the picker.
export const ASK_GEARBOX: string[] = [
  'Chevrolet|Lanos', 'Chevrolet|Optra (2009–2014)', 'Chevrolet|Optra (2014–2024)', 'Chevrolet|Aveo',
  'Hyundai|Accent RB', 'Hyundai|Elantra HD', 'Hyundai|Grand i10',
  'Kia|Rio', 'Kia|Pegas', 'Kia|Picanto', 'Kia|Cerato',
  'Renault|Logan', 'Renault|Sandero',
  'Mitsubishi|Lancer (classic)', 'Mitsubishi|Lancer Shark · 1.6', 'Mitsubishi|Attrage',
  'Suzuki|Swift', 'Suzuki|Dzire', 'Suzuki|Ciaz', 'Suzuki|Ertiga',
  'Chery|Arrizo 5', 'Peugeot|301', 'Nissan|Sunny',
  // 22 Dec 2026: older / budget models added with the general schedule
  'SEAT|Toledo', 'SEAT|Cordoba', 'SEAT|Ibiza', 'Hyundai|Accent', 'Hyundai|Accent HCi', 'Hyundai|Verna', 'Hyundai|Excel', 'Hyundai|i10', 'Hyundai|Getz',
  'Hyundai|Matrix', 'Hyundai|Atos', 'Kia|Pride', 'Kia|Spectra', 'Chevrolet|Spark', 'Chevrolet|Optra (2004–2008)', 'Chevrolet|Move',
  'MG|MG 350', 'MG|MG 360', 'Chery|Tiggo', 'Chery|Envy', 'Chery|QQ', 'Renault|Clio', 'Renault|Symbol', 'Renault|Megane · other engine',
  'Peugeot|206', 'Peugeot|207', 'Peugeot|306', 'Peugeot|307', 'Peugeot|405', 'Peugeot|406', 'Skoda|Felicia', 'Skoda|Octavia · other engine',
  'Volkswagen|Golf · other engine', 'Volkswagen|Polo', 'Volkswagen|Pointer', 'Volkswagen|Parati', 'Volkswagen|Bora',
  'Fiat|Punto', 'Fiat|Grande Punto', 'Fiat|Linea', 'Fiat|Siena', 'Fiat|Albea', 'Fiat|Palio', 'Fiat|Panda', 'Fiat|Uno', 'Fiat|Tempra', 'Fiat|Bravo',
  'Geely|Pandino', 'Geely|MK', 'Geely|CK', 'Geely|Imperial', 'Mitsubishi|Lancer · other engine', 'Opel|Astra · other engine', 'Opel|Corsa',
  'Opel|Vectra', 'Suzuki|Alto', 'Suzuki|Maruti', 'Suzuki|Celerio', 'Suzuki|S-Presso', 'Suzuki|Jimny', 'Suzuki|Baleno',
  'Mazda|323', 'Mazda|626', 'Lada|2107', 'Lada|Samara', 'Lada|Granta', 'Lada|Kalina', 'Lada|Niva', 'Daewoo|Lanos', 'Daewoo|Matiz',
  'Daewoo|Nubira', 'Daewoo|Leganza', 'BYD|F0', 'BYD|F3', 'Speranza|A113', 'Speranza|A516', 'Speranza|A620', 'Speranza|Envy', 'Speranza|M11',
  'Speranza|M12', 'Speranza|Tiggo', 'Proton|Gen-2', 'Proton|Persona', 'Proton|Saga', 'Proton|Waja', 'Proton|Preve',
  'Brilliance|FRV', 'Brilliance|FSV', 'Brilliance|Galena', 'Brilliance|Splendor', 'Daihatsu|Charade', 'Daihatsu|Sirion', 'Daihatsu|Gran Max', 'Daihatsu|Terios',
];

export function asksGearbox(brand?: string, model?: string): boolean {
  return !!brand && !!model && ASK_GEARBOX.includes(`${brand}|${model}`);
}
