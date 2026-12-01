<p align="center">
  <img src="docs/androclaw/readme/hero.svg" alt="AndroClaw — Your assistant. At home on Android." width="100%">
</p>

<p align="center">
  <a href="https://github.com/rzgrozt/AndroClaw/releases/tag/v0.2"><img alt="AndroClaw 0.2 preview" src="https://img.shields.io/badge/0.2-testing_preview-096F68?style=flat-square"></a>
  <img alt="Android 7.0 and newer" src="https://img.shields.io/badge/Android-7.0%2B-2E7777?style=flat-square">
  <img alt="ARM64 and x86_64" src="https://img.shields.io/badge/CPU-ARM64_%C2%B7_x86__64-526A75?style=flat-square">
  <a href="LICENSE"><img alt="MIT license" src="https://img.shields.io/badge/License-MIT-526A75?style=flat-square"></a>
</p>

<p align="center">
  <strong>A personal AI workspace, hosted on your Android phone.</strong><br>
  Conversations, memory, tools and schedules, powered by OpenClaw.
</p>

<p align="center">
  <a href="https://github.com/rzgrozt/AndroClaw/releases/download/v0.2/AndroClaw-0.2.apk"><strong>Download AndroClaw 0.2</strong></a>
  &nbsp; · &nbsp;
  <a href="docs/androclaw/DEVICE-TESTING.md">Device testing</a>
  &nbsp; · &nbsp;
  <a href="docs/androclaw/README.md">Documentation</a>
</p>

## AndroClaw 0.2

AndroClaw runs a private OpenClaw runtime inside a Kotlin Android app with a React interface. Normal setup does not require a separate Termux app, an AndroClaw account or terminal commands.

**0.2 is the current testing preview.** It introduces four primary destinations, global Settings, adaptive navigation/history, recoverable text/model drafts and expanded canonical resource views. The signed release APK uses `com.androclaw.android`, version code `200`, and the existing release signing identity. It was built and signed locally at the user's request.

The complete corrected Android acceptance suite was stopped before completion at the user's request. Completed checks and remaining limits are recorded in the [verification report](docs/androclaw/TEST-REPORT.md) and [0.2 release notes](docs/androclaw/RELEASE-0.2.md).

## A look inside

<p align="center">
  <img src="docs/androclaw/readme/ui-refactor/assistant-dark.png" alt="Assistant with four primary destinations and global Settings" width="31%">
  <img src="docs/androclaw/readme/ui-refactor/mind-dark.png" alt="Mind with canonical memory and identity resources" width="31%">
  <img src="docs/androclaw/readme/ui-refactor/workspace-light.png" alt="Scoped Workspace file browsing in light appearance" width="31%">
</p>

These are actual cloud Android captures of the application UI at source `f97e794`, before the 0.2 version bump. They use an isolated test workspace. See the [six-image gallery and source provenance](docs/androclaw/UI-SCREENSHOTS.md); screenshots do not imply that every acceptance gate passed.

## Four destinations, with Settings everywhere

| Destination | What it provides |
| --- | --- |
| **Assistant** | Streaming chat, safe Markdown/code, searchable history/models, files/photos, contextual actions, observed tools, approvals, Stop and guarded retry/regeneration. |
| **Activity** | Pending approvals, explicit schedules/timezones, create/edit/pause/resume/run controls, recorded results and a bounded live event list. |
| **Mind** | Canonical memory/identity files, search/read/edit/export/clear, specialized assistant creation/configuration, guarded handoff, actual heartbeat status and read-only consolidation configuration/diary. |
| **Workspace** | Scoped folders/files and previews, skill eligibility/preferences/declared dependency controls, actual channel accounts and local browser status. |

**Global Settings** contains providers/models, appearance/accessibility, voice/notifications, runtime/background, storage/backup, diagnostics and advanced tools. Phone layouts use a dock; wide layouts adapt to a rail and persistent conversation history. Light, dark and system appearance include reduced-motion and reduced-transparency preferences.

OpenClaw owns conversations, schedules, agents, files and relevant configuration. The UI projects that state and gates operations on supported methods. See the [capability inventory](docs/androclaw/UI-CAPABILITIES.md) for exact contracts and boundaries.

## Install or update

