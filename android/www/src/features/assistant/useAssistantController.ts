import { useCallback, useEffect, useRef, useState } from 'react'
import { gateway } from '../../lib/gateway'
import { emptyDraft, type Draft } from '../../lib/attachments'
import type { Message } from '../../lib/conversation'
import { confirmAction } from '../../lib/confirmAction'
import { useRoute } from '../../lib/router'
import { parseProductRoute, routePath } from '../../app/navigation/routes'
import { usePageActive } from '../../app/lifecycle/PageActivity'
import { DraftRepository } from '../../state/drafts/draftRepository'
import {
  useGateway,
  useResource,
  errorText,
  type Model,
} from '../../product/hooks'
import { useConversation } from '../../product/useConversation'
import { AssistantService, type Session } from './assistant.service'

const assistantService = new AssistantService(gateway)
export function useAssistantController() {
  const connection = useGateway()
  const active = usePageActive()
  const { path, navigate } = useRoute()
  const targetSession = parseProductRoute(path).sessionKey
  const [revision, setRevision] = useState(0)
  const [selected, setSelected] = useState(
    () => localStorage.getItem('androclaw.selectedSession') || '',
  )
  const [drawer, setDrawer] = useState(false)
  const [drafts] = useState(() => new DraftRepository(localStorage))
  const [draft, setDraft] = useState<Draft>(() => drafts.get(selected))
  const draftRef = useRef(draft)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [sessionLimit, setSessionLimit] = useState(100)
  const mutationPending = useRef(false)
  const roster = useResource<{ sessions: Session[] }>(
    'sessions.list',
    { limit: sessionLimit },
    revision,
  )
  const history = useConversation(selected, revision)
  const { stream, runId, tools } = history
  const models = useResource<{ models: Model[] }>('models.list', {}, revision)
  const bottom = useRef<HTMLDivElement>(null)
  const scroller = useRef<HTMLDivElement>(null)
  const follow = useRef(true)
  const [showLatest, setShowLatest] = useState(false)
  const selectedRef = useRef(selected)
  selectedRef.current = selected
  const session = roster.data?.sessions.find((item) => item.key === selected)

  useEffect(
    () =>
      gateway.on((event) => {
        if (['androclaw.reconnected', 'sessions.changed'].includes(event.event))
          setRevision((value) => value + 1)
      }),
    [],
  )
  useEffect(() => {
    if (active && follow.current)
      bottom.current?.scrollIntoView({ block: 'end' })
  }, [history.messages, stream, tools, active])
  function updateDraft(owner: string, update: (draft: Draft) => Draft) {
    const previous =
      owner === selectedRef.current ? draftRef.current : drafts.get(owner)
    let next = update(previous)
    if (
      next.text !== previous.text ||
      next.attachments.map((file) => file.id).join() !==
        previous.attachments.map((file) => file.id).join()
    ) {
      next = { ...next, deliveryId: undefined }
    }
    drafts.set(owner, next)
    if (owner === selectedRef.current) {
      draftRef.current = next
      setDraft(next)
    }
  }
  const choose = useCallback(
    (key: string, suppliedDraft?: Draft, updateRoute = true) => {
      follow.current = true
      setShowLatest(false)
      const next = suppliedDraft || drafts.get(key)
      if (suppliedDraft) drafts.set(key, next)
      draftRef.current = next
      setDraft(next)
      selectedRef.current = key
      setSelected(key)
      setDrawer(false)
      setError('')
      localStorage.setItem('androclaw.selectedSession', key)
      if (
        updateRoute &&
        parseProductRoute(window.location.hash).destination === 'assistant'
      )
        navigate(
          routePath({ destination: 'assistant', sessionKey: key || undefined }),
        )
    },
    [drafts, navigate],
  )
  useEffect(() => {
    if (targetSession && targetSession !== selectedRef.current) {
      choose(targetSession, undefined, false)
      follow.current = true
      setRevision((value) => value + 1)
    }
  }, [targetSession, choose])
  useEffect(() => {
    const listener = (event: Event) => {
      const key = (event as CustomEvent<string>).detail
      if (typeof key === 'string' && key.length <= 2048) {
        choose(key)
        follow.current = true
        setRevision((value) => value + 1)
      }
    }
    window.addEventListener('androclaw:selectSession', listener)
    return () => window.removeEventListener('androclaw:selectSession', listener)
  }, [choose])
  async function createSession(initialDraft?: Draft): Promise<string> {
    const created = await assistantService.create()
    const movingNewDraft = !!initialDraft && !selectedRef.current
    choose(created.key, initialDraft)
    if (movingNewDraft) drafts.remove('')
    setRevision((value) => value + 1)
    return created.key
  }
  async function deliver(key: string, outgoing: Draft, guarded = false) {
    if (outgoing.model !== undefined)
      await assistantService.setModel(key, outgoing.model)
    const sent = await assistantService.send(key, outgoing, guarded)
    updateDraft(key, (current) =>
      current === outgoing ? emptyDraft() : current,
    )
    if (selectedRef.current === key) {
      history.trackRun(key, sent.runId || '')
      setRevision((value) => value + 1)
    }
  }
  async function send() {
    let outgoing = draftRef.current
    const message = outgoing.text.trim()
    if (
      (!message && !outgoing.attachments.length) ||
      busy ||
      runId ||
      connection.status !== 'ready'
    )
      return
    if (drafts.needsAttachments(selectedRef.current)) {
      setError(
        'Select the original attachments again before sending, or clear this draft to write a new message.',
      )
      return
    }
    if (!outgoing.deliveryId) {
      updateDraft(selectedRef.current, (current) => ({
        ...current,
        deliveryId: crypto.randomUUID(),
      }))
      outgoing = draftRef.current
    }
    setBusy(true)
    setError('')
    follow.current = true
    setShowLatest(false)
    try {
      const key = selectedRef.current || (await createSession(outgoing))
      await deliver(key, outgoing)
      if (!selected) drafts.remove('')
    } catch (e) {
      setError(`${errorText(e)} Reconnect to check delivery before retrying.`)
    } finally {
      setBusy(false)
    }
  }
  async function retry(user: Message) {
    const entryId = user.__openclaw?.id
    if (!entryId || busy || runId || connection.status !== 'ready') return
    const owner = selectedRef.current
    setBusy(true)
    setError('')
    try {
      const fork = await assistantService.fork(owner, entryId)
      const initial = fork.draft
      setRevision((value) => value + 1)
      if (selectedRef.current !== owner) {
        drafts.set(fork.key, initial)
        return
      }
      choose(fork.key, initial)
      // Files not supplied by the engine must be explicitly selected again, never silently omitted.
      if ((user.__openclaw?.media?.length || 0) > initial.attachments.length) {
        setError(
          'This retry opens a new conversation. Select the original files again before sending.',
        )
        return
      }
      if (!initial.text.trim() && !initial.attachments.length) {
        setError('Add a message or reselect its attachments to retry.')
        return
      }
      await deliver(fork.key, initial, true)
    } catch (e) {
      setError(errorText(e))
    } finally {
      setBusy(false)
    }
  }
  async function mutate(action: () => Promise<unknown>) {
    if (mutationPending.current) return false
    mutationPending.current = true
    setBusy(true)
    setError('')
    try {
      await action()
      setRevision((value) => value + 1)
      return true
    } catch (e) {
      setError(errorText(e))
      return false
    } finally {
      mutationPending.current = false
      setBusy(false)
    }
  }
  async function deleteConversation() {
    const owner = selectedRef.current
    if (
      !(await confirmAction({
        title: 'Delete this conversation?',
        description:
          'The conversation and its transcript will be removed from OpenClaw. This cannot be undone.',
        confirmLabel: 'Delete conversation',
        destructive: true,
      }))
    )
      return
    if (await mutate(() => assistantService.remove(owner))) {
      if (selectedRef.current === owner) choose('')
      drafts.remove(owner)
    }
  }
  const messages = selected ? history.messages : []
  return {
    connection,
    selected,
    drawer,
    setDrawer,
    draft,
    drafts,
    busy,
    error,
    setError,
    canLoadMore:
      (roster.data?.sessions.length || 0) >= sessionLimit && sessionLimit < 500,
    loadMore: () => setSessionLimit((limit) => Math.min(500, limit + 100)),
    roster,
    history,
    stream,
    runId,
    tools,
    models,
    bottom,
    scroller,
    onScroll: () => {
      const box = scroller.current
      if (box) {
        const next = box.scrollHeight - box.scrollTop - box.clientHeight < 100
        if (next !== follow.current) {
          follow.current = next
          setShowLatest(!next)
        }
      }
    },
    showLatest,
    jumpToLatest: () => {
      follow.current = true
      setShowLatest(false)
      bottom.current?.scrollIntoView({ block: 'end' })
    },
    session,
    choose,
    createSession,
    send,
    retry,
    renameConversation: (label: string) =>
      mutate(() => assistantService.rename(selectedRef.current, label)),
    stop: () => mutate(() => assistantService.stop(selectedRef.current, runId)),
    deleteConversation,
    updateDraft,
    messages,
  }
}
