import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, Linking, Modal, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { File } from 'expo-file-system';
import { useTranslation } from 'react-i18next';
import { Button } from './Button';
import { Icon } from './Icon';
import { cropToFrame, guideFrame } from '../lib/frame-crop';
import { colors, radii, spacing, typography } from '../constants/theme';

export type ScanKind = 'licence' | 'vin';
type Side = 'front' | 'back' | 'vin';
interface Shot { uri: string; base64: string; aspect: number }

const SIDES: Record<ScanKind, Side[]> = { licence: ['front', 'back'], vin: ['vin'] };
const ASPECT: Record<ScanKind, number> = { licence: 1.586, vin: 4 }; // a bank-card-sized card; a VIN line
const MASK = 'rgba(17,17,16,0.72)';

/** The licence photo shows a name and an address: remove the temporary files as well. */
const discard = (uri?: string) => { try { if (uri?.startsWith('file:')) new File(uri).delete(); } catch {} };

/** A simple drawing of the side we want, so nobody has to read to know what to do. */
function CardSketch({ side }: { side: Side }) {
  if (side === 'vin') return null;
  return (
    <View style={styles.sketch}>
      {side === 'front' ? (
        <>
          <View style={[styles.sketchLine, { width: '45%', height: 5 }]} />
          <View style={[styles.sketchLine, { width: '80%' }]} />
          <View style={[styles.sketchLine, { width: '65%' }]} />
        </>
      ) : [0, 1, 2].map((r) => (
        <View key={r} style={styles.sketchRow}>
          <View style={[styles.sketchLine, { flex: 1 }]} />
          <View style={[styles.sketchLine, { flex: 2 }]} />
        </View>
      ))}
    </View>
  );
}

/** Full-screen camera with a frame. One shot per side, each checked by the user before we read it. */
export function ScanCamera({ kind, onClose, onDone }: {
  kind: ScanKind | null; onClose: () => void; onDone: (kind: ScanKind, images: string[]) => void;
}) {
  return (
    <Modal visible={!!kind} animationType="slide" onRequestClose={onClose}>
      <SafeAreaProvider>{kind && <Scanner kind={kind} onClose={onClose} onDone={(images) => onDone(kind, images)} />}</SafeAreaProvider>
    </Modal>
  );
}

