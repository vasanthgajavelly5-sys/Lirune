# Dependency Policy

## Selection

- Prefer platform-provided APIs and existing dependencies over new packages.
- Add a dependency only when it has a clear maintained purpose, compatible
  license, active support, and no suitable existing alternative.
- Use stable versions compatible with the repository's Node, Electron, Expo,
  React Native, and Android baselines.
- Do not add deprecated, abandoned, duplicate, or development-only packages to
  production bundles.

## Changes

When touching a dependency:

1. Check current support status, security advisories, and release notes.
2. Review migration requirements before upgrading.
3. Update the correct lockfile with `npm ci`/`npm install` as appropriate.
4. Run affected desktop and Android checks.
5. Document compatibility decisions and any intentionally deferred upgrade.

Do not perform broad upgrades during an unrelated bug fix. Critical security
issues remain actionable regardless of task size.

## Transitive `glob` advisory (`#72`)

As of 2026-12-06, the published `6.1.1` Windows release (`v6.1.1`) was built with `electron-builder@26.18.1` (`@electron/asar@3.4.1`, `glob@7.2.3`, development-only). In post-release Phase 16 hardening, `@electron/asar` was upgraded via `package.json` `overrides` to `^4.3.4`, moving the actively invoked ASAR packaging path onto patched `glob@14.0.7` (all CI/build workflows run Node 22+, matching `@electron/asar@4.3.4`'s `>=22.12.0` requirement).

However, `app-builder-lib@26.18.1` still declares `electron-builder-squirrel-windows@26.18.1` (`optionalDependencies`) -> `electron-winstaller@5.4.0` -> `temp@0.9.4` -> `rimraf@2.6.3` -> `glob@7.2.3` (`<= 14.0.5`, advisory `GHSA-c6wh-w8c3-cv3g`). There is no non-breaking upgrade for `temp@0.9.4` (`rimraf@~2.6.2`, `rimraf.sync` / callback APIs removed in `rimraf@4+`), `rimraf@2.6.3` (`glob.hasMagic` / callback APIs removed in `glob@9+`), or `electron-winstaller` (`5.4.4` still pins `temp@^0.9.0`) within stable `electron-builder@26.x`. Therefore, Dependabot alert `#72` remains **unresolved** in `package-lock.json` until stable `electron-builder@27` drops `electron-winstaller`. Keep packaging workspaces on paths without brace characters, run builds only from trusted checkouts, and do not dismiss `#72`. The mobile toolchain resolves patched `glob` `>=14.0.6`.

## Update priority

- **Security updates:** prioritize immediately; run the affected production
  audit and platform regression checks before merging.
- **Routine compatible stable updates:** review regularly and adopt when they
  remain within the supported runtime and framework range.
- **Major upgrades:** require migration notes, explicit compatibility review,
  lockfile updates, and desktop/Android regression testing.
- **Unsupported dependencies:** replace them when a maintained compatible
  alternative exists; otherwise document the exception, risk, and owner.
- **Compatibility-sensitive dependencies:** keep the current version when an
  upgrade would break supported devices, offline rendering, native plugins, or
  packaging. Record the reason and revisit it during maintenance review.

## Recurring maintenance

Dependabot monitors root npm, mobile npm, and GitHub Actions dependencies.
CI runs production audits and dependency review. Maintainers should review
Dependabot updates weekly and retain only supported, compatible versions.
