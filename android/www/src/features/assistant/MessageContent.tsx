import { isValidElement, memo, useState, type ReactNode } from 'react'
import Markdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { Copy } from 'lucide-react'
import { bridge } from '../../lib/bridge'
import { transferText } from '../../lib/native'
import { externalMessageLink } from './messageLinks'
import { highlightCode } from './syntax'
import type { RootContent } from 'hast'

function syntaxNode(node: RootContent, key: string): ReactNode {
  if (node.type === 'text') return node.value
  if (node.type !== 'element' || node.tagName !== 'span') return null
  const classes = node.properties.className
  const className = Array.isArray(classes)
    ? classes.filter((value) => typeof value === 'string').join(' ')
    : ''
  return (
    <span key={key} className={className}>
      {node.children.map((child, index) =>
        syntaxNode(child, `${key}-${index}`),
      )}
    </span>
  )
}

function CodeBlock({ children }: { children?: ReactNode }) {
  const [status, setStatus] = useState('')
  const code = isValidElement<{ className?: string; children?: ReactNode }>(
    children,
  )
    ? children.props
    : undefined
  const text = typeof code?.children === 'string' ? code.children : ''
  const language = code?.className?.replace(/^language-/, '') || 'Code'
  const syntax = highlightCode(text, language)
  const displayed = syntax ? (
    <code className={code?.className}>
      {syntax.map((node, index) => syntaxNode(node, String(index)))}
    </code>
  ) : (
    children
  )
  const lines = text.trimEnd().split('\n').length
  async function copy() {
    try {
      await transferText('copy', text)
      setStatus('Copied')
    } catch {
      setStatus('Copy could not finish. Select the code and try again.')
    }
  }
  return (
    <div className="code-block">
      <div className="code-heading">
        <span>{language}</span>
        <button
          type="button"
          onClick={() => void copy()}
          aria-label="Copy code"
        >
          <Copy size={14} aria-hidden="true" />
          Copy
        </button>
      </div>
      {lines > 40 ? (
        <details>
          <summary>Show {lines} lines</summary>
          <pre>{displayed}</pre>
        </details>
      ) : (
        <pre>{displayed}</pre>
      )}
      {status && (
        <p className="fine-print" role="status">
          {status}
        </p>
      )}
    </div>
  )
}

export const MessageContent = memo(function MessageContent({
  text,
  streaming = false,
}: {
  text: string
  streaming?: boolean
}) {
  return (
    <div className="markdown">
      <Markdown
        remarkPlugins={[remarkGfm]}
        urlTransform={externalMessageLink}
        components={{
          a: ({ href, children }) =>
            href ? (
              <button
                className="inline-link"
                onClick={() => bridge.call('openUrl', href)}
              >
                {children} ↗
              </button>
            ) : (
              <span>{children}</span>
            ),
          img: ({ alt }) => <span>[Image: {alt || 'attachment'}]</span>,
          pre: ({ children }) => <CodeBlock>{children}</CodeBlock>,
        }}
      >
        {text}
      </Markdown>
      {streaming && (
        <span className="stream-caret" aria-label="Receiving response" />
      )}
    </div>
  )
})
