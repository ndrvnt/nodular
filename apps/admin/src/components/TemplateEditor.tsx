import { Editor, type OnChange } from '@monaco-editor/react'

export interface TemplateEditorProps {
  readonly value: string
  readonly onChange: (value: string) => void
  readonly readOnly?: boolean
  readonly language?: string
  readonly height?: string
}

export function TemplateEditor({
  value,
  onChange,
  readOnly = false,
  language = 'liquid',
  height = '600px',
}: TemplateEditorProps) {
  const handleChange: OnChange = (nextValue) => onChange(nextValue ?? '')

  return (
    <Editor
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
  )
}
