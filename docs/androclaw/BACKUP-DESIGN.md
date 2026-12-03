# Encrypted backup and restore in 0.2

The native encrypted export/import flow and Settings controls are implemented in 0.2. **A complete live-engine backup/restore round trip is not accepted.** The UI refactor preserved this existing backend; it did not finish or replace its engine snapshot/migration implementation. See the [verification summary](TEST-REPORT.md) and [current backlog](BACKLOG.md).

## Ownership and flow

OpenClaw remains authoritative for state, workspace layout and supported configuration/session migration. The Android controller owns system document pickers, passphrase encryption, operation lifetime, maintenance coordination, staging and restore confirmation independently of the Activity.

Export prepares a quiesced supported state snapshot and encrypts it before writing through the user-selected document provider. Import authenticates and validates the chosen archive in private staging, shows a preview, and requires explicit confirmation before replacement. A verified preview can be canceled before replacement; the replacement phase is not presented as safely cancelable.

## Existing design boundaries

- Credentials and transcripts may be included in the encrypted payload; the UI explains that scope. Passphrases and derived keys are not persisted.
- The `ANDRBAK1` envelope uses PBKDF2-HMAC-SHA256 and AES-256-GCM with an authenticated header, random salt and nonce. Processing is bounded and streamed.
- Archive paths/links, manifest structure, supported engine versions and staging sizes are validated before replacing canonical state.
- Private fixed staging paths, operation leases and journaled replacement coordinate runtime stop/resume and startup recovery.
- Configuration/session/SQLite path migration is version-scoped; it must not rewrite conversation text or weaken private storage boundaries.
- The prior enabled/paused preference and scoped frontend cache invalidation are preserved through the existing controller lifecycle.

## Verification boundary

Portable encryption, manifest/archive validation, extraction, migration and transaction fixtures are covered in the native/domain regression evidence. Those fixtures do not prove a successful user document-picker export, live engine snapshot, restored runtime or post-restore reconnection.

Existing cloud backup/snapshot acceptance encountered engine verification problems. The main-app branch now delegates snapshot creation to `openclaw backup create`: the pinned engine requires consistent SQLite snapshots and rejects the raw database/WAL-sidecar representation produced by the previous Android writer. Import also runs the canonical verifier before extraction and replacement. The old writer remains only as a legacy-format test fixture. A separate current UI fixture also observed a committed session deletion with a pending SQLite transcript export. Neither is claimed fixed by 0.2, and successful encryption tests must not be presented as backup round-trip acceptance. Keep an independent copy of important source data and treat restoration as consequential replacement.

See the [historical implementation journal](history/BACKUP-implementation-journal.md) for the original formats, invariants, fixture counts and source-bound development results. Earlier “integration pending” statements there are dated implementation history, not an assertion that the current Settings controls are missing.

## Main-app snapshot correction

Android retains private-storage/source checks, Gateway maintenance, passphrase encryption,
SAF document selection, bounded extraction and transactional replacement. OpenClaw now
owns database snapshot creation and its SQLite inventory; Android validates the resulting
manifest against the configured state/workspace coverage and installed version before
verification and encryption. A CLI success alone does not accept an omitted source or an
unexpected source tree. Imports authenticate before canonical verification and private staging.

`tests/androclaw/run-engine-backup.mjs` is a GitHub Linux host check of the pinned
2026.10.2 engine and actual session databases. It creates isolated state without model
credentials, stops the Gateway, creates/verifies/restores an engine archive and verifies
that adding a WAL sidecar reproduces the prior rejection. This does not run Android,
encryption, the system picker or the native replacement controller. Those acceptance
checks, and the new native coverage regression, remain deferred under the current
execution preference. The format fixture generator is test-only and is not shipped.

Upstream reference: [OpenClaw backup CLI](https://docs.openclaw.ai/cli/backup).
The exact shipped 2026.10.2 implementation, rather than newer documentation alone,
is authoritative for the snapshot and verifier contract.

Host checkpoint: [run 47101858798](https://github.com/rzgrozt/AndroClaw/actions/runs/47101858798)
passed on `29f92c2`; [evidence](evidence/2026-12-03-host-engine-backup.json)
records the actual checks and their limits.
