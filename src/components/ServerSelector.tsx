import React, { useMemo, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import Svg, { Circle, Line, Path } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useStrings } from '../i18n';
import type { DirectoryStatus, ExitNodeRegion } from '../model/exitNode';
import { monoFont, palette, tokens } from '../theme';
import { countryFlag } from './countryFlag';

interface Country {
  code: string;
  name: string;
  regions: ExitNodeRegion[];
  count: number;
}

function groupCountries(regions: ExitNodeRegion[]): Country[] {
  const groups = new Map<string, Country>();
  for (const region of regions) {
    let country = groups.get(region.countryCode);
    if (!country) {
      country = {
        code: region.countryCode,
        name: region.countryName,
        regions: [],
        count: 0,
      };
      groups.set(region.countryCode, country);
    }
    country.regions.push(region);
    country.count += region.nodeCount;
  }
  return [...groups.values()]
    .map(country => ({
      ...country,
      regions: [...country.regions].sort((a, b) =>
        (a.city ?? '').localeCompare(b.city ?? ''),
      ),
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

interface Props {
  regions: ExitNodeRegion[];
  directoryStatus: DirectoryStatus;
  selectedCountry: string | null;
  selectedRelayId: string | null;
  onAuto: () => void;
  onCountry: (code: string) => void;
  onRelay: (id: string, code: string) => void;
  onRetry: () => void;
}

export function ServerSelector({
  regions,
  directoryStatus,
  selectedCountry,
  selectedRelayId,
  onAuto,
  onCountry,
  onRelay,
  onRetry,
}: Props): React.JSX.Element {
  const s = useStrings();
  const insets = useSafeAreaInsets();
  const [visible, setVisible] = useState(false);
  const [query, setQuery] = useState('');
  const [expanded, setExpanded] = useState<string | null>(null);
  const countries = useMemo(() => groupCountries(regions), [regions]);
  const filtered = useMemo(() => {
    const term = query.trim().toLocaleLowerCase();
    if (!term) {
      return countries;
    }
    return countries.filter(
      country =>
        country.name.toLocaleLowerCase().includes(term) ||
        country.code.toLocaleLowerCase().includes(term) ||
        country.regions.some(region =>
          region.city?.toLocaleLowerCase().includes(term),
        ),
    );
  }, [countries, query]);
  const close = () => {
    setVisible(false);
    setQuery('');
    setExpanded(null);
  };
  const selectAuto = () => {
    close();
    onAuto();
  };
  const selectCountry = (code: string) => {
    close();
    onCountry(code);
  };
  const selectRelay = (id: string, code: string) => {
    close();
    onRelay(id, code);
  };
  const subtitle = (country: Country) => {
    const cities = country.regions
      .map(region => region.city)
      .filter((city): city is string => city != null);
    return [cities.join(', '), s.listRelayCount(country.count)]
      .filter(Boolean)
      .join(' • ');
  };
  const autoRow = (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={s.serverFastest}
      onPress={selectAuto}
      style={styles.row}
    >
      <View style={styles.globe}>
        <Svg width={22} height={22} viewBox="0 0 24 24" fill="none">
          <Circle cx="12" cy="12" r="9" stroke="#65B7FF" strokeWidth="1.5" />
          <Path
            d="M12 3c-5 4-5 14 0 18M12 3c5 4 5 14 0 18"
            stroke="#65B7FF"
            strokeWidth="1.5"
          />
          <Line
            x1="3"
            y1="12"
            x2="21"
            y2="12"
            stroke="#65B7FF"
            strokeWidth="1.5"
          />
        </Svg>
      </View>
      <View style={styles.rowText}>
        <Text style={styles.title}>{s.serverFastest}</Text>
        <Text style={styles.subtitle}>{s.serverAutoSubtitle}</Text>
      </View>
      <Text style={styles.chevron}>›</Text>
    </Pressable>
  );
  const countryRow = (country: Country, modal: boolean) => {
    const selected = country.code === selectedCountry;
    return (
      <View key={country.code}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${country.name}, ${subtitle(country)}`}
          accessibilityState={
            modal
              ? { expanded: expanded === country.code, selected }
              : { selected }
          }
          onPress={() =>
            modal
              ? setExpanded(expanded === country.code ? null : country.code)
              : selectCountry(country.code)
          }
          style={styles.row}
        >
          <View style={styles.flagCircle}>
            <Text style={styles.flag}>{countryFlag(country.code)}</Text>
          </View>
          <View style={styles.rowText}>
            <Text style={styles.title}>{country.name}</Text>
            <Text numberOfLines={1} style={styles.subtitle}>
              {subtitle(country)}
            </Text>
          </View>
          {selected ? <Text style={styles.check}>✓</Text> : null}
          {modal ? (
            <Text style={styles.chevron}>
              {expanded === country.code ? '⌄' : '›'}
            </Text>
          ) : null}
        </Pressable>
        {modal && expanded === country.code ? (
          <View style={styles.children}>
            <Pressable
              accessibilityRole="button"
              onPress={() => selectCountry(country.code)}
              style={styles.child}
            >
              <Text style={styles.childText}>{s.serverCountryAuto}</Text>
              <Text style={styles.chevron}>›</Text>
            </Pressable>
            {country.regions.flatMap(region =>
              region.relays.map((relay, index) => (
                <Pressable
                  key={relay.id}
                  accessibilityRole="button"
                  accessibilityState={{
                    selected: relay.id === selectedRelayId,
                  }}
                  onPress={() => selectRelay(relay.id, country.code)}
                  style={styles.child}
                >
                  <Text style={styles.childText}>
                    {[region.city, s.serverRelayNumber(index + 1)]
                      .filter(Boolean)
                      .join(' • ')}
                  </Text>
                  {relay.id === selectedRelayId ? (
                    <Text style={styles.check}>✓</Text>
                  ) : (
                    <Text style={styles.chevron}>›</Text>
                  )}
                </Pressable>
              )),
            )}
          </View>
        ) : null}
      </View>
    );
  };
  const empty =
    directoryStatus === 'loading' || directoryStatus === 'idle'
      ? s.mapLoading
      : directoryStatus === 'failed'
      ? s.mapFailed
      : s.mapNoNodes;
  const emptyState =
    countries.length === 0 ? (
      <Pressable
        disabled={directoryStatus === 'loading' || directoryStatus === 'idle'}
        onPress={onRetry}
        accessibilityRole="button"
        style={styles.empty}
      >
        <Text style={styles.subtitle}>{empty}</Text>
      </Pressable>
    ) : null;

  return (
    <View style={styles.section}>
      <View style={styles.sectionHeader}>
        <Text style={styles.heading}>{s.serverSection}</Text>
        <Pressable
          accessibilityRole="button"
          onPress={() => setVisible(true)}
          hitSlop={8}
        >
          <Text style={styles.link}>{s.serverAllCountries} ›</Text>
        </Pressable>
      </View>
      <ScrollView
        style={styles.preview}
        nestedScrollEnabled
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.rows}>
          {autoRow}
          {countries.slice(0, 3).map(country => countryRow(country, false))}
          {emptyState}
        </View>
      </ScrollView>
      <Modal visible={visible} animationType="slide" onRequestClose={close}>
        <View
          style={[
            styles.modal,
            { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 16 },
          ]}
        >
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>{s.serverAllCountries}</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={s.serverClose}
              onPress={close}
              hitSlop={10}
            >
              <Text style={styles.close}>×</Text>
            </Pressable>
          </View>
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder={s.serverSearch}
            placeholderTextColor={palette.dimText}
            accessibilityLabel={s.serverSearch}
            style={styles.search}
            autoCorrect={false}
          />
          {autoRow}
          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.modalRows}
          >
            {filtered.map(country => countryRow(country, true))}
            {emptyState}
            {countries.length > 0 && filtered.length === 0 ? (
              <Text style={styles.emptyText}>{s.serverNoResults}</Text>
            ) : null}
          </ScrollView>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 10 },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  heading: {
    color: palette.bodyText,
    fontFamily: monoFont,
    fontWeight: 'bold',
    fontSize: 16,
  },
  link: { color: palette.terminalGreen, fontFamily: monoFont, fontSize: 12 },
  preview: { maxHeight: 190 },
  rows: { gap: 8 },
  row: {
    minHeight: 66,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#1F293D',
    backgroundColor: '#0E1522',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 12,
  },
  globe: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: '#142C4B',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#409BFF',
    shadowOpacity: 0.45,
    shadowRadius: 10,
    elevation: 3,
  },
  flagCircle: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: '#1B2637',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  flag: { fontSize: 25 },
  rowText: { flex: 1 },
  title: {
    color: palette.bodyText,
    fontFamily: monoFont,
    fontWeight: 'bold',
    fontSize: 14,
  },
  subtitle: {
    color: '#9AA9B9',
    fontFamily: monoFont,
    fontSize: 11,
    marginTop: 4,
  },
  chevron: { color: '#91A2B5', fontSize: 23 },
  check: { color: palette.terminalGreen, fontSize: 18, fontWeight: 'bold' },
  empty: { padding: 12 },
  modal: {
    flex: 1,
    backgroundColor: palette.screen,
    paddingHorizontal: 20,
    gap: 14,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  modalTitle: {
    color: palette.bodyText,
    fontFamily: monoFont,
    fontWeight: 'bold',
    fontSize: 20,
  },
  close: { color: palette.bodyText, fontSize: 30 },
  search: {
    borderWidth: 1,
    borderColor: tokens.glassBorder,
    backgroundColor: tokens.glass,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    color: palette.bodyText,
    fontFamily: monoFont,
    fontSize: 14,
  },
  modalRows: { gap: 8, paddingBottom: 16 },
  children: {
    marginLeft: 20,
    borderLeftWidth: 1,
    borderLeftColor: '#1F293D',
    paddingLeft: 10,
  },
  child: {
    minHeight: 46,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    gap: 8,
  },
  childText: {
    color: palette.bodyText,
    fontFamily: monoFont,
    fontSize: 12,
    flexShrink: 1,
  },
  emptyText: {
    color: palette.dimText,
    fontFamily: monoFont,
    textAlign: 'center',
    padding: 20,
  },
});
