# Contributing to AndroClaw

The current app release is [0.2](https://github.com/rzgrozt/AndroClaw/releases/tag/v0.2). Start with the [documentation index](docs/androclaw/README.md), [current backlog](docs/androclaw/BACKLOG.md) and [verification report](docs/androclaw/TEST-REPORT.md).

## Repository workflow

1. Fork [rzgrozt/AndroClaw](https://github.com/rzgrozt/AndroClaw), clone it and create a focused branch from `main`.
2. Keep UI work, runtime changes and engine admission separate. Use a `codex/` branch prefix for Codex-created work.
3. Make the smallest coherent change and run checks appropriate to it.
4. Use descriptive atomic commits. Existing history uses prefixes such as `fix(ui):`, `test(ui):`, `docs(ui):` and `release:`.
5. Open a pull request against `main` describing the behavior change, validation and material limits.

Do not commit credentials, private signing files, personal provider data, backups, scratch logs or test artifacts. Do not rewrite inherited history or replace release signing identity.

## Development setup

Use JDK 21, Node.js 24, Android SDK 36, Build Tools 36.0.0 and NDK `28.2.13676358`.

```sh
git clone https://github.com/rzgrozt/AndroClaw.git
cd AndroClaw/android/www
npm ci
npm run lint
npm run build
cd ../..
node --test tests/androclaw/*.test.mjs tests/androclaw/*.test.cjs
cd android
./gradlew --no-daemon detekt ktlintCheck testDebugUnitTest assembleDebug
```

Gradle bundles the production UI automatically. Edit `android/www/src/`, not generated JavaScript/CSS in APK assets. See the [Android guide](android/README.md) for output paths and the [UI guide](docs/androclaw/UI-DEVELOPMENT.md) for the dev-only showcase.

The optional pre-commit hook can be enabled with `git config core.hooksPath .githooks`; inspect the hook and install its required tools before enabling it. It is a convenience, not a substitute for appropriate CI results.

## Architecture and trust boundaries

- Keep Kotlin, React/TypeScript/Vite and the existing official Gateway transport.
- OpenClaw remains authoritative for conversations, agents, files, memory, tools and schedules.
- Separate presenters from typed services/controllers. Cancel hidden resource reads and protect against stale responses; preserve active conversation delivery and bounded drafts.
- Retain trusted WebView origins, loopback restrictions, guarded execution and Android private storage.
- Never expose privileged bridges to external/generated HTML or normalize permanent execution grants.
- Keep runtime/Node updates behind the separate [engine admission process](docs/androclaw/MAINTENANCE.md).

## Testing and documentation

Use broad behavioral/protocol coverage and actual APK journeys for the affected flow. Keep fixture-backed browser previews, actual engine/emulator behavior and personal cloud-provider inference clearly separate. Do not label a failed or canceled gate as passed, or reuse old evidence as a new result.

GitHub Actions provides build/browser checks and explicitly requested emulator suites. Local builds are also supported; 0.2 was built locally at the user's request. Do not start an emulator just for a documentation-only change.

Update current guides, release notes and relevant capability/verification records with product changes. Keep earlier reports and evidence explicitly historical. App release numbers, Node versions and OpenClaw engine pins are different version domains; do not replace them indiscriminately.

## Other components

The repository retains inherited CLI/Termux scripts. Their references live in [README.upstream.md](README.upstream.md) and the labeled language guides. Runtime script changes must retain Termux path handling, Bionic/glibc boundaries, non-root behavior and idempotency.

Report app bugs in [this repository](https://github.com/rzgrozt/AndroClaw/issues). Include app version, device/Android version, provider/model names and a reproducible action; exclude secrets and personal prompts. See [SECURITY.md](SECURITY.md) for security reporting and [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) for community expectations.

Contributions retain the [MIT license](LICENSE) and applicable third-party notices.
