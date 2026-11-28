import React from 'react';
import { View, StyleSheet, I18nManager } from 'react-native';
import { Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import { colors, radii } from '../constants/theme';

// One icon language for the whole app: thin line icons (Feather, already used
// in the tab bar) replace emoji, which render differently on every OS version
// and read as unpolished. Car parts Feather doesn't draw come from Material
// Community Icons' outline set so the stroke weight stays close.

export type FeatherName = React.ComponentProps<typeof Feather>['name'];
export type CarIconName = React.ComponentProps<typeof MaterialCommunityIcons>['name'];

export function Icon({ name, size = 18, color = colors.text }: { name: FeatherName; size?: number; color?: string }) {
  return <Feather name={name} size={size} color={color} />;
}

export function CarIcon({ name, size = 18, color = colors.text }: { name: CarIconName; size?: number; color?: string }) {
  return <MaterialCommunityIcons name={name} size={size} color={color} />;
}

/** Icon inside a tinted rounded square, the pattern used for feature and option rows. */
export function IconTile({
  name,
  car,
  color = colors.orange,
  size = 36,
}: {
  name: FeatherName | CarIconName;
  /** true when `name` comes from the car-part set */
  car?: boolean;
  color?: string;
  size?: number;
}) {
  const glyph = Math.round(size * 0.5);
  return (
    <View style={[styles.tile, { width: size, height: size, backgroundColor: color + '1F' }]}>
      {car
        ? <CarIcon name={name as CarIconName} size={glyph} color={color} />
        : <Icon name={name as FeatherName} size={glyph} color={color} />}
    </View>
  );
}

/** Back chevron that points the right way in Arabic (RTL). */
export function BackChevron({ size = 22, color = colors.text }: { size?: number; color?: string }) {
  return <Icon name={I18nManager.isRTL ? 'chevron-right' : 'chevron-left'} size={size} color={color} />;
}

const styles = StyleSheet.create({
  tile: { borderRadius: radii.sm + 2, alignItems: 'center', justifyContent: 'center' },
});
