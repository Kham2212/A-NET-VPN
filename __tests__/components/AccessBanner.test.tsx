import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import { StyleSheet, View } from 'react-native';
import { AccessBanner } from '../../src/components/RewardedAccess';

jest.mock('../../src/state/rewardedAccess', () => ({ unityAds: {} }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('react-native', () => {
  const actual = jest.requireActual('react-native');
  const mock = Object.create(actual);
  Object.defineProperty(mock, 'requireNativeComponent', {
    value: () => actual.View,
  });
  return mock;
});

test('collapses each new banner placement until it fills, including after being disabled', async () => {
  let tree!: ReactTestRenderer.ReactTestRenderer;
  await ReactTestRenderer.act(async () => {
    tree = ReactTestRenderer.create(<AccessBanner placement="first" />);
  });
  const banner = () => tree.root.findByType(View);
  expect(StyleSheet.flatten(banner().props.style).height).toBe(0);
  await ReactTestRenderer.act(async () => {
    banner().props.onBannerFill({ nativeEvent: { filled: true } });
  });
  expect(StyleSheet.flatten(banner().props.style).height).toBe(50);
  await ReactTestRenderer.act(async () => {
    tree.update(<AccessBanner placement="second" />);
  });
  expect(StyleSheet.flatten(banner().props.style).height).toBe(0);
  await ReactTestRenderer.act(async () => {
    banner().props.onBannerFill({ nativeEvent: { filled: true } });
  });
  expect(StyleSheet.flatten(banner().props.style).height).toBe(50);
  // Render the empty placement separately so React unmounts the native view.
  await ReactTestRenderer.act(async () => {
    tree.update(<AccessBanner placement="" />);
  });
  await ReactTestRenderer.act(async () => {
    tree.update(<AccessBanner placement="second" />);
  });
  expect(StyleSheet.flatten(banner().props.style).height).toBe(0);
  await ReactTestRenderer.act(async () => {
    tree.unmount();
  });
});
