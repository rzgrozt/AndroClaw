# Runtime maintenance

These files must stay byte-identical when bundled assets change:

- `post-setup.sh` ↔ `android/app/src/main/assets/post-setup.sh`
- `patches/glibc-compat.js` ↔ `android/app/src/main/assets/glibc-compat.js`

The shell installer reads the OpenClaw/Node version pair in `platforms/openclaw/config.env`; the bundled post-setup script carries the same pair. Update both only after the candidate passes compatibility tests and Android execution.

The current candidate is OpenClaw 2026.11.10 (Node support: >=24.16.0 <25 || >=26.1.0). The upstream verified pin remains 2026.10.2 / Node 24.21.0 until the candidate passes. The upstream hardlink patch check currently reports 20 unmatched or missing targets for the candidate. Do not enable unrestricted engine updates.

Before changing the pair:
1. Review release notes, supported Node ranges, protocol changes and migrations.
2. Apply patches to a separate candidate installation. Require idempotence and zero unmatched targets.
3. Run the syscall-restricted smoke harness, including doctor migration, backup verification, sessions deletion, real streaming through an isolated mock provider, clean shutdown and restart after a crash.
4. Execute the Android installation and background recovery scenarios on an emulator and ARM64 device where available.
5. Back up user state before migration. Preserve the previous engine and matching state backup together for rollback. Never downgrade a migrated SQLite database by only replacing its executable.
6. Record exact versions, artifact checksums, tests actually executed and limitations in the compatibility report.

The private sideload app retains targetSdk 28 because Android 10+ blocks exec from writable application storage for apps targeting 29+. Raising this value requires a verified replacement for the downloaded runtime execution strategy.

The Gateway is owned by OpenClawService. MainActivity and terminal sessions are clients. BootReceiver requests service recovery only when both run-on-boot and runtime-enabled preferences are set; it never launches a background Activity. Force-stop and manufacturer restrictions can prevent recovery and must be explained to the user.

## Latest-engine candidate (not yet admitted)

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
