# Connector browser sign-in

Plugin details now offers browser sign-in for the matching operator-configured
HTTP OAuth servers reported by OpenClaw's canonical `plugins.inspect` response.
The plugin must be installed, enabled and fully reviewed. OpenClaw must advertise
`mcp.authLogin`, `wizard.next` and `wizard.cancel`. Other authentication mechanisms
stay with their owning provider or integration.

Choose **Sign in to…**, continue, open the explicit sign-in link in the system
browser and return to AndroClaw. Refresh the plugin review to read the stored
authorization state. Authorization presence does not prove that every tool call
will succeed, and does not change tool policy or approvals.

The existing owned-wizard controller handles admission, polling, input, cancellation,
connection changes and resumption. Connector owner metadata uses a separate local
storage key from model-provider sign-in. Authorization URLs, codes, answers and
tokens are never persisted by this UI. OpenClaw owns OAuth state, PKCE, token
exchange, secure storage, account identity and permission checks.

## Android callback transport

The APK UI is served from `https://appassets.androidplatform.net`. It cannot serve
an OAuth callback in the external system browser. OpenClaw's stock local browser
sign-in accepts a callback at its own browser origin, so the APK origin needs an
Android transport adaptation.

`android-browser-oauth.mjs` verifies OpenClaw 2026.10.2 and the exact upstream
`provider-browser-auth-WgSgTn1j.mjs` SHA-256 before applying its single-entry patch.
It maps only the exact trusted APK origin, an upstream-confirmed local client,
Host `127.0.0.1:18789`, and actual owned private Android canonical state to
`http://127.0.0.1:18789`. Staging, remote clients, other origins/ports, unsafe state
permissions and canceled lifetimes cannot receive this mapping.

The callback uses OpenClaw's existing `/oauth/provider/callback` handler and its
state/lifetime checks. It adds no public listener, callback forwarder, credential
export or authorization bypass. Existing host/remote origin behavior is retained.
The signed helper is refreshed at startup and used during installation, candidate
preparation and compatibility checks. Unknown source/version drift fails closed.

## Verification boundaries

The Actions suite covers exact-source admission/drift, callback boundary cases,
helper/installer mirrors, independent wizard owner metadata, cancellation/retry,
explicit browser-link opening and authorization-state refresh in an isolated UI
fixture. The real host candidate journey also applies/checks the patch and starts
the real engine afterward. Fixtures do not establish personal account authorization.

Production Kotlin compiled in the 0.3 release APK. Android callback delivery and
a real connector login remain unverified under the requested Android-check deferral. This work uses the system
browser for account sign-in; it does not install an agent-controlled Chromium.

[Frontend run 47201939541](https://github.com/rzgrozt/AndroClaw/actions/runs/47201939541)
passed at `2ba311e`. The real candidate/engine step and callback protocol tests
passed at `d25afc5` in run 47201090300; that overall run failed on a development
fixture type error, corrected by `2ba311e`. See [source-bound evidence](evidence/2026-12-04-connector-auth.json).
