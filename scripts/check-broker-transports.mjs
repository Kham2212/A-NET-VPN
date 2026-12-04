#!/usr/bin/env node

/**
 * Regression guard for the mobile broker transport boundary.
 *
 * This intentionally scans only production call sites. Broker configuration, documentation,
 * tests, and the Go brokerapi implementation are out of scope. Ordinary HTTP implementations
 * are restricted to a small, reviewed allowlist: the GitHub update-manifest asset and the
 * separately pinned remote configuration document.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const failures = [];

function read(relativePath) {
  return fs.readFileSync(path.join(root, relativePath), 'utf8');
}

function walk(relativeDirectory, extensions) {
  const absoluteDirectory = path.join(root, relativeDirectory);
  const found = [];
  for (const entry of fs.readdirSync(absoluteDirectory, { withFileTypes: true })) {
    const relativePath = path.posix.join(relativeDirectory, entry.name);
    if (entry.isDirectory()) {
      found.push(...walk(relativePath, extensions));
    } else if (extensions.some(extension => entry.name.endsWith(extension))) {
      found.push(relativePath);
    }
  }
  return found;
}

// Remove comments without touching quoted URLs. This keeps policy checks focused on executable
// source and avoids rejecting architecture notes that explain an intentionally forbidden API.
function stripComments(source) {
  let output = '';
  let state = 'code';
  let escaped = false;
  for (let index = 0; index < source.length; index++) {
    const current = source[index];
    const next = source[index + 1];

    if (state === 'line-comment') {
      if (current === '\n') {
        state = 'code';
        output += '\n';
      } else {
        output += ' ';
      }
      continue;
    }
    if (state === 'block-comment') {
      if (current === '*' && next === '/') {
        output += '  ';
        index++;
        state = 'code';
      } else {
        output += current === '\n' ? '\n' : ' ';
      }
      continue;
    }
    if (state !== 'code') {
      output += current;
      if (escaped) {
        escaped = false;
      } else if (current === '\\') {
        escaped = true;
      } else if (
        (state === 'single-quote' && current === "'") ||
        (state === 'double-quote' && current === '"') ||
        (state === 'template' && current === '`')
      ) {
        state = 'code';
      }
      continue;
    }

    if (current === '/' && next === '/') {
      output += '  ';
      index++;
      state = 'line-comment';
    } else if (current === '/' && next === '*') {
      output += '  ';
      index++;
      state = 'block-comment';
    } else {
      output += current;
      if (current === "'") state = 'single-quote';
      if (current === '"') state = 'double-quote';
      if (current === '`') state = 'template';
    }
  }
  return output;
}

function countMatches(source, pattern) {
  return Array.from(source.matchAll(pattern)).length;
}

function requirePolicy(condition, message) {
  if (!condition) failures.push(message);
}

const brokerSensitiveFiles = ['src/net/brokerClient.ts'];
for (const relativePath of brokerSensitiveFiles) {
  const source = stripComments(read(relativePath));
  requirePolicy(
    countMatches(source, /\bfetch\s*\(/g) === 0,
    `${relativePath}: broker transport must not call JavaScript fetch`,
  );
}

function parseSourceFile(relativePath) {
  const scriptKind = relativePath.endsWith('.tsx')
    ? ts.ScriptKind.TSX
    : relativePath.endsWith('.jsx')
      ? ts.ScriptKind.JSX
      : relativePath.endsWith('.js')
        ? ts.ScriptKind.JS
        : ts.ScriptKind.TS;
  return ts.createSourceFile(
    relativePath,
    read(relativePath),
    ts.ScriptTarget.Latest,
    true,
    scriptKind,
  );
}

/**
 * Reads one `name: ['a', 'b']` object property as plain strings. Parsing the AST (rather than
 * importing the module or regex-scraping it) keeps this guard runnable on raw TypeScript source
 * and makes a non-literal entry visible as `null` instead of silently matching.
 */
