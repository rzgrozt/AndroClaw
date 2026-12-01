> Historical implementation record. Statements about current work, percentages,
> unreleased features and pending checks describe the checkpoint when written.
> For AndroClaw 0.2, see the [current documentation](../README.md).

# Encrypted backup and restore implementation

Status: in progress. This document records the intended invariants; it is not a completion claim.

The payload remains an OpenClaw state/workspace archive, using its manifest and asset mapping. Android supplies passphrase encryption, system document pickers, pause/resume coordination, and transactional restoration. Conversations and memories remain in their canonical engine files.

## Required behavior

- Export a complete supported state snapshot, including provider credentials and conversation transcripts, encrypted before it leaves private app storage. Never export plaintext through the Android picker.
- Use the existing Android backup adapter where practical; preserve the upstream canonical archive format. Stop the owned Gateway before a snapshot or state replacement and reject a competing installation/update. Do not stop an unrelated Gateway.
- Derive a 256-bit key with PBKDF2-HMAC-SHA256 and a fresh random salt; use authenticated AES-GCM with a fresh nonce and authenticated version header. The existing Bouncy Castle dependency provides these operations on every supported Android API, including API 24/25. Never persist the passphrase or derived key.
- Read and write with bounded buffers and enforce limits on actual bytes, archive expansion, entry count, and metadata. File-provider size metadata is not trusted.
- Import only a user-selected document. Authenticate the entire encrypted payload before extracting it or changing canonical state. An incorrect passphrase, damaged/truncated archive, unsupported version, unsafe path/link, or insufficient storage leaves current data intact.
- Validate the canonical manifest and restore into private staging first. Rewrite supported device-specific state/workspace paths. Reject unsupported mappings rather than silently dropping data.
- Keep a recoverable previous state and a durable restore journal during replacement. Recover interruptions before restarting the Gateway. Preserve the previous runtime preference and restore it after the operation.
- Show actual operation stages in a focused Settings detail view using the existing tokens, sheets, confirmation host, icons, and motion preferences. Require an explicit replacement confirmation after archive verification. Cancellation and failures need clear recovery actions.
- Test wrong passphrases, tampering, truncation, oversized input, traversal, unsafe links, compatibility rejection, restore rollback/interruption, real document pickers, and an actual emulator state round trip.

## References

