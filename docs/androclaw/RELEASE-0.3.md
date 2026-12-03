# AndroClaw 0.3 — device-testing build

This main-app update keeps the current React glass design. Native Compose work
remains on its separate branch. The approved engine pair remains OpenClaw
2026.10.2 and Node.js 24.21.0.

## What changed

- Chat `/` discovery lists canonical commands, skills, tools and plugin capabilities.
- Plugin management supports source/capability review, guarded installation,
  enablement/removal, scoped credential fields and supported MCP browser sign-in.
- Android browser sign-in can use OpenClaw's own loopback callback from the trusted
  APK origin. OAuth credentials and permissions remain owned by OpenClaw.
- Backup export uses canonical SQLite snapshots; path relocation preserves actual
  workspace/plugin storage and handles SQLite sidecars removed during migration.
- Settings separates AndroClaw release checks from engine compatibility. It exposes
  reviewed runtime preparation, apply/cancel and matching runtime/data rollback.
  Only the admitted same-version engine migration is enabled today.
- Runtime and data replacement uses an identity-bound native journal, retained
  matching previous roots and recovery before the next engine launch. Unsent chat
  drafts survive runtime reconnection.

## Installation and manual checks

Install the final signed `AndroClaw-0.3.apk` over the existing app. Keep the existing
installation to preserve its private data. An unsigned Actions artifact is an
intermediate build and cannot be used as the device release.

On your phone, check provider sign-in and streaming first. Then try `/` discovery,
plugin inspection/credentials and any supported connector account. Make an
encrypted backup before testing restoration or runtime rollback. Verify that the
assistant reconnects and that conversations, workspace files and unsent drafts
behave as expected. Runtime rollback activates the older matching data snapshot;
newer roots are retained privately, but no longer appear as the active assistant.

## Evidence and current limits

Frontend/protocol/browser fixture checks and the actual host candidate, canonical
snapshot, migration and installed-health journey passed. See [runtime evidence](evidence/2026-12-03-runtime-state.json)
and [connector evidence](evidence/2026-12-04-connector-auth.json).

These checks do not establish actual Android execution of the new transaction or
callback integration. JVM tests and cloud emulators are deferred at the user's
request. Personal account authorization, encrypted system-picker round trips,
physical-device/OEM background behavior, voice/vision and the final new APK's
runtime acceptance remain manual/unverified. Build/signing evidence is recorded below.

No compatible agent-controlled Chromium is bundled or claimed. System-browser
account sign-in is separate from agent-browser automation. The newest upstream
engine is not automatically admitted by this release.

## Signed artifact

- Output: `output/v0.3/AndroClaw-0.3.apk` (10,065,635 bytes).
- Version: `0.3`, code `300`, package `com.androclaw.android`, non-debuggable.
- SHA-256: `45006efe3812515d0a4d56a09f558cb3c2644ec2e68aa2d38910d86a85f6213e`.
- Existing release certificate SHA-256: `0a620956cfab14c4c06cd20587577a15a5804314a1e759585bcf3ef0ad42bfff`.
- Source: `41e2514a94773d7594087d3b6823170a28e65324`.
- [GitHub assembly](https://github.com/rzgrozt/AndroClaw/actions/runs/47203956491)
  passed. Signing happened locally; no private signing key was uploaded.
- APK signature, 16 KiB native-library alignment, package/version, non-debuggable
  flag, complete payload preservation during signing and bundled UI hashes passed
  inspection. [Source-bound build evidence](evidence/2026-12-04-apk-0.3.json).

This is a device-testing build, not proof of the pending Android runtime scenarios.