function configStringArray(relativePath, propertyName) {
  const sourceFile = parseSourceFile(relativePath);
  let values = null;

  function visit(node) {
    if (
      ts.isPropertyAssignment(node) &&
      (ts.isIdentifier(node.name) || ts.isStringLiteralLike(node.name)) &&
      node.name.text === propertyName &&
      ts.isArrayLiteralExpression(node.initializer)
    ) {
      values = node.initializer.elements.map(element =>
        ts.isStringLiteralLike(element) ? element.text : null,
      );
    }
    ts.forEachChild(node, visit);
  }
  visit(sourceFile);
  return values;
}

function javascriptFetchReferences(relativePath) {
  const sourceFile = parseSourceFile(relativePath);
  const references = [];

  function visit(node) {
    const isFetchIdentifier = ts.isIdentifier(node) && node.text === 'fetch';
    const isComputedFetch =
      ts.isElementAccessExpression(node) &&
      ts.isStringLiteralLike(node.argumentExpression) &&
      node.argumentExpression.text === 'fetch';
    if (isFetchIdentifier || isComputedFetch) {
      const position = sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile));
      references.push({
        line: position.line + 1,
        directRemoteConfigCall:
          isFetchIdentifier &&
          ts.isCallExpression(node.parent) &&
          node.parent.expression === node &&
          node.parent.arguments.length >= 1 &&
          ts.isIdentifier(node.parent.arguments[0]) &&
          node.parent.arguments[0].text === 'REMOTE_CONFIG_URL',
        directGitHubCall:
          isFetchIdentifier &&
          ts.isCallExpression(node.parent) &&
          node.parent.expression === node &&
          node.parent.arguments.length >= 1 &&
          ts.isIdentifier(node.parent.arguments[0]) &&
          node.parent.arguments[0].text === 'GITHUB_MANIFEST_URL',
      });
    }
    ts.forEachChild(node, visit);
  }
  visit(sourceFile);
  return references;
}

const jsFiles = walk('src', ['.ts', '.tsx', '.js', '.jsx']);
const jsFetchSites = jsFiles.flatMap(relativePath => {
  const references = javascriptFetchReferences(relativePath);
  return references.length === 0 ? [] : [{ relativePath, references }];
});
const manifestFetch = jsFetchSites.find(site => site.relativePath === 'src/net/updateManifestClient.ts');
const remoteConfigFetch = jsFetchSites.find(site => site.relativePath === 'src/state/remoteConfig.ts');
requirePolicy(
  jsFetchSites.length === 2 &&
    manifestFetch?.references.length === 1 && manifestFetch.references[0].directGitHubCall &&
    remoteConfigFetch?.references.length === 1 && remoteConfigFetch.references[0].directRemoteConfigCall,
  `src: expected only the pinned update-manifest and remote-configuration fetches; found ${JSON.stringify(jsFetchSites)}`,
);
const remoteConfigSource = parseSourceFile('src/state/remoteConfig.ts');
const remoteUrlDeclarations = [];
function visitRemoteUrl(node) {
  if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.name.text === 'REMOTE_CONFIG_URL') {
    remoteUrlDeclarations.push(node);
  }
  ts.forEachChild(node, visitRemoteUrl);
}
visitRemoteUrl(remoteConfigSource);
requirePolicy(
  remoteUrlDeclarations.length === 1 &&
    (remoteUrlDeclarations[0].parent.flags & ts.NodeFlags.Const) !== 0 &&
    remoteUrlDeclarations[0].initializer && ts.isStringLiteral(remoteUrlDeclarations[0].initializer) &&
    remoteUrlDeclarations[0].initializer.text === 'https://raw.githubusercontent.com/gam81557-ui/Coffee-Net/main/Maintenance.json',
  'remoteConfig.ts: REMOTE_CONFIG_URL must be pinned to the requested configuration document',
);

