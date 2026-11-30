#!/usr/bin/env bash
# Fresh, GitHub-hosted emulator only. No personal credentials or release data.
set -euo pipefail
[[ "${GITHUB_ACTIONS:-}" == true ]] || { echo 'Run device tests through GitHub Actions.' >&2; exit 1; }
[[ "$(adb shell getprop ro.kernel.qemu | tr -d '\r')" == 1 ]] || exit 1
mkdir -p artifacts/qa
adb unroot
adb wait-for-device
adb shell input keyevent KEYCODE_WAKEUP
adb shell wm dismiss-keyguard
adb install artifacts/apk/app-debug.apk
adb shell pm grant com.androclaw.android.debug android.permission.POST_NOTIFICATIONS
adb reverse tcp:18080 tcp:18080
node tests/openclaw-smoke/mock-model/server.mjs --port 18080 --command 'echo androclaw-fixture' --quiet > artifacts/qa/ci-mock.log 2>&1 &
mock_pid=$!
trap 'kill "$mock_pid" 2>/dev/null || true' EXIT
adb shell am start -n com.androclaw.android.debug/com.openclaw.android.MainActivity
node tests/androclaw/run-ci-install.mjs
failed=0
if [[ "${ANDROCLAW_DEVICE_SUITE:-ui}" == ui ]]; then
    # Credential removal runs last because later inference needs the mock key.
    for script in run-conversation.mjs run-inputs.mjs run-ci-ui-refactor.mjs run-ci-ui-lifecycle.mjs run-glass-ui.mjs run-glass-layout.mjs run-notifications.mjs run-ci-provider-disconnect.mjs; do
        node "tests/androclaw/$script" || failed=1
    done
    exit "$failed"
fi
for script in run-native-fixtures.mjs run-conversation.mjs run-backup-relocation.mjs run-ci-backup.mjs; do
    node "tests/androclaw/$script" || failed=1
done
node tests/androclaw/run-runtime-recovery.mjs /tmp/androclaw-ci-runtime || failed=1
node tests/androclaw/run-ci-provider-disconnect.mjs || failed=1
exit "$failed"
