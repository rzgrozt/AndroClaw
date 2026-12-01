> Historical implementation record. Statements about current work, percentages,
> unreleased features and pending checks describe the checkpoint when written.
> For AndroClaw 0.2, see the [current documentation](../README.md).

# AndroClaw verification record

This is an ongoing record, not a delivery acceptance sign-off. Updated: 2026-11-29. Earlier checkpoints below describe the evidence available at that time.

## Backup migration adapter — unreleased

Five isolated configuration/session/SQLite migration fixtures passed both on host Node 26.13.1 and through the real debug APK’s Node 24.21.0 adapter on API 36 x86_64. Assertions cover source/destination path mapping, Android aliases, supported config fields, private Gateway binding, SQLite path registry/lease handling, session metadata, unchanged JSON/SQLite transcript content, and outside-file symlink refusal. No live engine state was replaced. This is not an Android backup/restore round-trip claim. See `../evidence/2026-11-29-backup-relocation.json` and `BACKUP-DESIGN.md`.

## Expanded notifications — unreleased

The actual native alert scenario passed seven checks: screen-off private approvals, exact approval navigation and explicit Deny, canonical reply navigation, genuinely silent quiet-hour delivery, category suppression without resolving the underlying request, a real background cron result and its exact result sheet, and notification handoff with Android's Don't keep activities enabled. Dedicated quiet channels prevent system grouping from turning silent children into an alerting group. The automation's collapsed-group/coordinate parsing and current-WebView reattachment were repaired. See [the notification record](../NOTIFICATIONS.md) and `../evidence/2026-11-29-notifications.json`. Discovery/runtime-failure, older Android, and physical-device acceptance remain pending.

## Native renderer recovery — unreleased

Android's low-memory killer terminated the background Chromium renderer during notification QA. Chromium then killed the whole application because the missing `onRenderProcessGone` handler left that loss unhandled. The Activity now disposes the dead WebView, detaches its bridges, and recreates the screen immediately in the foreground or on return from the background. A pending notification route survives Activity recreation. Queued bridge events cannot evaluate a disposed WebView.

Actual API 36 debug APK fault injection passed three checks: a deliberate foreground renderer crash preserves the app PID, selected conversation, and Gateway restart count; a screen-off renderer crash preserves the app PID and real HTTP Gateway health; returning recreates the screen without restarting the host. See `../evidence/2026-11-29-renderer-recovery.json` and `tests/androclaw/run-renderer-recovery.mjs`. Four compiled bridge contracts and ten bridge routing tests passed, including a new queued-delivery/disposal race check. This does not prove survival of Android killing the entire app process.

## 0.1.2 interface checkpoint — 2026-11-29

The shared glass interface, native Back behavior, preferences, responsive layouts, chat regression, and provider setup were exercised in the actual API 36 debug APK. Current automated results: 27 frontend tests and 2,038 native unit tests (1,893 app + 145 terminal-emulator), zero failures. See [the detailed redesign report](../GLASS-TEST-REPORT.md) for exact scenarios, release verification, and limits. Earlier checkpoint counts below are historical; they are not reused as the current run count.

## 0.1.1 provider/setup repair checkpoint — 2026-11-28

- Fixed the reproduced login lock: `models.authLogin` admits a session without its first step. The app now immediately drives `wizard.next`, serializes attempts, closes input on cancellation, guards late replies, and restores only opaque session ownership. Codes, URLs, keys, and answers are not persisted by the login controller.
- **27 frontend regression tests passed**: five existing conversation tests, twelve login lifecycle tests, seven endpoint/model-verification tests, and three installation projection tests. Frontend lint and production TypeScript/Vite build pass.
- Full native regression run after the UI/native appearance changes: **2,038 tests, zero failures/errors/skips**, with detekt and ktlintCheck passing (`artifacts/qa/provider-fix-release.log`). An outdated bundle assertion was updated from provider-wide `models.probe` to exact-route `openclaw.setup.verify` plus wizard lifecycle calls.
- Actual debug APK integration passed provider choice, API-key/sign-in switching, double-tap suppression, login admission/first-step retrieval, cancellation, custom endpoint save, live inference against the selected local mock model, model-change invalidation, and consumer onboarding through the assistant (`provider-setup-qa.json`).
- All three advertised ChatGPT methods produced real sign-in links; device-code mode also displayed its code. The Android browser handoff and return/cancel path were checked. No personal account was authorized, and no complete OAuth token exchange or successful cloud inference is claimed.
- An invalid fixture OpenAI key passed local format validation, was rejected by the provider, and failed the actual selected-model verification with an actionable message. No verified/Continue state was shown (`provider-rejection.json`). Only isolated emulator fixtures were used.
- Found and repaired a second catalog defect: cached discovery snapshots could remain empty after saving credentials. Model selection now requests `view: all` with explicit refresh and a bounded discovery timeout. Provider auth-rejection metadata is shown, while background data refresh elsewhere retains its existing presentation.
- Inspected actual light provider-picker and dark keyboard screenshots. The Android keyboard resized the form without horizontal overflow; system bars match the selected app appearance. Installation progress is a projection of native state, with completion withheld until the installer has exited.
- After the final catalog refresh correction, all 27 frontend tests and lint/build passed again, four packaged-bundle contract tests passed, and the updated debug APK automatically discovered 15 OpenAI catalog models after saving the invalid fixture key; its rejection warning appeared with no false Continue state (`0.1.1-final-catalog.json`). The exact signed production APK was installed and its actual first-run welcome inspected.
- Release package remains `com.androclaw.android`; version code increases to 101. Its signing fingerprint matches 0.1.0 for in-place updates. Physical ARM64/OEM operation, complete fresh runtime installation/recovery acceptance, real account completion, and the previously documented advanced-feature limits still require verification.

