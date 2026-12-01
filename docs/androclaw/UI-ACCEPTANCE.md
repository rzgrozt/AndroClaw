# AndroClaw 0.2 acceptance and deliverables

Updated 2026-12-01. [0.2 is published](https://github.com/rzgrozt/AndroClaw/releases/tag/v0.2) from `55c9321`. Publication followed the user's request to stop cloud Android acceptance and build/sign locally. A canceled or unavailable gate remains unverified; release publication does not turn it into a pass.

## Requirement coverage

| Requirement | Current evidence / status |
| --- | --- |
| Existing technology, canonical data and trust boundaries | Kotlin/React/Vite, official Gateway transport, private storage and native identity are retained. Kotlin/runtime implementation is unchanged by the UI transformation; the manifest portrait lock was removed. The selected engine remains 2026.10.2 / Node 24.21.0. |
| Feature architecture and state ownership | Controllers/services, typed routes, page activity, bounded drafts and shared mutation ownership are implemented; see [architecture](UI-ARCHITECTURE.md). |
| Four destinations and global Settings | Shell, nested hash targets, dock/rail/history and scoped overlays are implemented. Browser and actual Android Settings/Back/keyboard flows passed. Corrected native landscape acceptance was canceled. |
| Reusable design system | Semantic tokens, common controls/materials, both themes, rem typography and reduced preferences are implemented. Narrow/enlarged-text browser checks and representative actual-image review passed; no blanket TalkBack/OEM compliance claim. |
| Assistant and tools | Canonical sessions/chat, history/models, attachments, bounded drafts, safe Markdown/code, observed tools and guarded actions are implemented. Actual ordinary/restored echo execution, regeneration/Deny/Stop, input and lifecycle checks passed at the recorded application checkpoints. |
| Activity | Canonical recurrence/timezone create/edit/pause/deep-link checks passed. Recorded results and explicit visit-only events are implemented. Final scheduled-result notification coverage is unverified. |
| Mind and assistants | Actual canonical memory editing, agent create/configure/guarded handoff, heartbeat and consolidation configuration/diary reads passed. No invented consolidation running state or maintenance mutation. |
| Workspace and capabilities | Scoped files/previews, actual skill preferences/declared installers, channel-account and browser state are implemented. API/platform boundaries remain in [UI-CAPABILITIES.md](UI-CAPABILITIES.md); a working local browser executable was not detected. |
| Onboarding and provider management | Fresh graphical install and exact-model fixture verification passed. Full corrected notification/provider-removal acceptance was canceled. Personal-provider success is not inferred from mock credentials. |
| Broad checks | 16 browser journeys and all 2,094 native tests in 152 suites passed for the recorded application source. Prior failures, fixture cleanup warnings and the canceled device run remain source-bound in [TEST-REPORT.md](TEST-REPORT.md). |
| Signed release artifact | Local release build, signature, package/version/code, non-debug status, ABIs, bundled web assets and published download checksum verified. Signing certificate matches 0.1.2. Signed-0.2 interactions were not rerun in an emulator. |

## Delivered artifacts

| Deliverable | Current location |
| --- | --- |
| Transformed source / navigation / feature experiences | `main`; release tag `v0.2` points to `55c9321` |
| Reusable design system | Shared React controls and `android/www/src/styles/design/`; [design guide](DESIGN-SYSTEM.md) |
| Live development showcase | `android/www/showcase.html`; [development guide](UI-DEVELOPMENT.md) |
| Installable signed APK | [AndroClaw-0.2.apk](https://github.com/rzgrozt/AndroClaw/releases/download/v0.2/AndroClaw-0.2.apk); local artifact directory `output/v0.2/` |
| Checksums / public certificate / provenance | `SHA256SUMS`, `SIGNING-CERTIFICATE.txt` and `build-info.json` on the release; [release notes](RELEASE-0.2.md) |
| Actual screenshots | [Six-image gallery](UI-SCREENSHOTS.md), original PNGs and checksummed source provenance; README preview |
| Architecture / capabilities / design documentation | [Architecture](UI-ARCHITECTURE.md), [capabilities](UI-CAPABILITIES.md), [design system](DESIGN-SYSTEM.md) |
| Verification / limitations / future work | [Verification](TEST-REPORT.md), [detailed checkpoints](UI-TEST-REPORT.md), [backlog](BACKLOG.md) |
| Meaningful source history | Atomic source/test/document/release commits; earlier journals are [historical](history/README.md) |

## Remaining acceptance boundaries

The user stopped run `46617394616` before corrected landscape, complete notification and provider-removal acceptance finished. Those checks remain on the backlog, not in an active background run. Physical ARM64/OEM behavior, personal OAuth/cloud inference, full TalkBack, speech/vision, live backup/restore round trips and browser availability remain limited. The engine's pending transcript-archive export error was not fixed by this UI release.
