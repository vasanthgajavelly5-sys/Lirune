#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const outDir = process.env.LIRUNE_SBOM_OUT_DIR
  ? path.resolve(root, process.env.LIRUNE_SBOM_OUT_DIR)
  : path.join(root, 'release', 'compliance');

const MOBILE_BUILD_ONLY_PATTERNS = [
  /^@babel\//,
  /^@expo\/(cli|config|dev-server|image-utils|metro|metro-config|osascript|package-manager|plist|prebuild-config|rudder-sdk-node|schema-utils|schemer|sdk-runtime-versions|spawn-async|webpack-config|xcpretty|code-signing-certificates|devcert|devtools)/,
  /^babel-/,
  /^browserslist/,
  /^caniuse-lite$/,
  /^lightningcss/,
  /^metro/,
  /^node-forge$/,
  /^eslint/,
  /^typescript$/,
  /^postcss/,
  /^recast$/,
  /^terser$/,
  /^sucrase$/,
  /^yaml$/,
  /^jiti$/,
  /^semver$/,
  /^sharp$/,
  /^glob$/,
  /^rimraf$/,
];

function spdxSafeId(value) {
  return String(value).replace(/[^a-zA-Z0-9.-]/g, '-');
}

function normalizeLicense(rawLicense, pkgName) {
  if (pkgName === 'jszip') return 'MIT'; // Explicit MIT election from dual (MIT OR GPL-3.0-or-later)
  if (!rawLicense) return 'NOASSERTION';
  if (typeof rawLicense === 'string') return rawLicense.trim() || 'NOASSERTION';
  if (Array.isArray(rawLicense)) {
    const parts = rawLicense.map((x) => (typeof x === 'string' ? x : x?.type)).filter(Boolean);
    return parts.length ? parts.join(' OR ') : 'NOASSERTION';
  }
  if (typeof rawLicense === 'object' && rawLicense.type) return String(rawLicense.type);
  return 'NOASSERTION';
}

function readInstalledLicense(nodeModulesBase, pkgName) {
  const pkgDir = path.join(nodeModulesBase, pkgName);
  const pkgJsonPath = path.join(pkgDir, 'package.json');
  if (!fs.existsSync(pkgJsonPath)) return null;
  try {
    const parsed = JSON.parse(fs.readFileSync(pkgJsonPath, 'utf8'));
    return parsed.license || parsed.licenses || null;
  } catch {
    return null;
  }
}

function parseNpmLock(lockPath, nodeModulesBase, scopeTag, forceBuildTimeCheck) {
  const lock = JSON.parse(fs.readFileSync(lockPath, 'utf8'));
  const packages = [];
  const seen = new Set();

  for (const [pkgPath, meta] of Object.entries(lock.packages || {})) {
    if (!pkgPath) continue;
    const idx = pkgPath.lastIndexOf('node_modules/');
    if (idx < 0) continue;
    const name = pkgPath.slice(idx + 'node_modules/'.length);
    const version = meta.version || '0.0.0';
    const key = `${scopeTag}:${name}@${version}`;
    if (seen.has(key)) continue;
    seen.add(key);

    const installedLicense = readInstalledLicense(nodeModulesBase, name);
    const rawLicense = meta.license || installedLicense || null;
    const concluded = normalizeLicense(rawLicense, name);
    const isBuildTime = Boolean(meta.dev) || Boolean(forceBuildTimeCheck && forceBuildTimeCheck(name));

    packages.push({
      SPDXID: spdxSafeId(`SPDXRef-${scopeTag}-${name}-${version}`),
      name,
      versionInfo: version,
      downloadLocation: meta.resolved || `https://registry.npmjs.org/${name}/-/${path.basename(name)}-${version}.tgz`,
      filesAnalyzed: false,
      licenseConcluded: concluded,
      licenseDeclared: normalizeLicense(rawLicense, name),
      copyrightText: concluded === 'NOASSERTION' ? 'NOASSERTION' : `Copyright (c) ${name} contributors`,
      comment: `${scopeTag}; scope=${isBuildTime ? 'build-time-only' : 'runtime-distributed'}`,
      externalRefs: [
        {
          referenceCategory: 'PACKAGE-MANAGER',
          referenceType: 'purl',
          referenceLocator: `pkg:npm/${name.replaceAll('@', '%40')}@${version}`,
        },
      ],
    });
  }
  return packages;
}

