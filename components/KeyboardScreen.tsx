import React, { useCallback, useEffect, useRef } from 'react';
import {
  Keyboard, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View,
  type StyleProp, type ViewStyle,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, radii, spacing, typography } from '../constants/theme';

// One keyboard rule for the whole app: every screen or sheet with a text field uses one of
// these two components. The page always ends where the keyboard starts, the main button is
// pinned right above the keyboard (number pads have no "Done" key), and the field being
// typed in is scrolled into view.

const GAP = 16;

/** ScrollView that keeps the focused field visible whenever the keyboard opens or focus moves. */
function FieldScroll({ children, style, contentContainerStyle }: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  contentContainerStyle?: StyleProp<ViewStyle>;
}) {
  const box = useRef<View>(null);
  const scroll = useRef<ScrollView>(null);
  const offset = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const reveal = useCallback(() => {
    clearTimeout(timer.current);
    // Wait for the keyboard padding to be laid out, then measure.
    timer.current = setTimeout(() => {
      const input = TextInput.State.currentlyFocusedInput() as any;
      if (!input?.measureInWindow || !box.current) return;
      input.measureInWindow((_x: number, y: number, _w: number, h: number) => {
        box.current?.measureInWindow((_bx, by, _bw, bh) => {
          const below = y + h + GAP - (by + bh);
          const above = by + GAP - y;
          if (below > 0) scroll.current?.scrollTo({ y: offset.current + below, animated: true });
          else if (above > 0) scroll.current?.scrollTo({ y: Math.max(0, offset.current - above), animated: true });
        });
      });
    }, 80);
  }, []);

  useEffect(() => {
    // iOS also sends this when focus moves to another field with a different keyboard.
    const sub = Keyboard.addListener('keyboardDidShow', reveal);
    return () => { sub.remove(); clearTimeout(timer.current); };
  }, [reveal]);

  return (
    <View ref={box} style={style} collapsable={false}>
      <ScrollView
        ref={scroll}
        onScroll={(e) => { offset.current = e.nativeEvent.contentOffset.y; }}
        scrollEventThrottle={16}
        contentContainerStyle={contentContainerStyle}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
        showsVerticalScrollIndicator={false}
      >
        {children}
      </ScrollView>
    </View>
  );
}

/** Full screen with safe areas, a scrolling body and a footer pinned above the keyboard. */
export function KeyboardScreen({ header, footer, children, scroll = true, contentContainerStyle }: {
  header?: React.ReactNode;
  footer?: React.ReactNode;
  children: React.ReactNode;
  /** false when the body brings its own list */
  scroll?: boolean;
  contentContainerStyle?: StyleProp<ViewStyle>;
}) {
  return (
    <SafeAreaView style={styles.screen}>
      {header}
      <KeyboardAvoidingView behavior="padding" style={styles.fill}>
        {scroll
          ? <FieldScroll style={styles.fill} contentContainerStyle={[styles.body, contentContainerStyle]}>{children}</FieldScroll>
          : <View style={styles.fill}>{children}</View>}
        {footer ? <View style={styles.footer}>{footer}</View> : null}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

/** Bottom sheet with the same rule: fields scroll, Cancel / Save stay above the keyboard. */
export function KeyboardSheet({ visible, onClose, title, subtitle, footer, children }: {
  visible: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  footer: React.ReactNode;
  children: React.ReactNode;
}) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView behavior="padding" style={[styles.overlay, { paddingTop: insets.top + spacing.md }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={Keyboard.dismiss} accessible={false} />
        <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, spacing.md) }]}>
          <View style={styles.grabber} />
          <Text style={styles.sheetTitle}>{title}</Text>
          {subtitle ? <Text style={styles.sheetSub}>{subtitle}</Text> : null}
          <FieldScroll style={styles.sheetBody}>{children}</FieldScroll>
          <View style={styles.sheetFooter}>{footer}</View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  fill: { flex: 1 },
  body: { paddingHorizontal: spacing.lg, paddingTop: spacing.sm, paddingBottom: spacing.lg },
  footer: {
    paddingHorizontal: spacing.lg, paddingTop: spacing.sm, paddingBottom: spacing.md,
    backgroundColor: colors.background, gap: spacing.sm,
  },
  overlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.6)' },
  sheet: {
    flexShrink: 1, backgroundColor: colors.carbon,
    borderTopLeftRadius: radii.lg, borderTopRightRadius: radii.lg,
    paddingHorizontal: spacing.lg, paddingTop: spacing.sm,
  },
  grabber: { alignSelf: 'center', width: 36, height: 4, borderRadius: 2, backgroundColor: colors.steel, marginBottom: spacing.md },
  sheetTitle: { ...typography.title, color: colors.text, fontSize: 20 },
  sheetSub: { ...typography.body, color: colors.textMuted, marginTop: 4 },
  sheetBody: { flexShrink: 1, marginTop: spacing.md },
  sheetFooter: { flexDirection: 'row', gap: spacing.sm, paddingTop: spacing.md },
});
