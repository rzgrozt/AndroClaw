import { useState } from 'react'
import { Check, ChevronDown, Search } from 'lucide-react'
import { Sheet } from '../../product/ui/Sheet'
import type { Model } from '../../product/hooks'

interface Props {
  models: Model[]
  value: string
  disabled: boolean
  pending?: boolean
  error?: string
  onChange(model: string): void
  label?: string
  description?: string
}

export function ModelPicker({
  models,
  value,
  disabled,
  pending,
  error,
  onChange,
  label = 'Conversation model',
  description = 'Your choice applies to the next message. Provider credentials are managed in Settings.',
}: Props) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const chosen = models.find(
    (model) => `${model.provider}/${model.id}` === value,
  )
  const filtered = models.filter((model) =>
    `${model.provider} ${model.name} ${model.id}`
      .toLowerCase()
      .includes(query.toLowerCase()),
  )
  function choose(model: string) {
    onChange(model)
    setOpen(false)
  }
  return (
    <>
      <button
        type="button"
        className="model-trigger"
        aria-label={label}
        aria-haspopup="dialog"
        disabled={disabled}
        onClick={() => {
          setQuery('')
          setOpen(true)
        }}
      >
        <span>{chosen?.name || value || 'Default model'}</span>
        <ChevronDown size={13} aria-hidden="true" />
      </button>
      <Sheet
        open={open}
        onClose={() => setOpen(false)}
        title="Choose a model"
        description={description}
      >
        <label className="search-field">
          <Search size={16} aria-hidden="true" />
          <input
            type="search"
            aria-label="Search models"
            placeholder="Search models or providers"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
        <div
          className="model-options"
          role="group"
          aria-label="Available models"
        >
          <button
            type="button"
            className="model-option"
            aria-pressed={!value}
            onClick={() => choose('')}
          >
            <span>
              <b>Default model</b>
              <small>Use your configured assistant default</small>
            </span>
            {!value && <Check size={18} aria-hidden="true" />}
          </button>
          {pending && (
            <p className="inline-status" role="status">
              <span className="spinner" />
              Loading models…
            </p>
          )}
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          {filtered.map((model) => {
            const reference = `${model.provider}/${model.id}`
            const selected = value === reference
            return (
              <button
                key={reference}
                type="button"
                className="model-option"
                aria-pressed={selected}
                disabled={model.available === false}
                onClick={() => choose(reference)}
              >
                <span>
                  <b>{model.name || model.id}</b>
                  <small>
                    {model.provider}
                    {model.available === false
                      ? ` · ${model.unavailableReason || 'Unavailable'}`
                      : ''}
                  </small>
                </span>
                {selected && <Check size={18} aria-hidden="true" />}
              </button>
            )
          })}
          {!pending && !error && !filtered.length && (
            <p className="fine-print">
              {query
                ? 'No models match this search.'
                : 'Connect a provider in Settings to discover models.'}
            </p>
          )}
        </div>
      </Sheet>
    </>
  )
}
