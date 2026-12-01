# UI verification supporting AndroClaw 0.2

The current signed release is [0.2](https://github.com/rzgrozt/AndroClaw/releases/tag/v0.2), source `55c9321`, built locally at the user's request. Start with [TEST-REPORT.md](TEST-REPORT.md) for artifact verification and current limits. This page maps the UI claims to their actual source-bound evidence.

## Completed application evidence

| Scope | Evidence and boundary |
| --- | --- |
| Frontend and browser | 16 broad journeys passed: destinations/routes/overlays, models/history/drafts, scheduling, assistant configuration/handoff, declared skill installer failure, heartbeat/consolidation records, channel/browser fixture state, themes, 150% CSS text and a 120-message transcript. Fixtures made no personal-provider inference. |
| Native regression | 2,094 tests in 152 suites; zero failures/errors/skips, with Kotlin checks and debug APK assembly passing. Counts were read from the matching run's XML. |
| Canonical chat | Seven actual Android checks passed, including ordinary/restored real echo execution, persisted streaming without duplicate user messages, guarded regeneration, Deny, unchanged original transcript and Stop. Earlier approval errors did not reproduce in these later completed runs; their cause is not claimed fixed. |
| Input and lifecycle | Nine input/attachment checks and three lifecycle checks passed, including selected conversation/draft recovery, process recreation and same-source APK replacement. This is not a production cross-version upgrade claim. |
| Glass and navigation | Fifteen checks passed, including native Back/confirmation behavior, real keyboard visibility, draft retention and theme/reduced preference application. |
| Expanded canonical UI | Twelve assertions passed through model/draft recovery, Settings, memory read/edit/discard, scoped files, skill preferences, schedule creation/pause/edit/deep links, heartbeat, consolidation and actual assistant create/configure/guarded handoff. Cleanup then failed in the engine before later inventory checks. |

Primary application evidence: [run 46612045166](https://github.com/rzgrozt/AndroClaw/actions/runs/46612045166), source `f97e794`, and [its structured record](evidence/2026-12-01-ui-acceptance.json). Source `2f8a3a2` changes the harness/docs while preserving the same Android source tree (`db33389a24dc80f11b9b312fdf3a25bf7d08a99f`). Its frontend/browser/native/APK gates also passed.

## Failed and canceled acceptance

The completed `f97e794` device run did not pass overall:

- Isolated cleanup reported a committed session deletion with pending SQLite transcript archive export. The engine is unchanged; subsequent harness cleanup is recorded separately from UI assertions.
- A 900px physical display produced an 859px landscape WebView after Android insets. The corrected harness calibrates the actual display while keeping the strict viewport/rail assertion.
- The reply fixture tapped an older same-title alert for its preceding denied turn. The corrected fixture isolates its reply target; the exact expected conversation assertion remains.
- Provider removal expected a raw key where canonical configuration correctly returns a redacted marker. The corrected fixture checks canonical credential presence/removal and live exact-model verification after cancellation.

The follow-up [run 46617394616](https://github.com/rzgrozt/AndroClaw/actions/runs/46617394616) was canceled at the user's request before the corrected device suite finished. Its [structured final record](evidence/2026-12-01-ui-final-acceptance.json) marks Android acceptance false/canceled. No remaining gate is being awaited or claimed passed for 0.2.

## Published release and visual evidence

The signed 0.2 release was built with local `assembleRelease`. Signature, package/version/code, non-debug status, ABIs and packaged web assets were verified. The signing certificate matches 0.1.2; the published download checksum matches the local APK. No new signed-release emulator interaction run was performed. See [RELEASE-0.2.md](RELEASE-0.2.md).

[Six actual Android screenshots](UI-SCREENSHOTS.md) retain source/dimension/checksum provenance. Representative light Assistant, narrow Workspace and the schedule-sheet failure diagnosis were visually reviewed; no repeated image sweep was performed. Browser timing and JS heap observations in the evidence are not production Android benchmarks or total process memory.

## Scope limits and history

The verified emulator lacked a detected local browser executable. Full live backup/restore, personal OAuth/cloud inference, successful speech/vision, physical ARM64/OEM and full TalkBack acceptance are not established. See [capabilities](UI-CAPABILITIES.md), [acceptance audit](UI-ACCEPTANCE.md) and [backlog](BACKLOG.md).

[Earlier checkpoint narrative](history/UI-TEST-REPORT-checkpoints.md) and dated JSON retain their original versions, counts and failures. Old debug APK metadata and historical pending statements are not the current app version or an active implementation phase.
