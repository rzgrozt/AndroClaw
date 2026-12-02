#!/usr/bin/env bash
# Engine-free checks against real native controls on a GitHub-hosted emulator.
set -euo pipefail

evidence_dir=artifacts/qa/native
mkdir -p "$evidence_dir"
adb install -r artifacts/apk/app-debug.apk
adb install -r artifacts/tests/app-debug-androidTest.apk
trap 'adb logcat -d -s AndroidRuntime:E > "$evidence_dir/crashes.txt"; adb exec-out run-as com.androclaw.android.debug cat "files/compose-checkpoint-api-$(adb shell getprop ro.build.version.sdk | tr -d "\r").png" > "$evidence_dir/components.png" || true' EXIT

adb shell am instrument -w -r \
  -e class com.openclaw.android.compose.ComponentCheckpointTest \
  com.androclaw.android.debug.test/androidx.test.runner.AndroidJUnitRunner \
  | tee "$evidence_dir/instrumentation.txt"
# am instrument can exit zero even when assertions fail. Require the runner's success result.
if ! rg -q '^OK \([1-9][0-9]* tests?\)' "$evidence_dir/instrumentation.txt"; then
  echo 'Native component instrumentation did not pass.' >&2
  exit 1
fi
