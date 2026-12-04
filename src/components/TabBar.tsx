import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useStrings } from '../i18n';
import { useWideLayout } from '../layout';
import { vpnColors, tokens } from '../theme';
import {
  ShieldIcon,
  StatsIcon,
  InfoIcon,
  SlidersIcon,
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
  { tab: 'home', Icon: ShieldIcon, label: () => 'VPN' },
  { tab: 'stats', Icon: StatsIcon, label: () => 'Stats' },
  { tab: 'settings', Icon: SlidersIcon, label: s => s.tabSettings },
  { tab: 'about', Icon: InfoIcon, label: () => 'About' },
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
            {isActive ? (
              <View style={rail ? styles.railIndicator : styles.indicator} />
            ) : null}
            <TabContent Icon={Icon} label={label(s)} isActive={isActive} />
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
  const tint = isActive ? vpnColors.blue : vpnColors.muted;
  return (
    <>
      <Icon color={tint} size={22} />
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
    backgroundColor: vpnColors.canvas,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: vpnColors.border,
  },
  rail: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    gap: 4,
    backgroundColor: vpnColors.canvas,
    borderRightWidth: StyleSheet.hairlineWidth,
    borderRightColor: vpnColors.border,
  },
  item: {
    flex: 1,
    height: tokens.tabBarHeight,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  railItem: {
    height: 68,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  itemHovered: {
    backgroundColor: vpnColors.land,
  },
  indicator: {
    position: 'absolute',
    top: 0,
    width: 32,
    height: 2,
    borderRadius: 1,
    backgroundColor: vpnColors.blue,
    shadowColor: vpnColors.blue,
    shadowOpacity: 1,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 0 },
  },
  railIndicator: {
    position: 'absolute',
    left: 0,
    width: 2,
    height: 32,
    borderRadius: 1,
    backgroundColor: vpnColors.blue,
    shadowColor: vpnColors.blue,
    shadowOpacity: 1,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 0 },
  },
  label: {
    fontSize: 10,
    letterSpacing: 1.2,
  },
  labelActive: {
    fontWeight: 'bold',
    textShadowColor: vpnColors.blue,
    textShadowRadius: 8,
  },
});
