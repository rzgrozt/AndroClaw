# Product transformation roadmap

This roadmap tracks the 2026-11-29 architecture brief against development branch
`codex/androclaw`. The reference commit is `87a8f85`; the initial inspected HEAD
is `367119c`. It does not replace historical test reports with new claims.

## Verified starting point

The product entry point is `product/ProductApp.tsx`. Assistant, Activity, Mind,
and Settings remain mounted. The authenticated official Gateway client owns
connection epochs, capability discovery, event projection, and reconnection.
Canonical sessions, schedules, agents, memory files, and provider configuration
belong to OpenClaw. The Kotlin foreground service owns the runtime. Native
terminal, trusted app origins, approval boundaries, and installation identity
must survive every migration.

Newer development work includes private encrypted backup/restore, notification
handoff and renderer recovery, and scoped provider credential removal. Preserve
these capabilities rather than reverting to the brief's older baseline.

Cloud run `46279370730` built the APK and passed source/native checks, fresh
installation, custom fixture provider setup, conversation streaming, approvals,
reload recovery, regeneration, Stop, and Android migration fixtures. Backup
export failed in engine verification. Two older fixtures rejected the trusted
app URL because navigation appended a hash. Provider removal still needs device
acceptance. Run `46279905392` passed build checks for `43ddbd2`; it did not run
an emulator. These are baseline results, not acceptance of future edits.

## Architecture and migration

1. Repair existing acceptance blockers; retain independent scenario evidence.
2. Introduce typed feature services and explicit state ownership incrementally.
   Start with assistant delivery, guarded branching, drafts, and model selection.
   Keep the official transport and native identity lifecycle intact.
3. Establish typed nested hash navigation and a shell with Assistant, Activity,
   Mind, Workspace, plus global Settings. Keep persistent conversation state
   independent of destination rendering; suspend hidden resource requests.
4. Extend semantic tokens and reusable controls; create a development-only Vite
   showcase with typed Gateway/native fixtures, never production fallbacks.
5. Refine Assistant history, composer, model picker, safe message rendering,
   execution presentation and scrolling. Improve scheduling, canonical memory
   personalization, provider lifecycle and recoverable onboarding.
6. Integrate scoped files/artifacts, actual skill/agent management and advertised
   integrations. Inspect engine/browser contracts before exposing controls.
   Isolate retained legacy diagnostics/tools/storage behind coherent adapters.
7. Complete broad cloud acceptance, necessary visual review, documentation, and
   an installable artifact. Release signing requires the existing private key;
   never generate a replacement identity or upload credentials to CI.

Each step depends on the preceding ownership/security boundaries, but independent
feature work can proceed while cloud verification runs. Use meaningful atomic
commits. No local builds, automated test execution, or emulator operations.

## Acceptance and regression risks

- Delivery: preserve idempotency, session/run ownership, guarded forks, canonical
  transcript recovery, attachment bounds and draft preservation after errors.
- State: bound persisted text, never persist attachment contents or credentials;
  clear scoped state after restore and protect against stale asynchronous reads.
- Navigation: validate deep links; Back closes overlays before destinations;
  notification taps never approve operations. Preserve keyboard-safe composition.
- Resources: distinguish failed/offline/unavailable from empty; only advertise
  operations the admitted Gateway supports. Prevent duplicate mutations.
- Workspace: preserve scoped native access, symlink/traversal checks and isolated
  unprivileged viewing. Never execute generated content in the privileged WebView.
- Compatibility: keep package/signing identity, preferences and canonical data.
  Latest-engine admission and safe updates require separate migration evidence.
- Verification: broad domain/protocol tests and actual APK journeys on GitHub
  Actions, concise job/artifact summaries, screenshots only when visual acceptance
  requires them. Do not count fixture inference as personal cloud-provider access.

## Remaining external gates

Physical ARM64/OEM behavior, personal OAuth and real cloud inference, suitable
speech service testing, full TalkBack acceptance and production release signing
are not implied by x86_64 fixture-backed cloud results. Document exact blockers
when reached. Overall goal remains active until the brief's deliverables are met.
