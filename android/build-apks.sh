#!/usr/bin/env bash
# Builds the three signed release APKs and copies them to ../APK (local) and ../public/ilovalar (website downloads).
# Needs: JDK 17+, Android SDK (local.properties), keystore.properties (release signing; see README).
set -euo pipefail
cd "$(dirname "$0")"
GRADLE="${GRADLE:-./gradlew}"
"$GRADLE" --no-daemon :student:assembleRelease :parent:assembleRelease :teacher:assembleRelease :assistant:assembleRelease :gateway:assembleRelease "$@"
mkdir -p ../APK ../public/ilovalar
for pair in "student:best-academy-oquvchi" "parent:best-academy-ota-ona" "teacher:best-academy-oqituvchi" "assistant:best-academy-assistent" "gateway:best-academy-sms"; do
  mod="${pair%%:*}"; out="${pair##*:}"
  src="$mod/build/outputs/apk/release/$mod-release.apk"
  cp "$src" "../APK/$out.apk"
  cp "$src" "../public/ilovalar/$out.apk"
done
ls -la ../APK
