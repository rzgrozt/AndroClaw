# Paired runtime and state recovery

The main-app branch now has a native transaction core for replacing OpenClaw,
Node.js and canonical assistant state together. Startup recovery is connected.
[Pinned candidate preparation](RUNTIME-CANDIDATE.md) is implemented and host-verified.
Migration orchestration and consumer update/rollback controls are still unfinished. The legacy update path remains guarded.

This is implementation progress, not an accepted engine-update feature. No new
runtime version is admitted, and the new Kotlin code and its JVM fixtures have
not been compiled or executed under the current Android-check deferral.

## Transaction boundary

`RuntimeChangeTransaction` manages three fixed locations beneath private app files:

- `usr/lib/node_modules/openclaw` — complete global engine package and nested dependencies.
- `home/.openclaw-android/node` — Node distribution, including its packaged tools.
- `home/.openclaw` — canonical state and the prepared snapshot's relocated workspaces.

The caller must hold the update/recovery lease, stop the owned Gateway and all
helpers, exclude external engine processes, verify candidate admission and actual
versions, and finish snapshotting/migration before commit. This class deliberately
does not download packages, choose versions or claim that a directory is a working
runtime just because it exists. Wrapper/loader/compatibility assets outside these
three trees must support both admitted pairs and must not be changed by the
transaction. A future change requiring other runtime components needs its own
expanded, verified boundary.

Staging and retained trees live under the fixed private
`.androclaw-runtime-change` directory. No journal-supplied value is used as a path.
The journal bounds its schema, keys, phase, version strings and original/candidate
directory identities. Native identities come from `lstat` device/inode values;
non-directory roots, including dangling symlinks, cannot become valid roots.
All current/candidate roots must be distinct and on the same filesystem.

Before replacement, every tree is synced, identities are checked again, and the
prepared journal is atomically saved and synced. Each directory move checks its
expected identity and destination, then syncs both parents. Validation runs with
all three candidate roots installed. Only a successful validator and unchanged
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

## Remaining integration

1. Accept the implemented [candidate preparer](RUNTIME-CANDIDATE.md) on Android; its
   host journey verifies artifact digests and preservation of seeded live trees.
2. Pause the host with the existing maintenance/owned-process controls and create a
   consistent snapshot through the current canonical engine.
3. Extract/relocate all supported workspaces into the candidate state. Validate the
   candidate against an isolated staging home, then relocate supported metadata to
   its final locations without rewriting transcript text.
4. Add an explicitly admitted staging boundary to the Android adapters. The current
   helper accepts only canonical `home/.openclaw`; pointing it at arbitrary staging
   through an environment variable does **not** make migration supported.
5. Finalize the temporary Node launcher for its canonical location, and run migration,
   configuration and actual health checks before accepting the pair;
   retain the matching earlier program and state, not only a data archive.
6. Connect process-owned operation state, progress, cancellation boundaries and
   explicit update/rollback confirmation to the existing Settings design.
7. Compile and execute the native fixtures and Android interruption/rollback journeys
   when those checks are authorized again. Build and deliver the final signed APK.

## Verification scope

Eleven JVM test methods were added for successful replacement, rejected validation,
all six forward and six rollback root-move interruption boundaries, journal commit
boundaries, rename failure, substituted originals, later state imports, staging-link
cleanup and a candidate root changed during persistence. They use synthetic trees
and injected process loss; even when executed they will not prove physical power-loss
durability or engine migration.

[Run 47108569953](https://github.com/rzgrozt/AndroClaw/actions/runs/47108569953)
passed the existing lightweight product checks at `31514f6`. Android/JVM compilation
and tests were skipped. Frontend/browser work was also skipped because the changes
were native-only. None of those green checks proves the new native transaction works.
