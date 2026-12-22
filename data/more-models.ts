import type { CarBrandSeed, ModelYearRange } from './cars-seed';

// Every other petrol / hybrid model of these brands (founder, 22 Dec 2026: "SEAT has only Ibiza").
// We have no schedule for them, so they use the general one and every item says "Estimate".
// Only schedules from the dealer documents may say "official". No electric cars and no diesel
// vans or pickups: the general schedule would be wrong for them.
// "· other engine" = same model, but not the engine we have a schedule for.
// [model, first year, last year]; no last year when it's still sold or we aren't sure.
type M = [model: string, from: number, to?: number];
const MORE: Record<string, M[]> = {
  SEAT: [['Leon', 1999], ['Arona', 2017], ['Ateca', 2016], ['Tarraco', 2018], ['Toledo', 1995, 2019], ['Cordoba', 1995, 2009], ['Altea', 2004, 2015], ['Alhambra', 1996, 2020], ['Exeo', 2008, 2013]],
  CUPRA: [['Formentor', 2020], ['Ateca', 2018]],
  Toyota: [['Camry', 1995], ['RAV4', 1995], ['Corolla Cross', 2020], ['C-HR', 2016], ['Avanza', 2003], ['Rush', 2006], ['Innova', 2004], ['Echo', 1999, 2005], ['Auris', 2006, 2018], ['FJ Cruiser', 2006], ['Urban Cruiser', 2008], ['Raize', 2019], ['Veloz', 2021], ['Prius', 1997]],
  Nissan: [['Tiida', 2004], ['Patrol', 1995], ['Pathfinder', 1995], ['Kicks', 2016], ['Micra', 1995], ['Murano', 2002], ['Altima', 1995], ['Maxima', 1995], ['Livina', 2006], ['Magnite', 2020]],
  Hyundai: [['Accent', 1995, 2010], ['Accent HCi', 2018], ['Verna', 1999], ['Excel', 1995, 2000], ['i10', 2007], ['i20', 2008], ['i30', 2007], ['Getz', 2002, 2011], ['Matrix', 2001, 2010], ['Atos', 1997, 2014], ['Sonata', 1995], ['Azera', 2005], ['Santa Fe', 2000], ['ix35', 2009, 2015], ['Bayon', 2021], ['Kona', 2017], ['Venue', 2019], ['Palisade', 2018], ['Veloster', 2011], ['Coupe', 1996, 2009], ['Stargazer', 2022]],
  Kia: [['Carens', 1999], ['Carnival', 1998], ['Ceed', 2006], ['XCeed', 2019], ['Seltos', 2019], ['Sonet', 2020], ['Soul', 2008], ['Stonic', 2017], ['Niro', 2016], ['Optima', 2000], ['K5', 2020], ['Cadenza', 2010], ['Mohave', 2008], ['Pride', 1995], ['Spectra', 2000, 2009]],
  Chevrolet: [['Spark', 1998], ['Optra (2004–2008)', 2004, 2008], ['Malibu', 1997], ['Equinox', 2004], ['Trax', 2012], ['Groove', 2020], ['Blazer', 1995], ['Trailblazer', 2001], ['Tahoe', 1995], ['Epica', 2006, 2014], ['Camaro', 1995], ['Move', 2008]],
  MG: [['MG 3', 2011], ['MG 350', 2010, 2016], ['MG 360', 2015], ['MG 550', 2008, 2016], ['MG 750', 2007, 2016], ['MG RX8', 2018]],
  Chery: [['Tiggo', 2005, 2016], ['Tiggo 2', 2016], ['Tiggo 5', 2013], ['Tiggo 9', 2023], ['Arrizo 3', 2014], ['Arrizo 6', 2018], ['Arrizo 8', 2022], ['Envy', 2009], ['QQ', 2003]],
  Renault: [['Clio', 1995], ['Megane · other engine', 1995], ['Fluence', 2009, 2017], ['Captur', 2013], ['Symbol', 1999], ['Koleos', 2007], ['Arkana', 2019], ['Talisman', 2015, 2022], ['Scenic', 1996], ['Laguna', 1995, 2015], ['Kardian', 2024]],
  Peugeot: [['206', 1998], ['207', 2006, 2014], ['208', 2012], ['306', 1995, 2002], ['307', 2001, 2008], ['308', 2007], ['405', 1995, 1997], ['406', 1995, 2005], ['407', 2004, 2011], ['408', 2010], ['607', 1999, 2010], ['RCZ', 2010, 2015], ['4008', 2012]],
  Skoda: [['Karoq', 2017], ['Yeti', 2009, 2017], ['Felicia', 1995, 2001], ['Roomster', 2006, 2015], ['Octavia · other engine', 1996]],
  Volkswagen: [['Golf · other engine', 1995], ['Jetta · other engine', 1995], ['Passat · other engine', 1995], ['Tiguan · other engine', 2007], ['Touareg · other engine', 2002], ['T-ROC · other engine', 2017], ['Polo', 1995], ['Bora', 1998, 2006], ['CC', 2008, 2017], ['Beetle', 1997, 2019], ['Scirocco', 2008, 2017], ['T-Cross', 2018], ['Taigo', 2021], ['Arteon', 2017], ['Teramont', 2017], ['Pointer', 1995], ['Parati', 1995]],
  Audi: [['A1', 2010], ['A3 · other engine', 1996], ['A4 · other engine', 1995], ['A5 · other engine', 2007], ['A6 · other engine', 1995], ['A7', 2010], ['A8', 1995], ['Q2 · other engine', 2016], ['Q3 · other engine', 2011], ['Q5 · other engine', 2008], ['Q7 · other engine', 2005], ['Q8', 2018], ['TT', 1998]],
  Fiat: [['500', 2007], ['500X', 2014], ['500L', 2012], ['Punto', 1995], ['Grande Punto', 2005], ['Linea', 2007], ['Siena', 1996], ['Albea', 2002], ['Palio', 1996], ['Panda', 1995], ['Bravo', 1995, 2014], ['Uno', 1995], ['Tempra', 1995, 1999]],
  Geely: [['Emgrand X7', 2011], ['GX3 Pro', 2020], ['Okavango', 2020], ['Starray', 2023], ['Tugella', 2019], ['Monjaro', 2021], ['Imperial', 2010], ['Pandino', 2009], ['MK', 2006], ['CK', 2005]],
  Haval: [['H2', 2014], ['H9', 2014], ['Dargo', 2020], ['M6', 2017]],
  Honda: [['City', 1996], ['Accord', 1995], ['HR-V', 1998], ['Jazz', 2001], ['Pilot', 2002], ['ZR-V', 2022]],
  Jetour: [['X70 Plus', 2020], ['X90 Plus', 2020], ['X95', 2019], ['X50', 2022], ['T1', 2024], ['T2', 2023]],
  Mitsubishi: [['Lancer · other engine', 1995], ['Outlander', 2001], ['Outlander Sport / ASX', 2010], ['Xforce', 2023], ['Mirage', 1995], ['Colt', 1995], ['Galant', 1995, 2012], ['Grandis', 2003, 2011], ['Montero Sport', 1996]],
  Opel: [['Astra · other engine', 1995], ['Corsa', 1995], ['Insignia', 2008], ['Mokka', 2012], ['Crossland', 2017], ['Vectra', 1995, 2008], ['Zafira', 1999], ['Meriva', 2003, 2017], ['Cascada', 2013, 2019], ['Omega', 1995, 2003]],
  Suzuki: [['Alto', 1995], ['Baleno', 1995], ['Celerio', 2008], ['Vitara', 1995], ['Grand Vitara', 1998], ['Jimny', 1998], ['S-Presso', 2019], ['Fronx', 2023], ['SX4', 2006], ['XL7', 1998], ['Maruti', 1995]],
  // Brands that already had only estimates
  BMW: [['8 Series', 2018], ['Z3', 1995, 2002]],
  'Mercedes-Benz': [['CLK', 1997, 2010], ['SLK', 1996], ['SL', 1995], ['CLE', 2023], ['ML', 1997, 2015], ['GL', 2006, 2015]],
  Mazda: [['323', 1995, 2003], ['626', 1995, 2002], ['CX-7', 2006, 2012], ['MX-5', 1995]],
  Ford: [['Mondeo', 1995], ['Mustang', 1995], ['Edge', 2006], ['Expedition', 1996], ['Taurus', 1995], ['Bronco', 2020], ['Puma', 2019]],
  Jeep: [['Liberty', 2001, 2012], ['Commander', 2005]],
  Volvo: [['C30', 2006, 2013], ['V40', 1995, 2019], ['S80', 1998, 2016]],
  'Citroën': [['C2', 2003, 2009], ['C5', 2001], ['Xsara', 1997, 2006], ['DS3', 2009, 2015]],
  Subaru: [['WRX', 2000], ['BRZ', 2012]],
  Lexus: [['GS', 1995, 2020], ['LS', 1995], ['GX', 2002]],
  Dodge: [['Caliber', 2006, 2012], ['Challenger', 2008], ['Nitro', 2006, 2012]],
  BYD: [['F0', 2008], ['Seal U DM-i', 2023]],
  Changan: [['CS85', 2019], ['CS95', 2017], ['UNI-K', 2020], ['UNI-V', 2021]],
  Infiniti: [['FX', 2002, 2013], ['Q70', 2013], ['QX60', 2012], ['QX80', 2010]],
  Daihatsu: [['Charade', 1995]],
  Lada: [['Samara', 1995]],
};

