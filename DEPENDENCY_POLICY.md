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

## Deferred transitive `glob` advisory

As of 2026-12-05, the root development toolchain resolves vulnerable `glob`
7.2.3 through `@electron/asar` 3.4.1 and legacy `rimraf` consumers. The
advisory affects versions through 14.0.5 and describes absolute `ignore`
patterns being bypassed when `root` or `cwd` contains braces. The root
production audit is clean; this dependency is used by packaging and cleanup
tooling, not by the shipped reader at runtime.

There is no patched compatible `glob` 7.x release. Forcing `glob` 14 into the
current ASAR 3 callback-based adapter or legacy `rimraf` consumers is not
compatible. `app-builder-lib` 26.18.1 pins ASAR 3.4.1, while ASAR 4.3.4
requires Node 22.12 or newer and the root project still supports Node 20.
Replacing this pinned builder/ASAR chain therefore requires a major runtime
and packaging compatibility review. Keep packaging workspaces on paths without
brace characters, run builds only from trusted checkouts, and revisit this
exception when Electron Builder provides a compatible dependency update. The
mobile toolchain already resolves patched `glob` 14.0.6.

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
