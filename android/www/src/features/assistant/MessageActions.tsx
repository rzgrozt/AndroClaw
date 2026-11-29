import { useRef, useState } from 'react'
import { MoreHorizontal, type LucideIcon } from 'lucide-react'
import { useBackHandler } from '../../lib/backNavigation'
import { usePageActive } from '../../app/lifecycle/PageActivity'

interface MessageAction {
  label: string
  icon: LucideIcon
  disabled?: boolean
  run(): void
}

export function MessageActions({ actions }: { actions: MessageAction[] }) {
  const disclosure = useRef<HTMLDetailsElement>(null)
  const [open, setOpen] = useState(false)
  const active = usePageActive()
  function close() {
    if (disclosure.current) disclosure.current.open = false
    setOpen(false)
  }
  useBackHandler(open && active, close)
  if (!actions.length) return null
  return (
    <details
      ref={disclosure}
      className="message-action-menu"
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary>
        <MoreHorizontal size={17} aria-hidden="true" />
        <span>Actions</span>
      </summary>
      <div
        className="message-actions"
        role="group"
        aria-label="Message commands"
      >
        {actions.map(({ label, icon: Icon, disabled, run }) => (
          <button
            key={label}
            type="button"
            disabled={disabled}
            onClick={() => {
              close()
              run()
            }}
          >
            <Icon size={14} aria-hidden="true" />
            {label}
          </button>
        ))}
      </div>
    </details>
  )
}
