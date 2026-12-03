import { Platform } from 'react-native';

import type { ConnectionStatus } from './native/types';

/**
 * NordVPN-style dark palette: deep navy map canvas, dark slate sheet surfaces,
 * royal-blue primary actions and emerald protection accents.
 *
 * The historical key names (terminalGreen, screen, panel …) are kept so every
 * existing screen inherits the reskin from this one file.
 */
export const palette = {
  /** Map canvas / app background. */
  screen: '#0B1220',
  /** Bottom-sheet and card surface. */
  panel: '#141B29',
  /** All 1dp panel borders (subtle navy). */
  borderDim: '#1F293D',
  /** Protected-state emerald accent: badge, pin, connected controls. */
  terminalGreen: '#00D26A',
  /** Primary text. */
  bodyText: '#FFFFFF',
  /** Subtitle / dim / footer text. */
  dimText: '#8C97AB',
  /** Relay line text. */
  relayLine: '#C3CCDB',
  /** Text on green buttons. */
  onGreenText: '#04140A',
  /** Error text. */
  consoleError: '#FF6B7A',
  /** Map chip text in the FAILED state. */
  chipFailedText: '#FFA0AA',
  /** Map chip background: panel slate at 90% alpha. */
  chipBackground: '#141B29E6',
  /** Elevated chip / FAB container. */
  fabBackground: '#182234',

  /** NordVPN signature royal/electric blue for primary actions. */
  nordBlue: '#3E5FFF',
  /** Pressed / gradient-end shade of the primary blue. */
  nordBlueDark: '#2C46D6',
  /** World-map landmass silhouette. */
  mapLand: '#152036',
  /** World-map coastline hairline. */
  mapCoast: '#1F2B42',
  /** Disconnected / unprotected status tint. */
  muted: '#8C97AB',
  /** Destructive action tint (disconnect accents). */
  danger: '#FF5C6C',
  /** Pure white for wordmarks and primary button labels. */
  white: '#FFFFFF',
} as const;

/** Product typography: clean system sans, as NordVPN uses. */
export const appFont = Platform.select({
  ios: 'System',
  default: 'sans-serif',
});

/** Backwards-compatible alias used across the existing screens. */
export const monoFont = appFont;

/**
 * Design tokens layered on top of the palette. Surfaces, glows, radii and
 * shell measurements live here so a future reskin only touches this block.
 */
export const tokens = {
  /** Translucent sheet/card surface floating over the map. */
  glass: 'rgba(20, 27, 41, 0.94)',
  /** Denser glass for the tab bar. */
  glassDense: '#0B1220',
  /** Hairline borders on surfaces. */
  glassBorder: '#1F293D',
  /** Emerald glow (iOS shadowColor; borders/rings elsewhere). */
  glow: 'rgba(0, 210, 106, 0.55)',
  /** Softer glow for idle/ambient elements. */
  glowSoft: 'rgba(0, 210, 106, 0.25)',
  /** Status-dot color while connecting/preparing/disconnecting. */
  working: '#F5B84B',
  /** Volunteer relay-class badge. */
  volunteer: '#F5A565',
  /** Corner radii. */
  radiusSm: 10,
  radiusMd: 12,
  radiusLg: 24,
  /** Fixed tab-bar content height (safe-area inset is added below it). */
  tabBarHeight: 68,
  /**
   * Fixed width of the tab bar when it runs as a navigation rail (wide layout).
   * Wide enough for the longest tab label in any language on one line.
   */
  navRailWidth: 108,
  /** Screen edge padding. */
  edge: 20,
  /**
   * Widest column for interactive content (cards, lists, panels). Regular-width windows —
   * iPad, the iPhone Duo inner display — center it instead of stretching controls edge to edge.
   */
  contentMaxWidth: 520,
} as const;

/**
 * Status-dot colour for live-status readouts (connect card, relay-count chip):
 * green when connected, amber while working, red on failure, dim when idle.
 */
export function statusDotColor(status: ConnectionStatus): string {
  switch (status) {
    case 'connected':
      return palette.terminalGreen;
    case 'preparing':
    case 'connecting':
    case 'disconnecting':
      return tokens.working;
    case 'failed':
      return palette.consoleError;
    case 'disconnected':
      return palette.muted;
  }
}
