// VIN (chassis number): 17 characters, never I, O or Q. The first three say who built the car,
// so the brand can be filled in on the phone. Model and year can't be read reliably from it.
const MAKERS: Record<string, string> = {
  WBA: 'BMW', WBS: 'BMW', WBX: 'BMW', WBY: 'BMW', '5UX': 'BMW', WMW: 'MINI',
  WDB: 'Mercedes-Benz', WDC: 'Mercedes-Benz', WDD: 'Mercedes-Benz', W1K: 'Mercedes-Benz', W1N: 'Mercedes-Benz', '4JG': 'Mercedes-Benz',
  WVW: 'Volkswagen', WVG: 'Volkswagen', '3VW': 'Volkswagen', WAU: 'Audi', WUA: 'Audi', TRU: 'Audi', TMB: 'Skoda', VSS: 'SEAT',
  WP0: 'Porsche', WP1: 'Porsche', W0L: 'Opel', W0V: 'Opel', VF1: 'Renault', UU1: 'Renault', VF3: 'Peugeot', VR3: 'Peugeot',
  VF7: 'Citroën', VR7: 'Citroën', ZFA: 'Fiat', ZAR: 'Alfa Romeo', '1C4': 'Jeep', '1J4': 'Jeep', '1J8': 'Jeep',
  WF0: 'Ford', '1FA': 'Ford', '1FM': 'Ford', YV1: 'Volvo', YV4: 'Volvo', SAL: 'Land Rover', SAJ: 'Jaguar',
  JTH: 'Lexus', JTJ: 'Lexus', JTD: 'Toyota', JTE: 'Toyota', JTM: 'Toyota', JTN: 'Toyota', NMT: 'Toyota', SB1: 'Toyota', MR0: 'Toyota', AHT: 'Toyota',
  KMH: 'Hyundai', MAL: 'Hyundai', TMA: 'Hyundai', NLH: 'Hyundai', KNA: 'Kia', KNB: 'Kia', KND: 'Kia', KNE: 'Kia', U5Y: 'Kia', U6Y: 'Kia',
  JN1: 'Nissan', JN8: 'Nissan', SJN: 'Nissan', JHM: 'Honda', SHH: 'Honda', '1HG': 'Honda', JMZ: 'Mazda', JM1: 'Mazda',
  JMB: 'Mitsubishi', JMY: 'Mitsubishi', JSA: 'Suzuki', TSM: 'Suzuki', MA3: 'Suzuki', JF1: 'Subaru', JF2: 'Subaru',
  KL1: 'Chevrolet', '1G1': 'Chevrolet', KLA: 'Daewoo', LSJ: 'MG', LVV: 'Chery', LGW: 'Haval',
};

export const cleanVin = (raw: string): string => raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 17);
export const isVin = (vin: string): boolean => /^[A-HJ-NPR-Z0-9]{17}$/.test(vin);
export const brandFromVin = (vin: string): string | undefined => (isVin(vin) ? MAKERS[vin.slice(0, 3)] : undefined);
