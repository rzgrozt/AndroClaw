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

Existing cloud backup/snapshot acceptance encountered engine verification problems. A separate current UI fixture also observed a committed session deletion with a pending SQLite transcript export. Neither is claimed fixed by 0.2, and successful encryption tests must not be presented as backup round-trip acceptance. Keep an independent copy of important source data and treat restoration as consequential replacement.

See the [historical implementation journal](history/BACKUP-implementation-journal.md) for the original formats, invariants, fixture counts and source-bound development results. Earlier “integration pending” statements there are dated implementation history, not an assertion that the current Settings controls are missing.
