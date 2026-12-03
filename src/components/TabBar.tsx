/**
 * Bottom navigation bar: VPN / Stats / Settings / About, matching NordVPN's
 * four-tab layout. Solid deep-navy surface with a hairline top border; the
 * active tab uses the royal-blue accent with a small indicator dot.
 *
 * In the wide layout (desktop windows, tablets) the same tabs run down a
 * navigation rail on the leading edge instead.
 */
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useStrings } from '../i18n';
import { useWideLayout } from '../layout';
import { monoFont, palette, tokens } from '../theme';
import {
  InfoIcon,
  ShieldIcon,
  SlidersIcon,
  StatsIcon,
  type IconProps,
} from './Icons';

export type AppTab = 'home' | 'stats' | 'settings' | 'about';

export interface TabBarProps {
  active: AppTab;
  onSelect: (tab: AppTab) => void;
}

interface TabSpec {
  tab: AppTab;
  Icon: (props: IconProps) => React.JSX.Element;
  label: (s: ReturnType<typeof useStrings>) => string;
}

const TABS: TabSpec[] = [
  { tab: 'home', Icon: ShieldIcon, label: s => s.tabHome },
  { tab: 'stats', Icon: StatsIcon, label: s => s.tabStats },
  { tab: 'settings', Icon: SlidersIcon, label: s => s.tabSettings },
  { tab: 'about', Icon: InfoIcon, label: s => s.tabAbout },
];

export function TabBar({ active, onSelect }: TabBarProps): React.JSX.Element {
  const s = useStrings();
  const insets = useSafeAreaInsets();
  const rail = useWideLayout();

  return (
    <View
      accessibilityRole="tablist"
      style={
        rail
          ? [
              styles.rail,
              {
                width: insets.left + tokens.navRailWidth,
                paddingTop: insets.top + 16,
                paddingBottom: insets.bottom,
                paddingLeft: insets.left,
              },
            ]
          : [styles.bar, { paddingBottom: insets.bottom }]
      }
    >
      {TABS.map(({ tab, Icon, label }) => {
        const isActive = tab === active;
        return (
          <Pressable
            key={tab}
            onPress={() => onSelect(tab)}
            // `hovered` is react-native-web's (desktop pointer); native never sets it.
            style={state => [
              rail ? styles.railItem : styles.item,
              (state as { hovered?: boolean }).hovered &&
                !isActive &&
                styles.itemHovered,
            ]}
            accessibilityRole="tab"
            accessibilityState={{ selected: isActive }}
            accessibilityLabel={label(s)}
          >
            <TabContent Icon={Icon} label={label(s)} isActive={isActive} />
            {isActive ? <View style={styles.indicator} /> : null}
          </Pressable>
        );
      })}
    </View>
  );
}

function TabContent({
  Icon,
  label,
  isActive,
}: {
  Icon: TabSpec['Icon'];
  label: string;
  isActive: boolean;
}): React.JSX.Element {
  const tint = isActive ? palette.nordBlue : palette.dimText;
  return (
    <>
      <Icon color={tint} size={23} strokeWidth={isActive ? 2.1 : 1.8} />
      <Text
        style={[styles.label, { color: tint }, isActive && styles.labelActive]}
        numberOfLines={1}
      >
        {label}
      </Text>
    </>
  );
}

const styles = StyleSheet.create({
  bar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    backgroundColor: palette.screen,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: palette.borderDim,
  },
  rail: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    gap: 4,
    backgroundColor: palette.screen,
    borderRightWidth: StyleSheet.hairlineWidth,
    borderRightColor: palette.borderDim,
  },
  item: {
    flex: 1,
    height: tokens.tabBarHeight,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  railItem: {
    height: 72,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  itemHovered: {
    backgroundColor: 'rgba(62, 95, 255, 0.08)',
  },
  indicator: {
    position: 'absolute',
    bottom: 7,
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: palette.nordBlue,
  },
  label: {
    fontFamily: monoFont,
    fontSize: 10,
    fontWeight: '600',
    letterSpacing: 0.2,
  },
  labelActive: {
    fontWeight: '700',
  },
});
