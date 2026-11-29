import { useState } from 'react'
import { MessageContent } from './MessageContent'

/** Completed canonical output stays inspectable without parsing hidden Markdown. */
export function ToolResult({ text }: { text: string }) {
  const [open, setOpen] = useState(false)
  return (
    <details
      className="tool-result"
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary>View tool result</summary>
      {open && <MessageContent text={text || 'No text output was recorded.'} />}
    </details>
  )
}