## 0.1.0 release checkpoint — 2026-11-28

This is an early physical-device testing checkpoint. It does not satisfy the complete product goal.

- `detekt ktlintCheck testDebugUnitTest assembleRelease assembleDebug` completed successfully using the documented local toolchain. Native XML results: **2,038 tests, 0 failures, 0 errors, 0 skipped** (app 1,893; terminal-emulator 145). Local log: `artifacts/qa/release-0.1-build.log`.
- Five conversation projection/reconnect tests passed with `node --test tests/androclaw/conversation.test.mjs`. Frontend ESLint and the TypeScript/Vite production build passed. Release README and new guides passed Markdown lint; changed workflows and the issue template parsed as YAML.
- The actual production APK passed `apksigner verify`: RSA 3072-bit identity, APK Signature Scheme v2. `aapt dump badging` confirms `com.androclaw.android`, version `0.1.0`, code `100`, minimum API 24, target API 28, ARM64/x86_64, and no debuggable flag. The private signing key is outside the checkout; only the public certificate fingerprint is published.
- The signed production APK was installed successfully alongside the isolated debug app on API 36 x86_64. A cold launch returned `Status: ok`; the real first-run welcome screen was visually inspected and saved as `readme/welcome.png`. This is an install/launch check, not a complete fresh production runtime setup test.
- README Assistant and Mind screenshots are actual debug APK screens using an isolated test workspace; they were visually inspected. Earlier checkpoints below contain the managed-runtime, conversation, attachment, approval, and background recovery evidence.
- Notification unit tests pass and screen-off/background posting has been observed, but the complete grouped-alert/deep-link scenario is **still failing**. See [NOTIFICATIONS.md](../NOTIFICATIONS.md); the app labels this feature experimental.
- No physical ARM64 device, personal OAuth, paid/cloud model, successful speech recognition, or real vision inference was verified. Encrypted backup/restore, safe engine updates, and complete background/OEM acceptance remain unfinished. Follow [DEVICE-TESTING.md](../DEVICE-TESTING.md) for this release's manual test scope.

The selected engine remains OpenClaw 2026.10.2 / Node 24.21.0. GitHub CI is a separate environment; local checks above do not imply a completed hosted CI run. Earlier counts and pending statements below are historical checkpoints.

## Automated checks actually executed

- Kotlin/Android Gradle build: debug APK assembled with JDK 21, Gradle 9.3.1, Android compileSdk 36, NDK 28.2.13676358.
- Full native suite: **1,874 tests, 0 failures, 0 skipped** (`/tmp/androclaw-build3.log`). Includes seven RuntimeSupervisor lifecycle tests. Earlier failures were a missing upstream doc-map and a contract expecting terminal-owned boot startup; both were corrected and the full suite rerun.
- After x86_64 bootstrap selection and signed bundled setup changes: **76 targeted native tests, 0 failures** (`/tmp/androclaw-native-check.log`); debug APK rebuilt. Covered supervisor, managed setup, terminal input wiring, bootstrap download and atomic script replacement.
- React TypeScript/Vite production build passes. Initial esbuild platform binary omission was repaired in the local dependencies.
- Latest engine CLI reports `OpenClaw 2026.11.10 (6ea542f)` on the host. Node host version is 26.13.1. This does not verify the intended Android Node 24.21.0 pair.
- Official Gateway client probe against isolated `/tmp/androclaw-host-test`: authenticated **protocol 4** with an Ed25519 device identity; health, sessions.list, models.list, agents.files.list and cron.list succeeded. The probe is `tests/androclaw/gateway-probe.mjs`; it refuses default user state and accepts only an explicit temporary fixture directory.
- Existing Android compatibility patch check against latest engine: **7 pending edits, 4 already applied, 20 problems**. Latest engine is **not yet admitted** for Android. Retired heartbeat config was discovered by actual startup validation and removed from the new initial configuration.

