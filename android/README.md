# AndroClaw 0.2 Android developer guide

The current app is a Kotlin Android host with a React/TypeScript/Vite UI, an embedded private OpenClaw runtime and native terminal infrastructure. The signed 0.2 APK is 9,904,581 bytes (approximately 9.9 MB); runtime components are downloaded during setup.

## Application and runtime versions

| Item | Current value |
| --- | --- |
| App version / code | `0.2` / `200` |
| Release application ID | `com.androclaw.android` |
| Debug application ID | `com.androclaw.android.debug` |
| Android minimum / target / compile SDK | `24` / `28` / `36` |
| Native ABIs | ARM64 and x86_64 |
| Selected engine / Node | OpenClaw `2026.10.2` / Node `24.21.0` |

The app version and selected engine version are independent. The existing runtime, private storage, trusted origin and signing identity are retained. The UI supports landscape after removal of the inherited portrait lock.

## Build

Install JDK 21, Node.js 24, SDK platform 36, Build Tools 36.0.0 and NDK `28.2.13676358`.

From the repository root:

```sh
cd android/www
npm ci
npm run lint
cd ..
./gradlew --no-daemon detekt ktlintCheck testDebugUnitTest assembleDebug
```

Output: `app/build/outputs/apk/debug/app-debug.apk`. Gradle runs the frontend production build and copies it to `app/src/main/assets/www/`; this directory contains generated React assets, not a separate vanilla-JavaScript fallback UI. Make UI changes under `www/src/` and regenerate assets through the build.

For an official signed APK, configure the existing release key in ignored `local.properties`, then run `./gradlew --no-daemon assembleRelease`. See [release maintenance](../docs/androclaw/RELEASING.md). Never generate a replacement production key or upload private signing material to CI.

## Architecture and source map

```text
android/
├── app/src/main/java/com/openclaw/android/   Kotlin host, service, bridges and security
├── app/src/main/assets/www/                 Generated bundled React UI and notices
├── www/src/app/                             Shell, typed hash routes and page activity
├── www/src/features/                        Feature presenters, controllers and services
├── www/src/state/                           Drafts and current-owner resource projections
├── www/src/lib/                             Gateway/native integration and shared policies
├── www/src/product/                         Retained presenters and shared controls
├── www/src/styles/design/                   Tokens, typography, themes and responsive CSS
├── www/src/development/                     Dev-only fixtures and UI showcase
├── terminal-emulator/                       Terminal emulation
└── terminal-view/                           Native terminal rendering
```

The primary destinations are Assistant, Activity, Mind and Workspace. Settings is global. Hash routes carry canonical session/job/approval IDs and scoped Workspace targets. OpenClaw owns transcripts, agents, memory, files, schedules and relevant configuration; the frontend must not create competing databases.

Native bridges remain limited to trusted packaged content. Gateway access is authenticated and loopback-only. Generated HTML is shown as text, never executed in the privileged WebView. The manifest target SDK reflects the existing private-runtime execution strategy; changing it requires separate compatibility work.

## Development and verification

- [Feature ownership and lifecycle](../docs/androclaw/UI-ARCHITECTURE.md)
- [Live component showcase and broad QA](../docs/androclaw/UI-DEVELOPMENT.md)
- [Current verification report](../docs/androclaw/TEST-REPORT.md)
- [Capabilities and actual limitations](../docs/androclaw/UI-CAPABILITIES.md)

The 0.2 application checkpoint passed 16 broad browser checks and 2,094 native tests. Final corrected Android acceptance was canceled at the user's request; the signed release was built and verified locally. Do not claim physical-device or signed-release interaction acceptance from debug-emulator fixtures.

## Licenses

AndroClaw is MIT licensed; see [LICENSE](../LICENSE). Terminal libraries retain their Apache-2.0 `LICENSE` and `NOTICE` files. Third-party UI notices are bundled under `app/src/main/assets/www/licenses/`.
