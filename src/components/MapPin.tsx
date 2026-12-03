/**
 * NordVPN-style map hero marker: a muted grey location pin while the tunnel is
 * down, turning emerald with concentric radar rings the moment native reports
 * 'connected'. Purely presentational — pointerEvents are disabled so map
 * gestures and marker taps still reach the MapLibre surface underneath.
 */
import React, { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';

import { palette } from '../theme';
import { LocationPinIcon } from './Icons';

export interface MapPinProps {
  isConnected: boolean;
  /** Connecting/preparing paints the pin amber so the transition is visible. */
  isWorking?: boolean;
}

const RING_COUNT = 3;
const RING_DURATION_MS = 2100;
const RING_STAGGER_MS = 700;

export function MapPin({
  isConnected,
  isWorking = false,
}: MapPinProps): React.JSX.Element {
  const rings = useRef(
    Array.from({ length: RING_COUNT }, () => new Animated.Value(0)),
  ).current;

  useEffect(() => {
    if (!isConnected) {
      rings.forEach(ring => ring.setValue(0));
      return;
    }
    const loops = rings.map((ring, index) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(index * RING_STAGGER_MS),
          Animated.timing(ring, {
            toValue: 1,
            duration: RING_DURATION_MS,
            easing: Easing.out(Easing.quad),
            useNativeDriver: true,
          }),
          Animated.timing(ring, {
            toValue: 0,
            duration: 0,
            useNativeDriver: true,
          }),
        ]),
      ),
    );
    loops.forEach(loop => loop.start());
    return () => loops.forEach(loop => loop.stop());
  }, [isConnected, rings]);

  const color = isConnected
    ? palette.terminalGreen
    : isWorking
    ? palette.nordBlue
    : palette.muted;

  return (
    <View pointerEvents="none" style={styles.wrap}>
      {isConnected
        ? rings.map((ring, index) => (
            <Animated.View
              key={index}
              style={[
                styles.ring,
                {
                  borderColor: color,
                  opacity: ring.interpolate({
                    inputRange: [0, 0.15, 1],
                    outputRange: [0, 0.55, 0],
                  }),
                  transform: [
                    {
                      scale: ring.interpolate({
                        inputRange: [0, 1],
                        outputRange: [0.55, 2.5],
                      }),
                    },
                  ],
                },
              ]}
            />
          ))
        : null}
      <View
        style={[
          styles.pin,
          { borderColor: color },
          isConnected && styles.pinConnected,
        ]}
      >
        <LocationPinIcon color={color} size={30} strokeWidth={2} />
      </View>
      <View style={[styles.dot, { backgroundColor: color }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    width: 120,
    height: 120,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ring: {
    position: 'absolute',
    width: 62,
    height: 62,
    borderRadius: 31,
    borderWidth: 1.5,
  },
  pin: {
    width: 58,
    height: 58,
    borderRadius: 29,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: palette.panel,
    borderWidth: 1.5,
    shadowColor: '#000000',
    shadowOpacity: 0.35,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 8,
  },
  pinConnected: {
    shadowColor: palette.terminalGreen,
    shadowOpacity: 0.9,
    shadowRadius: 18,
    elevation: 12,
  },
  dot: {
    position: 'absolute',
    bottom: 18,
    width: 5,
    height: 5,
    borderRadius: 2.5,
    opacity: 0.8,
  },
});
