<p align="center">
  <img src="docs/androclaw/readme/hero.svg" alt="AndroClaw — Your assistant. At home on Android." width="100%">
</p>

<p align="center">
  <a href="https://github.com/rzgrozt/AndroClaw/releases/tag/v0.2"><img alt="Version 0.2 — testing preview" src="https://img.shields.io/badge/0.2-testing_preview-096F68?style=flat-square"></a>
  <img alt="Android 7.0 and newer" src="https://img.shields.io/badge/Android-7.0%2B-2E7777?style=flat-square">
  <img alt="ARM64 and x86_64" src="https://img.shields.io/badge/CPU-ARM64_%C2%B7_x86__64-526A75?style=flat-square">
  <a href="LICENSE"><img alt="MIT license" src="https://img.shields.io/badge/License-MIT-526A75?style=flat-square"></a>
</p>

<p align="center">
  <strong>A personal AI workspace, hosted on your Android phone.</strong><br>
  Conversations, memory, tools, and schedules — with OpenClaw doing the thinking behind the scenes.
</p>

<p align="center">
  <a href="https://github.com/rzgrozt/AndroClaw/releases/download/v0.2/AndroClaw-0.2.apk"><strong>Download the 0.2 APK</strong></a>
  &nbsp; · &nbsp;
  <a href="docs/androclaw/DEVICE-TESTING.md">Device testing guide</a>
  &nbsp; · &nbsp;
  <a href="https://github.com/rzgrozt/AndroClaw/issues">Feedback & issues</a>
</p>

---

## Your own space to think

AndroClaw brings an on-device OpenClaw runtime into a focused Android app. There is no separate Termux application to install, no application-specific cloud account, and no shell command required for normal onboarding.

**0.1.2 is an early testing release.** The core app has been built and exercised in an Android emulator. Physical-device compatibility, provider authorization, and several advanced features still need verification. This is a starting point you can install and explore, with the unfinished areas called out below.

## A look inside

<p align="center">
  <img src="docs/androclaw/readme/ui-refactor/assistant-dark.png" alt="Assistant with floating glass controls in dark appearance" width="31%">
  &nbsp;&nbsp;
  <img src="docs/androclaw/readme/ui-refactor/mind-dark.png" alt="Mind with canonical workspace files and installed skills" width="31%">
  &nbsp;&nbsp;
  <img src="docs/androclaw/readme/ui-refactor/settings-light.png" alt="Grouped Settings in the light glass appearance" width="31%">
</p>

<p align="center"><sub>Actual cloud Android UI captures · source f97e794 · isolated test workspace; see screenshot provenance</sub></p>

<details>
<summary>Earlier setup & provider captures (0.1.2)</summary>
<p align="center">
  <img src="docs/androclaw/readme/welcome.png" alt="0.1.2 signed release welcome and setup requirements" width="31%">
  &nbsp;&nbsp;
  <img src="docs/androclaw/readme/provider-picker.png" alt="Provider cards in the redesigned connection step" width="31%">
</p>
</details>

## Four places, one assistant

| | Your space |
| :-- | :-- |
| **Assistant** | Streaming conversations, Markdown and code, history, model selection, files/photos, copy/share, Stop, retry/regenerate, and contextual command approvals. |
| **Activity** | Actual execution events, pending decisions, graphical cron schedules, and stored task results. |
| **Mind** | OpenClaw's memory and identity files: inspect, search, edit, export, and clear supported information. |
| **Workspace** | Scoped files and outputs, installed skills, channel connections, and actual local browser availability. |

**Settings is globally accessible**, with providers, appearance, voice/notifications, runtime, storage, diagnostics, and advanced tools.

Layered glass surfaces, an ambient navy or opal canvas, and spring motion give each destination the same visual language. Light, dark, and system appearance are available, with explicit reduced-motion and reduced-transparency preferences.

## What you can try today

- **Settle in without a terminal.** Follow graphical preparation, provider setup, and optional personalization.
- **Carry a conversation across interruptions.** History stays in OpenClaw; reconnect restores the current run and pending approvals.
- **Bring a file or a photo.** Use Android's picker, review a preview, remove a selection, and keep separate drafts for different conversations.
- **Stay in control of tools.** Review a command and choose Allow once or Deny. Regenerate creates a guarded conversation branch and preserves the original.
- **Let the phone host the assistant.** A foreground service owns the Gateway, checks its health, and recovers from crashes with restart backoff.
- **Use the Android speech service.** Dictation fills a draft for you to review and send. Service availability and offline recognition vary by device.

