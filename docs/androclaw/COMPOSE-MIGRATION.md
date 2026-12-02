# Native Compose migration

The migration is in development on `codex/compose-native-parity`. Production still opens the existing React interface. Neither native feature parity nor release acceptance is complete.

## Frozen reference

- Source: `cc65b4d09bb22817e444da6352a95d413ba6d602`.
- Reference APK: `output/v0.2/AndroClaw-0.2.apk`, 9,904,581 bytes, SHA-256 `9f0fc4bc7a090139629a1d06480dd9945e47234f1cbedfed8ae298d3b3175e07`.
- `compose/reference.json` freezes 125 source/asset hashes, 18 development scenarios, destinations, panels and component coverage requirements.
- Local screenshots, measurements and their manifest live in `output/compose/reference/`. They are development fixture evidence, not real-engine or native parity approval.
- `node scripts/compose-reference.mjs` checks the immutable source/APK inventory. It refuses replacement of an existing inventory.
- `node scripts/generate-compose-design.mjs --check` checks the original 75 Lucide icons and both token themes against the generated Kotlin data. Generation reads the frozen commit, not a new native approximation.

## Architecture implemented so far

- Compose Foundation and custom controls are enabled in the existing app module; API levels, application identities, terminal modules and engine pins are unchanged.
- `NativeActions` contains the existing product operations. `AssistantBridge` is now a compatibility adapter calling those operations.
- Runtime event producers accept `NativeEventSink`. The legacy adapter retains process-wide WebView routing; native consumers have a process-wide event bus.
- The interactive loopback Gateway client has its own imported UI identity/token store, separate from the notification observer. It implements request correlation, cancellation/timeouts, reconnects, capability/payload checks and stream recovery.
- UI storage encrypts a single atomic document with Android Keystore AES-GCM. The migration validates before writing, retains legacy data, and marks import complete in the same transaction as the imported values.
- A bounded draft codec preserves text, model and delivery identity while excluding attachment bytes/names from persistent storage.
- The native Assistant checkpoint has a ViewModel, runtime connection, history/model selection, basic conversation actions and native Markdown rendering. It is incomplete and does not yet match the full reference component matrix.

## Development checkpoint

The debug-only `ComposeCheckpointActivity` is excluded from the release manifest. It offers a component catalog or the native Assistant checkpoint:

```sh
adb shell am start -f 0x10008000 \
  -n com.androclaw.android.debug/com.openclaw.android.compose.ComposeCheckpointActivity \
  --es theme dark

adb shell am start -f 0x10008000 \
  -n com.androclaw.android.debug/com.openclaw.android.compose.ComposeCheckpointActivity \
  --es screen assistant
```

Do not use the legacy foreground interface and native foreground client concurrently during integration checks. Component-catalog fixtures do not connect to the Gateway. Assistant mode uses the debug installation's actual runtime and existing configuration.

## Verification and remaining gates

The SDK reference generator uses the pinned JavaScript SDK to produce 12 authentication plans and 17 stream frames. Native tests compare payloads, Ed25519 signatures, scope/token selection, stream projection and missing-baseline behavior against those expectations. Draft tests cover recovery, attachment exclusion, bounds and persistence failure.

```sh
node scripts/compose-protocol-fixtures.mjs --check
cd android
./gradlew --no-daemon testDebugUnitTest assembleDebug assembleDebugAndroidTest
```

The new Kotlin/Compose sources compile. The focused protocol/draft tests pass. An initial full app run completed 1,955 tests with one reference-version mismatch, subsequently corrected and passing in the focused run; a complete final regression rerun is still required. API 36 can launch and capture the component catalog. Initial instrumentation found a sheet Back/dismissal issue; it remains under correction and re-verification.

Required before production adoption:

1. Complete and approve shared component geometry, materials, motion, accessibility and state coverage on API 24/30/31/36, including glass performance.
2. Verify real-engine streaming, cancellation, recovery and approvals independently of WebView.
3. Finish Assistant controls, attachments/dictation, tools, message actions, search/pagination and native syntax highlighting.
4. Port the adaptive shell, all Settings panels, Activity, Mind, Workspace, onboarding and provider flows against the frozen inventory.
5. Verify actual 0.1.2/0.2 upgrades, interruption/retry behavior, identity continuity and storage failure on devices.
6. Replace applicable DOM-specific acceptance drivers with native instrumentation, retaining engine/protocol regressions.
7. Remove production frontend assets/build dependency only after all feature, visual and device gates pass.
8. Build and verify a signed candidate with the existing key. Publishing is separate.

Canceled, missing or incomplete checks must remain unverified. Screenshot existence and a passing build do not establish visual parity.

## Current validation policy (2026-12-02)

At the user's request, Android builds, JVM tests and emulator checks are deferred
while remaining features are implemented. They are not moved to the local
machine. Android workflow jobs now require an explicit manual opt-in. Native
component instrumentation is prepared for API 24/30/31/36, including editor
focus, Back dismissal and landscape reachability; these changes are not yet
claimed to pass. A final candidate still needs the complete acceptance gates.

## Native capability picker

The native Assistant now queries canonical command, skill, plugin and tool
catalogs when `/` is typed or discovery is opened. It uses the frozen semantic
colors, controls and glass surface, bounds the visible list and preserves
unsent text. Session changes cancel discovery and stale results are ignored.
The web UI and native projection share a pinned-engine fixture; see
[CHAT-CAPABILITIES.md](CHAT-CAPABILITIES.md). Native execution remains deferred
under the current validation policy. Production adoption is still gated.
