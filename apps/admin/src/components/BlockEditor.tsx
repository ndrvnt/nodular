import Link from '@tiptap/extension-link'
import TextAlign from '@tiptap/extension-text-align'
import Underline from '@tiptap/extension-underline'
import Highlight from '@tiptap/extension-highlight'
import Subscript from '@tiptap/extension-subscript'
import Superscript from '@tiptap/extension-superscript'
import { Node, type Editor, type JSONContent } from '@tiptap/core'
import { EditorContent, useEditor } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import { useEffect, useState } from 'react'

import { adminApi } from '../api.js'

const ComponentBlock = Node.create({
  name: 'component',
  group: 'block',
  atom: true,
  addAttributes() {
    return { name: { default: '' } }
  },
  parseHTML() {
    return [{ tag: 'div[data-component]' }]
  },
  renderHTML({ node }) {
    return [
      'div',
      { 'data-component': node.attrs.name, class: 'component-placeholder' },
      `Componente: ${node.attrs.name}`,
    ]
  },
})

interface AvailableComponent {
  readonly name: string
}

export interface BlockEditorProps {
  readonly value: JSONContent | string | null
  readonly onChange: (value: JSONContent) => void
  readonly editable?: boolean
}

interface Tool {
  readonly label: string
  readonly title: string
  readonly run: (editor: Editor) => void
  readonly can: (editor: Editor) => boolean
  readonly active?: (editor: Editor) => boolean
}

