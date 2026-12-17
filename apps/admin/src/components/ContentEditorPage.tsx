import { useEffect, useRef, useState, type FormEvent } from 'react'
import type { JSONContent } from '@tiptap/core'
import { AdminApiError, type PreviewLink } from '@nodular/admin-sdk'

import {
  adminApi,
  contentAutosavePath,
  contentLocalizationsPath,
  contentPath,
  contentRevisionsPath,
  contentRestoreRevisionPath,
  contentSlugPath,
  contentTransitionPath,
  contentTypesPath,
  siteContextPath,
  type AutosaveSnapshot,
  type ContentTypeDefinition,
  type ContentRevision,
  type ContentSnapshot,
  type ContentStatus,
  type SiteContext,
} from '../api.js'
import { DynamicContentField } from './DynamicContentField.js'
import { formatDate, fromDateTimeLocal, toDateTimeLocal } from '../date-time.js'

const fallbackSiteContext: SiteContext = {
  defaultLocale: 'it-IT',
  fallbackLocales: ['en-US'],
  timezone: 'Europe/Rome',
}

const fallbackContentType: ContentTypeDefinition = {
  name: 'page',
  version: 1,
  localized: true,
  public: true,
  fields: [
    { name: 'title', type: 'text', required: true },
    { name: 'body', type: 'richText' },
  ],
}

const workflowActions: Record<
  ContentStatus,
  readonly { status: ContentStatus; label: string; destructive?: boolean }[]
> = {
  draft: [{ status: 'review', label: 'Invia in revisione' }],
  review: [
    { status: 'draft', label: 'Riporta in bozza' },
    { status: 'scheduled', label: 'Programma' },
    { status: 'published', label: 'Pubblica' },
  ],
  scheduled: [
    { status: 'draft', label: 'Riporta in bozza' },
    { status: 'published', label: 'Pubblica' },
  ],
  published: [
    { status: 'draft', label: 'Rimetti in bozza' },
    { status: 'archived', label: 'Archivia', destructive: true },
  ],
  archived: [{ status: 'draft', label: 'Ripristina bozza' }],
}

const emptyBody = (): JSONContent => ({ type: 'doc', content: [] })

type AutosaveStatus = 'idle' | 'pending' | 'saving' | 'saved' | 'error' | 'conflict'

export interface ContentEditorPageProps {
  readonly id?: string
  readonly onBack: () => void
  readonly onSaved: (id: string) => void
}

function revisionDocument(value: Record<string, unknown> | undefined): string {
  return value ? JSON.stringify(value, null, 2) : ''
}

function isConflict(reason: unknown): boolean {
  return reason instanceof AdminApiError && reason.status === 409
}