// The manifest URLs are a FOREVER CONTRACT with shipped clients and exist in exactly two source
// copies on purpose: AppConfig.UPDATE_MANIFEST_URLS (what the walk consumes) and the routing
// allowlist in updateManifestClient.ts (what fetchAttempt will accept). Pin each URL once HERE and
// assert both copies against it, so drift fails CI instead of silently demoting the app to the
// GitHub-only candidate at runtime.
const manifestClient = stripComments(read('src/net/updateManifestClient.ts'));
const directManifest = 'https://broker.openrung.org/api/v1/app-manifest';
const cloudFrontManifest = 'https://d2r7mdpyevvs1m.cloudfront.net/api/v1/app-manifest';
const githubManifest =
  'https://github.com/openrung/openrung-mobile-app/releases/latest/download/update-manifest.json';
requirePolicy(
  manifestClient.includes(`const GITHUB_MANIFEST_URL =\n  '${githubManifest}'`) ||
    manifestClient.includes(`const GITHUB_MANIFEST_URL = '${githubManifest}'`),
  'updateManifestClient.ts: GitHub fallback must stay pinned to the exact release asset URL',
);
requirePolicy(
  /\bfetch\s*\(\s*GITHUB_MANIFEST_URL\s*,/.test(manifestClient),
  'updateManifestClient.ts: the manifest JS fetch must receive GITHUB_MANIFEST_URL directly',
);
requirePolicy(
  manifestClient.includes(`const DIRECT_MANIFEST_URL = '${directManifest}'`) &&
    manifestClient.includes(`'${cloudFrontManifest}'`) &&
    /\bnativeFetchManifestCandidate\s*\(\s*\{\s*candidateUrl:\s*url\s*\}/s.test(
      manifestClient,
    ),
  'updateManifestClient.ts: direct broker and CloudFront candidates must use the native candidate API',
);
const routedManifestUrls = [cloudFrontManifest, directManifest, githubManifest];
const configuredManifestUrls = configStringArray('src/config.ts', 'UPDATE_MANIFEST_URLS');
requirePolicy(
  JSON.stringify(configuredManifestUrls) === JSON.stringify(routedManifestUrls),
  `config.ts: AppConfig.UPDATE_MANIFEST_URLS must be exactly the routed candidates, in order ${JSON.stringify(
    routedManifestUrls,
  )}; found ${JSON.stringify(configuredManifestUrls)}`,
);
requirePolicy(
  manifestClient.includes('export const MANIFEST_CANDIDATE_URLS') &&
    /MANIFEST_CANDIDATE_URLS[^=]*=\s*\[\s*CLOUDFRONT_MANIFEST_URL,\s*DIRECT_MANIFEST_URL,\s*GITHUB_MANIFEST_URL,?\s*\]/s.test(
      manifestClient,
    ),
  'updateManifestClient.ts: MANIFEST_CANDIDATE_URLS must export the three routed constants in order',
);
requirePolicy(
  /\bnativeFirstReachable\s*\(/.test(stripComments(read('src/net/brokerClient.ts'))),
  'brokerClient.ts: directory selection must call native firstReachable',
);

const forbiddenBrokerReferences =
  /broker\.openrung\.org|d2r7mdpyevvs1m\.cloudfront\.net|\/api\/v1\/(?:relays|telemetry|speed|app-manifest|wss-ticket)|DEFAULT_BROKER|brokerUrl|BrokerEndpoint|OpenRungDefaultBroker/i;

const androidHttpAllowlist = new Set([
  'android/app/src/main/java/com/openrung/net/InternetProbe.kt',
]);
const androidFiles = walk('android/app/src/main/java', ['.kt', '.java']);
const androidHttpSites = androidFiles.filter(relativePath =>
  /\bHttpURLConnection\b/.test(stripComments(read(relativePath))),
);
for (const relativePath of androidHttpSites) {
  requirePolicy(
    androidHttpAllowlist.has(relativePath),
    `${relativePath}: HttpURLConnection is not an approved ordinary-HTTP call site`,
  );
}
for (const relativePath of androidHttpAllowlist) {
  const source = stripComments(read(relativePath));
  requirePolicy(
    /\bHttpURLConnection\b/.test(source),
    `${relativePath}: stale HttpURLConnection allowlist entry`,
  );
  requirePolicy(
    !forbiddenBrokerReferences.test(source),
    `${relativePath}: approved ordinary-HTTP code must not reference a broker endpoint`,
  );
}

// Android B2 delegates physical liveness and broker traffic to connectcore.
// The remaining native HTTP implementation proves the owned VPN path only.
const androidProbe = stripComments(read('android/app/src/main/java/com/openrung/net/InternetProbe.kt'));
requirePolicy(
  /network\.openConnection\s*\(/.test(androidProbe) &&
    /connectTimeout\s*=/.test(androidProbe) && /readTimeout\s*=/.test(androidProbe) &&
    /instanceFollowRedirects\s*=\s*false/.test(androidProbe) && /useCaches\s*=\s*false/.test(androidProbe) &&
    /currentVpnNetwork\(\): Network\? = ownedNetwork\(\)/.test(androidProbe),
  'InternetProbe.kt: retain owned VPN Network, timeouts, and disabled redirects/cache',
);
const androidRun = stripComments(read('android/app/src/main/java/com/openrung/vpn/AndroidEngineRun.kt'));
requirePolicy(
  androidRun.includes('VpnNetworkDnsTransport(service, ::ownedNetwork)') &&
    androidRun.includes('InternetProbe(::ownedNetwork)'),
  'AndroidEngineRun.kt: DNS and HTTPS must use the same per-run VPN Network owner',
);

// B3 delegates physical networking and geo to connectcore. Swift only opens
// explicit provider-through-tunnel probes.
const iosUrlSessionAllowlist = new Set();
const iosFiles = ['ios/OpenRung', 'ios/PacketTunnel', 'ios/Shared'].flatMap(directory =>
  walk(directory, ['.swift', '.m', '.mm']),
);
const iosUrlSessionSites = iosFiles.filter(relativePath =>
  /\bURLSession(?:Task|DataTask|DownloadTask|Delegate|TaskDelegate|TaskMetrics)?\b/.test(
    stripComments(read(relativePath)),
  ),
);
for (const relativePath of iosUrlSessionSites) {
  requirePolicy(
    iosUrlSessionAllowlist.has(relativePath),
    `${relativePath}: URLSession is not an approved ordinary-HTTP call site`,
  );
}
for (const relativePath of iosUrlSessionAllowlist) {
  const source = stripComments(read(relativePath));
  requirePolicy(
    /\bURLSession\b/.test(source),
    `${relativePath}: stale URLSession allowlist entry`,
  );
  requirePolicy(
    !forbiddenBrokerReferences.test(source),
    `${relativePath}: approved ordinary-HTTP code must not reference a broker endpoint`,
  );
}

const iosRun = stripComments(read('ios/PacketTunnel/IOSPacketTunnelRun.swift'));
requirePolicy(
  iosRun.includes('PacketTunnelDnsProbe(tunnelProvider: provider)') &&
    iosRun.includes('PacketTunnelInternetProbe(tunnelProvider: provider)'),
  'IOSPacketTunnelRun.swift: DNS and HTTPS must use the same per-run provider',
);
requirePolicy(
  stripComments(read('ios/PacketTunnel/PacketTunnelDnsProbe.swift')).includes('createUDPSessionThroughTunnel(') &&
    stripComments(read('ios/PacketTunnel/PacketTunnelInternetProbe.swift')).includes('createTCPConnectionThroughTunnel('),
  'iOS path verification requires explicit through-tunnel provider transports',
);

if (failures.length > 0) {
  console.error('Broker transport regression guard failed:\n');
  for (const failure of failures) {
    console.error(`- ${failure}`);
  }
  process.exit(1);
}

console.log('Broker transport regression guard passed.');
