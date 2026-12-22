import React from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Ellipse, G, Path, Rect } from 'react-native-svg';
import { colors, radii } from '../constants/theme';

// Our own drawings of the real parts, so an item is recognised before it is read.
// One recipe: metal greys, off-white highlight, one touch of brand orange.
const M = { light: '#E9E6DF', mid: '#B9B6AE', dark: '#7C7A74', deep: '#4A4946', orange: '#FF7A1A', amber: '#FFB067', blue: '#8AB4F8', green: '#2EC4B6' };

export type PartKind =
  | 'oil' | 'oilFilter' | 'airFilter' | 'cabinFilter' | 'sparkPlug' | 'coolant' | 'brakeFluid' | 'brakes' | 'gearbox'
  | 'belt' | 'fuelFilter' | 'fuel' | 'battery' | 'tire' | 'suspension' | 'exhaust' | 'driveshaft' | 'wiper' | 'light' | 'wrench'
  | 'drainPlug' | 'timing' | 'pulley' | 'injector' | 'seatBelt' | 'electric' | 'body' | 'engine' | 'differential' | 'transferCase' | 'acGas';

/** Which part an item is about. Order matters: the more specific names come first. */
export function partKind(name: string): PartKind {
  const n = name.toLowerCase();
  const has = (...w: string[]) => w.some((x) => n.includes(x));
  if (has('drain plug')) return 'drainPlug';
  if (has('ac gas', 'freon', 'refrigerant', 'فريون')) return 'acGas';
  if (has('cabin', 'ac (', 'air condition', 'purifier', 'تكييف')) return 'cabinFilter';
  if (has('air filter', 'فلتر هوا', 'فلتر الهوا')) return 'airFilter';
  if (has('fuel filter', 'فلتر بنزين', 'فلتر البنزين')) return 'fuelFilter';
  if (has('injector', 'fuel additive', 'بخاخ')) return 'injector';
  if (has('fuel')) return 'fuel';
  if (has('spark', 'بوجي')) return 'sparkPlug';
  if (has('brake fluid')) return 'brakeFluid';
  if (has('brake', 'فرامل')) return 'brakes';
  if (has('seat belt')) return 'seatBelt';
  if (has('pulley', 'roller', 'tensioner', 'bearing')) return 'pulley';
  if (has('timing', 'كاتينة')) return 'timing';
  if (has('belt', 'سير')) return 'belt';
  if (has('coolant', 'cooling', 'ردياتير')) return 'coolant';
  if (has('differential', 'دفرنس')) return 'differential';
  if (has('transfer case')) return 'transferCase';
  if (has('transmission', 'cvt', 'dsg', 'gear', 'at fluid', 'clutch', 'فتيس')) return 'gearbox';
  if (n === 'oil filter' || n === 'engine oil filter') return 'oilFilter';
  if (has('oil', 'زيت')) return 'oil';
  if (has('battery', 'بطاري')) return 'battery';
  if (has('driveshaft')) return 'driveshaft';
  if (has('suspension', 'steering')) return 'suspension';
  if (has('tire', 'tyre', 'wheel', 'كاوتش')) return 'tire';
  if (has('exhaust')) return 'exhaust';
  if (has('wiper', 'مساحات')) return 'wiper';
  if (has('light', 'فانوس', 'فوانيس')) return 'light';
  if (has('electric')) return 'electric';
  if (has('engine')) return 'engine';
  if (has('body')) return 'body';
  return 'wrench';
}

/** The parts people know first; everything else after them. */
const FIRST: PartKind[] = ['oil', 'oilFilter', 'battery', 'tire', 'sparkPlug', 'brakes', 'airFilter', 'cabinFilter', 'coolant', 'gearbox', 'brakeFluid', 'timing', 'belt', 'wiper', 'injector', 'fuelFilter'];
export function byFamiliarity(a: string, b: string): number {
  const rank = (n: string) => { const i = FIRST.indexOf(partKind(n)); return i === -1 ? FIRST.length : i; };
  return rank(a) - rank(b);
}

