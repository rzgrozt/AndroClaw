# AndroClaw 0.2

Version name `0.2`, version code `200`, package `com.androclaw.android`.
This is a testing preview of the UI transformation.

## Changes

- Assistant, Activity, Mind and Workspace, with global Settings and adaptive navigation/history.
- Typed feature services/controllers, bounded draft recovery, searchable models and conversation history, safe Markdown/code and observed tool details.
- Explicit routines, canonical assistant configuration and guarded conversation handoff, memory/identity editing, real heartbeat and consolidation records.
- Scoped files/previews, skill eligibility and declared dependency controls, actual channel/browser state, light/dark themes and landscape support.
- Development-only interactive showcase, architecture/design documentation and six actual Android screenshots with source provenance.

OpenClaw remains the canonical backend. Kotlin/runtime implementation and the
selected OpenClaw/Node versions are unchanged. The portrait lock was removed as
a minimal UI configuration change.

## Verification and limits

The same application source passed 16 broad browser journeys, 2,094 native tests,
frontend compilation and APK assembly on GitHub Actions. Actual Android results
also passed real ordinary/restored tool execution, regeneration/Deny/Stop,
attachments/input, lifecycle recovery, Back/keyboard/theme interactions, schedule
editing, agent create/configure/guarded handoff, and consolidation reads.

The user requested ending cloud Android operations and publishing 0.2 without
waiting for the remaining device acceptance. Run `46617394616` was canceled at
that request. Corrected landscape, full notification and provider-removal checks
are therefore not claimed as accepted. Earlier failures and corrections remain
in [UI-TEST-REPORT.md](UI-TEST-REPORT.md).

An unchanged engine operation reported a committed session deletion with a
pending SQLite transcript-archive export during isolated fixture cleanup. This
release does not claim to fix that backend error. The local agent browser lacks
a detected executable in the verified emulator environment. Personal OAuth,
real cloud inference, physical-device/OEM behavior and full TalkBack acceptance
are not established by deterministic cloud fixtures.

## Build and installation

The release APK is built on GitHub Actions without an emulator. The unsigned
artifact is signed locally with the existing release key; the private key and
passwords are not uploaded to CI. The public signing certificate must match
0.1.2 before publication. Release assets include the APK, SHA-256 checksums,
public certificate information and build provenance.

Install `AndroClaw-0.2.apk` over the existing official application to retain its
private data. Debug `.debug` builds are a separate application identity.