## Android emulator execution

API 36 x86_64 emulator, no physical device connected:
- Debug APK installed successfully.
- MainActivity launched and rendered APK assets through the restricted HTTPS origin.
- Actual screenshot inspected: `/tmp/androclaw-foundation.png` (upstream onboarding, not final product UI).

## Still required

Embedded engine clean setup, migration, streaming/tool/approval scenarios, service background/screen-off/recreation/crash/network/reboot recovery, provider authentication, backup/restore and update safety, notifications and deep links, light/dark and responsive UI, accessibility, signed release APK and final screenshots. None is claimed complete.

A real cloud-provider E2E test requires credentials explicitly supplied for this project or an interactive personal OAuth authorization. No personal credentials have been read or reused. Deterministic provider fixtures will remain isolated from production.

## Product and native regression checkpoint — 2026-11-28

- Full Gradle debug unit suite: **1,878 tests, 0 failures, 0 errors, 0 skipped** (`/tmp/androclaw-product-full-tests5.log`). This includes the new fixed debug-probe allow-list and wrapper PATH ordering checks. Consumer-flow contract tests were updated to assert managed setup and service ownership, rather than terminal-driven startup.
- `:app:detekt` passes; `:app:ktlintCheck` passes (`/tmp/androclaw-runtime-quality2.log`, `/tmp/androclaw-ktlint-check.log`). The lifecycle policy was split into smaller transitions without changing its seven scenario expectations.
- TypeScript/Vite production build and ESLint pass (`/tmp/androclaw-product-build4.log`, `/tmp/androclaw-product-lint4.log`). The official client and Markdown renderer are bundled in APK-owned assets. CSP blocks inline scripts, so native event initialization now runs in the signed JavaScript bundle.
- Real emulator bridge responses were received from the trusted HTTPS page. New consumer onboarding was visually inspected in `/tmp/androclaw-product-onboarding.png`.
- `node tests/androclaw/run-native-fixtures.mjs` passed against the running debug APK through the real bridge, with adb non-root and app seccomp intact (`/tmp/androclaw-native-fixtures.log`). Node v24.21.0; all 16 filesystem/native/child-process checks passed, including the readlink error ABI regression and libc stat/dup2 semantics.
- npm installed the full pinned 2026.10.2 package (exit 0). Its postinstall initially failed on blocked lstat/dup2 syscalls; the adapter now covers these and the full managed installer is being retried. Full embedded Gateway acceptance remains pending.
- The candidate 2026.11.10 compatibility script passes five boundary tests (`node --test tests/androclaw/private-boundary.test.mjs`). It validates the exact engine/fs-safe versions and expected transformation counts; candidate application and second-run idempotence passed on an isolated host copy. This is not Android admission, migration verification, or a completed engine update.

No real model credentials have been used. Streaming, provider authorization, notifications, backup/restore, update recovery, and sustained background scenarios remain required.

## Managed runtime checkpoint — 2026-11-28

- Full native suite after signed-helper refresh and libc verification changes: **1,880 tests, 0 failures, 0 errors, 0 skipped** (`/tmp/androclaw-runtime-full-tests7.log`). An earlier run found three outdated asset mocks; they now provide the signed compatibility helper, and the full suite was rerun successfully.
- Normal managed setup completed on API 36 x86_64 with OpenClaw 2026.10.2 / Node 24.21.0: exit 0, seven real stages, no warnings, no terminal onboarding. Native package-lifecycle validation and all 17 named filesystem/native/child cases pass (`/tmp/androclaw-native-fixtures5.log`). The complete baseline started after repairing the observed libc internal-call incompatibilities; this is not a clean-install claim for the final release.
- The service-owned embedded Gateway reached HTTP health **ok=true/status=live** through adb loopback forwarding. The upstream runtime reported Node 24.21.0 and SQLite 3.53.4. No provider credentials were configured or inference attempted.
- Actual WebView network inspection identified Android **ERR_CLEARTEXT_NOT_PERMITTED**, affecting both the local WebSocket and the service's native health request. A network-security configuration now allows the literal 127.0.0.1 address with a restrictive base policy, with a contract test. App authentication and stable native health are being rechecked after that change; they are not yet claimed verified here.

