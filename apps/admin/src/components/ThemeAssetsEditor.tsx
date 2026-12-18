import { useEffect, useState } from 'react'
import type { EditableThemeFile, ThemeFiles } from '@nodular/admin-sdk'

import { adminApi } from '../api.js'
import { TemplateEditor } from './TemplateEditor.js'

const path = '/api/admin/v1/themes/active'

interface ThemeAssetsEditorProps {
  readonly themeId: string
  readonly disabled: boolean
  readonly onSavingChange: (saving: boolean) => void
  readonly onDirtyChange: (dirty: boolean) => void
}

export function ThemeAssetsEditor({
  themeId,
  disabled,
  onSavingChange,
  onDirtyChange,
}: ThemeAssetsEditorProps) {
  const [files, setFiles] = useState<ThemeFiles['files']>([])
  const [current, setCurrent] = useState<EditableThemeFile>()
  const [source, setSource] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const dirty = Boolean(current && source !== current.source)

  function filePath(fileId: string) {
    return `${path}/file?${new URLSearchParams({ themeId, fileId })}`
  }

  useEffect(() => {
    let active = true
    adminApi
      .get<ThemeFiles>(`${path}/files`)
      .then(async (snapshot) => {
        if (snapshot.themeId !== themeId)
          throw new Error('Il tema attivo è cambiato. Ricarica la pagina.')
        if (!active) return
        setFiles(snapshot.files)
        if (snapshot.files[0]) {
          const file = await adminApi.get<EditableThemeFile>(
            `${path}/file?${new URLSearchParams({ themeId, fileId: snapshot.files[0].id })}`,
          )
          if (active) {
            setCurrent(file)
            setSource(file.source)
          }
        }
      })
      .catch((reason) => {
        if (active)
          setError(reason instanceof Error ? reason.message : 'Caricamento dei file non riuscito')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [themeId])

  useEffect(() => {
    onDirtyChange(dirty)
    return () => onDirtyChange(false)
  }, [dirty, onDirtyChange])

  useEffect(() => {
    if (!dirty) return
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  async function choose(fileId: string) {
    if (dirty && !window.confirm('Scartare le modifiche non salvate al file?')) return
    setLoading(true)
    setError('')
    setMessage('')
    try {
      const file = await adminApi.get<EditableThemeFile>(filePath(fileId))
      setCurrent(file)
      setSource(file.source)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Caricamento del file non riuscito')
    } finally {
      setLoading(false)
    }
  }

  async function save() {
    if (!current || saving) return
    setSaving(true)
    onSavingChange(true)
    setError('')
    setMessage('')
    try {
      const saved = await adminApi.put<EditableThemeFile>(`${path}/file`, {
        themeId,
        fileId: current.id,
        source,
        expectedVersion: current.version,
      })
      setCurrent(saved)
      setSource(saved.source)
      setMessage('File salvato. Ricarica la pagina pubblica per vedere le modifiche.')
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Salvataggio non riuscito')
    } finally {
      setSaving(false)
      onSavingChange(false)
    }
  }

  return (
    <article className="panel template-workspace" id="theme-code">
      <div className="panel-heading">
        <h2>CSS e JavaScript del tema attivo</h2>
        <span className="panel-tag">{themeId}</span>
      </div>
      {error ? (
        <p className="error" role="alert">
          {error}
        </p>
      ) : null}
      {message ? (
        <p className="success" role="status">
          {message}
        </p>
      ) : null}
      <div className="template-workspace-header">
        <div className="field">
          <label htmlFor="theme-file">File del tema</label>
          <select
            id="theme-file"
            value={current?.id ?? ''}
            disabled={disabled || loading || saving || !files.length}
            onChange={(event) => void choose(event.target.value)}
          >
            <option value="" disabled>
              Seleziona un file
            </option>
            {(['css', 'javascript'] as const).map((language) => (
              <optgroup key={language} label={language === 'css' ? 'CSS' : 'JavaScript'}>
                {files
                  .filter((file) => file.language === language)
                  .map((file) => (
                    <option key={file.id} value={file.id}>
                      {file.path}
                      {file.component ? ` · ${file.component}` : ''}
                    </option>
                  ))}
              </optgroup>
            ))}
          </select>
        </div>
        <div className="template-save-actions">
          <span className="muted">{dirty ? 'Modifiche non salvate' : 'Nessuna modifica'}</span>
          <button
            type="button"
            className="secondary"
            disabled={disabled || loading || saving || !current}
            onClick={() => current && void choose(current.id)}
          >
            Ricarica file
          </button>
          <button
            type="button"
            disabled={disabled || loading || saving || !dirty}
            onClick={() => void save()}
          >
            {saving ? 'Salvataggio…' : 'Salva file'}
          </button>
        </div>
      </div>
      {loading ? <p role="status">Caricamento file…</p> : null}
      {!loading && !files.length && !error ? (
        <p>Il tema attivo non dichiara file CSS o JavaScript modificabili.</p>
      ) : null}
      {current ? (
        <TemplateEditor
          key={`${themeId}-${current.id}`}
          value={source}
          onChange={setSource}
          language={current.language}
          height="440px"
          readOnly={disabled || loading || saving}
        />
      ) : null}
    </article>
  )
}
