import { useEffect, useState } from 'react'
import type { JSONContent } from '@tiptap/core'

import type { ContentFieldDefinition } from '../api.js'
import { BlockEditor } from './BlockEditor.js'

const emptyDocument: JSONContent = { type: 'doc', content: [] }

function fieldLabel(name: string): string {
  const label = name.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[-_]/g, ' ')
  return label.charAt(0).toUpperCase() + label.slice(1)
}

function fieldId(name: string): string {
  return `content-field-${name.replace(/[^a-zA-Z0-9_-]/g, '-')}`
}

function stringValue(value: unknown): string {
  return typeof value === 'string' || typeof value === 'number' ? String(value) : ''
}

function fieldOptions(field: ContentFieldDefinition): readonly string[] {
  return field.options ?? []
}

export interface DynamicContentFieldProps {
  readonly field: ContentFieldDefinition
  readonly value: unknown
  readonly onChange: (value: unknown) => void
}

export function DynamicContentField({ field, value, onChange }: DynamicContentFieldProps) {
  const id = fieldId(field.name)
  const label = fieldLabel(field.name)
  const required = field.required === true

  if (field.type === 'richText') {
    const richTextValue =
      value && typeof value === 'object' ? (value as JSONContent) : emptyDocument
    return (
      <div className="field field-wide structured-field">
        <div className="structured-field-heading">
          <label htmlFor={id}>{label}</label>
          <span className="panel-tag">TipTap</span>
        </div>
        <BlockEditor value={richTextValue} onChange={onChange} />
      </div>
    )
  }

  if (field.type === 'boolean') {
    return (
      <label className="checkbox-field" htmlFor={id}>
        <input
          id={id}
          type="checkbox"
          checked={value === true}
          onChange={(event) => onChange(event.target.checked)}
        />
        <span>
          {label}
          {required ? ' *' : ''}
        </span>
      </label>
    )
  }

  if (field.type === 'select') {
    return (
      <div className="field">
        <label htmlFor={id}>{label}</label>
        <select
          id={id}
          value={stringValue(value)}
          required={required}
          onChange={(event) => onChange(event.target.value || undefined)}
        >
          {!required ? <option value="">Seleziona…</option> : null}
          {fieldOptions(field).map((option) => (
            <option value={option} key={option}>
              {option}
            </option>
          ))}
        </select>
      </div>
    )
  }

  if (field.type === 'multiSelect') {
    const selected = Array.isArray(value)
      ? value.filter((item): item is string => typeof item === 'string')
      : []
    return (
      <div className="field">
        <label htmlFor={id}>{label}</label>
        <select
          id={id}
          multiple
          value={selected}
          required={required}
          onChange={(event) =>
            onChange(Array.from(event.target.selectedOptions, (option) => option.value))
          }
        >
          {fieldOptions(field).map((option) => (
            <option value={option} key={option}>
              {option}
            </option>
          ))}
        </select>
      </div>
    )
  }

  if (
    field.type === 'text' ||
    field.type === 'number' ||
    field.type === 'date' ||
    field.type === 'datetime'
  ) {
    const inputType =
      field.type === 'number'
        ? 'number'
        : field.type === 'date'
          ? 'date'
          : field.type === 'datetime'
            ? 'datetime-local'
            : 'text'
    return (
      <div className="field">
        <label htmlFor={id}>{label}</label>
        <input
          id={id}
          type={inputType}
          value={stringValue(value)}
          required={required}
          onChange={(event) => {
            const nextValue = event.target.value
            onChange(
              field.type === 'number'
                ? nextValue === ''
                  ? undefined
                  : Number(nextValue)
                : nextValue,
            )
          }}
        />
      </div>
    )
  }

  return <JsonContentField field={field} value={value} onChange={onChange} />
}

function JsonContentField({ field, value, onChange }: DynamicContentFieldProps) {
  const label = fieldLabel(field.name)
  const id = fieldId(field.name)
  const required = field.required === true
  const serialized = value === undefined ? '' : JSON.stringify(value, null, 2)
  const [text, setText] = useState(serialized)
  const [parseError, setParseError] = useState(false)

  useEffect(() => {
    setText(serialized)
    setParseError(false)
  }, [serialized])

  return (
    <div className="field field-wide">
      <label htmlFor={id}>{label}</label>
      <textarea
        id={id}
        rows={6}
        value={text}
        required={required}
        onChange={(event) => setText(event.target.value)}
        onBlur={() => {
          try {
            onChange(text.trim() ? JSON.parse(text) : undefined)
            setParseError(false)
          } catch {
            setParseError(true)
          }
        }}
      />
      <small className={parseError ? 'error' : 'muted'}>
        {parseError
          ? 'JSON non valido: correggi il valore prima di proseguire.'
          : `Campo ${field.type} in formato JSON strutturato.`}
      </small>
    </div>
  )
}
