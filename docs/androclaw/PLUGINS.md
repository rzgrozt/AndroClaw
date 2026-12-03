# Plugins in AndroClaw

Open **Workspace → Plugins**, or **Settings → Plugins & skills**. The current
interface supports local plugin inspection, registry search, installation and
updates, enable/disable, removal with an explicit file choice, and supported
credential fields. It uses OpenClaw's advertised Gateway methods; an unavailable
method leaves its control unavailable.

## Source review and capability review

Registry searches are explicit and send the query through OpenClaw to its plugin
registry. The selected package and release come from canonical discovery.
Registry capability summaries are deliberately **partial** in OpenClaw 2026.10.2;
they do not provide an installed-package capability-consent token.

Installation therefore requires explicit trust in the selected package source
and release. The app does not fabricate a capability token for registry data.
OpenClaw checks package integrity and installation policy during its supported
installation flow. Any reported policy acknowledgement requires a separate user
choice. Blocked, stale, pending or unavailable releases cannot proceed through
the corresponding review gates.

The request uses `enable: false`, which preserves existing enablement policy;
it is **not a promise that package code cannot run**. The confirmation explains
that plugins execute locally under OpenClaw's existing policy. Installed plugin
activation requires the complete current declared surface and its real review
token. Enabling preserves the existing allowlist. The app does not expand tool
permissions, grant prompt-injection/conversation access flags, or force policy
bypasses.

Registry requests fix the selected release and expected plugin identity. When
the engine supplies artifact integrity, it remains an explicit install
precondition. Official catalog installs use the supported official source and
record its resolved version through OpenClaw. Arbitrary URL, Git and local-path
installation are not exposed by this screen.

## Credentials and state

Credential forms hold only newly entered values in transient memory. Existing
secret values are never revealed or copied into fields. Writes require a fresh
installed-plugin review, a declared owned path, a current config revision and a
successful `plugins.credentials.inspect` with `reveal: false`.

Merge writes are restricted to the plugin's configuration or its declared
channel/provider/MCP namespace. Unsafe prototype segments, array paths and
unrelated settings are refused. Environment variables and secret references
remain managed by their source. Removing an inline credential requires explicit
confirmation and sends a scoped null patch. Configuration presence is not a
provider connectivity test.

Mutation success requires the canonical plugin identity and runtime receipt, or
an explicit restart-required response. Unexpected or interrupted results are
not automatically retried: refresh canonical state first. Operation state
survives navigation within the running interface, without duplicating the
engine's package database.

Plugin-owned, operator-configured HTTP OAuth connectors reported by canonical
inspection now expose the supported browser wizard. See [connector sign-in](CONNECTOR-AUTH.md)
for ownership, callback transport and verification boundaries. Unsupported
authentication and credential paths remain in their owning integration.

## Verification scope

Protocol tests cover review gates, source/version identity, policy preservation,
runtime receipts, credential ownership and revisions, secret references,
removal choices, duplicate prevention and uncertain outcomes. The browser
fixture exercises the real React interface at 320px, including consent reset,
visible validation errors and credential-field clearing.

These fixtures do not install real registry packages, authenticate a personal
account or prove Android behavior. Android builds/tests remain deferred at the
user's request. No updated APK has been published by this implementation alone.
The Compose migration remains on its separate task/branch.
