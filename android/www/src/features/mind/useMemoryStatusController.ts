import { useState } from 'react'
import { useGateway, useResource } from '../../product/hooks'
import type { MemoryStatus, ConsolidationDiary } from './memory-status.service'

export function useMemoryStatusController(agentId: string) {
  const connection = useGateway()
  const [open, setOpen] = useState(false)
  const [diaryOpen, setDiaryOpen] = useState(false)
  const [revision, setRevision] = useState(0)
  const status = useResource<MemoryStatus>(
    'doctor.memory.status',
    { agentId, probe: false },
    revision,
    { enabled: open },
  )
  const diary = useResource<ConsolidationDiary>(
    'doctor.memory.dreamDiary',
    { agentId },
    revision,
    { enabled: open && diaryOpen },
  )
  return {
    connection,
    open,
    setOpen,
    diaryOpen,
    setDiaryOpen,
    status,
    diary,
    refresh: () => setRevision((value) => value + 1),
  }
}
