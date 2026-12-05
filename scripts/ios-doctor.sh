#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT/mobile"

if [[ "$(uname -s)" != "Darwin" ]]; then
  echo "BLOCKED: Native iOS compilation requires macOS and Xcode."
  exit 2
fi

node --version
npx expo-doctor
xcodebuild -version
pod --version
