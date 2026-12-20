import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MOBILE_ROOT = path.resolve(__dirname, '..');

const {
  registerPackageInMainApplication,
  patchMainActivityVolumeKeys,
} = require('../plugins/withVolumeKeys.js');

test('3.4 withVolumeKeys registers LiruneVolumeKeysPackage idempotently in MainApplication.kt', () => {
  const applyTemplate = `package com.lirune.reader

import android.app.Application
import com.facebook.react.PackageList

class MainApplication : Application() {
  override fun getPackages() = PackageList(this).packages.apply {
  }
}
`;
  const once = registerPackageInMainApplication(applyTemplate);
  assert.match(once, /import com\.lirune\.reader\.volume\.LiruneVolumeKeysPackage/);
  assert.match(once, /add\(LiruneVolumeKeysPackage\(\)\)/);
  const twice = registerPackageInMainApplication(once);
  assert.equal(twice, once);

  const plainTemplate = `package com.lirune.reader

import android.app.Application
import com.facebook.react.PackageList

class MainApplication : Application() {
  override fun getPackages() = PackageList(this).packages
}
`;
  const patchedPlain = registerPackageInMainApplication(plainTemplate);
  assert.match(patchedPlain, /add\(LiruneVolumeKeysPackage\(\)\)/);
});

test('3.4 withVolumeKeys patches MainActivity.kt onKeyDown/onKeyUp idempotently and plugin is wired in app.json', () => {
  const sampleMainActivity = `package com.lirune.reader

import android.os.Bundle
import com.facebook.react.ReactActivity
import com.facebook.react.ReactActivityDelegate

class MainActivity : ReactActivity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(null)
  }

  override fun createReactActivityDelegate(): ReactActivityDelegate = TODO()
}
`;
  const once = patchMainActivityVolumeKeys(sampleMainActivity);
  assert.match(once, /import android\.view\.KeyEvent/);
  assert.match(once, /import com\.lirune\.reader\.volume\.LiruneVolumeKeysModule/);
  assert.match(once, /override fun onKeyDown\(keyCode: Int, event: KeyEvent\?\): Boolean/);
  assert.match(once, /override fun onKeyUp\(keyCode: Int, event: KeyEvent\?\): Boolean/);
  assert.match(once, /LiruneVolumeKeysModule\.handleKeyDown\(keyCode, event\)/);
  const twice = patchMainActivityVolumeKeys(once);
  assert.equal(twice, once);

  const appJson = JSON.parse(fs.readFileSync(path.join(MOBILE_ROOT, 'app.json'), 'utf8'));
  assert.ok(appJson.expo.plugins.includes('./plugins/withVolumeKeys'));
});
