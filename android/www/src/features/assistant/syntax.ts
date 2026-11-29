import { createLowlight } from 'lowlight'
import javascript from 'highlight.js/lib/languages/javascript'
import typescript from 'highlight.js/lib/languages/typescript'
import python from 'highlight.js/lib/languages/python'
import bash from 'highlight.js/lib/languages/bash'
import json from 'highlight.js/lib/languages/json'
import css from 'highlight.js/lib/languages/css'
import xml from 'highlight.js/lib/languages/xml'
import sql from 'highlight.js/lib/languages/sql'

const syntax = createLowlight({
  javascript,
  typescript,
  python,
  bash,
  json,
  css,
  xml,
  sql,
})

/** Highlight only declared, bundled languages. Large/unknown blocks retain plain text. */
export function highlightCode(text: string, language: string) {
  if (text.length > 50_000 || !syntax.registered(language.toLowerCase()))
    return null
  try {
    return syntax.highlight(language.toLowerCase(), text).children
  } catch {
    return null
  }
}
