# AndroClaw verification summary

Updated 2026-12-01. The published [0.2 preview](https://github.com/rzgrozt/AndroClaw/releases/tag/v0.2) is built from `55c9321`. This page is the current verification entry point; [UI-TEST-REPORT.md](UI-TEST-REPORT.md) contains source-bound details and [historical records](history/TEST-REPORT-2026-11.md) preserve earlier investigation results.

## Published artifact

| Property | Verified value |
| --- | --- |
| App version / code | `0.2` / `200` |
| Package / build | `com.androclaw.android` / signed, non-debuggable release |
| Minimum Android / ABIs | API 24 / ARM64 and x86_64 |
| APK size | 9,904,581 bytes |
| APK SHA-256 | `9f0fc4bc7a090139629a1d06480dd9945e47234f1cbedfed8ae298d3b3175e07` |
| Signing identity | Matches the published 0.1.2 certificate; no replacement key |
| Build method | Local `assembleRelease`, explicitly requested by the user |

Signature, manifest metadata, ABIs and packaged web-asset bytes were checked. The uploaded APK was downloaded again and its checksum matched. Public certificate and build metadata are included in the release. See [release notes](RELEASE-0.2.md).

## Completed application checks

- Frontend lint/build and production fixture isolation passed on GitHub Actions.
- All 16 broad browser journeys passed, including typed navigation/overlays, models/history, schedules, agents, skills, consolidation records, themes, enlarged text and long transcripts.
- All 2,094 native tests in 152 suites passed with zero failures/errors/skips; Kotlin checks and debug APK assembly passed.
- Actual debug-APK Android journeys passed canonical chat streaming/persistence, ordinary and restored command execution, guarded regeneration/Deny/Stop, nine input/attachment checks, three lifecycle checks and fifteen glass/Back/keyboard/theme checks.
- The expanded Android journey passed twelve assertions through actual assistant create/configure/guarded handoff and consolidation/heartbeat reads, then hit an engine archive error during fixture cleanup.

Those results belong to the recorded application checkpoints (`f97e794` and the same-app-tree test-only `2f8a3a2`), not a new signed-0.2 interaction run. Browser fixtures and deterministic model responses do not establish personal OAuth or cloud inference.

## Unfinished or canceled gates

The user requested ending cloud Android operations and publishing 0.2 without waiting. Corrected run [46617394616](https://github.com/rzgrozt/AndroClaw/actions/runs/46617394616) was canceled after its frontend/native/APK jobs passed. Landscape viewport calibration, full notification-target coverage and provider-removal acceptance remain unverified, not passed. No new emulator run was performed for the signed release.

The engine reported a committed session deletion with pending SQLite transcript archive export during isolated cleanup. No backend fix is claimed. Encrypted backup/restore round trips, browser executable availability, physical-device/OEM behavior, full TalkBack, successful speech/vision and personal-provider acceptance remain limited as described in [UI-CAPABILITIES.md](UI-CAPABILITIES.md).

## Evidence and history

- [Current release decision and detailed UI checkpoints](UI-TEST-REPORT.md)
- [Source-bound final application evidence](evidence/2026-12-01-ui-final-acceptance.json)
- [Completed application run and its retained failures](evidence/2026-12-01-ui-acceptance.json)
- [Actual screenshots and provenance](UI-SCREENSHOTS.md)
- [Current acceptance audit](UI-ACCEPTANCE.md) and [remaining backlog](BACKLOG.md)
- [Historical 0.1.2 glass report](GLASS-TEST-REPORT.md) and [pre-0.2 investigation journal](history/TEST-REPORT-2026-11.md)

Historical JSON and test reports retain their original source/version/counts. They are not relabeled as 0.2 evidence.

## Main-app continuation — 2026-12-02

The Compose migration is explicitly deferred to a separate task and branch.
Main-app source continues in `codex/main-app-completion`, retaining the current
React UI and canonical chat capability discovery.

[Run 46955680084](https://github.com/rzgrozt/AndroClaw/actions/runs/46955680084)
passed the lightweight checks for `060dfb1`, including 14 archive/repair fixture
tests and the existing product/frontend/browser checks. The archive adapter
uses the real fs-safe 0.24.2 native addon on Linux with an injected Android-style
link denial. It validates source hashes, data integrity, collisions, no-replace
publication, safe retention after uncertain outcomes, repair retry limits and
signed asset mirrors. This is not an Android runtime or SQLite end-to-end test.

Android compilation, JVM tests and emulator checks remain deferred at the user's
request. Native startup now refreshes the signed adapter and requires a complete
compatibility result before Gateway launch; that hook is implemented but not
claimed device-verified. See [archive adaptation](ENGINE-ARCHIVE-ADAPTATION.md).
No new APK has been built or released by this checkpoint.

### Plugin management

[Run 46962942538](https://github.com/rzgrozt/AndroClaw/actions/runs/46962942538)
passed for `8374a23`. It includes 18 plugin protocol tests and the complete
lightweight frontend/product checks. The browser fixture uses the actual React
components at 320px to exercise disable/enable, explicit consent, a visible
missing-credential removal error, key entry/clearing, source-reviewed registry
installation, consent reset, and confirmed plugin-file removal.

The fixtures reflect the pinned engine's important distinction: registry
inspection is partial and has no installed-package capability token. They
verify that installation never forges that token, while activation requires a
full current review. Other checks cover release identity, policy preservation,
runtime receipts, scoped secret writes, revision changes, environment/reference
protection and uncertain outcomes without automatic retries.

No real registry package was downloaded or installed by these browser fixtures,
and no personal credentials were used. Android jobs were skipped. The current
source has not yet been packaged into a new signed APK.


### Canonical backup snapshots — 2026-12-03

[Run 47101858798](https://github.com/rzgrozt/AndroClaw/actions/runs/47101858798)
passed for `29f92c2`, including the existing product tests and a new Linux-host
check against the integrity-verified OpenClaw 2026.10.2 package on Node 24.21.0.
The actual Gateway created a session without inference, stopped, and the canonical
CLI created, verified and restored the archive into staging. The restored agent
SQLite database retained a session and passed `integrity_check`; workspace bytes
matched. Adding a WAL sidecar reproduced the old format's exact verifier rejection.
See [recorded evidence](evidence/2026-12-03-host-engine-backup.json).

Android export now invokes `openclaw backup create` instead of shipping a duplicate
raw-file archive writer. Existing storage/source guards remain, and the result must
cover configured roots and identify the installed engine before encryption. Import
also runs the canonical verifier before staging. The previous writer is now a test-only
legacy fixture generator. A new JVM source-coverage regression is added but not run.

Android builds/JVM/device checks stayed skipped. This host check does not establish
a full encrypted system-picker/relocation/replacement/reconnection round trip, an
Android-compatible backup CLI, or engine update safety. No new APK was produced.


### App releases and runtime policy — 2026-12-03

[Run 47103961727](https://github.com/rzgrozt/AndroClaw/actions/runs/47103961727)
passed for `3750045`: frontend lint/build, production-fixture isolation, product
protocol tests and all 19 browser journeys. Ten new update tests cover version
ordering, preview consent, source/asset restrictions, unknown/error states,
pending-read sharing/retry, policy-version alignment and the actual shell guard.
The browser fixture verifies the real Settings page, an explicit preview choice,
policy reporting and the exact project release-page handoff without external navigation.

The following native-only changes install the signed guard before helper network
refresh and accept the actual 148,559-byte engine manifest under a bounded 1 MiB
parser. [Run 47105049706](https://github.com/rzgrozt/AndroClaw/actions/runs/47105049706)
passed the lightweight suite at `904d459`; it appropriately skipped repeating
frontend/browser work. [Evidence](evidence/2026-12-03-update-checks.json) separates
those scopes. Two new JVM parser regressions were added but not executed.

The APK checker now uses AndroClaw's repository. The managed update bridge and
normal terminal updater are guarded against the unadmitted legacy update path.
This does not complete independent engine migration or paired rollback. Native
compilation, network/probe behavior and wrapper installation remain unverified
while Android checks are deferred. No new APK was built or released. See
[update behavior and limits](UPDATES.md).


### Paired runtime replacement core — implementation only

`31514f6` adds a fixed-path journal for the complete engine, Node and canonical
state trees, with directory-identity checks, file/directory sync boundaries,
validation-triggered rollback, retained candidate data and resumable native startup
recovery. Eleven new JVM fixture methods are declared but **not executed**.
The candidate installer, migration orchestrator and consumer update/rollback flow
are not connected, and no additional engine version is admitted.

[Run 47108569953](https://github.com/rzgrozt/AndroClaw/actions/runs/47108569953)
passed the existing lightweight suite. Native compilation/JVM/Android checks stayed
skipped; frontend/browser work was appropriately skipped for native-only changes.
That result is a regression check of existing lightweight coverage, **not** execution
or acceptance of the new transaction. No new APK was built. See
[transaction scope and remaining integration](RUNTIME-CHANGES.md).


### Pinned candidate preparation — host verified

[Run 47112155779](https://github.com/rzgrozt/AndroClaw/actions/runs/47112155779)
passed for `c1b5ff5`: the lightweight suite, nine candidate boundary tests and an
actual x86_64 Node/OpenClaw candidate preparation. The host verified both artifact
digests, executed Node 24.21.0, installed the OpenClaw 2026.10.2 tarball into a
private prefix, ran its bundled postinstall and checked all 11,824 inventory entries.
Pinned adapters applied/checked, the CLI ran after candidate relocation, and all
three seeded current-tree fixtures retained their entries and bytes.

An earlier host run caught npm refusing a shared user/global config path before
installation; the corrected run uses distinct private empty configuration files.
[Evidence](evidence/2026-12-03-runtime-candidate.json) records the final result.
Frontend/browser work was skipped for the corrected native/helper-only changes.

This is not Android, ARM64, migration or paired-rollback acceptance. Native helper
copying/execution and the maintenance integration are implemented but uncompiled.
The staged launcher still needs canonical finalization, and the process-owned
migration/activation/UI coordinator remains unfinished. No new engine version or
APK is admitted by these checks. See [candidate scope](RUNTIME-CANDIDATE.md).

## Runtime migration checkpoint (2026-12-03)

[Host run 47197011619](https://github.com/rzgrozt/AndroClaw/actions/runs/47197011619)
passed on `096ef09`. The actual pinned Node/engine candidate, canonical snapshot,
scoped SQLite migration and staged/relocated installed Gateway passed health and
message/workspace preservation checks. Configuration bytes were restored after
validation and retained originals remained unchanged. Real WAL-state regression
coverage and strict message comparison across opaque storage-source namespaces
also passed. See [source-bound evidence](evidence/2026-12-03-runtime-state.json).

The process-owned native coordinator, confirmation/cancellation, signed launcher
finalization and paired rollback are implemented. Kotlin/JVM and Android checks
remain deferred; host success does not prove native execution or durability. The
approved migration is same-version 2026.10.2 repair only. No new APK is claimed.

## Signed 0.3 device-testing build (2026-12-04)

[Release assembly 47203956491](https://github.com/rzgrozt/AndroClaw/actions/runs/47203956491)
passed at `41e2514`. It compiled the production Kotlin/Java/native/frontend sources
and packaged a release APK on GitHub, without JVM tests or an emulator. Two JSON
reader result-type errors found by the first compile were corrected before this run.
Local signing preserved the existing release certificate. Signature, package/code
`com.androclaw.android`/`300`, non-debuggable flag, 16 KiB native-library alignment,
all application payload bytes and bundled frontend hashes passed inspection.

Frontend lint/build, production fixture exclusion and the broad browser journey
passed at `46f01a1` in [47202975032](https://github.com/rzgrozt/AndroClaw/actions/runs/47202975032).
The final two-file native typing correction passed lightweight protocol checks in
[47203787625](https://github.com/rzgrozt/AndroClaw/actions/runs/47203787625).
Connector authorization remains a protocol/UI fixture check, not personal OAuth.

See [release/install notes](RELEASE-0.3.md) and [build evidence](evidence/2026-12-04-apk-0.3.json).
Actual execution of this signed APK, new native migrations/rollback/callbacks,
encrypted system-picker round trips and physical-device/provider/OEM acceptance
remain unverified. The historical 0.2 results above are not substituted for them.
