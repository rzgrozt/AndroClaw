# AndroClaw security policy

## Release scope

The current app release is [0.2 preview](https://github.com/rzgrozt/AndroClaw/releases/tag/v0.2). Earlier 0.1.x releases are historical checkpoints. This preview has no guaranteed support or security response timetable; do not infer one from inherited upstream documentation.

## Reporting a vulnerability

Do not post credentials, private configuration, personal prompts or exploit details in a public issue. Arrange a private reporting channel with the [repository maintainer](https://github.com/rzgrozt) for AndroClaw-specific issues. GitHub private vulnerability reporting was not enabled on this repository when this policy was updated on 2026-12-01; this document does not promise an available private advisory form.

A useful private report identifies the affected app/source version, device/Android version, trust boundary, reproduction and impact. Runtime/library issues may also require responsible upstream reporting to [OpenClaw](https://github.com/openclaw/openclaw/security/policy) or [Termux](https://github.com/termux/termux-app/security/policy). Issues in how AndroClaw integrates those components remain relevant to this repository.

## Current architecture

The standalone APK runs its runtime under its own Android app UID and private storage. It does not require a separate `/data/data/com.termux` application sandbox. Android's per-app isolation and SELinux continue to apply; the app does not require root.

- Privileged WebView bridges are restricted to trusted bundled content. External pages and generated HTML must not receive them.
- The Gateway is authenticated and loopback-bound. The native observer is restricted to read/subscription operations and never grants tool approval.
- Android Keystore protects the native device identity. Credentials and private signing material must not enter logs, tracked files or CI artifacts.
- Tool execution remains guarded. Android isolation does not make model-selected commands harmless or prevent authorized tools from accessing data/services deliberately granted to the app.
- Scoped file access and archive validation retain filesystem confinement and path/link checks. UI path filtering does not replace backend authorization.
- Downloaded runtime admission and APK signing are separate trust mechanisms. Preserve pinned runtime verification and the existing APK update certificate.

The app retains target SDK 28 for its current private-runtime execution strategy; changing it requires separate compatibility/security work. App version 0.2 does not admit a newer OpenClaw or Node engine.

## Verification limits

Published signature/checksum verification is not a full security audit. Physical/OEM, personal-provider and remaining Android acceptance limits are in [TEST-REPORT.md](docs/androclaw/TEST-REPORT.md) and [UI-CAPABILITIES.md](docs/androclaw/UI-CAPABILITIES.md). Rooted-device or operating-system compromise is not addressed by the app's private-storage guarantees.