### New in 0.2

- Four primary destinations, global Settings, adaptive navigation/history, persistent bounded drafts, and searchable models.
- Canonical routines, specialized assistants, memory consolidation status/diary, scoped Workspace resources, skill controls, and channel/browser state.
- The [0.2 release notes](docs/androclaw/RELEASE-0.2.md) distinguish completed checks from the cloud Android acceptance stopped at the user’s request.

### Previously in 0.1.2

- **A shared glass interface.** Floating navigation, conversation controls, focused settings, workspace cards, sheets, and onboarding use one set of design tokens and locally bundled Lucide icons.
- **Motion with purpose.** Spring selection indicators, destination transitions, and sheet entrances honor system and app reduced-motion preferences. Large scrolling lists avoid stacked blur.
- **Safer navigation.** Android Back closes the current sheet or confirmation first. Unsaved memory edits ask before discarding; conversation drafts survive destination changes.
- **Focused setup.** Provider choice, authentication, model discovery, and exact-model verification retain the repaired 0.1.1 flow. Installation continues to show genuine stages and measured download progress.

The [redesign test report](docs/androclaw/GLASS-TEST-REPORT.md) records automated tests, actual APK scenarios, screen-size checks, and remaining verification limits. The [design system](docs/androclaw/DESIGN-SYSTEM.md) documents materials, motion, and research sources.

### Models and providers

The graphical provider setup exposes OpenClaw's supported authentication and model interfaces: OpenAI/Codex subscription options where advertised, OpenAI API, Anthropic, Gemini, Groq, OpenRouter, Ollama, and custom compatible endpoints. It includes model discovery, connection testing, and default/fallback selection.

Availability, subscriptions, free tiers, quotas, and model costs belong to the provider. At the 0.1.1 checkpoint, all three advertised ChatGPT methods reached a real sign-in URL in the emulator; device-code display, browser handoff, and cancellation were checked. Invalid OpenAI credentials were rejected without marking the model connected. Completing a personal OAuth login and successful cloud-model inference remain **unverified**. Successful end-to-end model tests used an explicitly isolated local mock.

### Notifications are experimental

Native approval/reply posting, protected notification targets, category preferences, and quiet-hours controls are implemented. Background approval posting has been observed in the emulator, but the complete grouped-notification/deep-link test has not passed. Open conversations and Activity directly when an alert does not lead to the expected item.

## Install on your phone

