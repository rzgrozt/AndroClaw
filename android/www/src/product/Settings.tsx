import { useRoute } from '../lib/router'
import { AnimatePresence, motion } from 'motion/react'
import {
  Puzzle,
  BrainCircuit,
  Bell,
  Palette,
  ShieldCheck,
  HardDrive,
  Radio,
  Mic,
  Terminal,
  Wrench,
  Stethoscope,
  Sun,
  Moon,
  Monitor,
  Play,
  Pause,
  Battery,
  Power,
  Sparkles,
  Layers,
  Accessibility,
  ExternalLink,
  Archive,
  Info,
  RefreshCw,
} from 'lucide-react'
import { bridge } from '../lib/bridge'
import { useAppearance, setAppearance } from '../lib/appearance'
import { Providers } from './Providers'
import { SettingsStorage } from '../screens/SettingsStorage'
import { SettingsTools } from '../screens/SettingsTools'
import { SettingsStatus } from '../screens/SettingsStatus'
import { NotificationSettings } from './NotificationSettings'
import { BackupSettings } from './BackupSettings'
import { PageHeader, SettingRow, Switch } from './ui/Primitives'
import { UpdatesPanel } from '../features/updates/UpdatesPanel'
import { AboutPanel } from '../features/settings/AboutPanel'
import { useSettingsController } from '../features/settings/useSettingsController'