export function ContentEditorPage({ id, onBack, onSaved }: ContentEditorPageProps) {
  const isNew = !id
  const [contentDocument, setContentDocument] = useState<Record<string, unknown>>({
    body: emptyBody(),
  })
  const [slug, setSlug] = useState('')
  const [locale, setLocale] = useState(fallbackSiteContext.defaultLocale)
  const [siteTimezone, setSiteTimezone] = useState(fallbackSiteContext.timezone)
  const [defaultLocale, setDefaultLocale] = useState(fallbackSiteContext.defaultLocale)
  const [fallbackLocales, setFallbackLocales] = useState<readonly string[]>(
    fallbackSiteContext.fallbackLocales,
  )
  const [contentType, setContentType] = useState<ContentTypeDefinition>(fallbackContentType)
  const [current, setCurrent] = useState<ContentSnapshot>()
  const [localizations, setLocalizations] = useState<readonly ContentSnapshot[]>([])
  const [revisions, setRevisions] = useState<readonly ContentRevision[]>([])
  const [isLoading, setIsLoading] = useState(!isNew)
  const [isLoadingRevisions, setIsLoadingRevisions] = useState(false)
  const [preview, setPreview] = useState<PreviewLink>()
  const [isCreatingPreview, setIsCreatingPreview] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [isTransitioning, setIsTransitioning] = useState(false)
  const [isRestoring, setIsRestoring] = useState(false)
  const [isDirty, setIsDirty] = useState(false)
  const [missingLocale, setMissingLocale] = useState<string>()
  const [scheduledAt, setScheduledAt] = useState('')
  const [leftRevisionId, setLeftRevisionId] = useState('')
  const [rightRevisionId, setRightRevisionId] = useState('')
  const [autosaveStatus, setAutosaveStatus] = useState<AutosaveStatus>('idle')
  const [autosavedAt, setAutosavedAt] = useState<string>()
  const [error, setError] = useState<string>()
  const [definitionError, setDefinitionError] = useState<string>()
  const [revisionError, setRevisionError] = useState<string>()
  const [message, setMessage] = useState<string>()
  const autosaveGeneration = useRef(0)

  const isCreatingLocalization = Boolean(id && missingLocale && current && missingLocale === locale)

  function hydrateSnapshot(content: ContentSnapshot): void {
    setPreview(undefined)
    setCurrent(content)
    setContentDocument(structuredClone(content.revision.document))
    setSlug(content.localization.slug)
    setLocale(content.localization.locale)
    setScheduledAt(toDateTimeLocal(content.localization.scheduledAt, siteTimezone))
    setLeftRevisionId(content.revision.id)
    setRightRevisionId('')
    setMissingLocale(undefined)
    setIsDirty(false)
    setAutosaveStatus('idle')
    setAutosavedAt(undefined)
  }

  function documentForSave(): Record<string, unknown> {
    const title = contentDocument.title
    return {
      ...contentDocument,
      ...(typeof title === 'string' ? { title: title.trim() } : {}),
    }
  }

  function updateDocumentField(name: string, value: unknown): void {
    setContentDocument((previous) => ({ ...previous, [name]: value }))
    setIsDirty(true)
  }

  useEffect(() => {
    let active = true
    Promise.all([
      adminApi.get<SiteContext>(siteContextPath()),
      adminApi.get<readonly ContentTypeDefinition[]>(contentTypesPath()),
    ])
      .then(([site, definitions]) => {
        if (!active) return
        setSiteTimezone(site.timezone)
        setDefaultLocale(site.defaultLocale)
        setFallbackLocales(site.fallbackLocales)
        if (isNew) {
          setLocale((previous) =>
            previous === fallbackSiteContext.defaultLocale ? site.defaultLocale : previous,
          )
        }
        const pageDefinition = definitions.find((definition) => definition.name === 'page')
        if (pageDefinition) setContentType(pageDefinition)
      })
      .catch((reason: unknown) => {
        if (active) {
          setDefinitionError(
            reason instanceof Error
              ? `Definizioni dinamiche non disponibili: ${reason.message}`
              : 'Definizioni dinamiche non disponibili; uso il modello pagina predefinito.',
          )
        }
      })

    return () => {
      active = false
    }
  }, [id])

  useEffect(() => {
    if (current?.localization.scheduledAt) {
      setScheduledAt(toDateTimeLocal(current.localization.scheduledAt, siteTimezone))
    }
  }, [current?.localization.scheduledAt, siteTimezone])

  useEffect(() => {
    if (!id) {
      setIsLoading(false)
      return
    }

    let active = true
    setIsLoading(true)
    Promise.all([
      adminApi.get<ContentSnapshot>(contentPath(id)),
      adminApi.get<readonly ContentSnapshot[]>(contentLocalizationsPath(id)),
    ])
      .then(([content, contentLocalizations]) => {
        if (!active) return
        setLocalizations(contentLocalizations)
        hydrateSnapshot(content)
      })
      .catch((reason: unknown) => {
        if (active)
          setError(reason instanceof Error ? reason.message : 'Impossibile caricare la pagina')
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })

    return () => {
      active = false
    }
  }, [id])

  useEffect(() => {
    if (!id || !current || isCreatingLocalization) return
    let active = true
    setIsLoadingRevisions(true)
    setRevisionError(undefined)
    adminApi
      .get<readonly ContentRevision[]>(contentRevisionsPath(id, current.localization.locale))
      .then((contentRevisions) => {
        if (active) {
          setRevisions(contentRevisions)
          setLeftRevisionId((currentRevision) => currentRevision || contentRevisions[0]?.id || '')
          setRightRevisionId((currentRevision) => currentRevision || contentRevisions[1]?.id || '')
        }
      })
      .catch((reason: unknown) => {
        if (active) {
          setRevisionError(
            reason instanceof Error ? reason.message : 'Impossibile caricare le revisioni',
          )
        }
      })
      .finally(() => {
        if (active) setIsLoadingRevisions(false)
      })

    return () => {
      active = false
    }
  }, [
    id,
    current?.localization.id,
    current?.localization.locale,
    current?.localization.version,
    isCreatingLocalization,
  ])

  useEffect(() => {
    if (
      !id ||
      !current ||
      isCreatingLocalization ||
      !isDirty ||
      isSaving ||
      isTransitioning ||
      isRestoring
    )
      return

    setAutosaveStatus('pending')
    const generation = ++autosaveGeneration.current
    const timer = window.setTimeout(() => {
      setAutosaveStatus('saving')
      void adminApi
        .post<AutosaveSnapshot>(contentAutosavePath(id), {
          locale: current.localization.locale,
          document: documentForSave(),
          expectedVersion: current.localization.version,
        })
        .then((autosave) => {
          if (autosaveGeneration.current !== generation) return
          setAutosavedAt(autosave.updatedAt)
          setAutosaveStatus('saved')
        })
        .catch((reason: unknown) => {
          if (autosaveGeneration.current !== generation) return
          if (isConflict(reason)) {
            setAutosaveStatus('conflict')
            setError('Autosave interrotto: la pagina è stata modificata da un altro utente.')
          } else {
            setAutosaveStatus('error')
          }
        })
    }, 900)

    return () => window.clearTimeout(timer)
  }, [
    id,
    current?.localization.id,
    current?.localization.locale,
    current?.localization.version,
    contentDocument,
    isDirty,
    isSaving,
    isTransitioning,
    isRestoring,
    isCreatingLocalization,
  ])

  function replaceLocalization(saved: ContentSnapshot): void {
    setLocalizations((items) => {
      const exists = items.some((item) => item.localization.id === saved.localization.id)
      return exists
        ? items.map((item) => (item.localization.id === saved.localization.id ? saved : item))
        : [...items, saved]
    })
  }

  function handleLocaleChange(nextLocale: string): void {
    if (isNew) {
      setLocale(nextLocale)
      setIsDirty(true)
      return
    }
    if (!current || nextLocale === current.localization.locale) return
    if (isDirty && !window.confirm('Ci sono modifiche non salvate. Cambiare lingua le scarterà.')) {
      return
    }

    const target = localizations.find((item) => item.localization.locale === nextLocale)
    if (target) {
      setError(undefined)
      setMessage(undefined)
      hydrateSnapshot(target)
      return
    }

    setError(undefined)
    setMessage(undefined)
    setLocale(nextLocale)
    setSlug(`${current.localization.slug}-${nextLocale.slice(0, 2).toLowerCase()}`)
    setMissingLocale(nextLocale)
    setIsDirty(false)
    setAutosaveStatus('idle')
  }

  async function createPreview(): Promise<void> {
    if (!id) return
    setIsCreatingPreview(true)
    setError(undefined)
    try {
      setPreview(
        await adminApi.post<PreviewLink>(`${contentPath(id)}/preview`, {
          locale,
        }),
      )
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Anteprima non disponibile')
    } finally {
      setIsCreatingPreview(false)
    }
  }

  async function save(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault()
    setError(undefined)
    setMessage(undefined)
    setIsSaving(true)
    autosaveGeneration.current += 1
    const document = documentForSave()

    try {
      let saved: ContentSnapshot
      if (isCreatingLocalization && id) {
        saved = await adminApi.post<ContentSnapshot>(contentLocalizationsPath(id), {
          locale,
          slug: slug.trim(),
          document,
        })
        replaceLocalization(saved)
        hydrateSnapshot(saved)
        setMessage('Localizzazione creata come bozza')
      } else if (isNew) {
        saved = await adminApi.post<ContentSnapshot>(contentPath(), {
          locale,
          slug: slug.trim(),
          document,
        })
        hydrateSnapshot(saved)
        setMessage('Bozza salvata')
      } else {
        if (!current) throw new Error('La pagina non è ancora disponibile')
        saved = await adminApi.patch<ContentSnapshot>(contentPath(id), {
          locale: current.localization.locale,
          document,
          expectedVersion: current.localization.version,
        })
        if (saved.localization.slug !== slug.trim()) {
          saved = await adminApi.patch<ContentSnapshot>(contentSlugPath(id), {
            locale: current.localization.locale,
            slug: slug.trim(),
            expectedVersion: saved.localization.version,
          })
        }
        replaceLocalization(saved)
        hydrateSnapshot(saved)
        setMessage('Bozza salvata')
      }
      setAutosaveStatus('saved')
      onSaved(saved.entry.id)
    } catch (reason) {
      if (isConflict(reason)) {
        setError('La pagina è stata modificata da un altro utente. Ricarica prima di salvare.')
      } else {
        setError(reason instanceof Error ? reason.message : 'Salvataggio non riuscito')
      }
    } finally {
      setIsSaving(false)
    }
  }

  async function transitionTo(status: ContentStatus): Promise<void> {
    if (
      !id ||
      !current ||
      isCreatingLocalization ||
      isDirty ||
      isSaving ||
      isTransitioning ||
      isRestoring
    )
      return
    if (
      (status === 'published' || status === 'archived') &&
      !window.confirm(
        status === 'published' ? 'Pubblicare questa pagina?' : 'Archiviare questa pagina?',
      )
    ) {
      return
    }

    setError(undefined)
    setMessage(undefined)
    setIsTransitioning(true)
    autosaveGeneration.current += 1
    try {
      const parsedSchedule =
        status === 'scheduled' ? fromDateTimeLocal(scheduledAt, siteTimezone) : undefined
      if (status === 'scheduled' && (!parsedSchedule || parsedSchedule.getTime() <= Date.now())) {
        setError('Scegli una data futura per programmare la pubblicazione.')
        return
      }
      const saved = await adminApi.post<ContentSnapshot>(contentTransitionPath(id), {
        locale: current.localization.locale,
        status,
        expectedVersion: current.localization.version,
        ...(parsedSchedule ? { scheduledAt: parsedSchedule.toISOString() } : {}),
      })
      replaceLocalization(saved)
      setCurrent(saved)
      setMessage(`Stato aggiornato: ${status}`)
    } catch (reason) {
      if (isConflict(reason)) {
        setError(
          'La pagina è stata modificata da un altro utente. Ricarica prima di cambiare stato.',
        )
      } else {
        setError(reason instanceof Error ? reason.message : 'Cambio stato non riuscito')
      }
    } finally {
      setIsTransitioning(false)
    }
  }

  async function restoreRevision(revisionId: string): Promise<void> {
    if (!id || !current || isDirty || isSaving || isTransitioning || isRestoring) return
    if (!window.confirm('Ripristinare questa revisione come nuova bozza?')) return

    setError(undefined)
    setMessage(undefined)
    setIsRestoring(true)
    autosaveGeneration.current += 1
    try {
      const saved = await adminApi.post<ContentSnapshot>(
        contentRestoreRevisionPath(id, revisionId),
        {
          locale: current.localization.locale,
          expectedVersion: current.localization.version,
        },
      )
      replaceLocalization(saved)
      hydrateSnapshot(saved)
      setMessage(`Revisione ripristinata come bozza v${saved.localization.version}`)
      onSaved(saved.entry.id)
    } catch (reason) {
      if (isConflict(reason)) {
        setError('La pagina è stata modificata da un altro utente. Ricarica prima di ripristinare.')
      } else {
        setError(reason instanceof Error ? reason.message : 'Ripristino non riuscito')
      }
    } finally {
      setIsRestoring(false)
    }
  }

  if (isLoading) return <p className="muted">Caricamento pagina…</p>

  if (id && !current && error) {
    return (
      <section>
        <button type="button" className="back-button" onClick={onBack}>
          ← Torna alle pagine
        </button>
        <p className="error" role="alert">
          {error}
        </p>
      </section>
    )
  }

  const canTransition = Boolean(
    current && !isCreatingLocalization && !isDirty && !isSaving && !isTransitioning && !isRestoring,
  )
  const autosaveLabel =
    autosaveStatus === 'pending'
      ? 'Modifiche da salvare…'
      : autosaveStatus === 'saving'
        ? 'Autosave in corso…'
        : autosaveStatus === 'saved' && autosavedAt
          ? `Autosave ${formatDate(autosavedAt, siteTimezone)}`
          : autosaveStatus === 'saved'
            ? 'Modifiche salvate'
            : autosaveStatus === 'conflict'
              ? 'Conflitto autosave'
              : autosaveStatus === 'error'
                ? 'Autosave non riuscito'
                : ''
  const minimumSchedule = toDateTimeLocal(new Date(Date.now() + 60_000).toISOString(), siteTimezone)
  const localeOptions = Array.from(
    new Set([
      defaultLocale,
      ...fallbackLocales,
      locale,
      ...localizations.map((item) => item.localization.locale),
    ]),
  )
  const leftRevision = revisions.find((revision) => revision.id === leftRevisionId)
  const rightRevision = revisions.find((revision) => revision.id === rightRevisionId)
  const currentRevisionId = current?.revision.id

  return (
    <section>
      <div className="page-heading">
        <div>
          <button type="button" className="back-button" onClick={onBack}>
            ← Torna alle pagine
          </button>
          <div className="eyebrow">CONTENUTI / EDITOR</div>
          <h1>
            {isNew
              ? 'Nuova pagina'
              : isCreatingLocalization
                ? 'Nuova localizzazione'
                : 'Modifica pagina'}
          </h1>
        </div>
        {current && !isCreatingLocalization ? (
          <span className={`status status-${current.localization.status}`}>
            {current.localization.status}
          </span>
        ) : null}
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

      <form className="content-editor-form" onSubmit={save}>
        <section className="panel form-panel">
          <div className="form-grid">
            {contentType.fields.map((field) => (
              <DynamicContentField
                field={field}
                value={contentDocument[field.name]}
                onChange={(value) => updateDocumentField(field.name, value)}
                key={field.name}
              />
            ))}
            <div className="field">
              <label htmlFor="content-slug">Slug</label>
              <input
                id="content-slug"
                value={slug}
                onChange={(event) => {
                  setSlug(event.target.value)
                  setIsDirty(true)
                }}
                required
              />
            </div>
            <div className="field">
              <label htmlFor="content-locale">Lingua</label>
              <select
                id="content-locale"
                value={locale}
                onChange={(event) => handleLocaleChange(event.target.value)}
              >
                {localeOptions.map((option) => {
                  const exists = localizations.some((item) => item.localization.locale === option)
                  return (
                    <option value={option} key={option}>
                      {option}
                      {!isNew && !exists ? ' — nuova' : ''}
                    </option>
                  )
                })}
              </select>
            </div>
          </div>
          {isCreatingLocalization ? (
            <p className="info" role="status">
              Questa lingua non esiste ancora. Il salvataggio creerà una nuova bozza usando il
              contenuto corrente come base.
            </p>
          ) : null}
          {definitionError ? (
            <p className="info" role="status">
              {definitionError}
            </p>
          ) : null}
        </section>

        {!isNew && !isCreatingLocalization && current ? (
          <section className="panel workflow-panel">
            <div className="panel-heading">
              <div>
                <div className="eyebrow">WORKFLOW</div>
                <h2>Stato editoriale</h2>
              </div>
              <span className="muted">Versione {current.localization.version}</span>
            </div>
            <div className="workflow-actions">
              {workflowActions[current.localization.status].map((action) => (
                <button
                  type="button"
                  className={
                    action.destructive ? 'danger' : action.status === 'published' ? '' : 'secondary'
                  }
                  key={action.status}
                  disabled={!canTransition || (action.status === 'scheduled' && !scheduledAt)}
                  onClick={() => void transitionTo(action.status)}
                >
                  {isTransitioning || isRestoring ? 'Aggiornamento…' : action.label}
                </button>
              ))}
            </div>
            {current.localization.status === 'review' ? (
              <div className="schedule-controls">
                <div className="field">
                  <label htmlFor="content-scheduled-at">Data e ora pubblicazione</label>
                  <input
                    id="content-scheduled-at"
                    type="datetime-local"
                    min={minimumSchedule}
                    value={scheduledAt}
                    onChange={(event) => setScheduledAt(event.target.value)}
                  />
                </div>
                <small className="muted">
                  Fuso del sito: {siteTimezone}. Il server salva l’istante in UTC.
                </small>
              </div>
            ) : null}
            {current.localization.scheduledAt ? (
              <p className="muted workflow-hint">
                Pubblicazione programmata per{' '}
                {formatDate(current.localization.scheduledAt, siteTimezone)} ({siteTimezone}).
              </p>
            ) : null}
            {isDirty ? (
              <p className="muted workflow-hint">Salva la bozza prima di cambiare stato.</p>
            ) : null}
          </section>
        ) : null}

        {current?.localization.status === 'draft' && !isCreatingLocalization ? (
          <div>
            <button
              type="button"
              className="secondary"
              disabled={isDirty || isSaving || isCreatingPreview}
              onClick={() => void createPreview()}
            >
              {isCreatingPreview ? 'Creazione anteprima…' : 'Crea link anteprima'}
            </button>
            {isDirty ? <p>Salva la bozza per visualizzarla in anteprima.</p> : null}
            {preview && !isDirty ? (
              <p>
                <a href={preview.url} target="_blank" rel="noopener noreferrer">
                  Apri anteprima
                </a>{' '}
                · Scade {formatDate(preview.expiresAt, siteTimezone)}
              </p>
            ) : null}
          </div>
        ) : null}
        <div className="form-actions">
          <span
            className={`autosave-indicator autosave-${autosaveStatus}`}
            role="status"
            aria-live="polite"
          >
            {autosaveLabel}
          </span>
          <button type="button" className="secondary" onClick={onBack}>
            Annulla
          </button>
          <button type="submit" disabled={isSaving || isTransitioning || isRestoring}>
            {isSaving
              ? 'Salvataggio…'
              : isRestoring
                ? 'Ripristino…'
                : isCreatingLocalization
                  ? 'Crea localizzazione'
                  : 'Salva bozza'}
          </button>
        </div>
      </form>

      {!isNew && !isCreatingLocalization ? (
        <section className="panel revision-panel">
          <div className="panel-heading">
            <div>
              <div className="eyebrow">STORICO</div>
              <h2>Revisioni</h2>
            </div>
            <span className="muted">{locale}</span>
          </div>
          {isLoadingRevisions ? <p className="muted">Caricamento revisioni…</p> : null}
          {revisionError ? (
            <p className="error" role="alert">
              {revisionError}
            </p>
          ) : null}
          {!isLoadingRevisions && !revisionError && revisions.length === 0 ? (
            <p className="muted">Nessuna revisione disponibile.</p>
          ) : null}
          {!isLoadingRevisions && revisions.length > 0 ? (
            <ul className="revision-list">
              {revisions.map((revision) => (
                <li key={revision.id}>
                  <div>
                    <strong>Versione {revision.version}</strong>
                    <span className={`status status-${revision.status}`}>{revision.status}</span>
                    <small>{formatDate(revision.createdAt, siteTimezone)}</small>
                  </div>
                  <button
                    type="button"
                    className="secondary compact"
                    disabled={
                      revision.id === currentRevisionId ||
                      isDirty ||
                      isSaving ||
                      isTransitioning ||
                      isRestoring
                    }
                    onClick={() => void restoreRevision(revision.id)}
                  >
                    Ripristina
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </section>
      ) : null}

      {!isNew && !isCreatingLocalization && revisions.length > 1 ? (
        <section className="panel compare-panel">
          <div className="panel-heading">
            <div>
              <div className="eyebrow">CONFRONTO</div>
              <h2>Confronta revisioni</h2>
            </div>
            <span className="muted">JSON strutturato</span>
          </div>
          <div className="compare-selectors">
            <div className="field">
              <label htmlFor="revision-left">Revisione A</label>
              <select
                id="revision-left"
                value={leftRevisionId}
                onChange={(event) => setLeftRevisionId(event.target.value)}
              >
                {revisions.map((revision) => (
                  <option value={revision.id} key={revision.id}>
                    v{revision.version} · {formatDate(revision.createdAt, siteTimezone)}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="revision-right">Revisione B</label>
              <select
                id="revision-right"
                value={rightRevisionId}
                onChange={(event) => setRightRevisionId(event.target.value)}
              >
                {revisions.map((revision) => (
                  <option value={revision.id} key={revision.id}>
                    v{revision.version} · {formatDate(revision.createdAt, siteTimezone)}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="compare-grid">
            <pre>{revisionDocument(leftRevision?.document)}</pre>
            <pre>{revisionDocument(rightRevision?.document)}</pre>
          </div>
        </section>
      ) : null}
    </section>
  )
}
