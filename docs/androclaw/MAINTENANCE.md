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
