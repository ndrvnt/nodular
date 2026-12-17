import { useEffect, useState } from 'react'

import { AdminApiError } from '@nodular/admin-sdk'

import { adminApi } from '../api.js'
import { TemplateEditor } from './TemplateEditor.js'

interface PageTemplate {
  readonly name: string
  readonly file: string
  readonly source: string
  readonly version: string
}

interface AvailableComponent {
  readonly name: string
}

export function TemplatesPage() {
  const [templates, setTemplates] = useState<readonly PageTemplate[]>([])
  const [components, setComponents] = useState<readonly AvailableComponent[]>([])
  const [selected, setSelected] = useState('')
  const [source, setSource] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string>()
  const [message, setMessage] = useState<string>()

  useEffect(() => {
    let active = true
    adminApi
      .get<readonly PageTemplate[]>('/api/admin/v1/templates')
      .then((items) => {
        if (!active) return
        setTemplates(items)
        if (items[0]) {
          setSelected(items[0].name)
          setSource(items[0].source)
        }
      })
      .catch((reason: unknown) => {
        if (active)
          setError(reason instanceof Error ? reason.message : 'Impossibile caricare i template')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    adminApi
      .get<readonly AvailableComponent[]>('/api/admin/v1/components')
      .then(setComponents)
      .catch(() => undefined)
  }, [])

  const current = templates.find((item) => item.name === selected)
  const dirty = Boolean(current && source !== current.source)

  function choose(name: string): void {
    if (dirty && !window.confirm('Scartare le modifiche non salvate?')) return
    const next = templates.find((item) => item.name === name)
    if (!next) return
    setSelected(name)
    setSource(next.source)
    setError(undefined)
    setMessage(undefined)
  }

  async function save(): Promise<void> {
    if (!current || !dirty || saving) return
    setSaving(true)
    setError(undefined)
    setMessage(undefined)
    try {
      const saved = await adminApi.put<PageTemplate>(
        `/api/admin/v1/templates/${encodeURIComponent(current.name)}`,
        {
          source,
          expectedVersion: current.version,
        },
      )
      setTemplates((items) => items.map((item) => (item.name === saved.name ? saved : item)))
      setMessage('Template salvato. Le pagine che lo usano sono aggiornate.')
    } catch (reason) {
      setError(
        reason instanceof AdminApiError && reason.status === 409
          ? 'Il template è cambiato sul server. Ricarica la pagina prima di salvare.'
          : reason instanceof Error
            ? reason.message
            : 'Salvataggio non riuscito',
      )
    } finally {
      setSaving(false)
    }
  }

  return (
    <section>
      <div className="page-heading">
        <div>
          <div className="eyebrow">TEMA / TEMPLATE</div>
          <h1>Template pagina</h1>
          <p className="muted">Modifica i template Liquid usati dalle pagine pubbliche.</p>
        </div>
        <span className="panel-tag">Liquid</span>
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
      {loading ? <p className="muted">Caricamento template…</p> : null}
      {!loading && templates.length === 0 ? (
        <p className="muted">Nessun template pagina disponibile.</p>
      ) : null}
      {current ? (
        <article className="panel template-workspace">
          <div className="template-workspace-header">
            <div className="field">
              <label htmlFor="page-template">Template</label>
              <select
                id="page-template"
                value={selected}
                onChange={(event) => choose(event.target.value)}
              >
                {templates.map((item) => (
                  <option key={item.name} value={item.name}>
                    {item.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="template-save-actions">
              <span className="muted">{dirty ? 'Modifiche non salvate' : current.file}</span>
              <button type="button" disabled={!dirty || saving} onClick={() => void save()}>
                {saving ? 'Salvataggio…' : 'Salva template'}
              </button>
            </div>
          </div>
          <TemplateEditor key={selected} value={source} onChange={setSource} />
          <p className="muted">
            Dati disponibili: <code>page.title</code>, <code>page.body_html</code> (HTML filtrato),{' '}
            <code>components</code> e <code>seo</code>. Usa <code>| raw</code> solo per HTML già
            generato dal server.
          </p>
          <p className="muted">
            Componenti disponibili:{' '}
            {components.map((item, index) => (
              <span key={item.name}>
                {index > 0 ? ', ' : ''}
                <code>{`[[component:${item.name}]]`}</code>
              </span>
            ))}
          </p>
        </article>
      ) : null}
    </section>
  )
}