function Scanner({ kind, onClose, onDone }: { kind: ScanKind; onClose: () => void; onDone: (images: string[]) => void }) {
  const { t } = useTranslation();
  const [permission, ask] = useCameraPermissions();
  const camera = useRef<CameraView>(null);
  const [view, setView] = useState<{ width: number; height: number }>(useWindowDimensions());
  const [ready, setReady] = useState(false);
  const [torch, setTorch] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [shot, setShot] = useState<Shot | null>(null);
  const [taken, setTaken] = useState<string[]>([]);

  const sides = SIDES[kind];
  const [index, setIndex] = useState(0);
  const side = sides[index];
  const frame = guideFrame(view, ASPECT[kind]);

  useEffect(() => { if (permission && !permission.granted && permission.canAskAgain) ask(); }, [permission?.granted, permission?.canAskAgain]);

  const take = async () => {
    if (!camera.current || busy) return;
    setBusy(true);
    setError(false);
    let original: string | undefined;
    try {
      const photo = await camera.current.takePictureAsync({ quality: 1 });
      original = photo.uri;
      const crop = cropToFrame(photo, view, frame);
      const edit = ImageManipulator.manipulate(photo.uri);
      if (crop) edit.crop(crop);
      const width = Math.min(crop?.width ?? photo.width, 2000);
      edit.resize({ width });
      const saved = await (await edit.renderAsync()).saveAsync({ format: SaveFormat.JPEG, compress: 0.85, base64: true });
      if (!saved.base64) throw new Error('no image');
      setShot({ uri: saved.uri, base64: saved.base64.replace(/^data:[^,]*,/, ''), aspect: saved.width / saved.height });
      setTorch(false);
      setReady(false); // the camera closes for the review and reports ready again when it's back
    } catch {
      setError(true);
    } finally {
      discard(original);
      setBusy(false);
    }
  };

  const retake = () => { discard(shot?.uri); setShot(null); };
  const next = (images: string[]) => {
    if (index + 1 >= sides.length) { if (images.length) onDone(images); else onClose(); return; }
    setTaken(images);
    setShot(null);
    setIndex(index + 1);
  };
  const accept = () => { if (!shot) return; discard(shot.uri); next([...taken, shot.base64]); };
  const close = () => { discard(shot?.uri); onClose(); };

  const header = (
    <View style={styles.header}>
      <Pressable onPress={close} hitSlop={12} style={styles.round} accessibilityRole="button" accessibilityLabel={t('common.cancel')}>
        <Icon name="x" size={20} color={colors.iconWhite} />
      </Pressable>
      <Text style={styles.count}>{sides.length > 1 ? `${index + 1}/${sides.length}` : ''}</Text>
      {permission?.granted && !shot ? (
        <Pressable onPress={() => setTorch((v) => !v)} hitSlop={12} style={[styles.round, torch && { backgroundColor: colors.orange }]} accessibilityRole="button" accessibilityLabel={t('scan.torch')} accessibilityState={{ selected: torch }}>
          <Icon name="zap" size={18} color={torch ? colors.background : colors.iconWhite} />
        </Pressable>
      ) : <View style={styles.round0} />}
    </View>
  );

  if (!permission) return <View style={styles.screen} />;

  if (!permission.granted) {
    return (
      <SafeAreaView style={styles.screen}>
        {header}
        <View style={styles.middle}>
          <Icon name="camera-off" size={32} color={colors.orange} />
          <Text style={styles.title}>{t('scan.no_permission')}</Text>
        </View>
        <View style={styles.footer}>
          <Button label={t('scan.openSettings')} onPress={() => (permission.canAskAgain ? ask() : Linking.openSettings())} />
        </View>
      </SafeAreaView>
    );
  }

  if (shot) {
    return (
      <SafeAreaView style={styles.screen}>
        {header}
        <View style={styles.middle}>
          <Image source={{ uri: shot.uri }} style={[styles.preview, { aspectRatio: shot.aspect }]} resizeMode="contain" />
          <Text style={styles.title}>{t('scan.checkTitle')}</Text>
          <Text style={styles.sub}>{t('scan.checkSub')}</Text>
        </View>
        <View style={styles.footer}>
          <Button label={t(index + 1 < sides.length ? 'scan.useNext' : 'scan.use')} onPress={accept} />
          <Button label={t('scan.retake')} variant="secondary" onPress={retake} />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <View style={styles.screen} onLayout={(e) => { const { width, height } = e.nativeEvent.layout; setView({ width, height }); }}>
      <CameraView ref={camera} style={StyleSheet.absoluteFill} facing="back" enableTorch={torch} onCameraReady={() => setReady(true)} onMountError={() => setError(true)} />
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
          <View style={[styles.mask, { top: 0, height: frame.y, width: view.width }]} />
          <View style={[styles.mask, { top: frame.y + frame.height, bottom: 0, width: view.width }]} />
          <View style={[styles.mask, { top: frame.y, height: frame.height, left: 0, width: frame.x }]} />
          <View style={[styles.mask, { top: frame.y, height: frame.height, right: 0, width: frame.x }]} />
          <View style={[styles.frame, { top: frame.y, left: frame.x, width: frame.width, height: frame.height }]} />
          <View style={[styles.above, { height: frame.y }]}>
            <CardSketch side={side} />
            <Text style={styles.title}>{t(`scan.side_${side}`)}</Text>
          </View>
          <View style={[styles.below, { top: frame.y + frame.height }]}>
            <Text style={[styles.sub, { color: colors.iconWhite }]}>{t(kind === 'vin' ? 'scan.tipVin' : 'scan.tipFrame')}</Text>
            <Text style={styles.sub}>{t('scan.tipGlare')}</Text>
            {error && <Text style={[styles.sub, { color: colors.overdue }]}>{t('scan.shotFailed')}</Text>}
          </View>
      </View>
      <SafeAreaView style={styles.controls} pointerEvents="box-none">
        {header}
        <View style={styles.footer}>
          <Pressable onPress={take} disabled={!ready || busy} style={[styles.shutter, (!ready || busy) && { opacity: 0.5 }]} accessibilityRole="button" accessibilityLabel={t('scan.takePhoto')}>
            {busy ? <ActivityIndicator color={colors.background} /> : <View style={styles.shutterDot} />}
          </Pressable>
          {kind === 'licence' && (
            <Pressable onPress={() => next(taken)} hitSlop={8} style={styles.skip} accessibilityRole="button">
              <Text style={styles.skipText}>{t('scan.skipSide')}</Text>
            </Pressable>
          )}
        </View>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  controls: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, justifyContent: 'space-between' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: spacing.lg, paddingTop: spacing.sm },
  round: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  round0: { width: 40, height: 40 },
  count: { ...typography.mono, color: colors.orange, fontSize: 15 },
  mask: { position: 'absolute', backgroundColor: MASK },
  frame: { position: 'absolute', borderWidth: 3, borderColor: colors.orange, borderRadius: radii.md },
  above: { position: 'absolute', top: 0, left: 0, right: 0, justifyContent: 'flex-end', alignItems: 'center', paddingHorizontal: spacing.lg, paddingBottom: spacing.md, gap: spacing.sm },
  below: { position: 'absolute', left: 0, right: 0, paddingHorizontal: spacing.lg, paddingTop: spacing.md, gap: 4 },
  sketch: { width: 76, height: 48, borderRadius: 6, borderWidth: 2, borderColor: colors.orange, padding: 8, justifyContent: 'space-between' },
  sketchRow: { flexDirection: 'row', gap: 5 },
  sketchLine: { height: 3, borderRadius: 2, backgroundColor: colors.orange },
  middle: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.lg, gap: spacing.sm },
  preview: { width: '100%', maxHeight: '60%', borderRadius: radii.md, marginBottom: spacing.md },
  title: { ...typography.title, color: colors.iconWhite, fontSize: 22, lineHeight: 30, textAlign: 'center' },
  sub: { ...typography.body, color: colors.textMuted, fontSize: 15, lineHeight: 21, textAlign: 'center' },
  footer: { paddingHorizontal: spacing.lg, paddingBottom: spacing.lg, gap: spacing.sm },
  shutter: { width: 74, height: 74, borderRadius: 37, backgroundColor: colors.orange, alignItems: 'center', justifyContent: 'center', alignSelf: 'center' },
  shutterDot: { width: 60, height: 60, borderRadius: 30, borderWidth: 3, borderColor: colors.background },
  skip: { alignSelf: 'center', paddingVertical: spacing.sm },
  skipText: { ...typography.body, color: colors.iconWhite, fontSize: 15, textDecorationLine: 'underline' },
});
