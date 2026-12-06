/**
 * Lirune Reader Mobile — legal notice & license bundling plugin.
 *
 * Ensures LICENSE, THIRD_PARTY_NOTICES.md, and licenses/* are embedded as native
 * resources in Android APKs (app/src/main/assets/legal/) and iOS app bundles
 * (LiruneReader/legal/ in PBXResourcesBuildPhase).
 */

const fs = require('node:fs');
const path = require('node:path');
const { IOSConfig, withDangerousMod, withXcodeProject } = require('@expo/config-plugins');

function copyLegalTree(repoRoot, destDir) {
  fs.mkdirSync(destDir, { recursive: true });
  for (const name of ['LICENSE', 'THIRD_PARTY_NOTICES.md']) {
    const src = path.join(repoRoot, name);
    if (fs.existsSync(src)) {
      fs.copyFileSync(src, path.join(destDir, name));
    }
  }
  const srcLicenses = path.join(repoRoot, 'licenses');
  const dstLicenses = path.join(destDir, 'licenses');
  if (fs.existsSync(srcLicenses)) {
    fs.mkdirSync(dstLicenses, { recursive: true });
    for (const file of fs.readdirSync(srcLicenses)) {
      const srcPath = path.join(srcLicenses, file);
      if (fs.statSync(srcPath).isFile()) {
        fs.copyFileSync(srcPath, path.join(dstLicenses, file));
      }
    }
  }
}

module.exports = function withLegalNotices(config) {
  config = withDangerousMod(config, [
    'android',
    async (cfg) => {
      const { projectRoot, platformProjectRoot } = cfg.modRequest;
      const repoRoot = path.resolve(projectRoot, '..');
      const androidLegalDir = path.join(platformProjectRoot, 'app', 'src', 'main', 'assets', 'legal');
      copyLegalTree(repoRoot, androidLegalDir);
      return cfg;
    },
  ]);

  config = withDangerousMod(config, [
    'ios',
    async (cfg) => {
      const { projectRoot, platformProjectRoot } = cfg.modRequest;
      const repoRoot = path.resolve(projectRoot, '..');
      const projectName = IOSConfig.XcodeUtils.getProjectName(projectRoot);
      const iosLegalDir = path.join(platformProjectRoot, projectName, 'legal');
      copyLegalTree(repoRoot, iosLegalDir);
      return cfg;
    },
  ]);

  config = withXcodeProject(config, (cfg) => {
    const { projectRoot } = cfg.modRequest;
    const projectName = IOSConfig.XcodeUtils.getProjectName(projectRoot);
    const project = cfg.modResults;
    for (const filename of ['LICENSE', 'THIRD_PARTY_NOTICES.md']) {
      const filepath = `${projectName}/legal/${filename}`;
      if (!project.hasFile(filepath)) {
        IOSConfig.XcodeUtils.addResourceFileToGroup({
          filepath,
          groupName: projectName,
          isBuildFile: true,
          project,
        });
      }
    }
    return cfg;
  });

  return config;
};
