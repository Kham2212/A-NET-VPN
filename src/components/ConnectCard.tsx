/**
 * Bottom-sheet protection panel: the NordVPN-style status line, the active
 * relay header and the primary connect/disconnect action.
 *
 * The status line pairs a shield icon with an uppercase PROTECTED /
 * UNPROTECTED label and the live session timer. While connected, the line
 * beneath it names the active relay ("Connected to …") with its flag and
 * class badge; while disconnected it names the broker's automatic choice.
 *
 * The button narrates the whole connection lifecycle instead of flipping
 * between two labels:
 *
 *  - disconnected/failed: royal blue, "Quick Connect";
 *  - preparing/connecting: a lighter blue disc grows out of the exact point
 *    the user tapped (clipped by the button), creeping towards ~85% while the
 *    tunnel is negotiated, with the live status as the label;
 *  - connected: the fill snaps to 100% and the label becomes "Disconnect";
 *  - disconnecting: the fill drains back toward the last tap point.
 *
 * All animations ride the native driver (transform scale + opacity only).
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Pressable,
  StyleSheet,
  Text,
  View,
  type GestureResponderEvent,
  type LayoutChangeEvent,
} from 'react-native';

import { statusLabel, useStrings, type Strings } from '../i18n';
import type { ConnectionStatus, NativeVpnState } from '../native/types';
import { monoFont, palette, tokens } from '../theme';
import { countryFlag } from './countryFlag';
import { PowerIcon, ShieldIcon } from './Icons';
import { RelayClassBadge } from './RelayClassBadge';
import { SessionTimer } from './SessionTimer';

export interface ConnectCardProps {
  status: ConnectionStatus;
  relayName: string | null;
  /** Connected relay's country (ISO 3166-1 alpha-2) for the flag; null when unknown. */
  relayCountryCode: string | null;
  /** Store stamp of the moment the tunnel entered 'connected'; null while down. */
  connectedAtMs: number | null;
  /** Why the last connect failed, already localized; shown only in the 'failed' state. */
  errorText: string | null;
  /** Connected relay's node class (badge next to the relay name); null when not connected. */
  relayClass: NativeVpnState['relayClass'];
  isConnected: boolean;
  isWorking: boolean;
  onToggle: () => void;
}

/** Button caption per lifecycle stage (working states show the live status). */
function buttonLabel(s: Strings, status: ConnectionStatus): string {
  switch (status) {
    case 'connected':
      return s.actionDisconnectClean;
    case 'preparing':
    case 'connecting':
    case 'disconnecting':
      return statusLabel(s, status);
    case 'disconnected':
    case 'failed':
      return s.actionQuickConnect;
  }
}

/** Origin + radius of the fill disc; radius always reaches the farthest corner. */
interface FillGeometry {
  x: number;
  y: number;
  r: number;
}

