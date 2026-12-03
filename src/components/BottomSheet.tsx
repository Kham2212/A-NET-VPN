/**
 * NordVPN-style bottom sheet surface: dark slate, 24px rounded top corners,
 * a subtle top hairline and a centered drag-handle pill. The sheet itself is
 * static (no gesture library) — the handle is the visual affordance, while
 * content scrolls inside.
 */
import React from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { palette, tokens } from '../theme';

export interface BottomSheetProps {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}

export function BottomSheet({
  children,
  style,
}: BottomSheetProps): React.JSX.Element {
  return (
    <View style={[styles.sheet, style]}>
      <View style={styles.handleWrap}>
        <View style={styles.handle} />
      </View>
      <View style={styles.content}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  sheet: {
    backgroundColor: palette.panel,
    borderTopLeftRadius: tokens.radiusLg,
    borderTopRightRadius: tokens.radiusLg,
    borderTopWidth: 1,
    borderColor: palette.borderDim,
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 12,
    shadowColor: '#000000',
    shadowOpacity: 0.45,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: -8 },
    elevation: 18,
  },
  handleWrap: {
    alignItems: 'center',
    paddingBottom: 10,
  },
  handle: {
    width: 44,
    height: 5,
    borderRadius: 2.5,
    backgroundColor: '#2B3A55',
  },
  content: {
    flex: 1,
    gap: 14,
  },
});
