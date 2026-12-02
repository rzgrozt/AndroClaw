# Chat skills, tools and plugin commands

Type `/` at the start of a message, or choose **Browse skills and tools**.
Search by name, description or plugin, and switch between Commands, Skills,
Tools and Plugins. Choosing an item edits your draft. Review it and press Send.
The current interface supports arrow keys, Enter, Escape, Android Back, refresh,
and pointer selection. The Compose implementation is preserved on the separate
`codex/compose-native-parity` branch; it is deferred from the main-app goal.

## OpenClaw configuration and discovery

AndroClaw uses the installed engine's advertised RPC methods:

| Method | Purpose |
| --- | --- |
| `commands.list` | Exact text aliases for built-in, eligible skill and registered plugin commands |
| `skills.status` | Disabled skills, agent filters, platform and dependency requirements |
| `tools.effective` | Actual tool set for the selected conversation, including session denials |
| `tools.catalog` | Plugin-inclusive catalog before a conversation exists, or on engines without effective-tool discovery |
| `plugins.list` | Plugin identity and enabled/setup/error state |

Requests include the selected session and agent where supported. Capability
discovery is refreshed after changing conversations or reconnecting; stale
responses are discarded. A failed effective-tool query never falls back to a
broader catalog. Partial failures are shown under Discovery status. Large lists
show the first 100 matches; narrow the search to find other entries.

Skills declare `user-invocable` in their `SKILL.md` frontmatter. An eligible
user-invocable skill may appear as a command; a model-only skill can remain
available to the assistant without becoming a chat command. OpenClaw resolves
aliases, collisions, policy and plugin registration. AndroClaw does not derive
an alias from a skill's filename or fabricate `/tool` commands. Channel-specific
`commands.nativeSkills` settings concern channel registration; toggling those
does not add this Android picker.

Use **Workspace → Skills** for skill preferences and declared dependency
installers, and **Workspace → Plugins** for the new [plugin management](PLUGINS.md)
controls, source review and supported credential fields. Readiness is taken from canonical status. Plugin
installation, arbitrary plugin configuration and provider/account authorization
are separate operations; the picker does not install code, enable plugins,
save credentials or claim that a listed plugin has completed setup.

Tools are distinct from commands. Choosing a tool inserts a normal request such
as `Use the "calendar.lookup" tool to …`. It does not execute the tool directly.
OpenClaw still controls model selection of tools, current permission policy,
approval prompts and execution. Disabled session tools cannot be selected.
A catalog entry without effective-session discovery is explicitly labelled as
subject to availability checks when sending.

## Source and verification

The contracts and behavior were inspected in the integrity-verified npm archive
for the pinned **OpenClaw 2026.10.2**, including `commands-list-result`,
`commands`, `status`, and gateway protocol schema bundles. The SDK dependency
being newer does not authorize newer-only RPCs. Methods must be advertised by
the connected engine.

The public [OpenClaw slash-command reference](https://docs.openclaw.ai/tools/slash-commands)
and [skill reference](https://docs.openclaw.ai/tools/skills) explain user-invocable
skills and plugin command behavior. The installed version's contracts take
precedence over current online documentation.

The `tests/androclaw/fixtures/chat-capabilities-reference.json` fixture checks
the web projection against the pinned engine contract. A matching native fixture
is preserved in the separate Compose branch. Lightweight GitHub checks exercise malformed catalogs,
alias preservation, missing dependencies, session scoping, cancellation,
restricted tools and keyboard/pointer behavior. Native JVM and instrumentation
tests have been added but are **deferred at the user's request**, together with
Android compilation/device checks. No real-device, personal-provider or newly
installed-plugin success is claimed by those fixtures.

### Verified checkpoint

[GitHub run 46948579475](https://github.com/rzgrozt/AndroClaw/actions/runs/46948579475)
passed the lightweight checks for source commit `3223aae`: frozen design
reference, frontend lint/build, product protocol tests and isolated browser
journeys, including slash discovery, skill/plugin selection, blocked tools,
Escape/Enter behavior and preserved draft text. All Android jobs were skipped
as requested. This is not native compilation, real-engine plugin installation,
physical-device verification or a new APK release.
