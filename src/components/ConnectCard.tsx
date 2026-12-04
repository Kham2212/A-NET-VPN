/** VPN status and animated connect control. */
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
import { palette, vpnColors } from '../theme';
import { countryFlag } from './countryFlag';
import { PowerIcon, ShieldIcon } from './Icons';
import { RelayClassBadge } from './RelayClassBadge';
import { SessionTimer } from './SessionTimer';

export interface ConnectCardProps {
  status: ConnectionStatus;
  relayName: string | null;
  relayLocation?: string | null;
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
      return s.actionDisconnect;
    case 'preparing':
    case 'connecting':
    case 'disconnecting':
      return statusLabel(s, status).toUpperCase();
    case 'disconnected':
    case 'failed':
      return s.serverQuickConnect;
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
  relayLocation,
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
      // Connect may also start from a map marker or a recents pill — without
      // a button tap the disc grows from the center.
      setFillGeometry(current => {
        if (current != null) {
          return current;
        }
        const { w, h } = sizeRef.current;
        return geometryFor(w / 2, h / 2);
      });
      // Creep towards "almost there" while the tunnel is negotiated…
      Animated.timing(fill, {
        toValue: 0.85,
        duration: 9000,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }).start();
    } else if (status === 'connected') {
      // …and complete the fill the moment the native side reports connected.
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
      // disconnected / failed
      Animated.timing(fill, {
        toValue: 0,
        duration: 250,
        easing: Easing.in(Easing.quad),
        useNativeDriver: true,
      }).start();
    }
  }, [status, fill, geometryFor]);

  const label = buttonLabel(s, status);
  const buttonTitle =
    label === 'QUICK CONNECT'
      ? 'Quick Connect'
      : label === 'DISCONNECT'
      ? 'Disconnect'
      : label;
  // The dark copy fades in as the disc sweeps under the centered content.
  const darkContentOpacity = fill.interpolate({
    inputRange: [0, 0.45, 0.75, 1],
    outputRange: [0, 0.1, 1, 1],
  });

  return (
    <View style={styles.card}>
      <View style={styles.statusRow}>
        <ShieldIcon
          size={17}
          color={isConnected ? vpnColors.green : vpnColors.muted}
        />
        <Text
          style={[styles.statusText, isConnected && styles.protected]}
          numberOfLines={1}
          ellipsizeMode="tail"
        >
          {status === 'connected'
            ? s.serverProtected
            : status === 'disconnected'
            ? s.serverUnprotected
            : statusLabel(s, status).toUpperCase()}
        </Text>
        <View style={styles.rowFill} />
        {isConnected && connectedAtMs != null ? (
          <SessionTimer
            connectedAtMs={connectedAtMs}
            style={styles.timerText}
          />
        ) : null}
      </View>
      {isConnected ? (
        <View style={styles.statusRow}>
          <Text
            style={styles.sessionRelayText}
            numberOfLines={1}
            accessibilityLabel={statusLabel(s, status)}
          >
            {relayLocation
              ? `Connected to ${relayLocation}`
              : relayName ?? 'Connected to Auto Relay'}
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
          isConnected && styles.buttonConnectedGlow,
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
          <PowerIcon color={vpnColors.text} size={18} strokeWidth={2.2} />
          <Text style={styles.buttonLabelGreen}>{buttonTitle}</Text>
        </View>
        <Animated.View
          style={[styles.buttonContentOverlay, { opacity: darkContentOpacity }]}
          pointerEvents="none"
        >
          <PowerIcon color={vpnColors.text} size={18} strokeWidth={2.2} />
          <Text style={styles.buttonLabelDark}>{buttonTitle}</Text>
        </Animated.View>
      </Pressable>
    </View>
  );
});

const styles = StyleSheet.create({
  card: {
    gap: 12,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  statusText: {
    color: vpnColors.muted,
    fontWeight: 'bold',
    fontSize: 12,
    letterSpacing: 1.5,
    // Yoga's default flexShrink is 0 — without this, a verbose localized status would
    // squeeze the flex:1 relay line down to a bare ellipsis on narrow screens; sharing
    // the shrink keeps it readable.
    flexShrink: 1,
  },
  // Connected: the relay's name leads the row. It is the only part that gives way on a
  // narrow screen — the flag, badge and clock keep their width.
  protected: { color: vpnColors.green },
  sessionRelayText: {
    color: vpnColors.text,
    fontWeight: 'bold',
    fontSize: 13,
    flexShrink: 1,
  },
  flag: {
    fontSize: 14,
    marginLeft: -4,
  },
  rowFill: {
    flex: 1,
  },
  timerText: {
    color: vpnColors.muted,
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  relayText: {
    color: vpnColors.muted,
    fontSize: 12,
  },
  errorText: {
    color: palette.consoleError,
    fontSize: 12,
    lineHeight: 17,
  },
  // The fill indicates the transition while the white action label stays legible.
  button: {
    height: 56,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: vpnColors.blue,
    backgroundColor: vpnColors.blue,
    overflow: 'hidden',
    justifyContent: 'center',
  },
  buttonConnectedGlow: {
    borderColor: vpnColors.border,
    backgroundColor: vpnColors.land,
  },
  buttonPressed: {
    opacity: 0.85,
  },
  fillDisc: {
    position: 'absolute',
    backgroundColor: '#273555',
  },
  buttonContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  buttonContentOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  buttonLabelGreen: {
    color: vpnColors.text,
    fontSize: 14,
    fontWeight: '900',
  },
  buttonLabelDark: {
    color: vpnColors.text,
    fontSize: 14,
    fontWeight: '900',
  },
});
