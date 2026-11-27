# AndroClaw verification record

This is an ongoing record, not a delivery acceptance sign-off. Date: 2026-11-27.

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
