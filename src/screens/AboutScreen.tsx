import React from 'react';
import {
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useStrings } from '../i18n';
import { edgePadding, layout, useTabSceneInsets } from '../layout';
import { vpnColors } from '../theme';
import { useRemoteConfig } from '../state/remoteConfig';

export function AboutScreen({
  onOpenLicenses,
}: {
  onOpenLicenses: () => void;
}) {
  const s = useStrings();
  const { support } = useRemoteConfig();
  const insets = useTabSceneInsets();
  const canOpenSupport =
    support.enabled &&
    /^(?:https?:\/\/|tg:\/\/)[^\s/]+(?:[/?#][^\s]*)?$/i.test(support.url);
  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={edgePadding(insets, 24)}
    >
      <Text accessibilityRole="header" style={[layout.column, styles.title]}>
        A NET
      </Text>
      {canOpenSupport ? (
        <Pressable
          accessibilityRole="link"
          accessibilityLabel={support.title}
          onPress={() => {
            Linking.openURL(support.url).catch(() => {});
          }}
          style={[layout.column, styles.row, styles.supportRow]}
        >
          <View style={styles.icon}>
            <Svg width={24} height={24} viewBox="0 0 24 24" fill="none">
              <Path
                d="M5 9h11v5a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5V9Zm11 1h2a2.5 2.5 0 0 1 0 5h-2M8 3v3m4-3v3M4 21h14"
                stroke={vpnColors.blue}
                strokeWidth={1.8}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </Svg>
          </View>
          <View style={styles.copy}>
            <Text style={styles.label}>{support.title}</Text>
            <Text style={styles.subtitle}>{support.subtitle}</Text>
          </View>
          <Text
            style={styles.externalArrow}
            accessibilityElementsHidden
            importantForAccessibility="no"
          >
            ↗
          </Text>
        </Pressable>
      ) : null}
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
  supportRow: { marginBottom: 12 },
  icon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#1D2A4B',
    alignItems: 'center',
    justifyContent: 'center',
  },
  externalArrow: { color: vpnColors.muted, fontSize: 22 },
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