1. Download [AndroClaw-0.2.apk](https://github.com/rzgrozt/AndroClaw/releases/download/v0.2/AndroClaw-0.2.apk).
2. Allow your browser or file manager to install it. Install over the existing official app to retain private data; uninstalling removes that data.
3. Open AndroClaw with a reliable connection and storage available for the private runtime download. The APK does not contain the complete engine.
4. Follow device preparation, provider connection, exact-model verification and optional personalization.
5. Use a provider you are authorized to access. Review every tool approval and the [device checklist](docs/androclaw/DEVICE-TESTING.md).

Requirements: Android 7.0+ (API 24), ARM64 or x86_64, at least 2 GB of free storage and a reliable first-run network connection. The release APK is approximately 9.9 MB. Debug builds use the separate `com.androclaw.android.debug` identity and do not share release-app data.

The release includes `SHA256SUMS`, `build-info.json` and `SIGNING-CERTIFICATE.txt`. The signing identity matches the previous official release. See [release provenance](docs/androclaw/RELEASE-0.2.md) for the APK digest and public certificate fingerprint.

## Local hosting and privacy

The runtime and canonical workspace live in Android private app storage. **Model inference happens at your configured provider**: a cloud provider receives prompts and relevant context, while a local model server runs inference on its own host. Provider accounts, subscriptions, quotas and costs belong to that provider.

There is no AndroClaw account, proprietary inference backend, analytics or advertising. The Gateway uses loopback; privileged bridges are limited to trusted bundled content. Native device identity is protected with Android Keystore. File/photo selection uses Android pickers, and dictation uses the selected Android speech service.

The selected runtime remains **OpenClaw 2026.10.2 / Node 24.21.0**. App version 0.2 does not admit a new engine. Candidate engine versions require separate compatibility and migration acceptance.

## Verification and current limits

| Area | 0.2 status |
| --- | --- |
| Frontend/browser/native checks | The application checkpoint passed lint/build, 16 broad browser journeys and 2,094 native tests. The signed 0.2 artifact's signature, package/version, ABIs and bundled web assets were verified locally. |
| Canonical Android UI | Actual debug-APK journeys passed chat/tool execution, restored approvals, inputs/attachments, lifecycle, Back/keyboard/themes, schedule edits, assistant mutation and consolidation reads. This is not a full signed-0.2 device sign-off. |
| Draft durability | Bounded unsent text, model and delivery metadata survive recreation/process death. Attachment bytes/names do not persist; reselect attachments before sending. |
| Notifications, landscape and provider removal | Implemented, but final corrected acceptance was canceled. Notifications remain experimental. |
| Browser | Status is real; the verified emulator had no detected executable. No fabricated browser preview is shown. |
| Backups and engine maintenance | Native encrypted backup/import flows are present; a complete live-engine round trip is not accepted. Engine admission/update/rollback gates remain separate from this UI release. |
| Engine archive export | Isolated session cleanup reported a committed deletion with a pending SQLite transcript archive export. This release does not fix that backend limitation. |
| Hardware and personal providers | Physical ARM64/OEM behavior, full TalkBack, successful speech/vision inference and personal OAuth/cloud inference are not established by deterministic emulator fixtures. |

Force-stop, Doze and manufacturer battery controls can interrupt background work. The [current backlog](docs/androclaw/BACKLOG.md) lists remaining acceptance and platform work without marking implemented 0.2 surfaces as missing.

## Build and contribute

Use JDK 21, Node.js 24, Android SDK 36, Build Tools 36.0.0 and NDK `28.2.13676358`.

```sh
git clone https://github.com/rzgrozt/AndroClaw.git
cd AndroClaw/android/www
npm ci
npm run lint
cd ..
./gradlew --no-daemon testDebugUnitTest assembleDebug
```

Gradle builds the frontend and copies its output into APK assets. Edit `android/www/src`, not generated bundles. The debug APK is `android/app/build/outputs/apk/debug/app-debug.apk`. Official release signing requires the existing private key; never commit or upload it.

- [Android developer guide](android/README.md) and [contributing](CONTRIBUTING.md)
- [Architecture](docs/androclaw/UI-ARCHITECTURE.md), [design system](docs/androclaw/DESIGN-SYSTEM.md) and [live UI lab](docs/androclaw/UI-DEVELOPMENT.md)
- [Verification](docs/androclaw/TEST-REPORT.md), [release maintenance](docs/androclaw/RELEASING.md) and [engine maintenance](docs/androclaw/MAINTENANCE.md)

GitHub Actions remains available for builds and opt-in emulator suites. The 0.2 release was built locally at the user's explicit request; no emulator run is active or required merely to read or update these docs.

## Upstream and history

AndroClaw is based on [AidanPark/openclaw-android](https://github.com/AidanPark/openclaw-android) and powered by [OpenClaw](https://github.com/openclaw/openclaw). It retains upstream attribution and applicable licenses while providing its own Android product interface.

[README.upstream.md](README.upstream.md) and the inherited language guides document the separate CLI/Termux workflow, not the current APK installation flow. Earlier app checkpoints are explicitly historical: [0.1.2 glass report](docs/androclaw/GLASS-TEST-REPORT.md) and [implementation journals](docs/androclaw/history/README.md).

[MIT license](LICENSE) · [Security](SECURITY.md) · [Issues](https://github.com/rzgrozt/AndroClaw/issues)