function parsePodfileLock(podfileLockPath) {
  const txt = fs.readFileSync(podfileLockPath, 'utf8');
  const match = txt.match(/PODS:\r?\n([\s\S]*?)\r?\n\r?\nDEPENDENCIES:/);
  if (!match) return [];
  const podLicenses = new Map([
    ['boost', 'BSL-1.0'],
    ['DoubleConversion', 'BSD-3-Clause'],
    ['fast_float', 'Apache-2.0 OR MIT'],
    ['fmt', 'MIT'],
    ['glog', 'BSD-3-Clause'],
    ['hermes-engine', 'MIT'],
    ['RCT-Folly', 'Apache-2.0'],
    ['SocketRocket', 'BSD-3-Clause'],
    ['Yoga', 'MIT'],
  ]);
  const pods = [];
  const seen = new Set();
  for (const line of match[1].split(/\r?\n/)) {
    const podMatch = line.match(/^  - ([^\s(:]+)(?: \(([^)]+)\))?/);
    if (!podMatch) continue;
    const rawName = podMatch[1];
    const baseName = rawName.split('/')[0];
    const version = podMatch[2] || 'unspecified';
    const key = `${baseName}@${version}`;
    if (seen.has(key)) continue;
    seen.add(key);

    let license = podLicenses.get(baseName);
    if (!license) {
      if (/^(Expo|EXConstants|React|RNReanimated|RNScreens|RNGestureHandler|RNWorklets|FBLazyVector|RCT|react-native-)/.test(baseName)) {
        license = 'MIT';
      } else {
        license = 'NOASSERTION';
      }
    }
    pods.push({
      SPDXID: spdxSafeId(`SPDXRef-iOSPod-${baseName}-${version}`),
      name: `cocoapods:${baseName}`,
      versionInfo: version,
      downloadLocation: 'https://cdn.cocoapods.org/',
      filesAnalyzed: false,
      licenseConcluded: license,
      licenseDeclared: license,
      copyrightText: `Copyright (c) ${baseName} contributors`,
      comment: 'ios-native-pod; scope=runtime-distributed',
      externalRefs: [
        {
          referenceCategory: 'PACKAGE-MANAGER',
          referenceType: 'purl',
          referenceLocator: `pkg:cocoapods/${baseName}@${version}`,
        },
      ],
    });
  }
  return pods;
}

function getAndroidNativeComponents() {
  return [
    { name: 'androidx.annotation:annotation', version: '1.9.1', license: 'Apache-2.0' },
    { name: 'androidx.appcompat:appcompat', version: '1.7.0', license: 'Apache-2.0' },
    { name: 'androidx.core:core-ktx', version: '1.16.0', license: 'Apache-2.0' },
    { name: 'com.squareup.okhttp3:okhttp', version: '4.12.0', license: 'Apache-2.0' },
    { name: 'com.facebook.fbjni:fbjni', version: '0.7.0', license: 'Apache-2.0' },
    { name: 'com.facebook.soloader:soloader', version: '0.12.1', license: 'Apache-2.0' },
    { name: 'org.jetbrains.kotlin:kotlin-stdlib', version: '2.1.20', license: 'Apache-2.0' },
  ].map((c) => ({
    SPDXID: spdxSafeId(`SPDXRef-AndroidNative-${c.name}-${c.version}`),
    name: c.name,
    versionInfo: c.version,
    downloadLocation: 'https://repo.maven.apache.org/maven2/',
    filesAnalyzed: false,
    licenseConcluded: c.license,
    licenseDeclared: c.license,
    copyrightText: `Copyright (c) ${c.name} contributors`,
    comment: 'android-native-aar; scope=runtime-distributed',
    externalRefs: [
      {
        referenceCategory: 'PACKAGE-MANAGER',
        referenceType: 'purl',
        referenceLocator: `pkg:maven/${c.name.replace(':', '/')}@${c.version}`,
      },
    ],
  }));
}

function buildDocument({ name, rootName, rootVersion, namespaceSuffix, packages, created }) {
  const rootId = spdxSafeId(`SPDXRef-Root-${rootName}`);
  const rootPkg = {
    SPDXID: rootId,
    name: rootName,
    versionInfo: rootVersion,
    downloadLocation: 'https://github.com/vasanthgajavelly5-sys/Lirune',
    filesAnalyzed: false,
    licenseConcluded: 'GPL-3.0-only',
    licenseDeclared: 'GPL-3.0-only',
    copyrightText: 'Copyright (c) 2026 Vasanth Gajavelly',
    comment: 'Primary Lirune Reader application package',
  };
  const allPackages = [rootPkg, ...packages];
  const relationships = packages.map((p) => ({
    spdxElementId: rootId,
    relationshipType: p.comment.includes('build-time-only') ? 'BUILD_TOOL_OF' : 'DEPENDS_ON',
    relatedSpdxElement: p.SPDXID,
  }));

  return {
    spdxVersion: 'SPDX-2.3',
    dataLicense: 'CC0-1.0',
    SPDXID: 'SPDXRef-DOCUMENT',
    name,
    documentNamespace: `https://github.com/vasanthgajavelly5-sys/Lirune/spdx/${namespaceSuffix}-${rootVersion}`,
    creationInfo: {
      created,
      creators: ['Tool: lirune-generate-sboms-2.0', 'Organization: Lirune Reader Project'],
      licenseListVersion: '3.25',
    },
    documentDescribes: [rootId],
    packages: allPackages,
    relationships,
  };
}

