import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useStrings } from '../i18n';
import { edgePadding, layout, useTabSceneInsets } from '../layout';
import { vpnColors } from '../theme';

export function AboutScreen({
  onOpenLicenses,
}: {
  onOpenLicenses: () => void;
}) {
  const s = useStrings();
  const insets = useTabSceneInsets();
  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={edgePadding(insets, 24)}
    >
      <Text accessibilityRole="header" style={[layout.column, styles.title]}>
        A NET
      </Text>
      <Pressable
        accessibilityRole="button"
        onPress={onOpenLicenses}
        style={[layout.column, styles.row]}
      >
        <View style={styles.copy}>
          <Text style={styles.label}>{s.licensesSettingTitle}</Text>
          <Text style={styles.subtitle}>{s.licensesSettingSubtitle}</Text>
        </View>
        <Text style={styles.chevron}>›</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    backgroundColor: vpnColors.sheet,
    borderColor: vpnColors.border,
    borderWidth: 1,
    borderRadius: 14,
    padding: 16,
  },
  copy: { flex: 1, gap: 5 },
  label: { color: vpnColors.text, fontSize: 16, fontWeight: '700' },
  subtitle: { color: vpnColors.muted, fontSize: 13 },
  chevron: { color: vpnColors.muted, fontSize: 23 },
  root: { flex: 1, backgroundColor: vpnColors.canvas },
  title: {
    color: vpnColors.text,
    fontSize: 28,
    fontWeight: '800',
    marginBottom: 20,
  },
});