export const ConnectCard = React.memo(function ConnectCardComponent({
  status,
  relayName,
  relayCountryCode,
  connectedAtMs,
  errorText,
  relayClass,
  isConnected,
  isWorking,
  onToggle,
}: ConnectCardProps): React.JSX.Element {
  const s = useStrings();

  const sizeRef = useRef({ w: 0, h: 0 });
  const [fillGeometry, setFillGeometry] = useState<FillGeometry | null>(null);
  const fill = useRef(new Animated.Value(0)).current;

  const geometryFor = useCallback((x: number, y: number): FillGeometry => {
    const { w, h } = sizeRef.current;
    const r = Math.max(
      Math.hypot(x, y),
      Math.hypot(w - x, y),
      Math.hypot(x, h - y),
      Math.hypot(w - x, h - y),
    );
    return { x, y, r: Math.max(r, 1) };
  }, []);

  const onLayout = useCallback(
    (event: LayoutChangeEvent) => {
      const { width, height } = event.nativeEvent.layout;
      const previous = sizeRef.current;
      sizeRef.current = { w: width, h: height };
      if (previous.w === width && previous.h === height) {
        return;
      }
      // The button resized (window resize on iPad / iPhone Duo): keep the anchor but
      // re-stretch the disc so a full fill still reaches every corner.
      setFillGeometry(current =>
        current == null ? current : geometryFor(current.x, current.y),
      );
    },
    [geometryFor],
  );

  const onPressIn = useCallback(
    (event: GestureResponderEvent) => {
      // Anchor the fill at the touch point — but never move a disc that is
      // mid-growth (cancel taps while connecting would make it jump).
      if (!isWorking) {
        setFillGeometry(
          geometryFor(event.nativeEvent.locationX, event.nativeEvent.locationY),
        );
      }
    },
    [isWorking, geometryFor],
  );

  // Drive the fill from the connection lifecycle.
  useEffect(() => {
    if (status === 'preparing' || status === 'connecting') {
      // Connect may also start from a map marker or a quick-access row — without
      // a button tap the disc grows from the center.
      setFillGeometry(current => {
        if (current != null) {
          return current;
        }
        const { w, h } = sizeRef.current;
        return geometryFor(w / 2, h / 2);
      });
      Animated.timing(fill, {
        toValue: 0.85,
        duration: 9000,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }).start();
    } else if (status === 'connected') {
      Animated.timing(fill, {
        toValue: 1,
        duration: 420,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }).start();
    } else if (status === 'disconnecting') {
      Animated.timing(fill, {
        toValue: 0,
        duration: 600,
        easing: Easing.in(Easing.quad),
        useNativeDriver: true,
      }).start();
    } else {
      Animated.timing(fill, {
        toValue: 0,
        duration: 250,
        easing: Easing.in(Easing.quad),
        useNativeDriver: true,
      }).start();
    }
  }, [status, fill, geometryFor]);

  const label = buttonLabel(s, status);
  const protectionLabel = isConnected
    ? s.statusProtected
    : isWorking
    ? statusLabel(s, status).toLocaleUpperCase()
    : s.statusUnprotected;

  return (
    <View style={styles.card}>
      <View style={styles.statusRow}>
        <ShieldIcon
          color={isConnected ? palette.terminalGreen : palette.muted}
          size={19}
          strokeWidth={2}
        />
        <View
          style={[
            styles.statusBadge,
            isConnected && styles.statusBadgeOn,
            status === 'failed' && styles.statusBadgeFailed,
          ]}
        >
          <Text
            style={[
              styles.statusText,
              isConnected && styles.statusTextProtected,
              status === 'failed' && styles.statusTextFailed,
            ]}
            numberOfLines={1}
          >
            {protectionLabel}
          </Text>
        </View>
        <View style={styles.rowFill} />
        {isConnected && connectedAtMs != null ? (
          <SessionTimer
            connectedAtMs={connectedAtMs}
            style={styles.timerText}
          />
        ) : null}
      </View>

      {isConnected ? (
        <View style={styles.relayRow}>
          <Text style={styles.connectedPrefix}>{s.connectedToLabel}</Text>
          <Text
            style={styles.sessionRelayText}
            numberOfLines={1}
            // The status word is drawn above; keep the full sentence for screen readers.
            accessibilityLabel={`${statusLabel(s, status)}: ${
              relayName ?? s.autoRelayTitle
            }`}
          >
            {relayName ?? s.autoRelayTitle}
          </Text>
          {relayCountryCode != null ? (
            <Text style={styles.flag}>{countryFlag(relayCountryCode)}</Text>
          ) : null}
          {relayClass != null ? (
            <RelayClassBadge nodeClass={relayClass} />
          ) : null}
        </View>
      ) : (
        <Text style={styles.relayText} numberOfLines={1}>
          {relayName ?? s.relayAuto}
        </Text>
      )}

      {status === 'failed' && errorText != null && errorText.length > 0 ? (
        <Text
          style={styles.errorText}
          numberOfLines={3}
          accessibilityRole="alert"
          accessibilityLiveRegion="polite"
        >
          {s.errorLineFormat(errorText)}
        </Text>
      ) : null}

      <Pressable
        onLayout={onLayout}
        onPressIn={onPressIn}
        onPress={onToggle}
        style={({ pressed }) => [
          styles.button,
          isConnected && styles.buttonConnected,
          pressed && styles.buttonPressed,
        ]}
        accessibilityRole="button"
        accessibilityLabel={label}
      >
        {fillGeometry != null ? (
          <Animated.View
            pointerEvents="none"
            style={[
              styles.fillDisc,
              {
                left: fillGeometry.x - fillGeometry.r,
                top: fillGeometry.y - fillGeometry.r,
                width: fillGeometry.r * 2,
                height: fillGeometry.r * 2,
                borderRadius: fillGeometry.r,
                transform: [{ scale: fill }],
              },
            ]}
          />
        ) : null}
        <View style={styles.buttonContent} pointerEvents="none">
          <PowerIcon color={palette.white} size={18} strokeWidth={2.2} />
          <Text style={styles.buttonLabel}>{label}</Text>
        </View>
      </Pressable>
    </View>
  );
});

const styles = StyleSheet.create({
  card: {
    gap: 10,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  statusBadge: {
    borderRadius: 7,
    paddingHorizontal: 8,
    paddingVertical: 3,
    backgroundColor: 'rgba(140, 151, 171, 0.12)',
  },
  statusBadgeOn: {
    backgroundColor: 'rgba(0, 210, 106, 0.14)',
  },
  statusBadgeFailed: {
    backgroundColor: 'rgba(255, 107, 122, 0.12)',
  },
  statusText: {
    color: palette.muted,
    fontFamily: monoFont,
    fontWeight: '700',
    fontSize: 12,
    letterSpacing: 1.6,
    flexShrink: 1,
  },
  statusTextProtected: {
    color: palette.terminalGreen,
  },
  statusTextFailed: {
    color: palette.consoleError,
  },
  rowFill: {
    flex: 1,
  },
  timerText: {
    color: palette.relayLine,
    fontFamily: monoFont,
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  relayRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  connectedPrefix: {
    color: palette.dimText,
    fontFamily: monoFont,
    fontSize: 13,
    flexShrink: 0,
  },
  // Connected: the relay's name leads the line and is the only part that gives way.
  sessionRelayText: {
    color: palette.bodyText,
    fontFamily: monoFont,
    fontWeight: '700',
    fontSize: 15,
    flexShrink: 1,
  },
  flag: {
    fontSize: 14,
    marginLeft: -2,
  },
  relayText: {
    color: palette.dimText,
    fontFamily: monoFont,
    fontSize: 13,
  },
  errorText: {
    color: palette.consoleError,
    fontFamily: monoFont,
    fontSize: 12,
    lineHeight: 17,
  },
  button: {
    height: 54,
    borderRadius: tokens.radiusMd,
    backgroundColor: palette.nordBlue,
    overflow: 'hidden',
    justifyContent: 'center',
    shadowColor: palette.nordBlue,
    shadowOpacity: 0.45,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 6,
  },
  buttonConnected: {
    backgroundColor: palette.nordBlueDark,
  },
  buttonPressed: {
    opacity: 0.88,
  },
  fillDisc: {
    position: 'absolute',
    backgroundColor: palette.nordBlue,
  },
  buttonContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 9,
  },
  buttonLabel: {
    color: palette.white,
    fontFamily: monoFont,
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
});
