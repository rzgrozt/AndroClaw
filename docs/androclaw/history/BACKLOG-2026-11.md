> Historical implementation record. Statements about current work, percentages,
> unreleased features and pending checks describe the checkpoint when written.
> For AndroClaw 0.2, see the [current documentation](../README.md).

# AndroClaw delivery backlog

Goal source: user attachment goal-objective.md (2026-11-27). Completion requires an installable signed APK and actual Android runtime evidence. Unchecked items are not complete.

## Milestone 1 — foundation and runtime

- [x] Import AidanPark/openclaw-android without changing NeuroFlow.
- [x] Inspect Kotlin runtime, React UI, bridge, bootstrap, patches and tests.
- [x] Identify latest engine (2026.11.10) and supported Node ranges (>=24.16.0 <25 || >=26.1.0).
- [x] Build and run baseline; execute upstream tests (latest full suite: 2,038 passed).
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
- Emulator: API 36 x86_64. Automatic x86 bootstrap is implemented with a pinned digest. Native Node, filesystem, native add-on libc and child-process fixtures pass under the real app UID. Managed baseline engine setup and authentication are verified; clean-release setup and failure recovery still need acceptance.
- Issues #148 (archive hardlinks), #150 (old version pin), #153 (schema migration and group-writable Android ancestor) are investigated; all require execution evidence.

## Current implementation checkpoint (2026-11-28)

Implemented but not yet fully accepted end-to-end: service-owned lifecycle supervision; trusted APK WebView origin; four product destinations; official signed Gateway client with reconnect/stream projection; graphical provider APIs and OAuth wizard; sessions/history/chat controls; cron management and live approval events; canonical memory/identity editing and search; light/dark/system styles; managed consumer onboarding. Broad acceptance items above remain unchecked until their complete required behavior is verified.

Next runtime gate: clean-install and interrupted/failure setup checks, then admit the latest engine only after Android compatibility and migration checks. Notifications and preferences are implemented experimentally; reliable delivery/deep-link acceptance is pending. Missing product work includes provider disconnect, fuller agents/skills/dreaming views, encrypted backup/restore and compatibility-aware update UI. Native dictation integration is implemented; successful audio recognition still needs suitable service/device testing, and text-to-speech remains pending.

Runtime acceptance evidence now includes real managed setup completion, authenticated protocol-4 WebView and official-client reads, healthy service reporting, screen-off/background health, and owned-process crash recovery in about 24 seconds. Network interruption, reboot, forced Doze and physical-device behavior remain unverified. See TEST-REPORT.md and evidence/2026-11-28-runtime-recovery.json.

## Completed conversation/input submilestone — 2026-11-28

- [x] Native file/photo picker with bounded private-cache import; selected-image preview and attachment removal.
- [x] Independent text/attachment drafts per session; accepted sends clear only the outgoing draft; uncertain sends retain their per-session idempotency key during this UI lifetime.
- [x] Native Android dictation launch/cancel and offline preference; no new microphone/storage permissions.
- [x] Canonical media delivery and attachment-only message rendering, including live transcript subscription.
- [x] Restore active run and pending command approvals after WebView reconnect; inline approval controls and Activity badge.
- [x] Canonical fork-based retry/regenerate with guarded permission enforcement, preserved original transcript, and actual Allow once/Deny/Stop emulator checks.
- [x] Full 2,030 native tests, five conversation projection tests, frontend lint/build, and two actual APK integration scenarios passed; evidence recorded in TEST-REPORT.md.

Current overall estimate communicated to the user: **about 61%**, a rough scope estimate rather than a measured acceptance percentage. Include the current estimate in frequent meaningful progress updates and after every finished submilestone. The broad product/delivery milestones above remain incomplete.

Next product submilestone: native assistant notifications, relevant deep links, quiet hours and granular preferences. Then prioritize encrypted backups/restoration and compatibility-aware updates, while continuing the remaining runtime and release acceptance gates.

## Glass interface submilestone — 2026-11-29

The shared React interface now covers Assistant, Activity, Mind, Settings, onboarding, providers, sheets, confirmations, and appearance preferences. API 36 emulator checks cover native Back, draft preservation, keyboard layout, dark/light appearance, and 320dp/768dp widths. See GLASS-TEST-REPORT.md. This improves the interface milestone; it does not close the broader runtime, backup, update, cloud-account, and physical-device acceptance gates.

## Remaining-feature resumption — unreleased

- [x] Portable authenticated backup envelope and eight independent/tamper/bounds unit tests (`30a31a3`). Full export/restore remains in progress; see BACKUP-DESIGN.md.
- [x] Native recovery from foreground and background Chromium renderer loss, verified by real CDP crash injection without changing the app PID or Gateway restart count.
- [x] API 36 notification approval/reply/category/quiet-hours/stored-task and cold UI handoff scenario (seven actual checks). Discovery, critical-failure, older-Android and physical-device notification gates remain pending.
- [x] Validate canonical backup manifests and archive headers with bounded native parsing (`dba2ef9`; 13 focused tests).
- [x] Extract authenticated archives into private staging with confined paths/links (`4d75099`; seven extraction tests).
- [x] Add version-scoped configuration/session/SQLite path migration without rewriting transcripts (`bf36cca`; five Node fixture tests, also passed under the Android Node 24.21.0 adapter).
- [ ] Finish quiesced snapshot export, controller integration, system document pickers, transactional replacement, and the matching glass Settings experience; verify an actual Android round trip.

## Execution preference — 2026-11-29

Builds and automated tests run on GitHub-hosted Actions runners from this point forward, per the user’s instruction. The local task-owned emulator, fixture server, Gradle daemon and Kotlin compiler daemon were stopped. Development stays on `codex/androclaw`; `main` and the published 0.1.2 release remain the testing baseline until the next feature passes its acceptance gates. Overall estimate remains about 60%.

Backup orchestration, system pickers, a verified preview/confirmation path, and matching Settings UI are implemented in development. Cloud build/regression and actual picker/state-round-trip acceptance are next. CI evidence must come from the current run; historical committed evidence is not uploaded as fresh results.

Keep execution token-efficient: inspect concise CI status and failure excerpts; load images only for necessary visual acceptance.

## Cloud clean-install milestone — 2026-11-29

- [x] Fresh API 36 x86_64 emulator: graphical bootstrap, all seven managed engine stages, custom-provider discovery/live verification, personalization, and automatic operational Assistant. No terminal setup or personal provider credentials. Evidence: `../evidence/2026-11-29-cloud-installation.json`.
- [x] GitHub-hosted full native regression: 2,093 passed; zero failures/errors/skips. Source: `0a171d1`, run `46276980861`.
- [ ] Resolve the cloud conversation tool-final-response timeout. The approval and reload-recovery checks passed; backup acceptance was not reached in this run. Diagnostic retry runs independent device scenarios and native ABI fixtures.

Current overall estimate: about 61%. Interrupted setup, resource/network failure recovery, backup round trips, safe updates, and physical-device/cloud-account gates remain open.

Saved-credential removal is implemented for the main assistant using owner-bound `models.authLogout`, explicit saved profile IDs or API-key selection, canonical status refresh, and the shared confirmation sheet. Endpoint/model choices remain configured; external credential sources are reported truthfully. Validation is pending on a separate CI branch. Contract source: OpenClaw v2026.10.2 gateway schema and Control UI profile-actions controller.