// Years of a model we list that no schedule covers: those years get the general one too.
// A year that does have a schedule keeps it (lib/schedule.ts matches by year).
const OTHER_YEARS: Record<string, M[]> = {
  SEAT: [['Ibiza', 1995]],
  CUPRA: [['Leon', 2020]],
  Toyota: [['Corolla', 1995], ['Yaris', 1999], ['Land Cruiser', 1995], ['Land Cruiser Prado', 1996]],
  Nissan: [['Sunny', 1995], ['Sentra', 1995], ['Qashqai', 2006], ['X-Trail', 2000], ['Juke', 2010]],
  Hyundai: [['Elantra', 1995], ['Tucson', 2004], ['Creta', 2014]],
  Kia: [['Sportage', 1995], ['Cerato', 2003], ['Picanto', 2004], ['Rio', 1999], ['Sorento', 2002]],
  Chevrolet: [['Captiva', 2006]],
  Peugeot: [['3008', 2008], ['5008', 2009]],
  Skoda: [['Superb', 2001], ['Kodiaq', 2016], ['Fabia', 1999]],
  Haval: [['H6', 2011]],
  Honda: [['Civic', 1995], ['CR-V', 1995]],
  Mitsubishi: [['Pajero', 1995]],
  Suzuki: [['Swift', 1995]],
  Geely: [['Emgrand', 2009]],
};

export const MORE_BRANDS: CarBrandSeed[] = Object.entries(MORE).map(([brand, m]) => ({ brand, models: m.map(([name]) => name) }));

export const MORE_YEAR_RANGES: ModelYearRange[] = [MORE, OTHER_YEARS].flatMap((list) =>
  Object.entries(list).flatMap(([brand, m]) => m.map(([model, yearFrom, yearTo]) => ({ brand, model, yearFrom, yearTo: yearTo ?? null }))));
