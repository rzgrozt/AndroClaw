# Runtime maintenance

App release 0.2 is published. This guide concerns the separate runtime trust and
compatibility process; 0.2 retains OpenClaw 2026.10.2 / Node 24.21.0. See the
[current app release notes](RELEASE-0.2.md) for APK signing and verification.

The main-app continuation adds [App & engine updates](UPDATES.md) in Settings.
App releases come from `rzgrozt/AndroClaw`, and the installed runtime is compared
with a signed APK policy. Independent engine migration/rollback remains unfinished;
the legacy managed updater and normal `oa --update` / `oa --install` entry points
are guarded. The candidate procedure below is engineering admission work, not an
available consumer update flow. The new native hooks remain Android-unverified.

These files must stay byte-identical when bundled assets change:

- `post-setup.sh` ↔ `android/app/src/main/assets/post-setup.sh`
- `patches/glibc-compat.js` ↔ `android/app/src/main/assets/glibc-compat.js`

The signed `android/app/src/main/assets/runtime-policy.json` must also match the admitted version pair and curated artifact digests. The [candidate preparer](RUNTIME-CANDIDATE.md) verifies those bytes before installation into staging.

The shell installer reads the OpenClaw/Node version pair in `platforms/openclaw/config.env`; the bundled post-setup script carries the same pair. Update both only after the candidate passes compatibility tests and Android execution.

The evaluated candidate recorded in this repository is OpenClaw 2026.11.10 (Node support: >=24.16.0 <25 || >=26.1.0). The upstream verified pin remains 2026.10.2 / Node 24.21.0 until the candidate passes. The upstream hardlink patch check currently reports 20 unmatched or missing targets for the candidate. Do not enable unrestricted engine updates.

Before changing the pair:
1. Review release notes, supported Node ranges, protocol changes and migrations.
2. Apply patches to a separate candidate installation. Require idempotence and zero unmatched targets.
3. Run the syscall-restricted smoke harness, including doctor migration, backup verification, sessions deletion, real streaming through an isolated mock provider, clean shutdown and restart after a crash.
4. Execute the Android installation and background recovery scenarios on an emulator and ARM64 device where available.
5. Back up user state before migration. Preserve the previous engine and matching state backup together for rollback. Never downgrade a migrated SQLite database by only replacing its executable.
6. Record exact versions, artifact checksums, tests actually executed and limitations in the compatibility report.

The private sideload app retains targetSdk 28 because Android 10+ blocks exec from writable application storage for apps targeting 29+. Raising this value requires a verified replacement for the downloaded runtime execution strategy.

The Gateway is owned by OpenClawService. MainActivity and terminal sessions are clients. BootReceiver requests service recovery only when both run-on-boot and runtime-enabled preferences are set; it never launches a background Activity. Force-stop and manufacturer restrictions can prevent recovery and must be explained to the user.

## Recorded engine candidate (not admitted)

`platforms/openclaw/patches/androclaw-compat.mjs` targets exactly OpenClaw 2026.11.10 and fs-safe 0.27.1. Run it only against an isolated candidate install until Android validation is complete:

```bash
node platforms/openclaw/patches/androclaw-compat.mjs /path/to/candidate/node_modules/openclaw --check
node platforms/openclaw/patches/androclaw-compat.mjs /path/to/candidate/node_modules/openclaw
node --test tests/androclaw/private-boundary.test.mjs
```

The check exits 3 for pending changes, 2 for unsupported source structure, and 0 for an already adapted candidate. Expected release counts are 17 namespace modules, 33 temporary-directory ancestor modules, five native-copy modules and three hardlink classifiers. It refuses structural drift before writing, reports before/after SHA-256 digests, and is idempotent. The Android ancestor exception requires the canonical, real, owner-only state directory of this application; host use, symlink escapes and forged stat hooks fail closed. Existing permission and no-clobber checks remain active.

The session-archive migration wrapper is separate: the existing hardlink helper's `--only-b3` path matches this candidate (one migration bundle). Its application and compatibility-helper idempotence were checked on a host copy. Actual Android archive deletion, old-state migration, backup, native worker behavior and Gateway operation are still admission gates. Do not interpret the candidate scripts or their five unit tests as an approved runtime version bump.

## Repeatable service recovery QA

With the debug app running and its native runtime reporting healthy on an isolated emulator:

```bash
node tests/androclaw/run-native-fixtures.mjs
node tests/androclaw/run-runtime-recovery.mjs
```

The recovery fixture is emulator-only, requires adb non-root, backgrounds the UI, turns the screen off, checks real local HTTP health, and terminates only a uniquely identified service-owned Gateway belonging to the debug app. It verifies background restart, native health and unchanged app PID, writes an actual JSON result, restores the foreground UI and removes its temporary forwarding rules. It makes no model requests and never prints process environments or credentials. Do not run it against a personal production app.

## Conversation and Android-input QA

Use an isolated debug emulator with the managed runtime installed. Start the deterministic provider on the host, then reverse its loopback port:

```bash
node tests/openclaw-smoke/mock-model/server.mjs --port 18080 --command 'echo androclaw-fixture'
adb reverse tcp:18080 tcp:18080
```

In the app's provider GUI, configure the custom endpoint `http://127.0.0.1:18080/v1`, model `mock-exec`, and the explicit fixture key `mock-not-a-key`. Test it and select `androclaw-custom/mock-exec` as the default, with no fallback. This is a local mock, not verified access to a real cloud provider. No test server or test credentials are bundled in the APK.

Run these sequentially against the foreground debug APK:

```bash
node --test tests/androclaw/conversation.test.mjs
node tests/androclaw/run-conversation.mjs
node tests/androclaw/run-inputs.mjs
```

The integration fixtures require an emulator, adb non-root, the trusted signed APK page, and the exact isolated provider configuration. They create dedicated canonical sessions, exercise the actual app controls, and save JSON results and screenshots under the ignored `artifacts/qa/` directory. They never print Gateway credentials. The input fixture pushes named test files to Downloads, opens the actual Android document picker, checks independent drafts, image rendering, oversize rejection, native dictation cancellation, preferences, and canonical attachment delivery. It does not test real visual understanding or successful speech recognition. Selected evidence belongs in `docs/androclaw/evidence/` and `screenshots/`; scratch captures and logs should stay untracked.

During future engine admission, explicitly verify `sessions.fork` permission behavior. The currently selected engine creates forks without inheriting the source's `permissionMode`. The app sets a fork to `guarded` and sends with `expectedPermissionMode: guarded` before any regenerated inference. The integration fixture verifies a new approval and an actual denied tool result, as well as an unchanged original transcript. Do not remove this guard based solely on a successful fork response.

## Pinned archive publication adapter

The main-app track adds a separate, exact-version archive publication adaptation
for 2026.10.2 / fs-safe 0.24.2. It preserves no-replace publication and canonical
SQLite archives. See [ENGINE-ARCHIVE-ADAPTATION.md](ENGINE-ARCHIVE-ADAPTATION.md)
for source hashes, installation/repair behavior and the distinction between
Linux fixture tests and deferred Android acceptance. This does not admit the
newer candidate engine.
