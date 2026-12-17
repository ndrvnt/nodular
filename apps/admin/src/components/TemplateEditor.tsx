import { Editor, type OnChange } from '@monaco-editor/react'

export interface TemplateEditorProps {
  readonly value: string
  readonly onChange: (value: string) => void
  readonly readOnly?: boolean
}

export function TemplateEditor({ value, onChange, readOnly = false }: TemplateEditorProps) {
  const handleChange: OnChange = (nextValue) => onChange(nextValue ?? '')

  return (
    <Editor
      height="600px"
      defaultLanguage="liquid"
      language="liquid"
      value={value}
      onChange={handleChange}
      options={{
        readOnly,
        minimap: { enabled: false },
        wordWrap: 'on',
        automaticLayout: true,
      }}
    />
  )
}
