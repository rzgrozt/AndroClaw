import { useEffect, useRef, useState } from 'react'
import { bridge } from '../../lib/bridge'
import { native } from '../../lib/native'
import { gateway } from '../../lib/gateway'
import {
  installationView,
  type InstallationSnapshot,
} from '../../lib/installation'
import { useGateway, errorText } from '../../product/hooks'

type Step = 'welcome' | 'prepare' | 'connect' | 'personalize' | 'ready'
function readInstallation(): InstallationSnapshot {
  return {
    setup: bridge.callJson('getSetupStatus') || {},
    bootstrap: bridge.callJson('getSetupState') || {},
    run: bridge.callJson('getRunState') || {},
    result: bridge.callJson('getSetupResult') || {},
  }
}
export function useOnboardingController() {
  const [installation, setInstallation] = useState(readInstallation)
  const [step, setStep] = useState<Step>(() => {
    const view = installationView(readInstallation())
    return view.running || view.error
      ? 'prepare'
      : view.ready
        ? 'connect'
        : 'welcome'
  })
  const [failure, setFailure] = useState('')
  const [name, setName] = useState('AndroClaw')
  const [instructions, setInstructions] = useState(
    'Be thoughtful, clear, and practical. Ask before taking actions with consequences.',
  )
  const [busy, setBusy] = useState(false)
  const [details, setDetails] = useState(false)
  const [elapsed, setElapsed] = useState(0)
  const engineRequested = useRef(false)
  const requestAt = useRef(0)
  const connectionStart = useRef<Promise<void> | null>(null)
  const view = installationView(installation)
  const connection = useGateway()
  useEffect(() => {
    if (step !== 'prepare') return
    let current = true
    let finishing = false
    const began = Date.now()
    async function poll() {
      const snapshot = readInstallation()
      const projected = installationView(snapshot)
      if (!current) return
      setInstallation(snapshot)
      setElapsed(Math.floor((Date.now() - began) / 1000))
      // Native refresh starts asynchronously. A previous failure remains visible briefly;
      // it must not turn a new retry into an immediate failure or duplicate a runner.
      if (
        requestAt.current &&
        Date.now() - requestAt.current < 2500 &&
        !projected.running &&
        !projected.ready
      )
        return
      if (projected.error) {
        setFailure(projected.error)
        return
      }
      if (projected.ready && !finishing) {
        finishing = true
        try {
          if (current) {
            setFailure('')
            setStep('connect')
          }
        } catch (error) {
          if (current) {
            finishing = false
            setFailure(errorText(error))
          }
        }
      } else if (
        snapshot.setup.bootstrapInstalled &&
        !snapshot.setup.platformInstalled &&
        !projected.running &&
        !engineRequested.current
      ) {
        engineRequested.current = true
        requestAt.current = Date.now()
        bridge.call('startRun', 'SETUP', false)
      } else if (
        engineRequested.current &&
        requestAt.current &&
        Date.now() - requestAt.current > 30_000 &&
        !projected.running &&
        !projected.ready
      ) {
        setFailure(
          'The installer did not start. Tap Resume installation to try again.',
        )
      }
    }
    void poll()
    const timer = setInterval(() => {
      void poll()
    }, 1000)
    return () => {
      current = false
      clearInterval(timer)
    }
  }, [step])
  useEffect(() => {
    if (step !== 'connect') return
    let current = true
    connectionStart.current ??= native('initialize').then(() =>
      gateway.connect(),
    )
    connectionStart.current.catch((error) => {
      connectionStart.current = null
      if (current) setFailure(errorText(error))
    })
    return () => {
      current = false
    }
  }, [step])
  function prepare() {
    if (!window.OpenClaw) {
      setFailure('Use the Android app to prepare its local runtime.')
      return
    }
    const snapshot = readInstallation()
    setInstallation(snapshot)
    setFailure('')
    requestAt.current = Date.now()
    bridge.call(
      'saveToolSelections',
      JSON.stringify({
        tmux: false,
        ttyd: false,
        dufs: false,
        'claude-code': false,
        'gemini-cli': false,
        'codex-cli': false,
      }),
    )
    if (!installationView(snapshot).running) {
      if (!snapshot.setup.bootstrapInstalled) {
        engineRequested.current = false
        bridge.call('startSetup')
      } else {
        engineRequested.current = true
        bridge.call('startRun', 'SETUP', false)
      }
    }
    setStep('prepare')
  }
  async function personalize() {
    if (busy) return
    setBusy(true)
    setFailure('')
    try {
      await gateway.request('agents.files.set', {
        agentId: 'main',
        name: 'SOUL.md',
        content: `# Identity\n\nYour name is ${name.trim() || 'AndroClaw'}.\n\n${instructions.trim()}\n`,
      })
      setStep('ready')
    } catch (e) {
      setFailure(errorText(e))
    } finally {
      setBusy(false)
    }
  }
  const index =
    step === 'welcome' || step === 'prepare' ? 0 : step === 'connect' ? 1 : 2
  async function retryConnection() {
    setFailure('')
    try {
      await native('start')
      await gateway.connect()
    } catch (error) {
      setFailure(errorText(error))
    }
  }
  return {
    installation,
    step,
    setStep,
    failure,
    setFailure,
    name,
    setName,
    instructions,
    setInstructions,
    busy,
    details,
    setDetails,
    elapsed,
    view,
    connection,
    index,
    prepare,
    personalize,
    retryConnection,
    pause: () => bridge.call('cancelRun'),
  }
}
