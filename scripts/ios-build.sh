#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT/mobile"

if [[ "$(uname -s)" != "Darwin" ]]; then
  echo "BLOCKED: Native iOS compilation requires macOS and Xcode."
  exit 2
fi

npm ci
npm run gen:pdfjs
npm run check:pdfjs
npm run typecheck
npx expo prebuild --clean --platform ios --no-install
cd ios
pod install --repo-update
SCHEME="$(xcodebuild -workspace *.xcworkspace -list -json | python3 -c 'import json,sys; d=json.load(sys.stdin); print(d["workspace"]["schemes"][0])')"
xcodebuild -workspace *.xcworkspace -scheme "$SCHEME" -sdk iphonesimulator -configuration Debug build CODE_SIGNING_ALLOWED=NO
xcodebuild -workspace *.xcworkspace -scheme "$SCHEME" -sdk iphoneos -configuration Debug build CODE_SIGNING_ALLOWED=NO
