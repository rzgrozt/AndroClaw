# Android transcript archive publication

OpenClaw 2026.10.2's SQLite archive publisher uses `fs.linkSync` directly. This
bypasses the existing Android adaptation of fs-safe's link-or-copy strategy.
Android hard-link denial can therefore leave a session deletion committed while
its canonical transcript archive remains pending in SQLite. The app's 0.2
acceptance encountered that pending-publication error; the new adaptation has
not yet been accepted on an Android device.

## Adaptation boundary

`androclaw-archive-patch.mjs` admits exactly OpenClaw 2026.10.2 with fs-safe
0.24.2 and three SHA-256-pinned upstream bundles. It validates all targets
before writing. Unknown or changed source is refused. Reapplying and checking
an already adapted installation are supported. No engine version is bumped.

Ordinary hard-link success is unchanged. Only an `EACCES` publication failure
inside the verified Android app-private state can use the new fallback. The
state must be a real, UID-owned, private directory, with the signed app's
environment markers. Escaping paths and symlink escapes are refused.

The fallback uses the existing public
`@openclaw/fs-safe/advanced.stageFileInDirectory` API. It checks the staged
identity, strictly syncs the staged file, then publishes with `overwrite: false`.
That API uses native no-replace rename. There is no overwriting rename or
partial-copy fallback. Missing native support fails closed, leaving the
canonical SQLite data available for recovery.

The original publisher's final SHA-256 verification and directory sync remain
in place. A competing publisher is accepted only if that verification succeeds.
Close/cleanup failures are surfaced. fs-safe can intentionally retain a private
staging file after an indeterminate rename collision. The adapter never
force-deletes it; a collision succeeds only after the original full-archive
hash verification. Such retained stages may require later maintenance; they
are not evidence that the destination can be overwritten. Both the archive worker and cold-storage callers
await the new publication result before reporting completion.

## Installation and recovery

The signed post-setup asset embeds the adapter and its boundary helpers. The
existing Android hard-link patch entry point applies it during installation or
repair; a missing or refused archive adaptation stops the Android setup flow.
Shell installations without the Android app marker retain their earlier path.

On Gateway startup, including boot or APK replacement before an Activity opens,
the native service refreshes these adapters from signed APK assets and applies
the complete pinned adaptation before launching the child process. It holds the
runtime maintenance lease, uses an argument-only bounded command and requires
an explicit supported/clean/three-target result. A successful process exit alone
does not authorize launch. Refused or interrupted adaptation leaves the Gateway
stopped; retry or use installation repair after restoring the supported runtime.
The startup hook and its JVM tests are implemented but Android compilation and
execution remain deferred under the current validation policy.

Merely updating repository source does not patch an installed phone. A final APK
containing the adapter has not yet been built or released. Do not manually clear pending rows
or edit transcript SQLite databases to hide an archive error.

The advanced maintenance check is:

```bash
node platforms/openclaw/patches/androclaw-archive-patch.mjs /path/to/openclaw --check
```

For supported versions, check exit 0 means the admitted sources already match;
exit 2 means application is needed; exit 1 indicates validation failure. An unsupported version returns a
structured `supported: false` result, which does not admit that engine version.
Apply without `--check` only while the engine is stopped. An interrupted patch
can be reapplied; do not start the engine before the complete check succeeds.

## Evidence and limits

Three unmodified upstream modules and their MIT license are retained as bounded
test fixtures. Tests check exact-source admission, all asynchronous callers,
idempotence, source drift and syntax. The actual public fs-safe native addon is
used on a Linux runner with injected Android-style link denial, including
concurrent publication, conflicting bytes, private mode, retained input and
unsupported-operation failure. These are host tests, not Android execution or
a live-engine backup/restore acceptance claim. Android checks remain deferred
at the user's request.

### Verified source checkpoint

[GitHub run 46955680084](https://github.com/rzgrozt/AndroClaw/actions/runs/46955680084)
passed on `060dfb1`: the 14 archive/repair fixture tests, product protocol tests,
frontend lint/build and browser journeys. This includes real Linux native
no-replace operations with injected link denial, exact-source admission and
signed-asset equality. All Android jobs were skipped. The native startup hook
and its two JVM test methods remain unexecuted under the user's Android-check
deferral. No updated APK or Android archive-recovery success is claimed.