1. Download [AndroClaw-0.2.apk](https://github.com/rzgrozt/AndroClaw/releases/download/v0.2/AndroClaw-0.2.apk).
2. Allow your browser or file manager to install the APK when Android asks.
3. Open **AndroClaw**, keep a reliable network connection available, and follow the setup screens.
4. Connect and test a provider you are authorized to use, then send a short message.
5. Explore the [physical-device checklist](docs/androclaw/DEVICE-TESTING.md) and [report what you find](https://github.com/rzgrozt/AndroClaw/issues/new?template=bug_report.yml).

**Requirements:** Android 7.0+, a 64-bit ARM64 or x86_64 environment, a reliable connection for first-run downloads, and at least 2 GB of free storage. The complete runtime is downloaded during setup. ARM64 phones are a target for this first manual testing round; emulator evidence comes from API 36 x86_64.

The release package is `com.androclaw.android`. Debug builds use a separate `.debug` application ID. Release assets include SHA-256 checksums and the signing-certificate fingerprint. Install subsequent official APKs over the existing app to retain its private data; uninstalling removes that data.

## Local hosting, clearly explained

**The engine and workspace live on the phone. Model inference depends on your provider.** A cloud model receives prompts and relevant context. A local model server, such as an Ollama instance you connect, performs inference on its own host.

- No AndroClaw account, proprietary backend, analytics, or advertising.
- Conversations, configuration, and workspaces use Android private app storage.
- The Gateway binds to loopback; privileged WebView bridges are restricted to bundled app content.
- The native Gateway identity is encrypted using Android Keystore.
- File selection uses scoped Android pickers. Dictation delegates to the chosen Android speech service.

OpenClaw tools can act on the workspace and use connected services. Review approvals and be deliberate about the credentials and data you give an early testing build.

## Current limits

| Area | 0.1.2 status |
| :-- | :-- |
| Core chat, attachments, approvals, reconnect | Implemented; deterministic emulator scenarios passed. |
| Background health and crash recovery | Tested with the UI backgrounded and screen off; Android/OEM restrictions still apply. |
| Notifications and deep links | Experimental; full scenario remains incomplete. |
| Speech, model vision, personal OAuth, ARM64/OEM behavior | Further device/provider verification needed. |
| Agent, skill, dreaming, and integration management | Basic surfaces exist; fuller management remains in development. |
| Encrypted backups and safe engine updates | Unfinished; avoid manual engine updates during initial testing. |

Unsent drafts currently survive session switching within the active UI, not process death. Retry may require reselecting files. Force-stop, Doze, and manufacturer battery controls can interrupt background work.

See the [verification record](docs/androclaw/TEST-REPORT.md), [backlog](docs/androclaw/BACKLOG.md), and [device testing guide](docs/androclaw/DEVICE-TESTING.md) for the exact scope and remaining work.

## Under the surface

```text
Android foreground service
    └── private runtime · Node.js · OpenClaw Gateway
                         ├── canonical sessions, memory, agents, tools, cron
                         └── authenticated Gateway protocol
                              ├── React + TypeScript conversation interface
                              └── native Android integrations
```

The product layer reuses OpenClaw rather than maintaining a second memory engine, scheduler, or conversation database. The current selected runtime is **OpenClaw 2026.10.2 / Node 24.21.0**. A newer engine candidate is isolated until Android compatibility and migration checks pass.

### Build from source

Version 0.2 contains the UI refactor with a separate
Workspace destination, global Settings, adaptive navigation/history, recoverable
text/model drafts, editable routines and specialized assistants. Scoped files,
skill preferences, channel accounts and browser status use existing engine APIs.
The development-only interactive showcase covers normal and unavailable states.
See the [frontend guide](docs/androclaw/UI-DEVELOPMENT.md),
[architecture](docs/androclaw/UI-ARCHITECTURE.md),
[capability inventory](docs/androclaw/UI-CAPABILITIES.md) and
[verification report](docs/androclaw/UI-TEST-REPORT.md). The
[acceptance audit](docs/androclaw/UI-ACCEPTANCE.md) separates verified behavior,
pending checks and platform limits. Builds and emulators run
on GitHub Actions. These changes are included in 0.2; the earlier 0.1.2 release remains available in the release history.

<details>
<summary>0.2 UI gallery — actual Android captures</summary>
<p align="center">
  <img src="docs/androclaw/readme/ui-refactor/assistant-dark.png" alt="Unreleased Assistant and four primary destinations" width="31%">
  <img src="docs/androclaw/readme/ui-refactor/workspace-light.png" alt="Unreleased scoped Workspace in light appearance" width="31%">
  <img src="docs/androclaw/readme/ui-refactor/settings-light.png" alt="Unreleased global Settings" width="31%">
</p>

Source `f97e794`, cloud Android emulator, isolated test workspace.
See all [major destinations and source provenance](docs/androclaw/UI-SCREENSHOTS.md).
Screenshots are separate from the full acceptance results in the verification report.
</details>

Use JDK 21, Node.js 24, Android SDK 36, and NDK `28.2.13676358`.

```bash
git clone https://github.com/rzgrozt/AndroClaw.git
cd AndroClaw/android/www
npm ci
npm run lint
cd ..
./gradlew testDebugUnitTest assembleDebug
```

The debug APK is written to `android/app/build/outputs/apk/debug/app-debug.apk`. Gradle builds and bundles the frontend automatically. Release signing uses local credentials excluded from Git; see [release maintenance](docs/androclaw/RELEASING.md).

## Built on good foundations

AndroClaw is based on [AidanPark/openclaw-android](https://github.com/AidanPark/openclaw-android) and powered by [OpenClaw](https://github.com/openclaw/openclaw). It preserves the embedded runtime, terminal infrastructure, applicable licenses, and upstream attribution while developing a separate Android product experience.

The [original upstream README](README.upstream.md) documents the inherited CLI and Termux workflows. For this app's installation and use, follow the AndroClaw instructions above.

[MIT license](LICENSE) · [OpenClaw documentation](https://docs.openclaw.ai/) · [Engine maintenance notes](docs/androclaw/MAINTENANCE.md)
