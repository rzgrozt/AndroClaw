> Historical source-bound UI checkpoints. Pending/active statements refer to
> the named checkpoint. See the [current verification](../TEST-REPORT.md).

# UI refactor verification

This report records the source-bound UI checkpoints behind published 0.2.
Use [TEST-REPORT.md](../TEST-REPORT.md) for the current summary and signed artifact.
Earlier debug versions and failed/pending statements below describe their named
checkpoint; they are not the current release version or an active background job.

## Release decision — 0.2

The user requested ending cloud Android operations and publishing 0.2 without
waiting. Run `46617394616` (`2f8a3a2`) was canceled at that request after its
frontend/browser/native/APK gates passed. The remaining corrected device gate
is waived for this release, **not recorded as passed**. The user subsequently requested building and publishing locally. The 0.2
release APK is built and signed locally with the existing release identity; no
new emulator is started. See [RELEASE-0.2.md](../RELEASE-0.2.md).

The local signed release build succeeded. APK package/version/code, non-debug
status, ARM64/x86_64 ABIs, packaged web assets and the unchanged 0.1.2 signing
certificate were verified. This artifact verification does not substitute for
the canceled Android interaction gate.

## Pre-version-bump application checkpoint — `f97e794`

[Run 46612045166](https://github.com/rzgrozt/AndroClaw/actions/runs/46612045166)
passed lint, broad protocol/domain tests, production compilation and fixture
isolation. All **16 browser checks** passed, including agent-name/identity
separation, canonical-shaped consolidation configuration and diary, declared
installer failure, scoped overlays, enlarged text and the 120-message transcript.
Kotlin checks, all **2,094 native tests in 152 suites** (zero failures/errors/skips)
and debug APK assembly passed. Android integration completed with failures;
the complete run is not accepted.

The actual device passed all seven ordinary/restored conversation checks, nine
input checks, three lifecycle checks and fifteen glass checks. The expanded UI
journey passed twelve assertions, including real agent creation/configuration,
guarded handoff, heartbeat and consolidation configuration/diary reads. It then
stopped in isolated-fixture cleanup: the engine reported that session deletion
was committed but a transcript archive export remained pending in SQLite. This
backend error is preserved separately; no engine patch is part of this refactor.

The remaining failures were harness assumptions: a 900px physical display
produced an 859px landscape WebView after Android insets; the reply test tapped
an older same-title alert for its preceding denied turn; and provider removal
expected a raw mock key where `config.get` correctly returns a redacted marker.
Corrections retain strict viewport/session assertions, isolate the reply fixture,
verify cancellation with live exact-model inference and use canonical credential
presence/removal without requiring secret disclosure. Cleanup failures are now
recorded separately so later UI checks can run. These test-only corrections
require another cloud checkpoint.

The source-matched APK is `0.1.2-DEBUG`, version code `102`, package
`com.androclaw.android.debug`, 12,145,639 bytes. SHA-256:
`ab7df1ac90924cd48903217f73fdef36672b4c3581419ec313f28c0b3d27b0bd`.
This is a debug build; production signing material was not supplied to CI.
[Structured acceptance evidence](../evidence/2026-12-01-ui-acceptance.json) records
the failed Android gate explicitly. The preceding source checkpoint and its
failures are retained below rather than counted as current-source acceptance.

Two actual `ea538bd` screenshots were reviewed: light Assistant and narrow
Workspace. Content and navigation were legible, with no clipping. Workspace
spent too much of its initial viewport on duplicated section descriptions;
`f97e794` removes that redundancy while retaining the accessible section heading.
Fresh Android captures are available. Landscape/notification/provider acceptance
remains pending on the corrected harness.

## Previous source checkpoint — `ea538bd`

[Run 46492497013](https://github.com/rzgrozt/AndroClaw/actions/runs/46492497013)
has passed frontend lint, domain/protocol checks, production compilation and
fixture isolation. All **15 broad browser checks** passed, including declared
installer failure, heartbeat controls, overlay visibility across route changes,
120-message transcripts and enlarged-text layouts. The full native XML evidence
contains **2,094 tests in 152 suites, zero failures/errors/skips**; Kotlin checks
and debug APK assembly passed. The Android job completed with two failures, so
the full run is not accepted.

Ordinary **and restored** guarded tool execution passed all seven conversation
checks, including actual echo output, streaming/persistence, guarded regeneration,
Deny and Stop. The earlier `approval-request-failed` did not reproduce; its cause
is not established by this successful run. Fresh installation/provider setup,
all nine input checks, all three lifecycle checks and all fifteen glass checks
passed. Real keyboard metrics showed a visible composer and bounded scroll area.

The expanded UI journey passed ten checks, including actual heartbeat status,
then timed out waiting for the newly created assistant card. Canonical creation
had succeeded. The frontend now waits for roster adoption before refreshing,
keeps an acknowledged save separate from refresh failure, and displays configured
names consistently instead of allowing identity decoration to mask them.
The landscape harness saw 477 CSS pixels instead of 900 because the inherited
manifest locked the Activity to portrait. A minimal UI configuration change
removes that lock, and the harness now explicitly rotates/restores the emulator.
Both corrections require fresh cloud acceptance.

[Structured evidence](../evidence/2026-11-30-final-ui-checkpoint.json) keeps this
source separate from older checkpoints below. The downloaded debug APK is
12,144,227 bytes with SHA-256
`e23ac30c3fd2761155e9d702f5cc2aeca44a7e3cdd1e7475a89e571acb72bff7`.
Notification/deep-link and provider-removal acceptance is being added to the
UI suite in a later commit; those results are not implied here. Actual method
inventory also established supported `doctor.memory.status/dreamDiary` contracts.
Their official pinned handlers have now been inspected and a read-only Mind
surface added; it is pending its own browser/Android checkpoint.

## Historical cloud checkpoint

Source `8d328fb`, [run 46284763740](https://github.com/rzgrozt/AndroClaw/actions/runs/46284763740):

- Frontend lint, TypeScript/Vite production build, broad domain/protocol tests
  and production fixture-isolation checks passed.
- Browser journeys passed: four primary destinations; shared Markdown/code;
  code-copy feedback; searchable model selection; light/dark 320px layouts;
  offline sending restrictions; actual approval presentation. No external
  requests or browser page errors were permitted.
- Full native regression: **2,094 tests, zero failures/errors/skips**. Kotlin
  checks and debug APK assembly passed. Counts were read from this run's XML
  artifact, not inferred from an older report.
- Fresh API 36 x86_64 cloud emulator: graphical installation, isolated custom
  model discovery/verification and automatic host startup passed.
- Existing conversation journey passed: canonical streaming, tool approval,
  reload/run restoration, Allow once, guarded regeneration, Deny and Stop.
- New UI journey passed: model choice before first delivery; text/model recovery
  across WebView recreation; canonical model application before chat delivery;
  global/nested Settings and native Back; readable memory, Markdown editing and
  unsaved-change protection; actual scoped workspace files and installed skills.

The overall run **failed** two other harness checks. The input fixture opened
Settings but did not enter its nested Voice page. The layout fixture assumed a
2.625 device-pixel ratio, while the cloud emulator used 3.5, producing 240 CSS
pixels where the test requested 320. Both fixtures have been corrected to use
the intended UI path and actual density. Full input/layout acceptance requires
the next run; it is not implied by the successful journeys above.

Structured evidence is in
[evidence/2026-11-29-ui-refactor.json](../evidence/2026-11-29-ui-refactor.json).
The debug APK and fresh screenshots are available as artifacts on the linked
run. One actual Workspace screenshot was inspected; it exposed redundant header
branding and a search-label specificity problem. Subsequent frontend corrections
simplify shared headers and restore a compact search row; those corrections
still require fresh rendering/layout acceptance.

## Evidence boundaries

The development lab is explicitly fixture-backed and isolated from production.
The Android journeys use the actual APK and admitted on-device OpenClaw engine,
with an isolated deterministic model server. Neither proves successful personal
OAuth, real cloud-model inference, ARM64/OEM behavior or full screen-reader
acceptance. The CI APK uses the existing debug identity, not production signing.

Later Activity/controller and visual refinements must be verified at their own
source commit before this checkpoint can support final delivery. The larger UI
transformation remains active; this report is not its completion audit.

## Expanded browser checkpoint

Source `071d84b`, [run 46315567360](https://github.com/rzgrozt/AndroClaw/actions/runs/46315567360),
passed frontend lint, broad protocol/domain tests, production compilation and
fixture isolation, followed by all eleven browser journeys. Coverage includes
Workspace folders/pagination/previews/restoration; recurrence and task edits;
assistant creation and guarded handoff; later session/draft restoration through
Settings; actual feature presentation for channel/browser fixtures; safe code
rendering/copy and model search; light/dark 320px layouts; all four primary
pages at 150% CSS text size; offline/approval/tool-error states; wide rail/history
and interrupted onboarding recovery. No external requests or page errors were
permitted.

[Structured browser evidence](../evidence/2026-11-30-expanded-ui-preview.json) records
this source/run separately. Initial dev-shell readiness was 593ms and the four
scripted navigation steps took 79–102ms on that runner. These timings include
Playwright/dev-server overhead and are not production Android benchmarks.
Native/APK/device acceptance for this checkpoint was still in progress when
this browser record was added; no result is inferred from the browser pass.

The same `071d84b` checkpoint subsequently passed Kotlin checks, full native
regression and debug APK assembly. Its XML artifact contains **2,094 tests in
152 suites, zero failures/errors/skips**. The two migrated onboarding source
contracts passed while retaining terminal/update prohibitions.
[Native evidence](../evidence/2026-11-30-expanded-ui-native.json) records this result
independently of the ongoing emulator job.

## Actual Android results for `071d84b`

The emulator job completed with failures; the full run is **not accepted**.
Fresh graphical installation/provider verification passed. Attachments, separate
drafts, native voice preferences, image/document delivery, background recovery,
process recreation and same-source APK replacement all passed. Canonical model
selection, Settings/Back, memory read/edit/discard and scoped Workspace previews
passed. All five destinations passed 320px/768px layout and 44px target checks.

Three checks failed:

- The engine recorded `allow-once` 22ms after the click, then persisted a tool
  denial containing `approval-request-failed`. The strict real echo/final-response
  assertion remains unchanged. This evidence establishes successful UI decision
  delivery, not successful tool execution. More backend diagnostics are pending;
  runtime fixes remain outside the user-authorized UI scope.
- A skill preference changed canonically, but its UI reread did not settle. The
  frontend now waits for canonical configuration adoption with bounded/cancelled
  reads before refreshing. This correction awaits a new device run.
- The glass journey asserted schedule-sheet removal after a fixed Back delay.
  Its captured empty form had no keyboard. The harness now waits for the sheet's
  exit completion, preserving the close/route assertion.

[Structured device evidence](../evidence/2026-11-30-expanded-ui-device.json) keeps
passed scenarios and failures tied to the exact source. One schedule screenshot
was inspected to diagnose Back; no broad image sweep was performed.

## Canonical UI checkpoint — `d16dd6c`

[Run 46485799212](https://github.com/rzgrozt/AndroClaw/actions/runs/46485799212)
passed source checks, all 2,094 native tests and APK assembly. All thirteen
browser checks passed, including the 120-message transcript (435ms fixture
readiness on that runner, no content-width overflow).

Its actual Android **UI-refactor journey passed all eleven checks**: canonical
model/draft restoration, nested Settings/Back, memory read/edit/discard, scoped
Workspace previews, global skill preference mutation/restoration, schedule
creation/pause/edit, task deep-link dismissal, agent roster, channel inventory
and local browser status. Inputs and lifecycle journeys also passed. Recovery
wall times were 173ms after backgrounding, 27,178ms after process recreation and
26,837ms after same-APK replacement, including adb/CDP/Gateway readiness. The
WebView reported an approximate 10MB used / 14.3MB allocated JS heap; this is not
total Android process memory. All five destinations passed 320px/768px layout.

The full run still failed. Restored tool approval again reached the engine and
then produced `approval-request-failed`; the bounded diagnostic log slice only
identified approval list/resolve methods. The glass journey passed empty-sheet
Back and reached nested memory discard, then hit another fixed-delay assertion
before the confirmation exit finished. The harness now waits for that exit.
The ordinary guarded tool journey will run before the unchanged reload-recovery
case to isolate the failure's scope.

The engine reported browser enabled, stopped, and **no detected executable**.
This establishes the local browser availability limit without a fabricated
preview. Later heartbeat status/controls, declared dependency installers,
shared-operation ownership and real assistant mutation checks require the next
checkpoint. [Structured source-bound evidence](../evidence/2026-11-30-canonical-ui-checkpoint.json)
keeps those pending changes separate from these results.
