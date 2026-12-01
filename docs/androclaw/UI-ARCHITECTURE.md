# Frontend architecture

The refactor keeps Kotlin, React/TypeScript/Vite, the official Gateway client and
the existing OpenClaw runtime. It changes product presentation, feature ownership
and broad verification. Runtime installation, authentication identities and
native storage/security boundaries are unchanged.

```mermaid
flowchart TD
    Entry[main.tsx / ProductApp] --> Shell[AppShell / typed hash routes]
    Shell --> Features[Assistant / Activity / Mind / Workspace / Settings]
    Features --> Controllers[Feature controllers / owned async requests]
    Controllers --> Projections[Conversation projections / bounded drafts / resource views]
    Controllers --> Services[Typed feature services]
    Projections --> Gateway[Existing official Gateway transport]
    Services --> Gateway
    Services --> Native[Existing Android bridges]
    Gateway --> Engine[Canonical OpenClaw state]
    Native --> Runtime[Existing Kotlin runtime and private storage]
```

## Practical ownership

| Concern | Owner |
| --- | --- |
| Connection, epochs, advertised methods | Existing `lib/gateway.ts` and official client. |
| Canonical sessions / execution | OpenClaw; `lib/conversation.ts` and `product/useConversation.ts` project its history/events. |
| Assistant operations / draft transitions | `features/assistant/useAssistantController.ts` and `assistant.service.ts`. |
| Unsent text/model/delivery metadata | Session-keyed `state/drafts/draftRepository.ts`, bounded to 32 drafts / 512,000 serialized characters. Attachment bytes/names stay in memory. |
| Reads and cancellation | `product/hooks.ts`, `state/resources/resourceView.ts`, `app/lifecycle/PageActivity.tsx`. Epoch/method/parameter ownership prevents stale data crossing resources. |
| Schedules / results | `features/activity`: canonical service, recurrence conversion, controller and shared fields. No frontend scheduler. |
| Memory files | `features/mind/useMindController.ts`, existing scoped file methods, explicit whole-file save/clear. |
| Background check-ins | Mind heartbeat service/status disclosure: actual latest event and explicitly acknowledged process-scoped controls. |
| Pending skill operations | One shared observed RPC operation across catalog mounts; no independent installed-package state or automatic retry. |
| Assistants / skills / channels / browser | Corresponding feature controllers/services. The engine remains authoritative; unsupported methods and real failures remain visible. |
| Workspace paths / file previews | Typed routes and `features/workspace/useWorkspaceFiles.ts`; preview generations and folder/agent ownership discard late results. |
| Appearance | Existing persistent `lib/appearance.ts`, semantic CSS tokens and system preference handling. |
| Overlays / confirmations | Shared Radix `Sheet`, `ConfirmationHost`, scoped Back handlers and focus restoration. |
| Provider / onboarding lifecycle | Dedicated controllers retaining existing native/provider operations and exact-model verification. |
| Native runtime | Existing Kotlin foreground service, supervisor, bridges, trusted content and private identity/storage. No refactor ownership transfer. |

## Navigation and lifecycle

Hash routing remains compatible with bundled trusted WebView content. Validated
routes carry Settings panels, canonical session/job/approval targets and scoped
Workspace agent/path parameters. Global Settings returns to the prior resource;
Assistant returns to its current selected-session state so an earlier notification
link cannot overwrite a later choice. Explicit conversation selections update
the route; background completion does not navigate away from another destination.

Primary pages stay mounted to preserve conversation/draft state. Hidden resources
cancel their reads and avoid new fetches; Settings polling pauses. Conversation
event ownership remains active for streaming/recovery. Collections are bounded:
100 live Activity entries, 20 observed tool entries, bounded history requests and
paged workspace/session lists. Markdown for unchanged messages is memoized;
syntax highlighting uses a fixed grammar set and skips oversized code blocks.

## Retained legacy surfaces

`SettingsStorage`, `SettingsTools` and `SettingsStatus` retain operational native
contracts and render inside `.legacy-panel`, with token aliases and header/layout
isolation. `App.tsx` and the older screens remain unmounted by the product entry;
removing them blindly would discard retained diagnostics and source-contract
coverage. The product About panel reads native app identity and bundled notices,
without adopting the older screen's branding or upstream update URL.

## Trust and development boundary

The refactor adds no privileged bridge operation, arbitrary filesystem access,
authentication store or alternate source of canonical state. Generated files are
inert previews; URL handoff retains the existing native policy. Workspace browsing
keeps the engine's scoped filesystem checks. Agent creation omits raw workspace
paths, model reset uses null only when explicitly chosen, and new/forked sessions
retain guarded approvals.

The separate development entry renders actual feature components with explicit
protocol/native fixtures. It refuses an existing Android bridge and is excluded
from production builds. GitHub Actions alone runs builds, tests, Chromium and
Android emulators in this workflow. See [UI-DEVELOPMENT.md](UI-DEVELOPMENT.md),
[UI-CAPABILITIES.md](UI-CAPABILITIES.md) and [UI-TEST-REPORT.md](UI-TEST-REPORT.md).

Dependency installation uses only engine-declared installer IDs. Policy bypass
flags and arbitrary commands are never sent. Pending RPC state survives catalog
remounts in the same WebView; the engine exposes no durable install-job handle.
After process recreation, canonical readiness must be refreshed before a manual
retry. This workflow does not execute arbitrary dependency installers as QA.

## Consolidation observation and orientation

Mind’s consolidation disclosure lazily reads the selected assistant through
`doctor.memory.status` with `probe: false`, then reads the canonical diary only
when opened. It displays an allowlist of configuration/record fields and uses the
shared inert Markdown renderer. No memory maintenance or configuration mutation
is introduced. Resource ownership and cancellation follow PageActivity.

Assistant saves retain the engine acknowledgement separately from bounded roster
convergence. A failed refresh cannot leave a create form ready to duplicate an
already acknowledged creation. Configured names take precedence over identity
decoration consistently across cards and workspace selectors.

The inherited portrait-only manifest setting is removed to admit the required
landscape UI. Kotlin/runtime implementation and security boundaries are unchanged.
The cloud harness changes and restores actual emulator rotation; CSS viewport
substitution is not counted as Android orientation acceptance.
