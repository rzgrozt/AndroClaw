# Frontend development and verification

This workflow refactors the UI over the existing Android/OpenClaw backend. It
does not admit a new engine, change runtime installation, or implement backend
features. Use the existing application identity, credentials and private storage
boundaries. GitHub Actions provides broad build/browser/native checks and opt-in emulator suites. Local builds are supported; the signed 0.2 release was built locally at the user’s request. See [current verification](TEST-REPORT.md).

## Live UI lab

From `android/www`, install dependencies with `npm ci`, then use:

```sh
npm run showcase
```

Vite opens `http://localhost:5173/showcase.html`. The lab previews the actual
product shell and feature components inside an iframe, so 320px, 411px, 900px and 1280px
viewport choices exercise real responsive CSS. Select light/dark appearance,
reduced motion and a scenario. The foundations section exposes semantic colors,
typography and production controls.

Scenarios include conversations, long Markdown/code, streaming, tools, approvals,
tool failure, offline/reconnecting, schedules, provider failure, empty/populated
memory, large file lists, channel connections, browser status/tabs and interrupted setup. These are explicitly development
fixtures, not execution evidence or a substitute for APK acceptance. Operations
absent from a fixture report an error rather than contacting a real provider.
Files/photos can be selected using the browser picker; dictation is unavailable
without Android. Do not enter personal credentials in the lab.

`showcase.html` is a separate development entry. Production Vite builds use
`index.html` only. Fixture installation refuses an existing native bridge and
requires `import.meta.env.DEV`. The cloud build also checks compiled assets for
fixture entry markers. Production failures never substitute mock data.

## Frontend ownership

- `app/AppShell.tsx`: primary navigation, global Settings, adaptive dock/rail,
  page activity and Back-to-parent behavior.
- `app/navigation/routes.ts`: typed nested hash routes, canonical session/task/
  approval parameters, bounded target data and route serialization.
- `features/assistant/assistant.service.ts`: existing canonical session methods,
  guarded forks, delivery idempotency, rename/delete and cancellation.
- `features/assistant/useAssistantController.ts`: conversation state, resource
  ownership, sending, retries, draft changes and history controls.
- `features/assistant/HistoryDrawer.tsx`, `ModelPicker.tsx`, `MessageContent.tsx`:
  focused presentation with shared sheets and message security policies.
- `features/workspace/WorkspacePage.tsx`: typed resource destinations;
  `useWorkspaceFiles.ts` owns scoped directory/preview request identity.
- `features/activity`: typed canonical schedules, explicit recurrence conversion,
  editable task forms and recorded results.
- `features/agents`: canonical assistant creation/configuration and guarded
  conversation handoff; `features/skills` owns shared catalog/preferences.
- `features/integrations` and `features/browser`: actual channel account and local
  browser state. They retain engine authorization and honest runtime errors.
- `features/settings/AboutPanel.tsx`: native application identity and inert
  bundled license notices, loaded only when selected.
- `state/drafts/draftRepository.ts`: bounded unsent text/model/delivery metadata;
  no transcript database, attachment bytes, filenames or credentials. Restored
  attachments require explicit reselection. Storage failures preserve in-memory
  input and show its durability limit.
- `state/resources/resourceView.ts` and `product/hooks.ts`: current-owner resource
  projections, offline/unavailable/error distinctions and cancelled hidden reads.

The official Gateway client, connection epochs, native authentication and
canonical OpenClaw state remain unchanged. Conversation subscriptions remain
active while hidden; other resource reads and Settings polling pause.

Draft storage is limited to 32 nonempty drafts and 512,000 serialized characters.
Overflow does not evict current input: the app reports that it could not persist
the newer state. A completed restore clears the frontend draft cache along with
the existing scoped session/token cache invalidation.

## Cloud acceptance

When a new device run is explicitly wanted, dispatch `Android Build` on `main` (or the branch under review) with `device_tests=true` and
`device_suite=ui`. The workflow runs:

- Frontend lint, all broad domain/protocol tests, Kotlin checks, full native
  regression and an APK build; production fixture-isolation checks.
- A browser journey through the development showcase: destinations, Markdown,
  model selection, light/dark/narrow layouts, offline state and approval display.
  External requests are blocked and fail acceptance.
- A fresh cloud Android installation and isolated provider setup, then existing
  conversation/approval/recovery/input journeys, a UI-refactor journey and
  small/large layout checks across all five destinations including Settings;
  canonical workspace previews, skill preferences, schedule edits and API availability.
  Existing native notification delivery/deep-link checks and confirmed provider
  credential removal also run; credential removal is last because it deliberately
  disconnects the isolated mock provider.

The existing `runtime` suite remains separately selectable. Its backup/runtime
issues are not repaired as part of this UI workflow. Each run records current
source and uploads fresh JSON evidence, screenshots and the debug APK. Browser
fixtures, actual Android fixture inference and personal cloud-provider access
must remain clearly distinguished in reports.

## Published 0.2 boundary

The current application version is 0.2, code 200. The corrected cloud device run
was canceled at the user’s request; no emulator job is currently being awaited.
The 16 browser/2,094 native checks belong to the recorded application checkpoints,
while the signed release artifact was built and verified locally. Use [RELEASING.md](RELEASING.md) for the existing-key local release procedure.
