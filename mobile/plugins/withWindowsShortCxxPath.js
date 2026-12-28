/**
 * Lirune Reader Mobile — Windows CMake/Ninja 260-char path fix for Android NDK builds.
 *
 * Keeps prebuild output buildable on Windows without manual Gradle edits or moving the repo.
 */

const { withAppBuildGradle } = require('@expo/config-plugins');

const MARKER = 'LIRUNE_WINDOWS_SHORT_CXX';

function applyShortCxxConfig(buildGradle) {
  let out = buildGradle;
  if (!out.includes(MARKER)) {
    out = out.replace(
      /(defaultConfig\s*\{)/,
      `$1\n        // ${MARKER}: hash long Ninja object paths on Windows\n        externalNativeBuild {\n            cmake {\n                arguments "-DCMAKE_OBJECT_PATH_MAX=230"\n            }\n        }`
    );
  }
  if (!out.includes('buildStagingDirectory') && out.includes('    androidResources {')) {
    out = out.replace(
      '    androidResources {',
      `    if (System.getProperty('os.name').toLowerCase().contains('windows')) {\n        def localLcx = rootProject.file('../../.lcx')\n        def stagingDir = localLcx.absolutePath.length() <= 24 ? localLcx : new File((System.getenv('SystemDrive') ? System.getenv('SystemDrive') + '/' : System.getProperty('java.io.tmpdir') + '/') + '.lcx')\n        externalNativeBuild {\n            cmake {\n                buildStagingDirectory stagingDir\n            }\n        }\n    }\n    androidResources {`
    );
  }
  return out;
}

module.exports = function withWindowsShortCxxPath(config) {
  return withAppBuildGradle(config, (cfg) => {
    if (cfg.modResults.language !== 'groovy') return cfg;
    cfg.modResults.contents = applyShortCxxConfig(cfg.modResults.contents);
    return cfg;
  });
};

module.exports.applyShortCxxConfig = applyShortCxxConfig;
