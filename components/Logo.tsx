import React from 'react';
import { Image, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { colors } from '../constants/theme';

/** The Carvalv symbol: an open "C" gauge with the pulse line inside. */
export function LogoSymbol({ size = 88, color = colors.orange }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="184 183 172 172" accessibilityLabel="Carvalv">
      <Path d="M321.3 217.7 A72.5 72.5 0 1 0 321.3 320.3" fill="none" stroke={color} strokeWidth={21} strokeLinecap="round" />
      <Path d="M217 269 H238 L254 300 L270 254 L285 300 L300 269 H322" fill="none" stroke={color} strokeWidth={18} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

/** Symbol above the wordmark, centred. */
export function LogoStack({ size = 88 }: { size?: number }) {
  const width = size * 1.7;
  return (
    <View style={{ alignItems: 'center', gap: size * 0.18 }}>
      <LogoSymbol size={size} />
      <Image
        source={require('../assets/wordmark.png')}
        style={{ width, height: (width * 99) / 439, tintColor: colors.iconWhite }}
        resizeMode="contain"
        accessibilityIgnoresInvertColors
      />
    </View>
  );
}
