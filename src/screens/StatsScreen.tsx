/**
 * Stats tab: honest, session-scoped connection details (protection state,
 * uptime, active relay, location and the broker's online relay count). No
 * fabricated traffic counters — the native bridge does not expose byte
 * totals, so this screen only reports what it can actually observe.
 */
import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { ShieldIcon } from '../components/Icons';
import { SessionTimer } from '../components/SessionTimer';
import { useStrings } from '../i18n';
import { edgePadding, layout, useTabSceneColumns } from '../layout';
import { useAppSelector, type AppState } from '../state/store';
import { monoFont, palette, tokens } from '../theme';

function selectStatsState(current: AppState) {
  return {
    status: current.native.status,
    relayName: current.native.relayName,
    relayLabel: current.native.relayLabel,
    connectedAtMs: current.connectedAtMs,
    relayCount: current.availableRegions.reduce(
      (sum, region) => sum + region.nodeCount,
      0,
    ),
  };
}

function StatRow({
  label,
  value,
  valueColor,
}: {
  label: string;
  value: string;
  valueColor?: string;
}): React.JSX.Element {
  return (
    <View style={styles.row}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text
        style={[styles.rowValue, valueColor != null && { color: valueColor }]}
        numberOfLines={1}
      >
        {value}
      </Text>
    </View>
  );
}

export function StatsScreen(): React.JSX.Element {
  const s = useStrings();
  const { insets, contentWidth } = useTabSceneColumns();
  const { status, relayName, relayLabel, connectedAtMs, relayCount } =
    useAppSelector(selectStatsState);
  const isConnected = status === 'connected';
  const protectionLabel = isConnected ? s.statusProtected : s.statusUnprotected;
  const relayText = isConnected
    ? relayName ?? s.statsNoActiveSession
    : s.statsNoActiveSession;
  const locationText = isConnected
    ? relayLabel ?? s.statsNoActiveSession
    : s.statsNoActiveSession;

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={edgePadding(insets, 24)}
    >
      <View style={[styles.content, layout.column, { width: contentWidth }]}>
        <Text style={styles.title}>{s.statsTitle}</Text>

        <View style={styles.hero}>
          <View
            style={[
              styles.heroIcon,
              isConnected ? styles.heroIconOn : styles.heroIconOff,
            ]}
          >
            <ShieldIcon
              color={isConnected ? palette.terminalGreen : palette.muted}
              size={26}
              strokeWidth={2}
            />
          </View>
          <View style={styles.heroText}>
            <Text
              style={[styles.heroStatus, isConnected && styles.heroStatusOn]}
            >
              {protectionLabel}
            </Text>
            <Text style={styles.heroSubtitle}>
              {isConnected && connectedAtMs != null ? (
                <SessionTimer
                  connectedAtMs={connectedAtMs}
                  style={styles.heroTimer}
                />
              ) : (
                s.statsNoActiveSession
              )}
            </Text>
          </View>
        </View>

        <View style={styles.panel}>
          <StatRow
            label={s.statsSession}
            value={
              isConnected && connectedAtMs != null
                ? s.statusConnected
                : s.statsNoActiveSession
            }
            valueColor={isConnected ? palette.terminalGreen : undefined}
          />
          <View style={styles.divider} />
          <StatRow label={s.statsRelay} value={relayText} />
          <View style={styles.divider} />
          <StatRow label={s.statsLocation} value={locationText} />
          <View style={styles.divider} />
          <StatRow label={s.statsRelaysOnline} value={String(relayCount)} />
        </View>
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
    gap: 16,
  },
  title: {
    color: palette.bodyText,
    fontFamily: monoFont,
    fontWeight: '800',
    fontSize: 28,
    letterSpacing: 0.2,
    marginBottom: 2,
  },
  hero: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    borderRadius: tokens.radiusLg,
    backgroundColor: palette.panel,
    borderWidth: 1,
    borderColor: palette.borderDim,
    padding: 18,
  },
  heroIcon: {
    width: 54,
    height: 54,
    borderRadius: 27,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  heroIconOn: {
    backgroundColor: 'rgba(0, 210, 106, 0.12)',
    borderColor: 'rgba(0, 210, 106, 0.45)',
  },
  heroIconOff: {
    backgroundColor: '#1B2538',
    borderColor: palette.borderDim,
  },
  heroText: {
    flex: 1,
    gap: 4,
  },
  heroStatus: {
    color: palette.muted,
    fontFamily: monoFont,
    fontWeight: '800',
    fontSize: 14,
    letterSpacing: 1.4,
  },
  heroStatusOn: {
    color: palette.terminalGreen,
  },
  heroSubtitle: {
    color: palette.dimText,
    fontFamily: monoFont,
    fontSize: 13,
  },
  heroTimer: {
    color: palette.relayLine,
    fontFamily: monoFont,
    fontSize: 13,
    fontVariant: ['tabular-nums'],
  },
  panel: {
    borderRadius: tokens.radiusLg,
    backgroundColor: palette.panel,
    borderWidth: 1,
    borderColor: palette.borderDim,
    paddingHorizontal: 16,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 16,
    paddingVertical: 15,
  },
  rowLabel: {
    color: palette.dimText,
    fontFamily: monoFont,
    fontSize: 13,
  },
  rowValue: {
    flexShrink: 1,
    color: palette.bodyText,
    fontFamily: monoFont,
    fontWeight: '600',
    fontSize: 13,
    textAlign: 'right',
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: palette.borderDim,
  },
});