const panels: Record<string, { title: string; description: string }> = {
  updates: { title: 'App & engine updates', description: 'Know what is installed. Review what comes next.' },
  about: {
    title: 'About AndroClaw',
    description: 'Application identity, source and bundled notices.',
  },
  backup: {
    title: 'Backup & restore',
    description: 'An encrypted copy. A little peace of mind.',
  },
  providers: {
    title: 'Models & providers',
    description:
      'Connect your intelligence. Choose a model that works for you.',
  },
  runtime: {
    title: 'On this device',
    description: 'Keep your assistant available, on your terms.',
  },
  appearance: {
    title: 'Make it feel like you',
    description: 'Light, shade, and a little room for personal preference.',
  },
  notifications: {
    title: 'Notifications',
    description: 'Choose when your assistant can get your attention.',
  },
  voice: {
    title: 'Voice input',
    description: 'Speak a thought. Review it before you send.',
  },
  privacy: {
    title: 'Privacy & your data',
    description: 'A clear view of what stays here and what leaves the phone.',
  },
  storage: {
    title: 'Local storage',
    description: 'Your private runtime, workspace, and cache.',
  },
  diagnostics: {
    title: 'Runtime diagnostics',
    description: 'Actual runtime checks and troubleshooting.',
  },
  tools: {
    title: 'Tools & integrations',
    description: 'Optional capabilities supported by your runtime.',
  },
}
export function Settings() {
  const { navigate } = useRoute()
  const { runtime, error, busy, panel, setPanel, update, open, phase } =
    useSettingsController()
  const appearance = useAppearance()
  return (
    <div className="page-content">
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={panel || 'overview'}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -5 }}
          transition={{ duration: 0.18 }}
        >
          {panel ? (
            <div className="settings-detail">
              <PageHeader
                eyebrow="SETTINGS"
                title={panels[panel]?.title || 'Settings'}
                description={panels[panel]?.description}
                back={() => setPanel('')}
              />
              {error && (
                <p className="error" role="alert">
                  {error}
                </p>
              )}
              {panel === 'about' && <AboutPanel />}
              {panel === 'providers' && <Providers />}
              {panel === 'backup' && <BackupSettings />}
              {panel === 'updates' && <UpdatesPanel />}
              {panel === 'appearance' && (
                <>
                  <section>
                    <h2>Find your light</h2>
                    <div
                      className="theme-options"
                      role="group"
                      aria-label="Appearance"
                    >
                      {[
                        { value: 'light', title: 'Light', icon: Sun },
                        { value: 'dark', title: 'Dark', icon: Moon },
                        { value: 'system', title: 'System', icon: Monitor },
                      ].map(({ value, title, icon: Icon }) => (
                        <button
                          key={value}
                          aria-pressed={appearance.theme === value}
                          onClick={() => setAppearance('theme', value)}
                        >
                          <Icon size={24} strokeWidth={1.5} />
                          {title}
                        </button>
                      ))}
                    </div>
                  </section>
                  <section className="settings-list surface-panel">
                    <SettingRow
                      icon={Layers}
                      title="Reduce transparency"
                      detail="Stronger surfaces and less background blur"
                      trailing={
                        <Switch
                          label="Reduce transparency"
                          checked={appearance.reduceTransparency}
                          onChange={() =>
                            setAppearance(
                              'transparency',
                              appearance.reduceTransparency ? '0' : '1',
                            )
                          }
                        />
                      }
                    />
                    <SettingRow
                      icon={Accessibility}
                      title="Reduce motion"
                      detail="Keep navigation and controls calmer"
                      trailing={
                        <Switch
                          label="Reduce motion"
                          checked={appearance.reduceMotion}
                          onChange={() =>
                            setAppearance(
                              'motion',
                              appearance.reduceMotion ? '0' : '1',
                            )
                          }
                        />
                      }
                    />
                  </section>
                  <p className="fine-print">
                    Your system’s reduced-motion preference is also respected.
                    Appearance changes stay on this device.
                  </p>
                </>
              )}
              {panel === 'runtime' && (
                <>
                  <section className="surface-panel">
                    <h2>Assistant runtime</h2>
                    <div className="runtime-summary">
                      <i
                        className={`status-dot ${phase === 'running' ? 'good' : ''}`}
                      />
                      <span>
                        {runtime?.state.message || 'Reading runtime health…'}
                      </span>
                    </div>
                    <div className="button-row">
                      <button
                        className="primary"
                        disabled={busy}
                        onClick={() => void update('start')}
                      >
                        <Play size={15} />
                        Start assistant
                      </button>
                      <button
                        className="secondary"
                        disabled={busy}
                        onClick={() => void update('pause')}
                      >
                        <Pause size={15} />
                        Pause
                      </button>
                    </div>
                  </section>
                  <section className="settings-list surface-panel">
                    <SettingRow
                      icon={Power}
                      title="Start after restart"
                      detail="Recover after a reboot when Android permits"
                      trailing={
                        <Switch
                          label="Start after restart"
                          checked={!!runtime?.boot}
                          disabled={busy || !runtime}
                          onChange={() =>
                            void update('preferences', { boot: !runtime?.boot })
                          }
                        />
                      }
                    />
                    <SettingRow
                      icon={Battery}
                      title="Keep the phone awake"
                      detail="Optional partial wake lock; uses more battery"
                      trailing={
                        <Switch
                          label="Keep the phone awake"
                          checked={!!runtime?.wakeLock}
                          disabled={busy || !runtime}
                          onChange={() =>
                            void update('preferences', {
                              wakeLock: !runtime?.wakeLock,
                            })
                          }
                        />
                      }
                    />
                    <SettingRow
                      icon={Battery}
                      title="Battery preferences"
                      detail="Review Android’s background restrictions"
                      onClick={() =>
                        bridge.call('requestBatteryOptimizationExclusion')
                      }
                    />
                  </section>
                  <p className="fine-print">
                    Force-stop, Doze, and manufacturer battery controls can
                    interrupt background work. A foreground notification alone
                    does not prove the Gateway is healthy.
                  </p>
                </>
              )}
              {panel === 'notifications' && <NotificationSettings />}
              {panel === 'voice' && (
                <>
                  <section className="surface-panel">
                    <h2>Dictation, with a final say</h2>
                    <p className="settings-detail-copy">
                      Your Android speech service turns speech into a message
                      draft. You can review and edit it before sending. The
                      speech service may process audio online.
                    </p>
                  </section>
                  <section className="settings-list surface-panel">
                    <SettingRow
                      icon={Mic}
                      title="Prefer offline dictation"
                      detail="Requests an offline recognizer when supported"
                      trailing={
                        <Switch
                          label="Prefer offline dictation"
                          checked={runtime?.preferOfflineVoice !== false}
                          disabled={busy || !runtime}
                          onChange={() =>
                            void update('preferences', {
                              preferOfflineVoice:
                                runtime?.preferOfflineVoice === false,
                            })
                          }
                        />
                      }
                    />
                  </section>
                </>
              )}
              {panel === 'privacy' && (
                <>
                  <section className="surface-panel">
                    <h2>Your private workspace</h2>
                    <p className="settings-detail-copy">
                      Conversations, credentials, configuration, and memory live
                      in Android private app storage. AndroClaw adds no account,
                      analytics, advertising, or proprietary backend.
                    </p>
                  </section>
                  <section className="surface-panel">
                    <h2>When a provider is involved</h2>
                    <p className="settings-detail-copy">
                      A cloud model receives your prompts and relevant context.
                      A local model server performs inference on its own host.
                      Local storage and local inference are separate choices.
                    </p>
                  </section>
                  <section className="surface-panel">
                    <h2>You stay in control</h2>
                    <p className="settings-detail-copy">
                      Review tool approvals before allowing a command. Only
                      explicitly selected files are attached to a message.
                      Encrypted backups use a passphrase you choose. Safe engine
                      migrations and rollback remain in development. Review app releases and engine compatibility in Updates.
                    </p>
                  </section>
                  <button
                    className="secondary wide"
                    onClick={() => open('storage')}
                  >
                    Explore local storage
                    <HardDrive size={16} />
                  </button>
                </>
              )}
              {(panel === 'tools' ||
                panel === 'diagnostics' ||
                panel === 'storage') && (
                <div className="legacy-panel">
                  {panel === 'tools' ? (
                    <SettingsTools />
                  ) : panel === 'diagnostics' ? (
                    <SettingsStatus />
                  ) : (
                    <SettingsStorage />
                  )}
                </div>
              )}
            </div>
          ) : (
            <>
              <PageHeader
                eyebrow="A SPACE THAT’S YOURS"
                title="Settings"
                description="Your intelligence. Your preferences. Your boundaries."
              />
              {error && (
                <p className="error" role="alert">
                  {error}
                </p>
              )}
              <div className="workspace-identity surface-panel">
                <span className="brand-mark" aria-hidden="true">
                  a
                </span>
                <div>
                  <h2>AndroClaw</h2>
                  <p>Your personal workspace on this phone</p>
                  <span className="tag quiet">
                    <ShieldCheck size={11} />
                    Local-first
                  </span>
                </div>
              </div>
              <section className="settings-group">
                <h2>Intelligence</h2>
                <div className="settings-list surface-panel">
                  <SettingRow
                    icon={BrainCircuit}
                    title="Models & providers"
                    detail="Accounts, API keys, and model preferences"
                    onClick={() => open('providers')}
                  />
                  <SettingRow
                    icon={Mic}
                    tone="blue"
                    title="Voice input"
                    detail="Dictation and offline preferences"
                    onClick={() => open('voice')}
                  />
                </div>
              </section>
              <section className="settings-group">
                <h2>Make yourself at home</h2>
                <div className="settings-list surface-panel">
                  <SettingRow
                    icon={Palette}
                    tone="violet"
                    title="Appearance"
                    detail={`${appearance.theme === 'system' ? 'Following your system' : appearance.theme === 'dark' ? 'Dark appearance' : 'Light appearance'} · glass & motion`}
                    onClick={() => open('appearance')}
                  />
                  <SettingRow
                    icon={Bell}
                    tone="amber"
                    title="Notifications"
                    detail="Categories, quiet hours, and Android permission"
                    onClick={() => open('notifications')}
                  />
                </div>
              </section>
              <section className="settings-group">
                <h2>On this device</h2>
                <div className="settings-list surface-panel">
                  <SettingRow
                    icon={Radio}
                    title="Runtime & background"
                    detail={
                      runtime?.state.message || 'Reading actual runtime status…'
                    }
                    onClick={() => open('runtime')}
                  />
                  <SettingRow
                    icon={HardDrive}
                    tone="blue"
                    title="Local storage"
                    detail="Workspace, runtime, and cache"
                    onClick={() => open('storage')}
                  />
                  <SettingRow
                    icon={RefreshCw}
                    title="App & engine updates"
                    detail="App releases and installed runtime compatibility"
                    onClick={() => open('updates')}
                  />
                  <SettingRow
                    icon={Archive}
                    title="Backup & restore"
                    detail="Encrypted copies of your assistant data"
                    onClick={() => open('backup')}
                  />
                  <SettingRow
                    icon={ShieldCheck}
                    title="Privacy & your data"
                    detail="What stays local and what providers receive"
                    onClick={() => open('privacy')}
                  />
                </div>
              </section>
              <section className="settings-group">
                <h2>A little further inside</h2>
                <div className="settings-list surface-panel">
                  <SettingRow
                    icon={Stethoscope}
                    tone="blue"
                    title="Diagnostics"
                    detail="Versions, process checks, and troubleshooting"
                    onClick={() => open('diagnostics')}
                  />
                  <SettingRow
                    icon={Puzzle}
                    title="Plugins & skills"
                    detail="Review capabilities, setup, and installed extensions"
                    onClick={() => navigate('/workspace/plugins')}
                  />
                  <SettingRow
                    icon={Wrench}
                    tone="amber"
                    title="Tools & integrations"
                    detail="Optional capabilities in your runtime"
                    onClick={() => open('tools')}
                  />
                  <SettingRow
                    icon={Info}
                    title="About AndroClaw"
                    detail="App version, source and license notices"
                    onClick={() => open('about')}
                  />
                  <SettingRow
                    icon={Terminal}
                    title="Advanced terminal"
                    detail="The full local shell, when you need it"
                    onClick={() => bridge.call('showTerminal')}
                  />
                </div>
              </section>
              <footer className="about-footer">
                <Sparkles size={19} aria-hidden="true" />
                <b>Made for a little more headspace.</b>
                <p>Powered by OpenClaw. Hosted by you.</p>
                <button
                  className="text-button"
                  onClick={() =>
                    bridge.call(
                      'openUrl',
                      'https://github.com/rzgrozt/AndroClaw',
                    )
                  }
                >
                  Source & releases
                  <ExternalLink size={12} />
                </button>
              </footer>
            </>
          )}
        </motion.div>
      </AnimatePresence>
    </div>
  )
}
