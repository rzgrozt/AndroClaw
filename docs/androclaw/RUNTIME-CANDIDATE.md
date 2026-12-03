# Verified runtime candidate preparation

The main-app branch can now prepare a pinned Node/OpenClaw candidate outside the
three live runtime/state trees. The portable preparation flow has run successfully
on a GitHub Linux host. Its native caller compiled in the 0.3 release APK and is
connected to the reviewed runtime controls. Android execution remains unverified.

## Admission and isolation

The signed APK's `runtime-policy.json` now contains the engine tarball's SHA-512
integrity and Node distribution SHA-256 digests for ARM64/x86_64, in addition to
its admitted version pair. URLs are constructed for the pinned npm and nodejs.org
artifacts; redirects, authenticated URLs and unrelated hosts are refused.
Downloads are bounded, streamed into private partial files and authenticated before
publication or installation. A valid cached artifact is reused; a corrupt cache
fails rather than becoming executable input. Retry recreates a fresh incoming
candidate through the transaction's staging API.

Preparation uses `.androclaw-runtime-change/incoming` and private scratch/cache
locations. It does not replace the current engine, Node distribution or assistant
state. Candidate subprocesses use a separate HOME, configuration, npm cache and
distinct empty npm user/global settings. Provider credentials, inherited npm/Git
configuration and arbitrary Node preload options are not forwarded. The operation
cleanup token is retained so native cancellation/recovery can reap descendants.

The official Node archive is verified before extraction and its staged binary
must report the admitted version. npm installs the already authenticated engine
tarball into a separate global prefix with lifecycle scripts disabled. Only the
pinned engine's explicit bundled-plugin postinstall is subsequently run. The
engine's 11,824-entry content inventory is checked against actual file sizes and
streamed SHA-256 hashes before the reviewed Android adapters are applied.
Adapter checks must complete, and the engine CLI must report the admitted version
both before and after moving its self-contained package into incoming staging.

This does not claim an immutable transitive dependency lock: npm still resolves
the pinned engine's dependency declarations. Exact adapter/dependency checks and
later native health/migration gates remain essential. There is no automatic
admission of the latest upstream release.

## Native integration

`RuntimeCandidate` accepts only the process-wide runtime-change lease and the
fixed private staging location. It refreshes all preparation/patch helpers from
APK assets, runs them through a bounded token-owned helper, validates the receipt
against the signed policy and expected paths, and exposes only bounded transient
progress. Progress files do not establish that a job is running or committed.
The service recognizes the runtime-change lease as maintenance, preserving the
existing enabled/paused preference.

The staged Node launcher deliberately points at staging while preparation runs.
After migration helpers stop, the coordinator must replace that launcher with
an entry using the canonical signed Node wrapper **before** committing the pair.
Otherwise it would reference a staging location after the directory move. Launcher finalization, the process-owned coordinator and the update/rollback UI
are now implemented; their native acceptance remains deferred. See
[paired recovery](RUNTIME-CHANGES.md).

## Actual host evidence

[Run 47112155779](https://github.com/rzgrozt/AndroClaw/actions/runs/47112155779)
passed on `c1b5ff5`, including nine candidate boundary/protocol tests and the real
candidate journey:

- Downloaded and authenticated the official x86_64 Node 24.21.0 distribution and
  OpenClaw 2026.10.2 tarball against APK policy digests.
- Executed the staged Node, installed the engine with isolated npm settings,
  ran bundled postinstall and verified all 11,824 inventory entries.
- Applied and checked pinned compatibility adapters, then executed the relocated
  candidate CLI.
- Confirmed all entries and bytes in the three seeded current-tree fixtures were
  unchanged.

[Recorded evidence](evidence/2026-12-03-runtime-candidate.json) is host-only. The
ARM64 digest is aligned with the existing installer but its artifact was not
freshly downloaded/executed in this run. Subsequent host migration and installed
health checks passed in run 47197011619; see [state evidence](evidence/2026-12-03-runtime-state.json).
At that checkpoint native compilation, Android execution and paired activation/rollback
remained unverified. Production Kotlin subsequently compiled for the signed
[0.3 device-testing APK](RELEASE-0.3.md); device execution and JVM fixtures remain unverified.

The workflow runs this candidate journey only for relevant preparation/policy
changes. Other native-only changes continue to avoid unnecessary frontend/browser
work, and Android jobs remain opt-in under the current execution preference.