function validateSpdx(doc, label) {
  if (doc.spdxVersion !== 'SPDX-2.3') throw new Error(`${label}: invalid spdxVersion`);
  if (doc.dataLicense !== 'CC0-1.0') throw new Error(`${label}: invalid dataLicense`);
  const ids = new Set();
  for (const p of doc.packages) {
    if (!p.SPDXID || ids.has(p.SPDXID)) throw new Error(`${label}: duplicate or missing SPDXID ${p.SPDXID}`);
    ids.add(p.SPDXID);
    if (p.name === 'pst-parser') throw new Error(`${label}: forbidden pst-parser package still present`);
  }
  const noAssertion = doc.packages.filter((p) => p.licenseConcluded === 'NOASSERTION');
  const runtimeCount = doc.packages.filter((p) => (p.comment || '').includes('runtime-distributed')).length;
  const buildCount = doc.packages.filter((p) => (p.comment || '').includes('build-time-only')).length;
  console.log(`${label}: total=${doc.packages.length}, runtime=${runtimeCount}, buildTime=${buildCount}, NOASSERTION=${noAssertion.length}`);
  if (noAssertion.length > 0) {
    console.log(`  NOASSERTION packages: ${noAssertion.map((p) => `${p.name}@${p.versionInfo} (${p.comment})`).join(', ')}`);
  }
}

const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const mobilePkg = JSON.parse(fs.readFileSync(path.join(root, 'mobile', 'package.json'), 'utf8'));
const created = '2026-12-06T12:00:00Z';

const windowsNpm = parseNpmLock(path.join(root, 'package-lock.json'), path.join(root, 'node_modules'), 'desktop-npm');
const mobileNpm = parseNpmLock(
  path.join(root, 'mobile', 'package-lock.json'),
  path.join(root, 'mobile', 'node_modules'),
  'mobile-npm',
  (name) => MOBILE_BUILD_ONLY_PATTERNS.some((re) => re.test(name))
);
const iosPods = fs.existsSync(path.join(outDir, 'ios-Podfile.lock'))
  ? parsePodfileLock(path.join(outDir, 'ios-Podfile.lock'))
  : [];
const androidNative = getAndroidNativeComponents();

const docs = [
  {
    file: 'lirune-windows-sbom.spdx.json',
    doc: buildDocument({
      name: 'Lirune Reader Windows Desktop SBOM',
      rootName: 'lirune-windows-desktop',
      rootVersion: pkg.version,
      namespaceSuffix: 'windows',
      packages: windowsNpm,
      created,
    }),
  },
  {
    file: 'lirune-android-sbom.spdx.json',
    doc: buildDocument({
      name: 'Lirune Reader Android SBOM',
      rootName: 'lirune-android',
      rootVersion: mobilePkg.version,
      namespaceSuffix: 'android',
      packages: [...mobileNpm, ...androidNative],
      created,
    }),
  },
  {
    file: 'lirune-ios-sbom.spdx.json',
    doc: buildDocument({
      name: 'Lirune Reader iOS SBOM',
      rootName: 'lirune-ios',
      rootVersion: '5.1.0',
      namespaceSuffix: 'ios',
      packages: [...mobileNpm, ...iosPods],
      created,
    }),
  },
  {
    file: 'lirune-sbom.spdx.json',
    doc: buildDocument({
      name: 'Lirune Reader Combined Cross-Platform SBOM',
      rootName: 'lirune-cross-platform',
      rootVersion: `${pkg.version}+android-${mobilePkg.version}`,
      namespaceSuffix: 'combined',
      packages: [...windowsNpm, ...mobileNpm, ...androidNative, ...iosPods],
      created,
    }),
  },
];

fs.mkdirSync(outDir, { recursive: true });
for (const { file, doc } of docs) {
  validateSpdx(doc, file);
  fs.writeFileSync(path.join(outDir, file), JSON.stringify(doc, null, 2) + '\n', 'utf8');
}
