# AndroClaw delivery backlog

Goal source: user attachment goal-objective.md (2026-11-27). Completion requires an installable signed APK and actual Android runtime evidence. Unchecked items are not complete.

## Milestone 1 — foundation and runtime
- [x] Import AidanPark/openclaw-android without changing NeuroFlow.
- [x] Inspect Kotlin runtime, React UI, bridge, bootstrap, patches and tests.
- [x] Identify latest engine (2026.11.10) and supported Node ranges (>=24.16.0 <25 || >=26.1.0).
- [ ] Build and run baseline; execute upstream tests.
- [ ] Validate latest engine on Android; repair hardlink and temp-ancestor compatibility without weakening unrelated host boundaries.
- [ ] Pin and verify install artifacts and preserve upstream licenses.
- [ ] Service-owned Gateway supervisor, health, recovery, network changes, boot preferences and diagnostics.

## Milestone 2 — product
- [ ] Four destinations: Assistant, Activity, Mind, Settings; coherent light/dark/system design and accessibility.
- [ ] Consumer onboarding: genuine installation state, recovery, graphical verified providers, personalization, automatic start.
- [ ] Official Gateway protocol: authentication, reconnect, streaming, history, sessions, attachments, model selection, cancellation, tool events, approvals.
- [ ] Providers: Codex OAuth (official), OpenAI, Gemini, Groq, OpenRouter, Anthropic, Ollama and custom endpoints; discovery, testing, defaults/fallbacks, disconnect and expiration.
- [ ] Activity: actual runs, schedules/cron, heartbeat, results, failures, approvals and supported controls.
- [ ] Mind: canonical OpenClaw files, memories, search, identity, agents, skills and supported consolidation activity.
- [ ] Native notifications, deep links, quiet hours, voice input/output, share and file/photo selection.
- [ ] Privacy/permission controls, secret redaction, trusted WebView origin, encrypted backup/restore, export.
- [ ] Safe engine update, pre-update backup, migration, rollback and compatibility reporting.

## Milestone 3 — verification and delivery
- [ ] Automated protocol, supervisor, security, provider, backup and compatibility tests.
- [ ] Android clean/interrupted/recovered setup, low storage, network failures.
- [ ] Android streaming, persistence, tools, approvals and schedules (isolated deterministic test provider).
- [ ] Android background, screen-off, recreation, process kill/recovery, network and reboot.
- [ ] Actual light/dark, small/large screen, keyboard, accessibility and screenshot review.
- [ ] Real provider E2E if user supplies authorized credentials; otherwise explicitly report blocker.
- [ ] Signed sideload APK in output/, source, atomic commits, installation/architecture/update docs, screenshots, actual test report and known limitations.

## Decisions and evidence
- Keep Kotlin + React and reuse verified bootstrap, managed install and terminal infrastructure.
- Keep targetSdk 28 while executing downloaded private runtime binaries; minSdk 24. No Play distribution required.
- Current upstream pins OpenClaw 2026.10.2 / Node 24.21.0. Latest stable investigation: 2026.11.10 / Node 24.21.0 is within declared engine range, but is not yet verified on Android.
- Emulator available: API 36 x86_64. Upstream bootstrap/runtime currently arm64-only; emulator runtime support must be resolved, not faked.
- Issues #148 (archive hardlinks), #150 (old version pin), #153 (schema migration and group-writable Android ancestor) are investigated; all require execution evidence.
