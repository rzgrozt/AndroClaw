# UI capability inventory

This is the unreleased frontend refactor over the existing OpenClaw 2026.10.2
runtime. A method advertised by the engine is necessary, but not proof that its
platform dependency works. Production errors stay visible; fixture data is
restricted to the development entry. Verification is tracked separately in
[UI-TEST-REPORT.md](UI-TEST-REPORT.md).

| Surface | Canonical contract / ownership | Current UI and boundaries |
| --- | --- | --- |
| Conversation | `sessions.*`, `chat.*`, official event projections | Searchable/grouped history, persistent wide sidebar, safe Markdown/highlighting, contextual actions, per-conversation model, tools, approvals, guarded forks, Stop; no separate transcript database. |
| Drafts | Bounded frontend unsent-input cache | Text/model/delivery identity survive recreation; attachment bytes and names do not persist; reselection is required. |
| Scheduling | `cron.list/add/update/run/remove/runs` | Once, daily, weekly, selected weekdays, monthly, interval, five-field cron; timezone review and canonical next-run times. Edit preserves unrelated settings and uses `expectedConfigRevision` when reported. No frontend scheduler. |
| Results | Recorded cron entries and existing live event stream | Actual status, recorded/started timestamps, duration and identifiers where present; related conversation links. The bounded live list is explicitly visit-only. No fabricated private reasoning or progress. |
| Memory & identity | `agents.files.list/get/set`, `memory.search` | Friendly concepts backed by full canonical files, readable Markdown, raw editing, export, explicit whole-file clear and unsaved-change protection. Unknown sections are retained. |
| Background check-ins | `last-heartbeat`, `set-heartbeats` | Latest real event across assistants and explicit process-scoped enable/pause. Acknowledgements are labeled as the last confirmed request; no invented current-enabled getter or durable history. |
| Assistants | `agents.list/create/update`, guarded `sessions.create` | Canonical roster, create/name/model, read-only workspace/permissions, memory/workspace selection and per-agent conversations. Engine allocates new workspaces. No filesystem relocation or agent deletion UI. |
| Workspace files / outputs | `agents.workspace.list/get` | Scoped folders, breadcrumbs, page search, canonical directory ordering, pagination, metadata, readable/source text and safe raster previews. Existing `agents.files.*` remains an explicit alternative or unsupported-engine view. |
| File transfer | Existing native text copy/share | Text only, maximum 100,000 characters; reject rather than silently truncate. Arbitrary binary export/import and arbitrary file mutation require a separately reviewed native/engine contract and are outside this UI workflow. |
| Skills | `skills.status/update/install` | Shared catalog, restrictions, eligibility, dependencies and global enable preference. Declared platform-filtered dependency installers require confirmation and retain engine policy; only canonical status determines readiness. No removal API is advertised. |
| Connections | `channels.status/start/stop/logout` | Actual installed channel/account state; running is distinct from connected. Account-scoped pause/resume and explicit sign-out where advertised. Plugin-owned authentication and permissions remain authoritative. No fabricated catalog or generic credential editor. |
| Browser | `browser.request`, local `target: host` | Actual status and inert tab metadata; explicit lifecycle controls only with a detected browser. No embedded untrusted page, automatic browser launch, or fabricated screenshot. URL credentials/query/fragment are excluded from displayed addresses. |
| Providers | Existing native provider configuration and exact-model verification | Preserved authentication/discovery/verification controllers, global Settings and shared model selection. No new personal credentials or runtime migrations. |
| Advanced settings | Existing native terminal, tools, diagnostics, storage, backup and runtime controls | Retained within isolated legacy styles, typed Settings routes and owned status polling. Runtime/backup implementation is outside this refactor. |

## Genuine platform and API boundaries

The existing optional-tools UI marks Chromium as unavailable for automatic app
installation. Playwright installation alone does not establish a functional
Android browser. Browser status/control errors therefore remain explicit until
the unchanged runtime has a working browser. Remote-node browsers are not
silently substituted for the local-device view.

The pinned Gateway has canonical memory search and file APIs, but the inspected
public method/schema surface provides no dedicated dreaming/consolidation
status/history contract for this UI. Heartbeat events and process-scoped controls are exposed through the existing
`last-heartbeat` / `set-heartbeats` APIs. Only the latest event is available; the
UI does not invent consolidation state or durable heartbeat history. Likewise,
a generic MCP connection editor is not derived from channel status. Each needs
an actual supported configuration/authentication contract before UI admission.

Generated HTML stays text. Binary previews accept bounded raster data only;
SVG and arbitrary generated scripts never execute in the privileged WebView.
The engine retains filesystem confinement and symlink/hardlink checks. Product
path filtering additionally hides dot paths and known credential files; it does
not replace backend authorization.

Physical-device/OEM behavior, personal OAuth/cloud inference, full TalkBack
acceptance and production signing continuity require the corresponding hardware,
accounts or existing authorized signing material. Cloud fixture success must not
be presented as evidence for those gates.