## Authenticated app and background recovery checkpoint — 2026-11-28

- Full Gradle suite, detekt and ktlintCheck pass: **1,881 tests, 0 failures, 0 errors, 0 skipped** (`/tmp/androclaw-runtime-full-tests8.log`).
- The official protocol probe authenticated against the actual embedded Android Gateway through an adb loopback forward, negotiated **protocol 4**, and passed health, sessions.list, models.list, models.authStatus, agents.files.list and cron.list (`/tmp/androclaw-emulator-protocol-probe2.log`). No cloud model call or provider credentials were used.
- Actual WebView network capture also received a successful protocol-4 hello and real API responses. The consumer provider screen now renders server-advertised Codex device-code/browser authentication choices. Screenshot inspected and saved as `screenshots/onboarding-provider.png`. This verifies authenticated application connectivity, not completed personal OAuth.
- `node tests/androclaw/run-runtime-recovery.mjs` passed with adb unroot, normal app UID and wake lock disabled. Three real HTTP health samples passed while the UI was backgrounded and the emulator screen off. The fixture verified both parent process and private ownership marker before terminating only that Gateway. A new owned Gateway became healthy **24,372 ms** later with the screen still off; the native state then reported running and one restart. The app process was unchanged. Evidence: `../evidence/2026-11-28-runtime-recovery.json`.
- This test does not cover forced Doze, reboot, physical OEM battery management or loss of external model connectivity. Those remain separate acceptance checks.

## Conversation recovery and native inputs — 2026-11-28

- Full Gradle `testDebugUnitTest`, detekt, ktlintCheck and debug assembly passed. The app module has **1,885 tests** and terminal-emulator has **145 tests**, totaling **2,030 tests, zero failures/errors/skips**. Four new app tests cover actual-stream byte limits, URI source restrictions, filename handling and the narrowly scoped attachment FileProvider. Logs are retained locally in `artifacts/qa/conversation-recovery-build.log`; earlier `/tmp` logs may not survive an environment restart.
- ESLint and the TypeScript/Vite production build passed after the final conversation changes. Five pure conversation tests pass: canonical reconnect state, a delayed history reply versus a newer delta, session/run ownership, clearing a completed run's Stop control, and preserving model errors during a successful history refresh.
- `run-conversation.mjs` passed against the **actual installed APK and embedded Gateway**, with adb non-root on API 36 x86_64. The provider is the explicit loopback deterministic mock; no real cloud provider credentials or inference were used. Verified new sessions, persisted streaming/tool results, contextual approvals, Activity badge, WebView reload with an active run and pending approval, Allow once, Deny, unchanged original transcript after regeneration, and Stop generation. Evidence: `../evidence/2026-11-28-conversation.json`.
- The first regeneration test exposed missing `permissionMode` inheritance in the engine's fork API. Before sending a regenerated request, the app now sets the fork to `guarded` and uses `expectedPermissionMode: guarded`. The successful fixture verifies guarded mode and an actual denied execution result. An early request immediately after `chat.final` also found the upstream session lock still settling; the UI reports that rejection and permits retry. The fixture waits briefly for engine cleanup before exercising regeneration.
- `run-inputs.mjs` passed using the **real Android document picker**. Verified import/removal of a text document, independent per-session text and attachment drafts, a decoded PNG preview, rejection of an actual 9 MB stream with partial-cache cleanup and draft preservation, native speech-service launch/cancel, persisted offline-dictation preference, image delivery as canonical `image/png` media, and attachment-only delivery rendered from canonical filename metadata. Evidence: `../evidence/2026-11-28-inputs.json`.
- The attachment delivery test exposed a race in the initial post-send history read. The app now subscribes to canonical `session.message` events using a connection-owned subscription ID, so sent media appears while a response is still running. Stale reads cannot replace newer streamed text.
- File/content access in WebView remain disabled. Android selections are copied with a bounded stream into a private temporary cache and exposed through an unexported FileProvider limited to that subtree. No broad storage or microphone permission was added. Dictation delegates to the user's Android speech service; its offline setting is a preference, not a guarantee that the service stays offline.
- Actual screenshots were inspected: `screenshots/conversation-approval.png`, `screenshots/input-image-preview.png`, and `screenshots/input-image-delivered.png`. The image is an explicitly synthetic test fixture.

These checks do **not** verify successful audio recognition, real model visual understanding, physical-device behavior, personal OAuth, notifications, encrypted backup/restore, engine update safety or final release acceptance. Drafts currently survive session switching within the active UI; unsent drafts are not persisted across process death. Retry preserves the original conversation through a canonical fork; files not returned by the engine's editor-attachment API must be selected again before sending.
