# Paired runtime and state recovery

The main-app branch now has a native transaction core for replacing OpenClaw,
Node.js and canonical assistant state together. Startup recovery is connected.
[Pinned candidate preparation](RUNTIME-CANDIDATE.md) is implemented and host-verified.
Isolated migration and installed health verification are host-verified. The native
coordinator and consumer update/rollback controls are implemented; Android
acceptance remains deferred. The legacy update path remains guarded.

This is implementation progress, not an accepted engine-update feature. No new
runtime version is admitted. Production Kotlin compiled for the 0.3 release APK;
new JVM fixtures and actual Android runtime behavior remain untested under the
requested check deferral.

## Transaction boundary

`RuntimeChangeTransaction` manages three fixed locations beneath private app files,
plus up to 32 canonical private-HOME workspaces selected by the native snapshot:

- `usr/lib/node_modules/openclaw` — complete global engine package and nested dependencies.
- `home/.openclaw-android/node` — Node distribution, including its packaged tools.
- `home/.openclaw` — canonical state, including workspaces nested within it.
- External private-HOME workspaces retain their original locations and participate
  in the same transaction through `workspaceN` staging roots.

The caller must hold the update/recovery lease, stop the owned Gateway and all
helpers, exclude external engine processes, verify candidate admission and actual
versions, and finish snapshotting/migration before commit. This class deliberately
does not download packages, choose versions or claim that a directory is a working
runtime just because it exists. Wrapper/loader/compatibility assets outside these
three trees must support both admitted pairs and must not be changed by the
transaction. A future change requiring other runtime components needs its own
expanded, verified boundary.

Staging and retained trees live under the fixed private
`.androclaw-runtime-change` directory. Schema 2 journals include strictly
validated HOME-relative workspace paths: absolute paths, traversal, overlaps,
duplicates, reserved runtime/state roots and symlinked parents are rejected.
Schema 1 journals remain readable. Journal size is bounded to 256 KiB.
The journal bounds its schema, keys, phase, version strings and original/candidate
directory identities. Native identities come from `lstat` device/inode values;
non-directory roots, including dangling symlinks, cannot become valid roots.
All current/candidate roots must be distinct and on the same filesystem.

Before replacement, every tree is synced, identities are checked again, and the
prepared journal is atomically saved and synced. Each directory move checks its
expected identity and destination, then syncs both parents. Validation runs with
all candidate roots installed. Only a successful validator and unchanged
root identities allow a committed marker. A validator or I/O error initiates
rollback; process death leaves the journal for native startup recovery.

## Recovery and retained data

Before any rollback move, the core locates and verifies every original root.
It refuses missing or substituted originals before moving another root. Recovery
restores all originals and keeps rejected candidate trees rather than deleting
their data. An interrupted rollback can resume using the same identities.

Terminal journal records allow later legitimate state imports or repairs. They do
not permanently freeze the inode of the live state. An explicit committed rollback
captures the current roots after quiescence, preserves that latest state under
`rejected`, and restores the matching earlier engine, Node and state. A subsequent
preparation keeps the last safety copy; retirement happens only after a fully
prepared replacement and the caller's explicit commit.

`OpenClawService.runtimeReady` invokes native paired recovery under the recovery
lease after helper cleanup and before checking the setup marker or canonical
configuration. It runs before the existing restore recovery and before starting
Node. Recovery therefore does not depend on a functional candidate Node binary,
engine CLI, Activity or WebView. A nonexistent transaction directory is a no-op.

## Coordinator and review

`RuntimeChanges` owns the process lease and one worker across preparation, a
15-minute review window and activation. Maintenance stops the owned host without
changing the enabled/paused preference. Port/process quiescence and helper cleanup
precede staging. Canonical backup creation/verification precedes bounded extraction,
workspace/plugin relocation and scoped SQLite import/validation. No general doctor
repair or provider inference is requested.

The staging boundary requires the exact incoming-state path, private parents and
its device/inode proof. Staged health disables automations, plugins, channels and
memory indexing, uses an ephemeral loopback token, stops the validator Gateway and
restores exact configuration bytes. Installed health repeats actual version and
authenticated Gateway checks while the transaction remains uncommitted.

The Node launcher is finalized for the canonical signed wrapper before activation.
Cancellation is allowed before critical replacement. Helpers are reaped before
private snapshot/staging cleanup; the previous committed safety copy is retained.
Startup recovery needs neither a working Node binary nor an Activity.

Settings exposes preparation, the verified version pair, apply confirmation,
actual stage/download-byte progress and explicit rollback data-loss confirmation.
Rollback restores the matching older data and retains newer roots privately under
`rejected/`. WebView credentials are withheld during runtime maintenance. A fresh
Gateway epoch refreshes history afterward while retaining unsent drafts.

Only OpenClaw 2026.10.2 to 2026.10.2 migration is admitted today, including repair
of the same versions. A newer pair needs an explicit migration adapter and acceptance.

## Remaining acceptance

JVM fixtures and Android preparation, cancellation, launcher,
interruption recovery, activation, paired rollback and encrypted backup/restore
remain deferred. Host/browser checks do not establish those device guarantees.
The signed 0.3 device-testing APK is available; see [build evidence](evidence/2026-12-04-apk-0.3.json).

## Verification scope

Fourteen JVM test methods are declared (not yet executed), including coverage for successful replacement, rejected validation,
all six forward and six rollback root-move interruption boundaries, journal commit
boundaries, rename failure, substituted originals, later state imports, staging-link
cleanup, workspace interruption/path boundaries, private-stage discard preserving
rollback availability, and a candidate root changed during persistence. They use synthetic trees
and injected process loss; even when executed they will not prove physical power-loss
durability or engine migration.

[Run 47108569953](https://github.com/rzgrozt/AndroClaw/actions/runs/47108569953)
passed the existing lightweight product checks at `31514f6`. Android/JVM compilation
and tests were skipped. Frontend/browser work was also skipped because the changes
were native-only. None of those green checks proves the new native transaction works.

[Run 47197011619](https://github.com/rzgrozt/AndroClaw/actions/runs/47197011619)
passed at `096ef09`: real pinned candidate installation, canonical snapshot,
scoped SQLite migration, staged and relocated installed Gateway health, session
messages/workspace preservation, config restoration and untouched original data.
The test excludes only the opaque transcript source namespace, which upstream
hashes from storage path/generation; remaining message fields and order must match.
A real WAL regression test verifies sidecars removed by migration itself do not
invalidate directory traversal. See [state evidence](evidence/2026-12-03-runtime-state.json).
