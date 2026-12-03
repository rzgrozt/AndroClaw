# App releases and engine compatibility

The main-app Settings page now separates application releases from the local
OpenClaw/Node runtime. This is implemented source with lightweight verification;
the new native paths have not been compiled or executed on Android yet.

## App releases

Settings → App & engine updates reads releases from `rzgrozt/AndroClaw`, rather
than the original upstream Android project's APKs. The user explicitly starts a
check. It contacts GitHub without provider credentials or conversation content.
There is no automatic polling, APK download, installation or remote script execution.

Stable releases are selected by default. Preview releases require an explicit
switch; this matters because the published AndroClaw 0.2 is a preview. The reader
checks the recent 20 releases, requires a published AndroClaw APK and the exact
project release URL, and compares numeric/semantic versions rather than strings.
Drafts, malformed versions and unrelated repository URLs cannot advertise an
update. Unknown installed versions, missing releases, network errors and rate
limits remain distinct from finding no newer release. Concurrent pending reads
are shared; an explicit retry after completion makes a new request.

Review opens the project release page in the user's browser. Android performs
package/signing checks during installation. Keep the app installed when upgrading
to preserve its private data, and make an encrypted backup before consequential
changes. The app does not claim to have independently verified a remote APK's
certificate or checksum merely by reading its release metadata.

The older diagnostics API now uses the same project source and stable-channel
rules. The GitHub response is bounded to 1 MiB, has request timeouts, refuses
redirects and exposes only selected release metadata to the product UI.

## Installed runtime

The page reads the actual OpenClaw package version and runs the named, bounded
`node --version` probe. An absent, malformed, aliased or oversized package file,
or a failed probe, stays unverified. The admitted engine's package manifest is
148,559 bytes, so its reader allows bounded manifests up to 1 MiB rather than
using a small settings-file limit. The parser also bounds JSON nesting.

The signed APK's `runtime-policy.json` records the admitted pair. Its versions
must match `platforms/openclaw/config.env`; host tests enforce that relationship.
Matching versions means matching the app's policy, not proof of model access,
Gateway health or all Android compatibility behavior.

## Engine changes remain gated

The [paired transaction, snapshot migration, installed health check and reviewed
update/rollback controls](RUNTIME-CHANGES.md) are implemented and compiled for 0.3.
Their host/fixture checks passed; actual Android acceptance remains pending. There is
no newly admitted engine in this milestone. The selected pair remains OpenClaw
2026.10.2 / Node 24.21.0; the evaluated 2026.11.10 candidate remains unadmitted.

The legacy updater can continue after backup failure and obtain runtime changes
from an external script stream. It is therefore not an admitted update path for
AndroClaw. The managed update bridge refuses it before acquiring a run lease or
stopping the Gateway. The signed `oa` policy wrapper refuses `--update` and
`--install` before invoking the legacy helper. Native refresh installs that policy
before any helper network request; setup restores it after refreshing the helper.
Other helper arguments are forwarded literally. Explicit arbitrary terminal use
is outside this managed update path.

Future engine admission still requires an isolated candidate install, a consistent
canonical data backup, version-scoped migration checks, preservation of the
matching previous engine and state, durable recovery across interruption, and
actual Android acceptance. Blocking the old updater does not complete that work.
See [runtime maintenance](MAINTENANCE.md) and [remaining backlog](BACKLOG.md).

## Verification

The product tests cover semantic version ordering, explicit preview selection,
source/asset restrictions, malformed/error states, read sharing/retry, signed
policy alignment and execution of the actual shell guard against isolated state.
The browser journey exercises the real React page with isolated native fixtures,
including an explicit preview choice and the exact release-page handoff.

Android compilation, the new JVM parser regressions, actual network requests from
the native bridge, signed-wrapper installation and device interactions remain
unverified under the current Android-check deferral. No new APK is claimed here.

Protocol reference: [GitHub release API](https://docs.github.com/en/rest/releases/releases).