const tools: readonly Tool[][] = [
  [
    {
      label: 'U',
      title: 'Sottolineato',
      run: (e) => {
        e.chain().focus().toggleUnderline().run()
      },
      can: (e) => e.can().toggleUnderline(),
      active: (e) => e.isActive('underline'),
    },
    {
      label: 'Evidenzia',
      title: 'Evidenziato',
      run: (e) => {
        e.chain().focus().toggleHighlight().run()
      },
      can: (e) => e.can().toggleHighlight(),
      active: (e) => e.isActive('highlight'),
    },
    {
      label: 'x₂',
      title: 'Pedice',
      run: (e) => {
        e.chain().focus().unsetSuperscript().toggleSubscript().run()
      },
      can: (e) => e.can().toggleSubscript(),
      active: (e) => e.isActive('subscript'),
    },
    {
      label: 'x²',
      title: 'Apice',
      run: (e) => {
        e.chain().focus().unsetSubscript().toggleSuperscript().run()
      },
      can: (e) => e.can().toggleSuperscript(),
      active: (e) => e.isActive('superscript'),
    },
  ],
  (['left', 'center', 'right', 'justify'] as const).map((alignment, index) => ({
    label: ['Sinistra', 'Centro', 'Destra', 'Giustificato'][index]!,
    title: ['Allinea a sinistra', 'Allinea al centro', 'Allinea a destra', 'Giustifica'][index]!,
    run: (e) => {
      e.chain().focus().setTextAlign(alignment).run()
    },
    can: (e) => e.can().setTextAlign(alignment),
    active: (e) => e.isActive({ textAlign: alignment }),
  })),
  [
    {
      label: 'Rientra',
      title: 'Aumenta rientro elenco',
      run: (e) => {
        e.chain().focus().sinkListItem('listItem').run()
      },
      can: (e) => e.can().sinkListItem('listItem'),
    },
    {
      label: 'Riduci rientro',
      title: 'Riduci rientro elenco',
      run: (e) => {
        e.chain().focus().liftListItem('listItem').run()
      },
      can: (e) => e.can().liftListItem('listItem'),
    },
    {
      label: 'A capo',
      title: 'Interruzione di riga',
      run: (e) => {
        e.chain().focus().setHardBreak().run()
      },
      can: (e) => e.can().setHardBreak(),
    },
    {
      label: 'Rimuovi formato',
      title: 'Rimuovi formattazione',
      run: (e) => {
        e.chain().focus().unsetAllMarks().clearNodes().unsetTextAlign().run()
      },
      can: () => true,
    },
  ],
  [
    {
      label: 'P',
      title: 'Paragrafo',
      run: (editor) => {
        editor.chain().focus().setParagraph().run()
      },
      can: (editor) => editor.can().chain().focus().setParagraph().run(),
      active: (editor) => editor.isActive('paragraph'),
    },
    ...([1, 2, 3, 4, 5, 6] as const).map((level): Tool => ({
      label: `H${level}`,
      title: `Titolo ${level}`,
      run: (editor) => {
        editor.chain().focus().toggleHeading({ level }).run()
      },
      can: (editor) => editor.can().chain().focus().toggleHeading({ level }).run(),
      active: (editor) => editor.isActive('heading', { level }),
    })),
  ],
  [
    {
      label: 'B',
      title: 'Grassetto',
      run: (editor) => {
        editor.chain().focus().toggleBold().run()
      },
      can: (editor) => editor.can().chain().focus().toggleBold().run(),
      active: (editor) => editor.isActive('bold'),
    },
    {
      label: 'I',
      title: 'Corsivo',
      run: (editor) => {
        editor.chain().focus().toggleItalic().run()
      },
      can: (editor) => editor.can().chain().focus().toggleItalic().run(),
      active: (editor) => editor.isActive('italic'),
    },
    {
      label: 'S',
      title: 'Barrato',
      run: (editor) => {
        editor.chain().focus().toggleStrike().run()
      },
      can: (editor) => editor.can().chain().focus().toggleStrike().run(),
      active: (editor) => editor.isActive('strike'),
    },
    {
      label: '</>',
      title: 'Codice in linea',
      run: (editor) => {
        editor.chain().focus().toggleCode().run()
      },
      can: (editor) => editor.can().chain().focus().toggleCode().run(),
      active: (editor) => editor.isActive('code'),
    },
  ],
  [
    {
      label: '• Lista',
      title: 'Elenco puntato',
      run: (editor) => {
        editor.chain().focus().toggleBulletList().run()
      },
      can: (editor) => editor.can().chain().focus().toggleBulletList().run(),
      active: (editor) => editor.isActive('bulletList'),
    },
    {
      label: '1. Lista',
      title: 'Elenco numerato',
      run: (editor) => {
        editor.chain().focus().toggleOrderedList().run()
      },
      can: (editor) => editor.can().chain().focus().toggleOrderedList().run(),
      active: (editor) => editor.isActive('orderedList'),
    },
    {
      label: '❝',
      title: 'Citazione',
      run: (editor) => {
        editor.chain().focus().toggleBlockquote().run()
      },
      can: (editor) => editor.can().chain().focus().toggleBlockquote().run(),
      active: (editor) => editor.isActive('blockquote'),
    },
    {
      label: '{ }',
      title: 'Blocco codice',
      run: (editor) => {
        editor.chain().focus().toggleCodeBlock().run()
      },
      can: (editor) => editor.can().chain().focus().toggleCodeBlock().run(),
      active: (editor) => editor.isActive('codeBlock'),
    },
    {
      label: '―',
      title: 'Separatore',
      run: (editor) => {
        editor.chain().focus().setHorizontalRule().run()
      },
      can: (editor) => editor.can().chain().focus().setHorizontalRule().run(),
    },
  ],
  [
    {
      label: '↶',
      title: 'Annulla',
      run: (editor) => {
        editor.chain().focus().undo().run()
      },
      can: (editor) => editor.can().chain().focus().undo().run(),
    },
    {
      label: '↷',
      title: 'Ripeti',
      run: (editor) => {
        editor.chain().focus().redo().run()
      },
      can: (editor) => editor.can().chain().focus().redo().run(),
    },
  ],
]

