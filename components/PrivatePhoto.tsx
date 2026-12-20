import React, { useEffect, useState } from 'react';
import { Image, View, type ImageStyle, type StyleProp, type ViewStyle } from 'react-native';
import { temporaryPhotoUrl } from '../lib/photos';

/** Shows a photo from private storage. `path` is what the database stores. */
export function PrivatePhoto({ path, style }: { path: string; style?: StyleProp<ImageStyle> }) {
  const [uri, setUri] = useState<string | null>(null);

  useEffect(() => {
    let current = true;
    setUri(null);
    temporaryPhotoUrl(path).then((url) => { if (current) setUri(url); }).catch(() => {});
    return () => { current = false; };
  }, [path]);

  // Same size while loading, so the list doesn't jump.
  if (!uri) return <View style={style as StyleProp<ViewStyle>} />;
  return <Image source={{ uri }} style={style} resizeMode="cover" />;
}
