/**
 * Lirune Reader Mobile — LiruneVolumeKeys config plugin
 *
 * Installs `LiruneVolumeKeysModule` + `LiruneVolumeKeysPackage` into the generated
 * Android project and patches `MainActivity.kt` so hardware volume keys can turn
 * pages when capture is explicitly enabled by an active reader session.
 */

const fs = require('fs');
const path = require('path');

const { withDangerousMod, withMainApplication, withMainActivity } = require('@expo/config-plugins');

const PACKAGE_CLASS = 'LiruneVolumeKeysPackage';
const PACKAGE_IMPORT = `com.lirune.reader.volume.${PACKAGE_CLASS}`;
const MODULE_IMPORT = 'com.lirune.reader.volume.LiruneVolumeKeysModule';
const KOTLIN_SOURCE_DIR = path.join(__dirname, 'native', 'lirune-volume');

function androidKotlinDir(platformProjectRoot) {
  return path.join(
    platformProjectRoot,
    'app',
    'src',
    'main',
    'java',
    'com',
    'lirune',
    'reader',
    'volume'
  );
}

function copyKotlinSources(config) {
  return withDangerousMod(config, [
    'android',
    (cfg) => {
      const { platformProjectRoot } = cfg.modRequest;
      if (!platformProjectRoot || !fs.existsSync(platformProjectRoot)) return cfg;

      const targetDir = androidKotlinDir(platformProjectRoot);
      fs.mkdirSync(targetDir, { recursive: true });

      for (const entry of fs.readdirSync(KOTLIN_SOURCE_DIR)) {
        if (!entry.endsWith('.kt')) continue;
        fs.copyFileSync(path.join(KOTLIN_SOURCE_DIR, entry), path.join(targetDir, entry));
      }
      return cfg;
    },
  ]);
}

function registerPackageInMainApplication(contents) {
  if (new RegExp(`add\\(\\s*${PACKAGE_CLASS}\\s*\\(\\s*\\)`).test(contents)) {
    return contents;
  }

  if (!contents.includes(`import ${PACKAGE_IMPORT}`)) {
    const importLine = `import ${PACKAGE_IMPORT}`;
    const firstImport = /(^|\n)(import\s+[^\n]+\n)/.exec(contents);
    contents = firstImport
      ? contents.replace(firstImport[0], `${firstImport[0]}${importLine}\n`)
      : `${importLine}\n${contents}`;
  }

  if (/PackageList\(this\)\.packages\.apply\s*\{/.test(contents)) {
    return contents.replace(
      /PackageList\(this\)\.packages\.apply\s*\{\s*\n/,
      `PackageList(this).packages.apply {\n          add(${PACKAGE_CLASS}())\n`
    );
  }
  if (/PackageList\(this\)\.packages\b/.test(contents)) {
    return contents.replace(
      /PackageList\(this\)\.packages\b/,
      `PackageList(this).packages.apply {\n          add(${PACKAGE_CLASS}())\n        }`
    );
  }
  throw new Error(
    'withVolumeKeys: no PackageList(this).packages block found in MainApplication.kt'
  );
}

const VOLUME_KEY_OVERRIDES = `  override fun onKeyDown(keyCode: Int, event: KeyEvent?): Boolean {
    if (LiruneVolumeKeysModule.handleKeyDown(keyCode, event)) {
      return true
    }
    return super.onKeyDown(keyCode, event)
  }

  override fun onKeyUp(keyCode: Int, event: KeyEvent?): Boolean {
    if (LiruneVolumeKeysModule.handleKeyUp(keyCode, event)) {
      return true
    }
    return super.onKeyUp(keyCode, event)
  }
`;

function patchMainActivityVolumeKeys(contents) {
  let out = contents;

  for (const importStmt of ['import android.view.KeyEvent', `import ${MODULE_IMPORT}`]) {
    if (!out.includes(importStmt)) {
      const firstImport = /(^|\n)(import\s+[^\n]+\n)/.exec(out);
      out = firstImport
        ? out.replace(firstImport[0], `${firstImport[0]}${importStmt}\n`)
        : `${importStmt}\n${out}`;
    }
  }

  if (out.includes('LiruneVolumeKeysModule.handleKeyDown')) {
    return out;
  }

  if (/(\n\s*override fun createReactActivityDelegate)/.test(out)) {
    return out.replace(
      /(\n\s*override fun createReactActivityDelegate)/,
      `\n${VOLUME_KEY_OVERRIDES}$1`
    );
  }
  if (/(class\s+MainActivity\b[^{]*\{\s*\n)/.test(out)) {
    return out.replace(
      /(class\s+MainActivity\b[^{]*\{\s*\n)/,
      `$1${VOLUME_KEY_OVERRIDES}\n`
    );
  }
  throw new Error('withVolumeKeys: MainActivity class declaration not found in MainActivity.kt');
}

function withPackageRegistration(config) {
  return withMainApplication(config, (cfg) => {
    cfg.modResults.contents = registerPackageInMainApplication(cfg.modResults.contents);
    return cfg;
  });
}

function withMainActivityVolumeKeys(config) {
  return withMainActivity(config, (cfg) => {
    cfg.modResults.contents = patchMainActivityVolumeKeys(cfg.modResults.contents);
    return cfg;
  });
}

module.exports = function withVolumeKeys(config) {
  return withMainActivityVolumeKeys(withPackageRegistration(copyKotlinSources(config)));
};

module.exports.registerPackageInMainApplication = registerPackageInMainApplication;
module.exports.patchMainActivityVolumeKeys = patchMainActivityVolumeKeys;