export function BlockEditor({ value, onChange, editable = true }: BlockEditorProps) {
  const [linkUrl, setLinkUrl] = useState('')
  const [linkOpen, setLinkOpen] = useState(false)
  const [linkError, setLinkError] = useState('')
  const [, refreshToolbar] = useState(0)
  const [components, setComponents] = useState<readonly AvailableComponent[]>([])
  const [selectedComponent, setSelectedComponent] = useState('')
  const editor = useEditor({
    extensions: [
      StarterKit,
      ComponentBlock,
      Link.configure({
        openOnClick: false,
        HTMLAttributes: { target: null, rel: 'noopener noreferrer' },
      }),
      TextAlign.configure({ types: ['heading', 'paragraph'] }),
      Underline,
      Highlight,
      Subscript,
      Superscript,
    ],
    content: value,
    editable,
    onUpdate: ({ editor: currentEditor }) => onChange(currentEditor.getJSON()),
  })

  useEffect(() => {
    if (!editable) return
    let active = true
    adminApi
      .get<readonly AvailableComponent[]>('/api/admin/v1/components')
      .then((items) => {
        if (!active) return
        setComponents(items)
        setSelectedComponent(items[0]?.name ?? '')
      })
      .catch(() => undefined)
    return () => {
      active = false
    }
  }, [editable])

  useEffect(() => {
    if (!editor) return
    const refresh = () => refreshToolbar((version) => version + 1)
    editor.on('transaction', refresh)
    return () => {
      editor.off('transaction', refresh)
    }
  }, [editor])

  useEffect(() => {
    editor?.setEditable(editable)
  }, [editor, editable])

  useEffect(() => {
    if (!editor) return

    if (typeof value === 'string') {
      if (editor.getHTML() !== value) editor.commands.setContent(value, false)
      return
    }

    const nextValue = value ?? { type: 'doc', content: [] }
    if (JSON.stringify(editor.getJSON()) !== JSON.stringify(nextValue)) {
      editor.commands.setContent(nextValue, false)
    }
  }, [editor, value])

  return (
    <div className="rich-text-editor">
      {editable && editor ? (
        <div className="rich-text-toolbar" role="toolbar" aria-label="Formattazione testo">
          {tools.map((group, index) => (
            <div className="rich-text-tool-group" key={index}>
              {group.map((tool) => (
                <button
                  key={tool.title}
                  type="button"
                  className={`rich-text-tool${tool.active?.(editor) ? ' is-active' : ''}`}
                  title={tool.title}
                  aria-label={tool.title}
                  aria-pressed={tool.active ? tool.active(editor) : undefined}
                  disabled={!tool.can(editor)}
                  onClick={() => tool.run(editor)}
                >
                  {tool.label}
                </button>
              ))}
            </div>
          ))}
          <div className="rich-text-tool-group">
            <button
              type="button"
              className={`rich-text-tool${editor.isActive('link') ? ' is-active' : ''}`}
              aria-pressed={editor.isActive('link')}
              onClick={() => {
                setLinkUrl(String(editor.getAttributes('link').href ?? ''))
                setLinkError('')
                setLinkOpen(true)
              }}
            >
              Link
            </button>
            <button
              type="button"
              className="rich-text-tool"
              disabled={!editor.isActive('link')}
              onClick={() => editor.chain().focus().extendMarkRange('link').unsetLink().run()}
            >
              Rimuovi link
            </button>
          </div>
          {components.length > 0 ? (
            <div className="rich-text-tool-group">
              <select
                aria-label="Componente da inserire"
                value={selectedComponent}
                onChange={(event) => setSelectedComponent(event.target.value)}
              >
                {components.map((item) => (
                  <option value={item.name} key={item.name}>
                    {item.name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                title="Inserisci componente"
                onClick={() =>
                  editor
                    .chain()
                    .focus()
                    .insertContent({ type: 'component', attrs: { name: selectedComponent } })
                    .run()
                }
              >
                Inserisci componente
              </button>
            </div>
          ) : null}
        </div>
      ) : null}
      {editable && editor && linkOpen ? (
        <div className="rich-text-toolbar" role="group" aria-label="Modifica link">
          <label>
            Indirizzo link{' '}
            <input
              type="text"
              value={linkUrl}
              onChange={(event) => setLinkUrl(event.target.value)}
              placeholder="https:// oppure /pagina"
            />
          </label>
          <button
            type="button"
            onClick={() => {
              const href = linkUrl.trim()
              if (
                !/^(https?:\/\/|mailto:|tel:|\/(?!\/)|#)/i.test(href) ||
                Array.from(href).some(
                  (character) =>
                    character.charCodeAt(0) <= 32 ||
                    character.charCodeAt(0) === 127 ||
                    character === String.fromCharCode(92),
                )
              ) {
                setLinkError(
                  'Inserisci un URL http, https, mailto, tel, un percorso /pagina o un’ancora #sezione.',
                )
                return
              }
              editor.chain().focus().extendMarkRange('link').setLink({ href }).run()
              setLinkOpen(false)
            }}
          >
            Applica link
          </button>
          <button
            type="button"
            onClick={() => {
              setLinkOpen(false)
              editor.commands.focus()
            }}
          >
            Annulla
          </button>
          {linkError ? <p role="alert">{linkError}</p> : null}
        </div>
      ) : null}
      <EditorContent editor={editor} />
    </div>
  )
}
