/**
 * About tab: intentionally minimal. It keeps only the A NET wordmark and the
 * Open-source licenses entry required for GPL-3.0 compliance.
 */
import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { SettingPanel } from '../components/SettingPanel';
import { useStrings } from '../i18n';
import { edgePadding, layout, useTabSceneColumns } from '../layout';
import { monoFont, palette } from '../theme';

export interface AboutScreenProps {
  onOpenLicenses: () => void;
}

export function AboutScreen({
  onOpenLicenses,
}: AboutScreenProps): React.JSX.Element {
  const s = useStrings();
  const { insets, contentWidth } = useTabSceneColumns();

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={edgePadding(insets, 24)}
    >
      <View style={[styles.content, layout.column, { width: contentWidth }]}>
        <Text style={styles.title} accessibilityRole="header">
          {s.appName}
        </Text>

        <SettingPanel
          title={s.licensesTitle}
          subtitle={s.licensesSettingSubtitle}
          onPress={onOpenLicenses}
        />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: palette.screen,
  },
  content: {
    gap: 14,
  },
  title: {
    color: palette.white,
    fontFamily: monoFont,
    fontWeight: '800',
    fontSize: 30,
    letterSpacing: 1.8,
    marginBottom: 8,
  },
});
