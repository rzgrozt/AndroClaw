> Historical implementation record. Statements about current work, percentages,
> unreleased features and pending checks describe the checkpoint when written.
> For AndroClaw 0.2, see the [current documentation](../README.md).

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

1. Refactor UI within the existing runtime/API boundaries; retain independent
   scenario evidence. Existing backend issues are outside this workflow.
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

## Scope correction and current frontend work

The user clarified that this workflow is exclusively UI refactoring, with only
minimal necessary supporting fixes. An attempted backup implementation change
was reverted completely in `0a16ff9`, `1842146`, and `5e6cd29`; its cloud run was
cancelled. Preserve the starting backend without admitting new runtime features.
The hash-URL changes in the two existing Android test fixtures only allow UI
navigation on the same exact trusted application page.

Frontend work now introduces a typed assistant service, bounded text-only draft
persistence, and a searchable model sheet that works before a first message.
These use existing canonical methods and preserve guarded branching. They are
awaiting fresh cloud verification; no new acceptance result is claimed here.

The shell, global nested Settings, scoped Workspace resources, hidden-resource
cancellation, grouped/searchable history, shared safe message rendering,
controlled scrolling and readable Mind editor are implemented. Assistant and
Mind have separate feature controllers. The development-only Vite lab has typed
Gateway/native fixtures and an independent browser job. The first frontend
checkpoint (`7154886`, run `46282520328`) passed full source/native checks and
APK assembly. Later checkpoints found and repaired route/showcase lint, native
fixture typing and controller-ref ownership issues. Browser journeys reached
the approval check before exposing an ambiguous selector for hidden/visible
copies; the selector now scopes to Activity. Fresh verification is still pending.

Estimated overall UI-refactor progress communicated to the user: about 45%, an
engineering scope estimate, not an acceptance rate. Update it at meaningful
milestones. Continue with Activity/provider/onboarding separation, shared design
controls and execution presentation, legacy-panel consolidation, supported
Workspace refinements and final cloud/visual acceptance. Native implementation
files are byte-unchanged from the starting HEAD.

## Workspace and controller checkpoint — 2026-11-30

Estimated overall progress is about 60–65%; implementation and acceptance remain
separate. Activity, providers, onboarding and Settings now have feature
controllers. Shared skills show canonical eligibility and capability-gated global
preferences. Wide Assistant layouts retain a history sidebar; message commands
use contextual disclosure and bounded syntax highlighting.

Run `46309424213` (`53778d4`) passed the frontend/browser job, native checks and
APK assembly. Its graphical install, provider fixture, attachment/dictation/input
journey and UI-refactor journey passed. Conversation acceptance failed its strict
real echo-result assertion (a denied tool result was saved); layout capture hit
Node's screenshot buffer. Neither is counted as accepted. The next checkpoint
retains the echo assertion, records approval resolution/timing metadata without
credentials, checks the decision button is enabled, removes a redundant capture
and increases the large-layout screenshot buffer.

Workspace now calls the pinned engine's existing `agents.workspace.list/get`
contracts, with scoped folders, URL restoration, pagination, source/readable text
and safe raster previews. Unsupported engines retain canonical assistant-file
browsing; advertised method failures remain explicit, with a user-selected
assistant-files alternative. No native implementation or runtime version changed.
These latest changes await GitHub Actions verification.

## Supported capability UI checkpoint — 2026-11-30

Estimated overall progress is about 70%; acceptance remains incomplete. Activity
now edits canonical schedules with explicit recurrence/timezone review and shows
recorded completions, actual timestamps/duration and conversation references.
Mind has canonical assistant creation/configuration, model selection, memory and
workspace handoff, and guarded per-agent conversation creation. Workspace has
channel-account status/controls and local browser status/tab metadata. These
features use existing pinned APIs; no backend implementation was added.

Source `886edd2`, run `46313727966`, passed the complete frontend/browser gate and
assembled the APK. Two of the native tests failed because they inspected
onboarding only in its former presenter file. Their contract now follows the
controller, still rejects terminal access, and still permits only SETUP runs.
All other native source-contract restrictions remain in place. This migration is
a test-only supporting change; the Kotlin runtime implementation is untouched.

The next cloud checkpoint includes broad recurrence/service contracts and
journeys through schedules, assistant management, connections and browser states.
Browser status is an observation, not evidence that Chromium works on Android.
No generated page is executed in the privileged WebView. External browser
intents are not represented as agent-browser integration.

## Verification/refinement milestone

Estimated overall progress is about 80%. Source `071d84b` passed eleven expanded
browser journeys, Kotlin checks, all 2,094 native tests and APK assembly. The
cloud emulator is running the actual fresh-install and integration suite.
Remaining work is concentrated on that acceptance, targeted visual review,
final artifact provenance and documentation. Later minimal frontend refinements
clear a closed task deep-link target, initialize optional syntax grammars lazily
with plain-text recovery, and disclose completed tool output without parsing
hidden Markdown. They require a final source checkpoint before delivery.

## Canonical Android UI acceptance milestone

Estimated overall progress is about 85%. Source `d16dd6c` passed all eleven
actual-Gateway UI-refactor checks, input and lifecycle journeys, all ten
small/tablet destination layouts, thirteen browser checks and 2,094 native tests.
The overall run remains failed for restored tool execution and a confirmation
exit timing assertion. Preserve these failures; do not weaken the echo check.

The scope audit identified supported heartbeat event/control APIs and declared
skill-dependency installers. Their frontend surfaces are now wired to the pinned
contracts with actual state/acknowledgements, confirmation and shared pending
operation ownership. No backend implementation or runtime version changed.
Additional broad checks cover real assistant creation/configuration, ordinary
execution before recovery, active-page overlay ownership and landscape rail.
These changes await the next GitHub Actions checkpoint.

## Final integration checkpoint and remaining acceptance

Estimated overall progress is about 90%. Source `ea538bd` passed fifteen browser
checks, 2,094 native tests, fresh setup/provider verification, ordinary and
restored real command execution, all input/lifecycle checks and the complete
glass journey. The full Android run failed assistant roster refresh after
canonical creation and the inherited portrait lock in landscape. Bounded roster
convergence, consistent configured names and a minimal UI manifest correction
are now implemented and require a new checkpoint. No Kotlin/runtime code changed.

Actual method inventory also disproved the earlier assumption that consolidation
status/history was unavailable. Official pinned doctor/diary handlers were
inspected, and Mind now exposes their read-only scoped configuration/records.
The added existing notification/provider-removal journeys, current UI corrections
and consolidation view await cloud acceptance, followed by selected actual
screenshot review and final artifact/report delivery.

Source `f97e794`, run `46612045166`, now passes all sixteen browser journeys,
2,094 native tests, Kotlin checks and APK assembly. Overall progress is estimated
at 92%. The current device gate includes actual rotation, consolidation reads,
assistant mutation, native notification routes and provider removal. It remains
in progress. Final APK provenance and selected screenshots must follow its result.

## User-directed 0.2 publication

The user requested ending cloud Android operations and releasing 0.2 without
waiting for the remaining device gate. Run `46617394616` was canceled. Its
frontend/browser/native/APK checks passed; the remaining corrected device
acceptance is waived for publication, not declared successful. The user subsequently authorized a local build and publication. The release
APK is built and signed locally with the existing release key to preserve
update identity, without another emulator run.