const ART: Record<PartKind, React.ReactNode> = {
  oil: (
    <G>
      <Rect x="13" y="6" width="9" height="6" rx="1.5" fill={M.orange} />
      <Path d="M12 12h11l3 4h7a4 4 0 0 1 4 4v18a4 4 0 0 1-4 4H14a4 4 0 0 1-4-4V16z" fill={M.mid} />
      <Path d="M29 21h4v10h-4z" fill={M.deep} />
      <Rect x="13" y="22" width="13" height="14" rx="1.5" fill={M.light} />
      <Path d="M19.500 24.500c2 2.700 3.200 4.300 3.200 6a3.200 3.200 0 0 1-6.400 0c0-1.700 1.200-3.300 3.200-6z" fill={M.orange} />
    </G>
  ),
  oilFilter: (
    <G>
      <Rect x="13" y="12" width="22" height="29" rx="4" fill={M.orange} />
      <Rect x="13" y="12" width="6" height="29" rx="3" fill={M.amber} opacity="0.7" />
      <Ellipse cx="24" cy="12" rx="12" ry="5" fill={M.mid} />
      <Ellipse cx="24" cy="12" rx="5" ry="2" fill={M.deep} />
      <Path d="M22 20v17M27 20v17M32 20v17" stroke="#D65F0C" strokeWidth="1.500" />
    </G>
  ),
  airFilter: (
    <G>
      <Path d="M6 20l24-9 12 8v12l-24 9-12-8z" fill={M.deep} />
      <Path d="M9 20.500l21-7.700 9 6.200-21 7.700z" fill={M.light} />
      <Path d="M12.500 19.600l9 6M17 18l9 6M21.500 16.300l9 6M26 14.700l9 6" stroke={M.dark} strokeWidth="1.300" />
      <Path d="M18 28.700l24-9v11.300l-24 9z" fill={M.orange} />
      <Path d="M18 33l24-9" stroke="#D65F0C" strokeWidth="1.500" />
    </G>
  ),
  cabinFilter: (
    <G>
      <Rect x="7" y="13" width="34" height="23" rx="2.500" fill={M.mid} />
      <Rect x="10" y="16" width="28" height="17" fill={M.light} />
      <Path d="M13 16v17M17 16v17M21 16v17M25 16v17M29 16v17M33 16v17" stroke={M.dark} strokeWidth="1.300" />
      <Path d="M14 41c3-2 5 2 8 0s5 2 8 0M14 8c3-2 5 2 8 0s5 2 8 0" stroke={M.blue} strokeWidth="2" strokeLinecap="round" fill="none" />
    </G>
  ),
  sparkPlug: (
    <G transform="rotate(35 24 24)">
      <Rect x="21.500" y="3" width="5" height="5" rx="1.200" fill={M.dark} />
      <Path d="M20 8h8l1 12H19z" fill={M.light} />
      <Path d="M20 12h8M19.700 16h8.600" stroke={M.mid} strokeWidth="1.300" />
      <Rect x="16.500" y="20" width="15" height="7" rx="1.500" fill={M.mid} />
      <Rect x="19.500" y="27" width="9" height="11" fill={M.dark} />
      <Path d="M19.500 30h9M19.500 33h9M19.500 36h9" stroke={M.light} strokeWidth="1" />
      <Path d="M24 38v3M20.500 38v7h4.500" stroke={M.orange} strokeWidth="2" fill="none" strokeLinecap="round" />
    </G>
  ),
  coolant: (
    <G>
      <Rect x="19" y="5" width="10" height="6" rx="1.500" fill={M.deep} />
      <Path d="M18 11h12v4l5 5v19a3 3 0 0 1-3 3H16a3 3 0 0 1-3-3V20l5-5z" fill={M.light} opacity="0.9" />
      <Path d="M13 26h22v13a3 3 0 0 1-3 3H16a3 3 0 0 1-3-3z" fill={M.blue} />
      <Path d="M24 28.500v10M19.700 31l8.600 5M28.300 31l-8.600 5" stroke="#FFFFFF" strokeWidth="1.800" strokeLinecap="round" />
    </G>
  ),
  brakeFluid: (
    <G>
      <Rect x="17" y="6" width="14" height="7" rx="2" fill={M.orange} />
      <Path d="M14 13h20a3 3 0 0 1 3 3v21a4 4 0 0 1-4 4H15a4 4 0 0 1-4-4V16a3 3 0 0 1 3-3z" fill={M.light} opacity="0.9" />
      <Path d="M11 25h26v12a4 4 0 0 1-4 4H15a4 4 0 0 1-4-4z" fill={M.amber} />
      <Circle cx="24" cy="31" r="6.500" fill="none" stroke={M.deep} strokeWidth="2" />
      <Path d="M24 27.500v4M24 34v.3" stroke={M.deep} strokeWidth="2.200" strokeLinecap="round" />
    </G>
  ),
  brakes: (
    <G>
      <Circle cx="22" cy="25" r="17" fill={M.mid} />
      <Circle cx="22" cy="25" r="14.500" fill="none" stroke={M.dark} strokeWidth="1" />
      <Circle cx="22" cy="25" r="7" fill={M.dark} />
      <Circle cx="22" cy="25" r="2.500" fill={M.deep} />
      <G fill={M.deep}><Circle cx="22" cy="14.500" r="1.200" /><Circle cx="22" cy="35.500" r="1.200" /><Circle cx="11.500" cy="25" r="1.200" /><Circle cx="14.600" cy="17.600" r="1.200" /><Circle cx="14.600" cy="32.400" r="1.200" /></G>
      <Path d="M30 8c9 4 13 12 12 21l-8 1c0-6-3-11-8-13z" fill={M.orange} />
      <Path d="M32 13c4 3 6 7 6.500 12" stroke="#D65F0C" strokeWidth="1.800" fill="none" strokeLinecap="round" />
    </G>
  ),
  gearbox: (
    <G>
      <Path d="M22 5h4l1 4 4 1.700L34.600 8l3 3-2.600 3.600 1.700 4 4.300.9v4.500l-4.300.9-1.700 4 2.600 3.600-3 3-3.600-2.500-4 1.700-1 4.300h-4l-1-4.300-4-1.700-3.600 2.500-3-3 2.600-3.600-1.700-4L7 24v-4.500l4.300-.9 1.700-4L10.400 11l3-3L17 10.700 21 9z" fill={M.mid} />
      <Circle cx="24" cy="21.500" r="7.500" fill={M.deep} />
      <Path d="M24 16.500c2.300 3 3.700 4.900 3.700 6.700a3.700 3.700 0 0 1-7.400 0c0-1.800 1.400-3.700 3.700-6.700z" fill={M.orange} />
    </G>
  ),
  belt: (
    <G>
      <Path d="M14 8a9 9 0 0 1 8 5l14 14a8 8 0 1 1-13 8L8 24A9 9 0 0 1 14 8z" fill="none" stroke={M.deep} strokeWidth="5" />
      <Path d="M14 8a9 9 0 0 1 8 5l14 14a8 8 0 1 1-13 8L8 24A9 9 0 0 1 14 8z" fill="none" stroke={M.orange} strokeWidth="1.800" />
      <Circle cx="14.500" cy="17" r="5.500" fill={M.mid} /><Circle cx="14.500" cy="17" r="1.800" fill={M.deep} />
      <Circle cx="31" cy="33" r="5" fill={M.mid} /><Circle cx="31" cy="33" r="1.700" fill={M.deep} />
    </G>
  ),
  fuelFilter: (
    <G transform="rotate(-25 24 24)">
      <Rect x="2" y="22" width="8" height="4" rx="1.500" fill={M.dark} /><Rect x="38" y="22" width="8" height="4" rx="1.500" fill={M.dark} />
      <Rect x="9" y="14" width="30" height="20" rx="6" fill={M.mid} />
      <Rect x="9" y="16.500" width="30" height="5" rx="2.500" fill={M.light} opacity="0.8" />
      <Path d="M17 28h13l-3-3M30 28l-3 3" stroke={M.orange} strokeWidth="2.200" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </G>
  ),
  fuel: (
    <G>
      <Rect x="10" y="7" width="20" height="34" rx="3" fill={M.mid} />
      <Rect x="14" y="11" width="12" height="9" rx="1.500" fill={M.deep} />
      <Path d="M30 17l5 4v14a3 3 0 0 0 6 0V20l-5-6" stroke={M.orange} strokeWidth="2.500" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </G>
  ),
  battery: (
    <G>
      <Rect x="11" y="9" width="7" height="5" rx="1" fill={M.dark} /><Rect x="30" y="9" width="7" height="5" rx="1" fill={M.orange} />
      <Rect x="6" y="14" width="36" height="25" rx="3" fill={M.deep} />
      <Rect x="6" y="14" width="36" height="6" rx="3" fill={M.mid} />
      <Path d="M11 29h7M33.500 25.500v7M30 29h7" stroke={M.light} strokeWidth="2.200" strokeLinecap="round" />
      <Path d="M25.500 22l-4.500 7h5l-2 6" stroke={M.orange} strokeWidth="2.200" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </G>
  ),
  tire: (
    <G>
      <Circle cx="24" cy="24" r="18.500" fill={M.deep} />
      <Circle cx="24" cy="24" r="17" fill="none" stroke={M.dark} strokeWidth="2" strokeDasharray="3 2.500" />
      <Circle cx="24" cy="24" r="11.500" fill={M.light} />
      <Path d="M24 13v22M13.500 20.600l21 6.800M17.500 33l13-18M30.500 33l-13-18M34.500 20.600l-21 6.800" stroke={M.dark} strokeWidth="2.200" />
      <Circle cx="24" cy="24" r="3.500" fill={M.orange} />
    </G>
  ),
  suspension: (
    <G transform="rotate(20 24 24)">
      <Rect x="22" y="3" width="4" height="13" rx="1.500" fill={M.light} />
      <Rect x="20" y="26" width="8" height="16" rx="2" fill={M.mid} />
      <Circle cx="24" cy="43" r="3" fill={M.dark} />
      <Path d="M15 11h18L15 16.500h18L15 22h18L15 27.500h18L15 33h18" stroke={M.orange} strokeWidth="3" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </G>
  ),
  exhaust: (
    <G>
      <Path d="M3 30h9" stroke={M.dark} strokeWidth="5" strokeLinecap="round" />
      <Rect x="11" y="20" width="22" height="18" rx="7" fill={M.mid} />
      <Rect x="13" y="22.500" width="18" height="4" rx="2" fill={M.light} opacity="0.8" />
      <Path d="M33 30h7" stroke={M.dark} strokeWidth="5" />
      <Ellipse cx="41" cy="30" rx="2" ry="3" fill={M.deep} />
      <Path d="M36 20c0-3 4-3 4-6s-3-3-3-6" stroke={M.orange} strokeWidth="2.200" fill="none" strokeLinecap="round" />
    </G>
  ),
  driveshaft: (
    <G transform="rotate(-30 24 24)">
      <Rect x="13" y="22" width="22" height="4" fill={M.light} />
      <Path d="M4 19h4v10H4zM44 19h-4v10h4z" fill={M.dark} />
      <Path d="M8 16l8 4v8l-8 4zM40 16l-8 4v8l8 4z" fill={M.orange} />
      <Path d="M10.500 17.500v13M13.500 19v10M37.500 17.500v13M34.500 19v10" stroke="#D65F0C" strokeWidth="1.300" />
    </G>
  ),
  wiper: (
    <G>
      <Path d="M5 32a26 26 0 0 1 38 0l-5 6a18 18 0 0 0-28 0z" fill={M.blue} opacity="0.35" />
      <Path d="M24 40L12 14" stroke={M.mid} strokeWidth="3" strokeLinecap="round" />
      <Path d="M6 18l14-9" stroke={M.orange} strokeWidth="3.500" strokeLinecap="round" />
      <Circle cx="24" cy="40" r="3.500" fill={M.dark} />
    </G>
  ),
  light: (
    <G>
      <Path d="M22 10c10 0 14 6 14 14s-4 14-14 14c-5-3-7-8-7-14s2-11 7-14z" fill={M.mid} transform="rotate(180 25 24)" />
      <Path d="M20 13v22" stroke={M.light} strokeWidth="2" />
      <Path d="M37 16h7M38 24h7M37 32h7" stroke={M.orange} strokeWidth="2.500" strokeLinecap="round" />
    </G>
  ),
  drainPlug: (
    <G>
      <Path d="M14 6h20l4 6-4 6H14l-4-6z" fill={M.mid} />
      <Path d="M19 6v12M29 6v12" stroke={M.dark} strokeWidth="1.300" />
      <Rect x="8" y="19" width="32" height="5" rx="2.500" fill={M.orange} />
      <Path d="M17 24h14v15l-3 4h-8l-3-4z" fill={M.mid} />
      <Path d="M17 29l14-3M17 33.500l14-3M17 38l14-3" stroke={M.deep} strokeWidth="1.800" />
    </G>
  ),
  timing: (
    <G>
      <Path d="M12.500 14L17 37a7.300 7.300 0 0 0 14 0l4.500-23A11.700 11.700 0 0 0 12.500 14z" fill="none" stroke={M.light} strokeWidth="4" />
      <Path d="M12.500 14L17 37a7.300 7.300 0 0 0 14 0l4.500-23A11.700 11.700 0 0 0 12.500 14z" fill="none" stroke={M.deep} strokeWidth="4" strokeDasharray="1.800 2" />
      <Circle cx="24" cy="15" r="8.500" fill={M.mid} /><Circle cx="24" cy="15" r="3" fill={M.orange} />
      <Circle cx="24" cy="35.500" r="4.800" fill={M.mid} /><Circle cx="24" cy="35.500" r="1.700" fill={M.orange} />
    </G>
  ),
  pulley: (
    <G>
      <Path d="M5 42V24a19 19 0 0 1 38 0v18" fill="none" stroke={M.orange} strokeWidth="4" />
      <Circle cx="24" cy="24" r="16" fill={M.mid} />
      <Circle cx="24" cy="24" r="12.500" fill="none" stroke={M.dark} strokeWidth="1.500" />
      <Circle cx="24" cy="24" r="7" fill={M.deep} />
      <Path d="M24 20l3.500 2v4L24 28l-3.500-2v-4z" fill={M.light} />
    </G>
  ),
  injector: (
    <G>
      <Rect x="20" y="3" width="8" height="6" rx="1.500" fill={M.orange} />
      <Path d="M21 9h6v6l6 6v20a3 3 0 0 1-3 3H18a3 3 0 0 1-3-3V21l6-6z" fill={M.mid} />
      <Rect x="15" y="24" width="18" height="14" fill={M.deep} />
      <Path d="M24 26v4M24 32.500l-4 3.500M24 32.500v4M24 32.500l4 3.500" stroke={M.amber} strokeWidth="2" strokeLinecap="round" />
    </G>
  ),
  seatBelt: (
    <G>
      <Path d="M36 3h8L23 27h-8z" fill={M.mid} />
      <Path d="M39 4L18.500 27" stroke={M.dark} strokeWidth="1.300" />
      <Path d="M13 25h15l-2 6H15z" fill={M.light} />
      <Rect x="10" y="30" width="21" height="15" rx="3" fill={M.deep} />
      <Rect x="14" y="34" width="13" height="6" rx="1.500" fill={M.orange} />
    </G>
  ),
  electric: (
    <G>
      <Path d="M15 5v9M33 5v9" stroke={M.light} strokeWidth="4" strokeLinecap="round" />
      <Path d="M8 14h32v9a16 16 0 0 1-32 0z" fill={M.mid} />
      <Path d="M24 38v7" stroke={M.dark} strokeWidth="4" strokeLinecap="round" />
      <Path d="M26 16l-7 9h5l-2 8 8-10h-5z" fill={M.orange} />
    </G>
  ),
  body: (
    <G>
      <Path d="M4 33v-7a4 4 0 0 1 3-3.900L13 20l5-7a5 5 0 0 1 4-2h9a5 5 0 0 1 4.300 2.400L39 20l3 1.200a4 4 0 0 1 2.500 3.700V33a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z" fill={M.mid} />
      <Path d="M17.500 20l3.500-5a2 2 0 0 1 1.600-.9H25V20zM28 14.100h3a2 2 0 0 1 1.700 1l2.800 4.900H28z" fill={M.deep} />
      <Path d="M4.500 26H9M40 26h4.500" stroke={M.orange} strokeWidth="2.500" />
      <Circle cx="14" cy="35" r="5" fill={M.deep} /><Circle cx="14" cy="35" r="2" fill={M.light} />
      <Circle cx="35" cy="35" r="5" fill={M.deep} /><Circle cx="35" cy="35" r="2" fill={M.light} />
    </G>
  ),
  engine: (
    <G>
      <Path d="M18 9h13M24.500 9v5" stroke={M.orange} strokeWidth="3.500" strokeLinecap="round" />
      <Path d="M14 14h19l4 5h3v-3h4v18h-4v-3h-3l-5 7H18l-5-5H9v-6H7v5H3V19h4v4h2v-4z" fill={M.mid} />
      <Rect x="16" y="20" width="16" height="11" rx="1.500" fill={M.deep} />
      <Path d="M20 20v11M24 20v11M28 20v11" stroke={M.mid} strokeWidth="1.500" />
    </G>
  ),
  differential: (
    <G>
      <Rect x="4" y="21" width="40" height="6" fill={M.dark} />
      <Rect x="2" y="13" width="5" height="22" rx="2" fill={M.light} /><Rect x="41" y="13" width="5" height="22" rx="2" fill={M.light} />
      <Path d="M20 4h8v10h-8z" fill={M.dark} />
      <Circle cx="24" cy="24" r="12.500" fill={M.mid} />
      <Circle cx="24" cy="24" r="8" fill={M.deep} />
      <Path d="M24 18.500c2.300 3 3.700 4.900 3.700 6.700a3.700 3.700 0 0 1-7.400 0c0-1.800 1.400-3.700 3.700-6.700z" fill={M.orange} />
    </G>
  ),
  transferCase: (
    <G>
      <Circle cx="16.500" cy="17" r="11.500" fill="none" stroke={M.mid} strokeWidth="4" strokeDasharray="4 3.220" />
      <Circle cx="16.500" cy="17" r="10" fill={M.mid} /><Circle cx="16.500" cy="17" r="4" fill={M.deep} />
      <Circle cx="34" cy="33" r="9" fill="none" stroke={M.dark} strokeWidth="4" strokeDasharray="4 3.070" />
      <Circle cx="34" cy="33" r="7.500" fill={M.dark} /><Circle cx="34" cy="33" r="3" fill={M.light} />
      <Path d="M13 32c2.800 3.700 4.500 6 4.500 8.200a4.500 4.500 0 0 1-9 0c0-2.200 1.700-4.500 4.500-8.200z" fill={M.orange} />
    </G>
  ),
  acGas: (
    <G>
      <Rect x="20" y="4" width="8" height="6" rx="1.500" fill={M.orange} />
      <Path d="M18 10h12a6 6 0 0 1 6 6v25a3 3 0 0 1-3 3H15a3 3 0 0 1-3-3V16a6 6 0 0 1 6-6z" fill={M.mid} />
      <Circle cx="24" cy="28" r="9.500" fill={M.deep} />
      <Path d="M24 21v14M18 24.500l12 7M30 24.500l-12 7" stroke={M.blue} strokeWidth="2.200" strokeLinecap="round" />
    </G>
  ),
  wrench: (
    <G>
      <Path d="M31 6a11 11 0 0 0-10 15L7 35a4.200 4.200 0 0 0 6 6l14-14a11 11 0 0 0 14-14l-6 6-5-1.500L28.500 13z" fill={M.mid} />
      <Circle cx="10.500" cy="37.500" r="1.800" fill={M.orange} />
    </G>
  ),
};

/** A part drawing on a soft tile. `name` is the item name from the schedule. */
export function PartIcon({ name, size = 44, bare = false }: { name: string; size?: number; bare?: boolean }) {
  const art = <Svg width={bare ? size : size * 0.76} height={bare ? size : size * 0.76} viewBox="0 0 48 48">{ART[partKind(name)]}</Svg>;
  if (bare) return art;
  return <View style={[styles.tile, { width: size, height: size }]}>{art}</View>;
}

const styles = StyleSheet.create({
  tile: { borderRadius: radii.md, backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center' },
});
