import React, { useCallback } from 'react';
import {
  ActivityIndicator,
  Linking,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Svg, { Circle, Line, Path } from 'react-native-svg';
import { useStrings } from '../i18n';
import {
  dismissRemoteNotice,
  refreshRemoteConfig,
  useRemoteConfig,
} from '../state/remoteConfig';
import { monoFont } from '../theme';

export function RemoteConfigModal(): React.JSX.Element | null {
  const { maintenance, notice, loading } = useRemoteConfig();
  const s = useStrings();
  const onNoticeAction = useCallback(() => {
    if (notice?.actionUrl) {
      Linking.openURL(notice.actionUrl).catch(() => {});
    } else {
      dismissRemoteNotice();
    }
  }, [notice]);
  const content = maintenance ?? notice;
  if (!content) {
    return null;
  }
  const blocked = maintenance != null;
  return (
    <Modal
      visible
      transparent
      statusBarTranslucent
      animationType="fade"
      onRequestClose={blocked ? () => {} : dismissRemoteNotice}
    >
      <View style={styles.backdrop} accessibilityViewIsModal>
        <View style={styles.card}>
          {!blocked ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={s.serverClose}
              onPress={dismissRemoteNotice}
              hitSlop={12}
              style={styles.close}
            >
              <Text style={styles.closeText}>×</Text>
            </Pressable>
          ) : null}
          <View style={styles.icon}>
            <Svg width={30} height={30} viewBox="0 0 24 24" fill="none">
              <Circle
                cx="12"
                cy="12"
                r="9"
                stroke="#62B6FF"
                strokeWidth="1.6"
              />
              {blocked ? (
                <Path
                  d="M8 12h8M12 8v8"
                  stroke="#62B6FF"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                />
              ) : (
                <>
                  <Line
                    x1="12"
                    y1="10"
                    x2="12"
                    y2="16"
                    stroke="#62B6FF"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                  />
                  <Circle cx="12" cy="7" r="1" fill="#62B6FF" />
                </>
              )}
            </Svg>
          </View>
          <Text style={styles.title} accessibilityRole="header">
            {content.title}
          </Text>
          <ScrollView
            style={styles.messageScroll}
            contentContainerStyle={styles.messageContent}
          >
            <Text style={styles.message}>{content.message}</Text>
          </ScrollView>
          <View style={styles.actions}>
            <Pressable
              accessibilityRole="button"
              disabled={blocked && loading}
              onPress={
                blocked
                  ? () => {
                      refreshRemoteConfig();
                    }
                  : onNoticeAction
              }
              style={({ pressed }) => [
                styles.button,
                styles.primaryAction,
                pressed && styles.pressed,
              ]}
            >
              {blocked && loading ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.buttonText}>
                  {blocked ? s.remoteRetry : notice?.buttonText}
                </Text>
              )}
            </Pressable>
            {!blocked && notice?.actionUrl ? (
              <Pressable
                accessibilityRole="button"
                onPress={dismissRemoteNotice}
                style={({ pressed }) => [
                  styles.button,
                  styles.secondaryAction,
                  pressed && styles.pressed,
                ]}
              >
                <Text style={styles.buttonText}>{s.serverClose}</Text>
              </Pressable>
            ) : null}
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(2, 7, 16, 0.88)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  card: {
    width: '100%',
    maxWidth: 420,
    maxHeight: '90%',
    borderRadius: 24,
    backgroundColor: '#0E1522',
    borderWidth: 1,
    borderColor: '#27415F',
    padding: 24,
    alignItems: 'center',
    gap: 18,
    shadowColor: '#218DFF',
    shadowOpacity: 0.22,
    shadowRadius: 24,
    elevation: 12,
  },
  icon: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#112D50',
    borderWidth: 1,
    borderColor: '#28598B',
  },
  title: {
    color: '#F2F7FF',
    fontFamily: monoFont,
    fontWeight: 'bold',
    fontSize: 20,
    textAlign: 'center',
  },
  messageScroll: { flexGrow: 0, alignSelf: 'stretch' },
  messageContent: { alignItems: 'center' },
  message: {
    color: '#AEBFD1',
    fontFamily: monoFont,
    fontSize: 14,
    lineHeight: 22,
    textAlign: 'center',
  },
  actions: { flexDirection: 'row', alignSelf: 'stretch', gap: 10 },
  primaryAction: { flex: 2 },
  secondaryAction: {
    flex: 1,
    backgroundColor: '#18263B',
    borderColor: '#355071',
    borderWidth: 1,
  },
  button: {
    alignSelf: 'stretch',
    minHeight: 50,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#218DFF',
    paddingHorizontal: 16,
  },
  buttonText: {
    color: '#FFFFFF',
    fontFamily: monoFont,
    fontWeight: 'bold',
    fontSize: 14,
    textAlign: 'center',
  },
  pressed: { opacity: 0.8 },
  close: { position: 'absolute', top: 14, right: 18, zIndex: 1 },
  closeText: { color: '#AEBFD1', fontSize: 28 },
});
