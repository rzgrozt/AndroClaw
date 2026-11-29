import { useEffect, useRef, useSyncExternalStore } from 'react'
import { motion } from 'motion/react'
import {
  MessageCircle,
  Activity as ActivityIcon,
  BrainCircuit,
  FolderOpen,
  SlidersHorizontal,
  X,
} from 'lucide-react'
import { useRoute } from '../lib/router'
import { useBackHandler } from '../lib/backNavigation'
import { approvals } from '../lib/approvals'
import { transitions } from '../lib/motion'
import { Assistant } from '../product/Assistant'
import { Activity } from '../product/Activity'
import { Mind } from '../product/Mind'
import { Settings } from '../product/Settings'
import { WorkspacePage } from '../features/workspace/WorkspacePage'
import { PageActivity } from './lifecycle/PageActivity'
import {
  parseProductRoute,
  primaryDestinations,
  routePath,
  type PrimaryDestination,
} from './navigation/routes'

const icons = {
  assistant: MessageCircle,
  activity: ActivityIcon,
  mind: BrainCircuit,
  workspace: FolderOpen,
}

export function AppShell() {
  const { path, navigate } = useRoute()
  const route = parseProductRoute(path)
  const pending = useSyncExternalStore(approvals.subscribe, approvals.snapshot)
  const lastPrimary = useRef<PrimaryDestination>('assistant')
  const lastPaths = useRef<Record<PrimaryDestination, string>>({
    assistant: '/assistant',
    activity: '/activity',
    mind: '/mind',
    workspace: '/workspace',
  })
  const settingsOpen = route.destination === 'settings'
  useEffect(() => {
    if (route.destination !== 'settings') {
      lastPrimary.current = route.destination
      lastPaths.current[route.destination] =
        route.destination === 'assistant'
          ? '/assistant'
          : routePath(parseProductRoute(path))
    }
  }, [path, route.destination])
  useEffect(() => {
    document
      .querySelector<HTMLElement>('.tab-surface:not([hidden])')
      ?.focus({ preventScroll: true })
  }, [route.destination])
  function back() {
    if (settingsOpen) navigate(lastPaths.current[lastPrimary.current])
    else if (route.destination === 'workspace' && route.section !== 'files')
      navigate(
        routePath({
          destination: 'workspace',
          section: 'files',
          workspaceAgentId: route.workspaceAgentId,
        }),
      )
    else navigate('/assistant')
  }
  useBackHandler(
    route.destination !== 'assistant' &&
      !route.panel &&
      !(
        route.destination === 'workspace' &&
        route.section === 'files' &&
        route.workspacePath
      ),
    back,
  )
  const pages = {
    assistant: <Assistant />,
    activity: <Activity />,
    mind: <Mind />,
    workspace: <WorkspacePage />,
    settings: <Settings />,
  }
  return (
    <div className="app-shell">
      <div className="destination">
        <button
          className="global-settings icon-button glass-chrome"
          aria-label={settingsOpen ? 'Close settings' : 'Settings'}
          title={settingsOpen ? 'Close settings' : 'Settings'}
          onClick={() => (settingsOpen ? back() : navigate('/settings'))}
        >
          {settingsOpen ? <X size={19} /> : <SlidersHorizontal size={19} />}
        </button>
        {[...primaryDestinations, 'settings' as const].map((destination) => (
          <PageActivity.Provider
            key={destination}
            value={route.destination === destination}
          >
            <motion.div
              className="tab-surface"
              data-destination={destination}
              hidden={route.destination !== destination}
              tabIndex={-1}
              initial={false}
              animate={
                route.destination === destination
                  ? { opacity: 1, y: 0 }
                  : { opacity: 0, y: 8 }
              }
            >
              {pages[destination]}
            </motion.div>
          </PageActivity.Provider>
        ))}
      </div>
      <div className="dock-wrap">
        <nav className="bottom-nav glass-chrome" aria-label="Main navigation">
          {primaryDestinations.map((destination) => {
            const Icon = icons[destination]
            const active = route.destination === destination
            return (
              <motion.button
                key={destination}
                whileTap={{ scale: 0.96 }}
                aria-current={active ? 'page' : undefined}
                className={active ? 'active' : ''}
                onClick={() => navigate(lastPaths.current[destination])}
              >
                {active && (
                  <motion.span
                    layoutId="primary-navigation"
                    className="nav-active-surface"
                    aria-hidden="true"
                    transition={transitions.navigation}
                  />
                )}
                <span className="nav-icon">
                  <Icon
                    size={21}
                    strokeWidth={active ? 2 : 1.6}
                    aria-hidden="true"
                  />
                  {destination === 'activity' && pending.items.length > 0 && (
                    <span
                      className="nav-badge"
                      aria-label={`${pending.items.length} pending approvals`}
                    >
                      {pending.items.length}
                    </span>
                  )}
                </span>
                <span>
                  {destination.charAt(0).toUpperCase() + destination.slice(1)}
                </span>
              </motion.button>
            )
          })}
        </nav>
      </div>
    </div>
  )
}
