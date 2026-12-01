# AndroClaw interface system

The redesign uses one React design system across Assistant, Activity, Mind, Workspace, global Settings, onboarding, authentication, and advanced panels. Product state and authentication stay in their existing canonical OpenClaw integrations.

## Visual foundations

`android/www/src/styles/design/tokens.css` defines the canvas, three ambient colors, foreground hierarchy, accent, semantic statuses, surface opacity, edges, shadows, radii, spacing, and motion durations. Components consume those tokens in both themes. Glass chrome uses translucent fill, a light edge, an inset highlight, a restrained shadow, and supported backdrop filtering. Content surfaces use the same depth language with stronger legibility.

Glass is concentrated on the floating destination dock, conversation header/composer, and overlays. Static ambient light makes the material visible without continuous decorative animation. Large scrolling lists avoid stacked backdrop filters. Unsupported backdrop filtering falls back to readable surfaces. The appearance preferences include reduced transparency, and high-contrast presentation uses stronger surfaces.

## Interaction foundations

- Motion for React drives shared navigation selection, destination entry, tactile controls, sheets, and panel changes. `src/lib/motion.ts` holds the standard, navigation, overlay, and control transitions.
- Existing destinations stay mounted during navigation so conversation drafts and active responses survive tab changes. Streaming Markdown is not repeatedly animated.
- Radix Dialog supplies modal semantics, focus containment, Escape dismissal, and background isolation. Shared sheets and destructive confirmation surfaces replace browser confirmation prompts.
- System reduced-motion preferences and an explicit in-app preference suppress movement. Expensive blur values are not animated.
- Icons come from individual Lucide React imports. All assets, icons, and dependencies are bundled locally; the visual system introduces no external asset requests.

## Screen hierarchy

Assistant keeps the conversation primary, with a floating header/composer, readable message typography, a considered empty state, and an accessible history sheet. Activity groups pending decisions, schedules, results, and actual execution events. Mind presents canonical memory/identity files, specialized assistants and real heartbeat/consolidation records. Workspace organizes scoped files, skills, channel connections and browser availability. Settings uses grouped navigation with focused detail views instead of presenting every preference at once. Onboarding and provider flows share the same controls and materials.

## Research and implementation references

- [Apple materials guidance](https://developer.apple.com/design/human-interface-guidelines/materials): material hierarchy, clarity, and accessible transparency.
- [Material 3 motion](https://m3.material.io/styles/motion): physics-based movement and coherent interaction emphasis.
- [Motion React layout animations](https://motion.dev/docs/react-layout-animations) and [MotionConfig](https://motion.dev/docs/react-motion-config): shared element motion and reduced-motion support.
- [Motion and Radix integration](https://motion.dev/docs/radix), [Radix Dialog](https://www.radix-ui.com/primitives/docs/components/dialog): animated accessible overlays.
- [Web animation performance](https://web.dev/articles/animations-guide): favor transforms and opacity; measure actual rendering behavior.
- [Lucide React](https://lucide.dev/guide/react/): consistent, locally bundled SVG iconography.

These references inform the implementation; the app remains an Android product with its own typography, spacing, navigation, and visual identity.

## UI-refactor development branch

The 0.2 shell uses Assistant, Activity, Mind and Workspace as primary
destinations, with Settings available globally. Settings detail pages have typed
hash routes; larger viewports use a navigation rail. Resource reads pause for
hidden pages while conversation recovery remains active.

The searchable model sheet, grouped/searchable conversation history and shared
Markdown/code renderer extend the existing tokens and Radix sheet foundation.
Streaming and canonical messages share one HTTPS handoff policy. A separate
development-only Vite showcase previews complete pages and component states;
see [UI-DEVELOPMENT.md](UI-DEVELOPMENT.md). These surfaces ship in 0.2.
The final corrected Android gate was canceled, not passed; current verification
and accessibility limits are in [TEST-REPORT.md](TEST-REPORT.md).

## Shared typography and capability surfaces

Product typography uses rem units so increasing the root text size also enlarges
conversation text, controls, labels and code. Spatial dimensions and 44px touch
minimums remain independent of font size. Navigation labels and long headings
wrap; long code/tables scroll within their own content region. Narrow/wide
history presentation shares one component. Settings and file viewers use the
same Radix sheet/focus/Back stack.

`ScheduleFields`, `AgentManager`, `SkillCatalog`, `IntegrationsPanel` and
`BrowserPanel` consume the common semantic materials, fields, status text and
empty/error presentation. Running plugins are distinguished from confirmed
connections; browser readiness comes from the engine. Content previews use the
same inert Markdown/code renderer rather than an HTML execution surface.

The cloud browser journey includes a 150% CSS text-size pass. This is a layout
simulation, not proof of TalkBack or every OEM's Android font-scaling behavior.
