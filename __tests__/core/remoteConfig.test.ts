import type * as RemoteConfig from '../../src/state/remoteConfig';

let remote: typeof RemoteConfig;
beforeEach(() => {
  jest.resetModules();
  remote = require('../../src/state/remoteConfig');
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

const response = (value: unknown) =>
  ({ ok: true, json: async () => value } as Response);

test('parses supported maintenance and notice shapes with maintenance taking priority in the UI', () => {
  expect(
    remote.parseRemoteConfig({ maintenance: true, message: 'Offline' })
      .maintenance,
  ).toEqual({ title: 'System Maintenance', message: 'Offline' });
  expect(
    remote.parseRemoteConfig({ isMaintenance: true }).maintenance?.title,
  ).toBe('System Maintenance');
  expect(
    remote.parseRemoteConfig({
      maintenance: { enabled: true, title: 'Work', message: 'Soon' },
      notice: {
        enabled: true,
        title: 'News',
        message: 'Hello',
        buttonText: 'Go',
        actionUrl: 'https://example.org',
      },
    }),
  ).toEqual({
    ads: remote.defaultAds,
    support: remote.defaultSupport,
    maintenance: { title: 'Work', message: 'Soon' },
    notice: {
      title: 'News',
      message: 'Hello',
      buttonText: 'Go',
      actionUrl: 'https://example.org',
    },
  });
  expect(remote.parseRemoteConfig({ showNotice: true }).notice).toEqual({
    title: 'Notice',
    message: '',
    buttonText: 'OK',
    actionUrl: '',
  });
  expect(
    remote.parseRemoteConfig({ maintenance: 'true', showNotice: 1 }),
  ).toEqual({
    maintenance: null,
    notice: null,
    ads: remote.defaultAds,
    support: remote.defaultSupport,
  });
  expect(() => remote.parseRemoteConfig(null)).toThrow();
});

test('waits for launch configuration before allowing a connection and blocks maintenance', async () => {
  let resolve!: (value: Response) => void;
  globalThis.fetch = jest.fn(
    () =>
      new Promise<Response>(done => {
        resolve = done;
      }),
  );
  const first = remote.remoteConnectionAllowed();
  const second = remote.remoteConnectionAllowed();
  expect(globalThis.fetch).toHaveBeenCalledTimes(1);
  resolve(response({ maintenance: { enabled: true } }));
  expect(await first).toBe(false);
  expect(await second).toBe(false);
  expect(await remote.remoteConnectionAllowed()).toBe(false);
});

test('fails open on timeout, including when fetch ignores abort', async () => {
  jest.useFakeTimers();
  globalThis.fetch = jest.fn(() => new Promise<Response>(() => {}));
  const allowed = remote.remoteConnectionAllowed();
  await jest.advanceTimersByTimeAsync(5000);
  expect(await allowed).toBe(true);
  expect(jest.getTimerCount()).toBe(0);
});

test('failed retry retains maintenance and a successful retry releases the gate', async () => {
  globalThis.fetch = jest
    .fn()
    .mockResolvedValueOnce(response({ isMaintenance: true }))
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce(
      response({ maintenance: { enabled: false }, notice: { enabled: true } }),
    );
  expect(await remote.remoteConnectionAllowed()).toBe(false);
  await remote.refreshRemoteConfig();
  expect(await remote.remoteConnectionAllowed()).toBe(false);
  await remote.refreshRemoteConfig();
  expect(await remote.remoteConnectionAllowed()).toBe(true);
});

test.each([
  { ok: false, json: async () => ({ maintenance: true }) },
  {
    ok: true,
    json: async () => {
      throw new Error('invalid json');
    },
  },
  { ok: true, json: async () => null },
])('fails open on bad response %#', async result => {
  globalThis.fetch = jest.fn().mockResolvedValue(result);
  expect(await remote.remoteConnectionAllowed()).toBe(true);
});

test('support defaults, overrides and an explicitly empty URL are preserved', () => {
  expect(remote.parseRemoteConfig({}).support).toEqual(remote.defaultSupport);
  expect(
    remote.parseRemoteConfig({
      support: {
        enabled: false,
        title: 'Help',
        subtitle: 'Thank you',
        url: '  https://example.org/help  ',
      },
    }).support,
  ).toEqual({
    enabled: false,
    title: 'Help',
    subtitle: 'Thank you',
    url: 'https://example.org/help',
  });
  expect(remote.parseRemoteConfig({ support: { url: '  ' } }).support.url).toBe(
    '',
  );
  expect(
    remote.parseRemoteConfig({ support: { enabled: 'false', url: null } })
      .support,
  ).toEqual(remote.defaultSupport);
});

test('offline launch retains the default support card', async () => {
  globalThis.fetch = jest.fn().mockRejectedValue(new Error('offline'));
  await remote.initializeRemoteConfig();
  expect(remote.getRemoteConfig().support).toEqual(remote.defaultSupport);
});

test('notice button falls back to Join Channel only when there is a link', () => {
  expect(
    remote.parseRemoteConfig({
      notice: { enabled: true, actionUrl: '  https://t.me/example  ' },
    }).notice,
  ).toMatchObject({
    buttonText: 'Join Channel',
    actionUrl: 'https://t.me/example',
  });
  expect(
    remote.parseRemoteConfig({ notice: { enabled: true, actionUrl: '   ' } })
      .notice,
  ).toMatchObject({ buttonText: 'OK', actionUrl: '' });
  expect(
    remote.parseRemoteConfig({
      notice: {
        enabled: true,
        actionUrl: 'https://example.org',
        buttonText: 'View updates',
      },
    }).notice,
  ).toMatchObject({ buttonText: 'View updates' });
});

test('defaults to the native GameSpace ID while preserving an explicit remote override', () => {
  expect(remote.defaultAds.unityGameId).toBe('800459917');
  expect(
    remote.parseRemoteConfig({ ads: { enabled: true } }).ads.unityGameId,
  ).toBe('800459917');
  expect(
    remote.parseRemoteConfig({
      ads: { enabled: true, unityGameId: '800487776' },
    }).ads.unityGameId,
  ).toBe('800487776');
});
