# AndroClaw documentation — 0.2

Current release: [AndroClaw 0.2 preview](https://github.com/rzgrozt/AndroClaw/releases/tag/v0.2), version code `200`, source `55c9321`. The signed APK preserves the existing release identity. The application version does not change the selected OpenClaw 2026.10.2 / Node 24.21.0 runtime.

## Install and use

| Guide | Purpose |
| --- | --- |
| [Main README](../../README.md) | Current features, download, installation and limits |
| [0.2 release notes](RELEASE-0.2.md) | Published artifact, checksum, signing identity and release decision |
| [Device testing](DEVICE-TESTING.md) | Manual phone/update/feature checklist |
| [Capabilities](UI-CAPABILITIES.md) | Supported engine contracts and actual availability boundaries |
| [Notifications](NOTIFICATIONS.md) | Current experimental status and protected handoff behavior |
| [Backup design](BACKUP-DESIGN.md) | Implemented native flow and unresolved round-trip acceptance |

## Develop and maintain

| Guide | Purpose |
| --- | --- |
| [Android guide](../../android/README.md) | Toolchain, build outputs, source map and native boundaries |
| [Contributing](../../CONTRIBUTING.md) | Repository workflow and appropriate checks |
| [Architecture](UI-ARCHITECTURE.md) | State ownership, typed services, routes and lifecycle |
| [Design system](DESIGN-SYSTEM.md) | Tokens, typography, materials, motion and accessibility limits |
| [UI development](UI-DEVELOPMENT.md) | Dev-only live showcase and broad CI journeys |
| [Release maintenance](RELEASING.md) | Existing-key signing and artifact publication |
| [Engine maintenance](MAINTENANCE.md) | Pinned runtime and separate candidate admission |
| [Native identity](NATIVE-IDENTITY.md) | Private Gateway identity and read-only observer boundaries |
| [x86_64 loader](X86-LOADER.md) | Version-specific runtime adaptation and original observations |

## Verification and outstanding work

Start with [TEST-REPORT.md](TEST-REPORT.md), then [detailed source-bound UI results](UI-TEST-REPORT.md), [acceptance status](UI-ACCEPTANCE.md), [actual screenshots](UI-SCREENSHOTS.md) and the [current backlog](BACKLOG.md).

The signed 0.2 APK was built and verified locally at the user's request. Earlier application checkpoints passed 16 broad browser journeys and 2,094 native tests. Remaining corrected Android acceptance was canceled at the user's request; it is not a passing result. Physical-device, personal-provider and runtime limitations remain documented.

Earlier app reports and progress diaries are [historical](history/README.md). Their version numbers, test counts and dated evidence remain unchanged. Inherited CLI/Termux documentation is separate from the current APK guide.
