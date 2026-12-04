import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SessionTimer } from '../components/SessionTimer';
import { statusLabel, useStrings } from '../i18n';
import { edgePadding, layout, useTabSceneInsets } from '../layout';
import { useAppSelector } from '../state/store';
import { vpnColors } from '../theme';

export function StatsScreen() {
  const s = useStrings();
  const insets = useTabSceneInsets();
  const status = useAppSelector(state => state.native.status);
  const relay = useAppSelector(state => state.native.relayLabel);
  const startedAt = useAppSelector(state => state.connectedAtMs);
  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={edgePadding(insets, 24)}
    >
      <View style={layout.column}>
        <Text accessibilityRole="header" style={styles.title}>
          Stats
        </Text>
        <View style={styles.card}>
          <Text style={styles.label}>VPN status</Text>
          <Text
            style={[styles.value, status === 'connected' && styles.protected]}
          >
            {statusLabel(s, status)}
          </Text>
          <Text style={styles.label}>Session duration</Text>
          {status === 'connected' && startedAt != null ? (
            <SessionTimer connectedAtMs={startedAt} style={styles.value} />
          ) : (
            <Text style={styles.value}>—</Text>
          )}
          {status === 'connected' && relay && (
            <Text style={styles.label}>{relay}</Text>
          )}
        </View>
      </View>
    </ScrollView>
  );
}
const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: vpnColors.canvas },
  title: {
    color: vpnColors.text,
    fontSize: 28,
    fontWeight: '800',
    marginBottom: 20,
  },
  card: {
    borderWidth: 1,
    borderColor: vpnColors.border,
    backgroundColor: vpnColors.sheet,
    borderRadius: 16,
    padding: 18,
    gap: 8,
  },
  label: { color: vpnColors.muted, fontSize: 13 },
  value: {
    color: vpnColors.text,
    fontSize: 20,
    fontWeight: '700',
    marginBottom: 8,
  },
  protected: { color: vpnColors.green },
});