- [OpenClaw backup format and commands](https://docs.openclaw.ai/cli/backup)
- [Android cryptography](https://developer.android.com/privacy-and-security/cryptography)
- [Android document picker access](https://developer.android.com/training/data-storage/shared/documents-files)
- [Android SecretKeyFactory algorithm availability](https://developer.android.com/reference/javax/crypto/SecretKeyFactory)
- [OWASP password-based key derivation guidance](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html)

## Envelope implemented

`BackupCipher.kt` implements format `ANDRBAK1`: an 8-byte ASCII version marker, 32-byte random salt, 12-byte random nonce, then AES-256-GCM ciphertext with a 128-bit tag. The complete header is authenticated additional data. The key uses PBKDF2-HMAC-SHA256 with 600,000 iterations and UTF-8 passphrase bytes. Current size bound is 2 GiB of archive plaintext. Processing uses bounded 64 KiB buffers; neither passphrases nor derived keys are written to storage.

Eight native JVM tests passed: independent Python cryptography fixtures (ASCII and Unicode passphrases), standard-JCA interoperability, fresh salt/nonce, wrong passphrase, header/ciphertext/tag tampering, truncation, byte bounds, empty/multi-buffer streams, and passphrase bounds. Kotlin lint and detekt passed. Android document-picker export, authenticated staging, archive mapping, transactional restore, and product UI remain in progress; encryption unit tests do not establish backup/restore acceptance.

## Transaction core implemented

`RestoreTransaction.kt` stages a replacement beside canonical `.openclaw` state and writes a versioned, fsynced journal before each state transition. Fixed private paths prevent manifest-supplied destinations. The previous tree is retained after a successful replacement; a failed validator or interrupted uncommitted swap restores the complete old tree. A separate rollback phase makes interruption during rollback recoverable too. Cleanup does not recurse through workspace symlinks. Callers must serialize operations, stop the owned Gateway, validate/authenticate the staged archive first, and supply Android directory-fsync operations; that application integration is still pending.

Eight focused JVM tests passed, including simulated process loss before/after each swap boundary and after the commit marker, interrupted rollback, failed first rename, first-import rollback, unsafe staging aliases, malformed/unsupported journals, and symlink-safe safety-copy retirement. Kotlin lint and detekt passed. These are filesystem transaction tests, not an emulator backup/restore round-trip claim.

## Canonical archive reader implemented

The native reader accepts schema-1 OpenClaw manifests and maps declared state/workspace assets into fixed private staging destinations. External workspaces receive deterministic private destinations; nested workspaces retain their hierarchy. Absolute source paths remain metadata. Undeclared data, traversal, unsupported types, ambiguous assets, invalid metadata, sparse entries, and mismatched roots are rejected. GNU/PAX metadata is bounded before allocation, with limits on recursive headers, entries, path characters, and actual expanded bytes (including parser skips). Gzip trailers are verified after tar EOF.

Thirteen focused JVM tests passed (seven manifest and six archive-reader tests), plus Kotlin lint and detekt. Commons Compress 1.28.0 supplies the maintained tar parser; its license/notices and those of its codec/IO runtime dependencies are bundled in the APK assets. Extraction, picker/controller integration, and an Android round trip remain pending.

## Private archive extraction implemented

Authenticated archives can now be extracted into a new empty private staging directory. Every destination is registered, including implicit parent directories, so duplicate files and file/directory/link conflicts are rejected. Files retain only owner access and the executable bit where needed; no archive permissions, owners, or special-file privileges are applied. Forward/chained hard links are materialized as independent files for Android compatibility, with copied bytes included in the output bound. Relative symlinks are relocated between declared assets, validated as a complete graph, and created only after regular files. Absolute links, cycles, undeclared targets, and interior parent traversal are rejected. A regular canonical engine configuration is required.

Seven extraction JVM tests passed: transcript/executable/permission preservation, external workspace relocation and links, forward/chained hard links, confined dangling/chained symlinks, duplicate/parent conflicts, unsafe/cyclic links with an unchanged outside sentinel, and occupied/aliased/missing-config staging. Kotlin lint and detekt passed. This remains private extraction infrastructure; the Android restore flow and round trip are not yet complete.

## Device-path migration adapter implemented

The bundled `backup-relocate.cjs` adapts the verified 2026.10.2 state layout in private staging. It maps declared assets using longest-prefix/exact-boundary matching, handles Android `/data/data` and `/data/user/0` aliases, rewrites explicit configuration storage fields, and rejects uncovered custom agent/session storage or external config includes. The imported host uses local mode, loopback, the product port, and no Tailscale publication.

For the installed engine’s SQLite layout, it migrates `agent_databases.path`, removes source-process database leases, and updates only recognized path fields in `session_nodes.entry_json`, invalidating that entry’s validation projection. JSON transcript messages and SQLite transcript tables/blobs are never rewritten. Legacy session-index and trajectory metadata use the same field-specific mapping. Symlinks are not followed during metadata traversal; files/database sidecars must resolve directly inside staging. SQLite integrity, metadata size/depth, and row limits are checked. This adapter must run only on an authenticated private staged tree and only for the admitted engine version.

Five Node 26.13.1 fixture tests passed: mapping/aliases/boundaries, metadata-vs-prompt separation, configuration migration/rejection and local binding, SQLite plus legacy-index migration with byte-identical transcripts, and outside-database symlink refusal. The same five fixtures also passed under Node 24.21.0 through the real debug APK adapter on the API 36 x86_64 emulator. The native runner queries the installed Node version and uses only isolated temporary fixture state; see `../evidence/2026-11-29-backup-relocation.json`. The integrated restore flow remains pending. Schema evidence came from the installed 2026.10.2 engine’s canonical schema modules and the existing Android backup/repair adapter; this does not certify a future engine schema.

## Snapshot archive writer implemented

The native exporter uses the established schema-1 tar/gzip layout and the Android adapter’s regenerable-file exclusions. It includes transcripts, credentials, state databases and their WAL sidecars, and all supported private agent workspaces; nested workspace sources are deduplicated. Unsupported external agent/session storage, external configuration includes, unavailable/aliased roots, and unsafe or cyclic links are refused. Export and import share the link policy. Sources that change size or modification time during a read invalidate the snapshot. Output must be a new private file outside all sources, and compressed bytes are bounded while writing. The caller still must stop the owned Gateway and verify quiescence before invoking this writer.

The current backup/transaction regression run passed **42 JVM tests** with zero failures/errors, plus Kotlin lint and detekt. Six writer tests include a full JVM archive→encryption→authentication→extraction fixture round trip, preservation of credential/transcript/SQLite-sidecar bytes and external workspace links, upstream exclusions, multi-agent workspace selection, unsupported storage, unsafe links, source-preserving output refusal, config includes, and compressed-byte bounds. The SQLite bytes in the JVM archive test are deterministic fixtures; the separate Node migration test uses actual SQLite databases. These checks do not claim an Android document-picker or live-engine round trip.

## Maintenance and startup recovery core implemented

The native supervisor recognizes the process-wide backup lease, stops only its owned host, and keeps the prior enabled/paused preference. It reports maintenance only after a successful stop; a failed stop remains an error and can retry. Owned process descendants are verified gone before shutdown succeeds. Bootstrap extraction, managed installs, provider setup, and initial configuration share the operation lease, preventing concurrent replacement. Android file/link and directory-fsync primitives connect the portable transaction core to private storage.

Startup recovery runs under a recovery lease before checking whether canonical configuration exists, including the interruption boundary where the old tree has moved but the new tree has not. A recovery error prevents startup and remains retryable. The integrated SAF/controller operation still needs to acquire the backup lease and verify port/process quiescence; no user-facing maintenance operation is claimed complete yet.

The full native regression suite passed **2,086 tests** (1,941 app and 145 terminal-emulator; zero failures/errors/skips), with detekt and Kotlin lint passing. The debug APK built successfully (`artifacts/qa/backup-native-regression.log`). Added tests cover maintenance stop/resume, preservation of a paused preference, refusing a false safe-state after shutdown failure, recovery retry, and bootstrap/backup exclusion. A stale lifecycle bytecode test was updated to follow the previously introduced shared WebView disposal method while retaining ordering assertions. The newly built native changes still need runtime integration testing.

The rebuilt debug APK was then installed without clearing app data: controlled pause, replacement, start, and health all passed. The actual screen-off owned-Gateway termination/recovery scenario also passed; recovery took about 20 seconds and the foreground UI reconnected. See `../evidence/2026-11-29-backup-runtime-regression.json`. This verifies runtime regression after the maintenance/startup changes, not a completed backup operation or an injected restore-journal interruption.

A follow-up extraction check covers valid symlinks to their containing directory, using `.` after relocation instead of an empty target. All eight extraction tests passed with lint/detekt. The earlier full 2,086-test run preceded this focused correction.

## Android document flow and Settings integration — awaiting cloud acceptance

The unreleased native controller now owns export, authenticated import preparation, preview confirmation, and replacement independently of the Activity. Android system document pickers provide explicit read/write grants without broad or persisted storage permissions. The passphrase is held in memory and cleared, plaintext never goes through a document provider, and real stages are queryable after screen recreation. A verified preview requires explicit replacement confirmation. Cancellation is refused once replacement begins. The user’s enabled/paused preference is preserved, and scoped UI session/token caches refresh after a completed restore.

The Settings detail follows the existing glass surfaces, segmented control, icon system, motion preferences, and confirmation sheet. It explains included credentials, passphrase recovery limits, exact engine-version compatibility, and replacement semantics. The engine verifies an exported archive through its supported CLI and validates restored configuration before transaction commit. Helper processes carry an operation token; cancellation and startup recovery stop only matching helpers before private staging can be discarded or reused.

Before the user moved execution to GitHub Actions, the integrated debug build, frontend lint/build, and 59 focused native tests passed locally. The source has since received additional maintenance-state and interruption checks that require cloud validation. No system-picker export/import, live-state restore, or post-restore reconnection acceptance is claimed yet. These controls are development work, not a new published release.
