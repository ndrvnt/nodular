import { useId, useRef, useState } from 'react'

import { Editor, type OnChange, type OnMount } from '@monaco-editor/react'

export interface TemplateEditorProps {
  readonly value: string
  readonly onChange: (value: string) => void
  readonly readOnly?: boolean
  readonly language?: string
  readonly liquidMenu?: boolean
  readonly height?: string
}

export function TemplateEditor({
  value,
  onChange,
  readOnly = false,
  language = 'liquid',
  height = '600px',
  liquidMenu = false,
}: TemplateEditorProps) {
  const menuId = useId()
  const editorRef = useRef<Parameters<OnMount>[0]>()
  const [ready, setReady] = useState(false)
  const snippets = [
    { label: 'Proprietà del componente', value: '{{ props.title | escape }}' },
    { label: 'Titolo della pagina', value: '{{ page.title | escape }}' },
    { label: 'Lingua della pagina', value: '{{ page.locale | escape }}' },
    {
      label: 'Condizione if / else',
      value:
        '{% if props.title %}\n  {{ props.title | escape }}\n{% else %}\n  Testo alternativo\n{% endif %}',
    },
    {
      label: 'Ciclo for',
      value:
        '{% assign items = props.items | default: "" %}\n{% for item in items %}\n  {{ item }}\n{% endfor %}',
    },
    { label: 'Variabile assign', value: '{% assign title = props.title | default: page.title %}' },
    { label: 'Commento', value: '{% comment %}\n  Commento\n{% endcomment %}' },
  ]
  function insert(value: string): void {
    const editor = editorRef.current
    const selection = editor?.getSelection()
    if (!editor || !selection) return
    editor.pushUndoStop()
    editor.executeEdits('liquid-menu', [{ range: selection, text: value, forceMoveMarkers: true }])
    editor.pushUndoStop()
    editor.focus()
  }
  const handleChange: OnChange = (nextValue) => onChange(nextValue ?? '')

  return (
    <>
      {liquidMenu && language === 'liquid' && !readOnly ? (
        <div className="field">
          <label htmlFor={menuId}>Inserisci Liquid</label>
          <select
            id={menuId}
            value=""
            disabled={!ready}
            onChange={(event) => insert(event.target.value)}
          >
            <option value="" disabled>
              Scegli un tag o una variabile
            </option>
            {snippets.map((snippet) => (
              <option key={snippet.label} value={snippet.value}>
                {snippet.label}
              </option>
            ))}
          </select>
        </div>
      ) : null}
      <Editor
        onMount={(editor) => {
          editorRef.current = editor
          setReady(true)
        }}
        height={height}
        defaultLanguage={language}
        language={language}
        value={value}
        onChange={handleChange}
        options={{
          readOnly,
          minimap: { enabled: false },
          wordWrap: 'on',
          automaticLayout: true,
        }}
      />
    </>
  )
}
