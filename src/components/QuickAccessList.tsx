/**
 * "Quick Access" relay list inside the home bottom sheet. The first row is the
 * broker's automatic choice; the rest are the broker-served exit locations,
 * each with a circular flag, a signal-strength readout and a chevron.
 *
 * Tapping the auto row starts a target-less connect (connectcore picks the
 * relay); tapping a location connects to that country through the exact same
 * `prepareAndConnect` path the map markers use.
 */
import React, { useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { useStrings } from '../i18n';
import { relayDisplayName } from '../model/exitNode';
import type { DirectoryStatus, ExitNodeRegion } from '../model/exitNode';
import { monoFont, palette, tokens } from '../theme';
import { countryFlag } from './countryFlag';
import { ChevronRightIcon, GlobeIcon } from './Icons';

export interface QuickAccessListProps {
  regions: ExitNodeRegion[];
  directoryStatus: DirectoryStatus;
  /** Broker-picks connect (no target country). */
  onAutoConnect: () => void;
  /** Connect to a relay in this country. */
  onRegionPress: (countryCode: string) => void;
  /** Forced broker re-fetch for the failed / empty states. */
  onRetry: () => void;
}

/** Four ascending bars; `level` fills 1..4 of them. */
function SignalBars({
  level,
  color,
}: {
  level: number;
  color: string;
}): React.JSX.Element {
  return (
    <View
      style={styles.signal}
      accessibilityElementsHidden
      importantForAccessibility="no"
    >
      {[4, 7, 10, 13].map((height, index) => (
        <View
          key={height}
          style={[
            styles.signalBar,
            {
              height,
              backgroundColor: index < level ? color : palette.borderDim,
            },
          ]}
        />
      ))}
    </View>
  );
}

function regionLabel(region: ExitNodeRegion): string {
  return region.city
    ? `${region.city}, ${region.countryName}`
    : region.countryName;
}

function regionLevel(index: number): number {
  return index < 2 ? 4 : index < 5 ? 3 : 2;
}

export const QuickAccessList = React.memo(function QuickAccessListComponent({
  regions,
  directoryStatus,
  onAutoConnect,
  onRegionPress,
  onRetry,
}: QuickAccessListProps): React.JSX.Element {
  const s = useStrings();

  const sorted = useMemo(
    () =>
      [...regions].sort(
        (a, b) =>
          a.countryName.localeCompare(b.countryName) ||
          (a.city ?? '').localeCompare(b.city ?? ''),
      ),
    [regions],
  );

  const emptyText =
    directoryStatus === 'failed'
      ? s.mapFailed
      : directoryStatus === 'loaded'
      ? s.mapNoNodes
      : s.mapLoading;
  const canRetry = directoryStatus === 'failed' || directoryStatus === 'loaded';

  return (
    <View style={styles.wrap}>
      <View style={styles.headerRow}>
        <Text style={styles.header}>{s.quickAccessTitle}</Text>
        <Text style={styles.headerAccent}>{s.quickAccessSubtitle}</Text>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        nestedScrollEnabled
      >
        <Pressable
          onPress={onAutoConnect}
          accessibilityRole="button"
          accessibilityLabel={s.autoRelayTitle}
          style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
        >
          <View style={[styles.iconCircle, styles.iconCircleAuto]}>
            <GlobeIcon color={palette.nordBlue} size={21} strokeWidth={1.9} />
          </View>
          <View style={styles.rowText}>
            <Text style={styles.rowTitle} numberOfLines={1}>
              {s.autoRelayTitle}
            </Text>
            <Text style={styles.rowSubtitle} numberOfLines={1}>
              {s.autoRelaySubtitle}
            </Text>
          </View>
          <SignalBars level={4} color={palette.nordBlue} />
          <ChevronRightIcon color={palette.dimText} size={18} />
        </Pressable>

        {sorted.map((region, index) => (
          <Pressable
            key={`${region.countryCode}|${region.city ?? ''}`}
            onPress={() => onRegionPress(region.countryCode)}
            accessibilityRole="button"
            accessibilityLabel={regionLabel(region)}
            style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
          >
            <View style={styles.iconCircle}>
              <Text style={styles.flag}>{countryFlag(region.countryCode)}</Text>
            </View>
            <View style={styles.rowText}>
              <Text style={styles.rowTitle} numberOfLines={1}>
                {regionLabel(region)}
              </Text>
              <Text style={styles.rowSubtitle} numberOfLines={1}>
                {region.relays.length === 1
                  ? relayDisplayName(region.relays[0])
                  : `${s.listRelayCount(region.nodeCount)} · ${region.relays
                      .map(relayDisplayName)
                      .join(', ')}`}
              </Text>
            </View>
            <SignalBars
              level={regionLevel(index)}
              color={palette.terminalGreen}
            />
            <ChevronRightIcon color={palette.dimText} size={18} />
          </Pressable>
        ))}

        {sorted.length === 0 ? (
          canRetry ? (
            <Pressable
              onPress={onRetry}
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.emptyRow,
                pressed && styles.rowPressed,
              ]}
            >
              <Text style={styles.emptyText}>{emptyText}</Text>
            </Pressable>
          ) : (
            <View style={styles.emptyRow}>
              <Text style={styles.emptyText}>{emptyText}</Text>
            </View>
          )
        ) : null}
      </ScrollView>
    </View>
  );
});

const styles = StyleSheet.create({
  wrap: {
    flex: 1,
    minHeight: 0,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 8,
    paddingHorizontal: 4,
    marginBottom: 6,
  },
  header: {
    color: palette.bodyText,
    fontFamily: monoFont,
    fontWeight: '700',
    fontSize: 16,
    letterSpacing: 0.1,
  },
  headerAccent: {
    color: palette.dimText,
    fontFamily: monoFont,
    fontSize: 12,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: 4,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 4,
    paddingVertical: 10,
    borderRadius: tokens.radiusSm,
  },
  rowPressed: {
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
  },
  iconCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#1B2538',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: palette.borderDim,
  },
  iconCircleAuto: {
    backgroundColor: 'rgba(62, 95, 255, 0.14)',
    borderColor: 'rgba(62, 95, 255, 0.4)',
  },
  flag: {
    fontSize: 19,
  },
  rowText: {
    flex: 1,
    gap: 2,
  },
  rowTitle: {
    color: palette.bodyText,
    fontFamily: monoFont,
    fontWeight: '600',
    fontSize: 14,
  },
  rowSubtitle: {
    color: palette.dimText,
    fontFamily: monoFont,
    fontSize: 11,
  },
  signal: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 2,
    height: 14,
  },
  signalBar: {
    width: 3,
    borderRadius: 1.5,
  },
  emptyRow: {
    alignItems: 'center',
    paddingVertical: 22,
    paddingHorizontal: 12,
  },
  emptyText: {
    color: palette.dimText,
    fontFamily: monoFont,
    fontSize: 12,
    textAlign: 'center',
  },
});
