import { useEffect, useState } from 'react'

import { AdminApiError } from '@nodular/admin-sdk'

import { adminApi } from '../api.js'
import { TemplateEditor } from './TemplateEditor.js'

interface ComponentSummary {
  readonly name: string
}

interface EditableComponent extends ComponentSummary {
  readonly source: string
  readonly scriptSource: string
  readonly version: string
}

const basePath = '/api/admin/v1/components'

export function ComponentsPage() {
  const [components, setComponents] = useState<readonly ComponentSummary[]>([])
  const [current, setCurrent] = useState<EditableComponent>()
  const [creating, setCreating] = useState(false)
  const [name, setName] = useState('')
  const [source, setSource] = useState('')
  const [scriptSource, setScriptSource] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string>()
  const [message, setMessage] = useState<string>()

  const dirty = creating
    ? Boolean(name || source || scriptSource)
    : Boolean(current && (source !== current.source || scriptSource !== current.scriptSource))
  const canSave = dirty && Boolean(source.trim()) && (!creating || /^[a-z][a-z0-9-]*$/.test(name))

  useEffect(() => {
    let active = true
    adminApi
      .get<readonly ComponentSummary[]>(basePath)
      .then(async (items) => {
        if (!active) return
        setComponents(items)
        if (items[0]) {
          const first = await adminApi.get<EditableComponent>(`${basePath}/${items[0].name}`)
          if (active) {
            setCurrent(first)
            setName(first.name)
            setSource(first.source)
            setScriptSource(first.scriptSource)
          }
        } else {
          setCreating(true)
        }
      })
      .catch((reason: unknown) => {
        if (active) setError(reason instanceof Error ? reason.message : 'Caricamento non riuscito')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  function mayLeave(): boolean {
    return !dirty || window.confirm('Scartare le modifiche non salvate?')
  }

  async function choose(nextName: string): Promise<void> {
    if (!mayLeave()) return
    setError(undefined)
    setMessage(undefined)
    try {
      const next = await adminApi.get<EditableComponent>(`${basePath}/${nextName}`)
      setCurrent(next)
      setCreating(false)
      setName(next.name)
      setSource(next.source)
      setScriptSource(next.scriptSource)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Caricamento non riuscito')
    }
  }

  function startCreate(): void {
    if (!mayLeave()) return
    setCreating(true)
    setCurrent(undefined)
    setName('')
    setSource('')
    setScriptSource('')
    setError(undefined)
    setMessage(undefined)
  }

  async function save(): Promise<void> {
    if (saving || !dirty) return
    setSaving(true)
    setError(undefined)
    setMessage(undefined)
    try {
      const saved = creating
        ? await adminApi.post<EditableComponent>(basePath, { name, source, scriptSource })
        : await adminApi.put<EditableComponent>(
            `${basePath}/${encodeURIComponent(current!.name)}`,
            {
              source,
              scriptSource,
              expectedVersion: current!.version,
            },
          )
      setCurrent(saved)
      setCreating(false)
      setName(saved.name)
      setSource(saved.source)
      setScriptSource(saved.scriptSource)
      setComponents((items) =>
        items.some((item) => item.name === saved.name)
          ? items
          : [...items, { name: saved.name }].sort((a, b) => a.name.localeCompare(b.name)),
      )
      setMessage('Componente salvato. Le pagine che lo richiamano usano la nuova versione.')
    } catch (reason) {
      setError(
        reason instanceof AdminApiError && reason.status === 409
          ? 'Il componente esiste già o è stato modificato. Ricarica la pagina prima di salvare.'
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
          <div className="eyebrow">TEMA / COMPONENTI</div>
          <h1>Componenti</h1>
          <p className="muted">Crea e modifica l'HTML Liquid e il JavaScript dei componenti.</p>
        </div>
        <button type="button" className="secondary" onClick={startCreate}>
          Nuovo componente
        </button>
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
      {loading ? <p className="muted">Caricamento componenti…</p> : null}
      {!loading ? (
        <article className="panel template-workspace">
          <div className="template-workspace-header">
            <div className="field">
              <label htmlFor="component-select">Componente</label>
              <select
                id="component-select"
                value={creating ? '' : (current?.name ?? '')}
                onChange={(event) => void choose(event.target.value)}
              >
                <option value="" disabled>
                  Seleziona un componente
                </option>
                {components.map((item) => (
                  <option value={item.name} key={item.name}>
                    {item.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="template-save-actions">
              <span className="muted">{dirty ? 'Modifiche non salvate' : 'Nessuna modifica'}</span>
              <button type="button" disabled={!canSave || saving} onClick={() => void save()}>
                {saving ? 'Salvataggio…' : 'Salva componente'}
              </button>
            </div>
          </div>
          {creating ? (
            <div className="field">
              <label htmlFor="component-name">Nome</label>
              <input
                id="component-name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="contact-form"
                pattern="[a-z][a-z0-9-]*"
              />
              <small>
                Lettere minuscole, numeri e trattini; il nome deve iniziare con una lettera.
              </small>
            </div>
          ) : null}
          {name && !creating ? (
            <p>
              Richiamo: <code>{`[[component:${name}]]`}</code>
            </p>
          ) : null}
          <div className="field">
            <label>HTML / Liquid</label>
            <TemplateEditor
              key={creating ? 'new-html' : `${name}-html`}
              liquidMenu
              value={source}
              onChange={setSource}
              height="360px"
            />
          </div>
          <div className="field">
            <label>JavaScript opzionale</label>
            <TemplateEditor
              key={creating ? 'new-js' : `${name}-js`}
              value={scriptSource}
              onChange={setScriptSource}
              language="javascript"
              height="280px"
            />
          </div>
          <p className="muted">
            Lo script viene caricato una sola volta nella pagina. Per inviare un form serve un
            endpoint o un webhook dedicato.
          </p>
        </article>
      ) : null}
    </section>
  )
}
