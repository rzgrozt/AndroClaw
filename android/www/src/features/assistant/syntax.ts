import { createLowlight } from 'lowlight'
import javascript from 'highlight.js/lib/languages/javascript'
import typescript from 'highlight.js/lib/languages/typescript'
import python from 'highlight.js/lib/languages/python'
import bash from 'highlight.js/lib/languages/bash'
import json from 'highlight.js/lib/languages/json'
import css from 'highlight.js/lib/languages/css'
import xml from 'highlight.js/lib/languages/xml'
import sql from 'highlight.js/lib/languages/sql'

let syntax: ReturnType<typeof createLowlight> | undefined
let initialized = false

/** Highlight only declared, bundled languages. Large/unknown blocks retain plain text. */
export function highlightCode(text: string, language: string) {
  if (text.length > 50_000) return null
  try {
    // Initialize optional grammars only when code is first shown. Older WebViews
    // retain readable plain text if the parser cannot initialize.
    if (!initialized) {
      initialized = true
      syntax = createLowlight({
        javascript,
        typescript,
        python,
        bash,
        json,
        css,
        xml,
        sql,
      })
    }
    if (!syntax?.registered(language.toLowerCase())) return null
    return syntax.highlight(language.toLowerCase(), text).children
  } catch {
    return null
  }
}
