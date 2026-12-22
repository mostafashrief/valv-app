import { I18nManager, Platform } from 'react-native';

// Letter spacing pulls joined Arabic letters apart, so Arabic gets none. (Changing language
// reloads the app, so reading the direction once is enough.)
export const tracking = (n: number) => (I18nManager.isRTL ? 0 : n);

// iOS keeps Arabic on the left unless an alignment is set. React Native swaps left and right in
// Arabic for Text, but not inside a TextInput. Browsers align by themselves, so none of this
// shows in the web preview: check it on a phone.
const arabicPhone = I18nManager.isRTL && Platform.OS !== 'web';
/** For Text styles that don't use typography. */
export const textStart = arabicPhone ? { textAlign: 'left' as const } : null;
/** Spread LAST in every TextInput style (after typography). */
export const inputStart = arabicPhone ? { textAlign: 'right' as const } : null;

// Space Mono has no Arabic letters: iOS swaps in a typewriter font that stretches "كم" and "جنيه".
export const numberFont = I18nManager.isRTL ? 'SpaceGrotesk_500Medium' : 'SpaceMono_400Regular';

// carvalv brand palette — dark-first
export const colors = {
  // Core
  engineBlack: '#111110',
  orange: '#FF7A1A',       // Ignition Orange
  iconWhite: '#F4F2EE',    // Icon White
  carbon: '#2E2E2C',       // Carbon Gray — cards, surfaces
  steel: '#5C5C5A',        // muted labels

  // Semantic aliases
  background: '#111110',
  surface: '#2E2E2C',
  text: '#F4F2EE',
  // Was #5C5C5A (≈2.9:1 on the background, below the 4.5:1 minimum for body text).
  textMuted: '#9C9B96',
  border: '#3E3E3C',
  primary: '#FF7A1A',

  // Status — functional only
  overdue: '#FF2D2D',      // Redline Red
  dueSoon: '#FF7A1A',      // same orange (urgency, not alarm)
  healthy: '#2EC4B6',

  // Item type — what the workshop does. Kept apart from the status colours above:
  // status = how urgent, action = replace a part vs only inspect it.
  actionReplace: '#F4F2EE', // solid, bright: a part gets changed (costs money)
  actionInspect: '#8AB4F8', // cool blue: a look-over only

  // legacy aliases kept so old references don't break during transition
  espresso: '#111110',
  cream: '#111110',
  textLight: '#F4F2EE', // was "text on dark bg" — now same as text (app is dark-first)
};

export const spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
  xxl: 48,
};

export const radii = {
  sm: 6,
  md: 12,
  lg: 20,
  pill: 999,
};

// Space Grotesk — body copy
// Chakra Petch — headings / subheads
// Space Mono — mileage, cost, numeric labels
export const typography = {
  title: {
    ...textStart,
    fontFamily: 'ChakraPetch_700Bold',
    fontSize: 28,
    letterSpacing: tracking(-0.5),
    fontWeight: '700' as const,
  },
  subtitle: {
    ...textStart,
    fontFamily: 'SpaceGrotesk_400Regular',
    fontSize: 16,
    fontWeight: '400' as const,
  },
  body: {
    ...textStart,
    fontFamily: 'SpaceGrotesk_400Regular',
    fontSize: 15,
    fontWeight: '400' as const,
  },
  label: {
    ...textStart,
    fontFamily: 'SpaceGrotesk_600SemiBold',
    fontSize: 11,
    fontWeight: '600' as const,
    letterSpacing: tracking(0.8),
    textTransform: 'uppercase' as const,
  },
  button: {
    ...textStart,
    fontFamily: 'SpaceGrotesk_600SemiBold',
    fontSize: 16,
    fontWeight: '600' as const,
  },
  mono: {
    ...textStart,
    fontFamily: numberFont,
    fontSize: 15,
    fontWeight: '400' as const,
  },
  monoLarge: {
    ...textStart,
    fontFamily: numberFont,
    fontSize: 32,
    fontWeight: '700' as const,
    letterSpacing: tracking(-1),
  },
};
