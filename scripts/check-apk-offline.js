'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

function findAapt() {
  const sdkRoot = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT;
  if (!sdkRoot) throw new Error('ANDROID_HOME or ANDROID_SDK_ROOT is required to inspect the APK.');
  const buildTools = path.join(sdkRoot, 'build-tools');
  const versions = fs.readdirSync(buildTools, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort((a, b) => b.localeCompare(a, undefined, { numeric: true }));
  const aapt = versions.map((version) => path.join(buildTools, version, process.platform === 'win32' ? 'aapt.exe' : 'aapt'))
    .find((candidate) => fs.existsSync(candidate));
  if (!aapt) throw new Error(`Could not find aapt under ${buildTools}.`);
  return aapt;
}

function main() {
  const apkPath = process.argv[2];
  if (!apkPath || !fs.existsSync(apkPath) || !fs.statSync(apkPath).isFile()) {
    throw new Error('Pass the path to a built release APK.');
  }
  const permissions = execFileSync(findAapt(), ['dump', 'permissions', apkPath], { encoding: 'utf8' });
  if (/android\.permission\.INTERNET\b/i.test(permissions)) {
    throw new Error('Release APK contains android.permission.INTERNET. The strict offline release gate failed.');
  }
  process.stdout.write('Release APK has no INTERNET permission.\n');
}

try {
  main();
} catch (error) {
  console.error(error.message || error);
  process.exitCode = 1;
}
