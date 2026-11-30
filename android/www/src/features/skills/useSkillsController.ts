import { useState, useSyncExternalStore } from 'react'
import { gateway } from '../../lib/gateway'
import { confirmAction } from '../../lib/confirmAction'
import { useGateway, useResource } from '../../product/hooks'
import {
  setSkillEnabled,
  waitForSkillPreference,
  installSkillDependencies,
  type Skill,
  type SkillInstaller,
} from './skills.service'
import { skillOperations } from './skills.operations'

export function useSkillsController(agentId: string) {
  const connection = useGateway()
  const operation = useSyncExternalStore(
    skillOperations.subscribe,
    skillOperations.snapshot,
  )
  const [revision, setRevision] = useState(0)
  const resource = useResource<{ skills?: Skill[] }>(
    'skills.status',
    { agentId },
    revision + operation.revision,
  )
  const canUpdate =
    connection.status === 'ready' && connection.supported('skills.update')
  const canInstall =
    connection.status === 'ready' && connection.supported('skills.install')
  async function toggle(skill: Skill) {
    if (!skill.skillKey || !canUpdate || operation.busy) return
    const skillKey = skill.skillKey
    await skillOperations.perform(`Updating ${skill.name}…`, async () => {
      const enabled = !!skill.disabled
      await setSkillEnabled(gateway, skillKey, enabled)
      const controller = new AbortController()
      await waitForSkillPreference(
        gateway,
        agentId,
        skillKey,
        enabled,
        controller.signal,
      )
      return `Preference for ${skill.name} saved to OpenClaw.`
    })
  }
  async function install(skill: Skill, installer: SkillInstaller) {
    if (
      !canInstall ||
      operation.busy ||
      !skill.install?.some((option) => option.id === installer.id)
    )
      return
    if (
      !(await confirmAction({
        title: `Install dependencies for ${skill.name}?`,
        description: `“${installer.label}” can download and execute packages. OpenClaw selects the installation location and enforces its installation policy.`,
        confirmLabel: 'Install dependencies',
      }))
    )
      return
    await skillOperations.perform(
      `Installing dependencies for ${skill.name}…`,
      async () => {
        const result = await installSkillDependencies(
          gateway,
          agentId,
          skill.name,
          installer.id,
        )
        if (result.ok !== true)
          throw new Error(
            result.message ||
              'The installer did not complete. Refresh availability before retrying.',
          )
        return `The dependency installer for ${skill.name} completed. OpenClaw reports readiness below.`
      },
    )
  }
  return {
    connection,
    resource,
    operation,
    canUpdate,
    canInstall,
    toggle,
    install,
    retry: () => {
      skillOperations.clearFeedback()
      setRevision((value) => value + 1)
    },
  }
}
