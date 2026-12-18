import { useEffect, useState } from 'react'
import type { NavigationMenu, NavigationMenuSnapshot } from '@nodular/admin-sdk'

import { adminApi, contentPath, type ContentSnapshot } from '../api.js'

const path = '/api/admin/v1/menus'

export function MenusPage() {
  const [snapshot, setSnapshot] = useState<NavigationMenuSnapshot>()
  const [savedVersion, setSavedVersion] = useState('')
  const [pages, setPages] = useState<readonly ContentSnapshot[]>([])
  const [selectedId, setSelectedId] = useState('')
  const [pageKey, setPageKey] = useState('')
  const [saving, setSaving] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const current = snapshot?.menus.find((menu) => menu.id === selectedId)
  const dirty = Boolean(snapshot && JSON.stringify(snapshot) !== savedVersion)

  useEffect(() => {
    let active = true
    Promise.all([
      adminApi.get<NavigationMenuSnapshot>(path),
      adminApi.get<readonly ContentSnapshot[]>(contentPath()),
    ])
      .then(([menus, content]) => {
        if (!active) return
        setSnapshot(menus)
        setSavedVersion(JSON.stringify(menus))
        setSelectedId(menus.activeMenuId ?? menus.menus[0]?.id ?? '')
        setPages(content)
      })
      .catch((reason) => {
        if (active) setError(reason instanceof Error ? reason.message : 'Caricamento non riuscito')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    if (!dirty) return
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  function update(menu: NavigationMenu) {
    setSnapshot(
      (previous) =>
        previous && {
          ...previous,
          menus: previous.menus.map((item) => (item.id === menu.id ? menu : item)),
        },
    )
    setMessage('')
  }

  function move(index: number, offset: number) {
    if (!current) return
    const items = [...current.items]
    const [item] = items.splice(index, 1)
    items.splice(index + offset, 0, item!)
    update({ ...current, items })
  }

  async function save() {
    if (!snapshot) return
    setSaving(true)
    setError('')
    setMessage('')
    try {
      const saved = await adminApi.put<NavigationMenuSnapshot>(path, {
        expectedVersion: snapshot.version,
        activeMenuId: snapshot.activeMenuId,
        menus: snapshot.menus,
      })
      setSnapshot(saved)
      setSavedVersion(JSON.stringify(saved))
      setMessage('Menu salvati. Il sito usa il menu attivo.')
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Salvataggio non riuscito')
    } finally {
      setSaving(false)
    }
  }

  if (loading) return <p role="status">Caricamento menu…</p>
  if (!snapshot) return <p role="alert">{error}</p>

  return (
    <section>
      <div className="page-heading">
        <div>
          <h1>Menu</h1>
          <p className="muted">
            Crea e ordina i collegamenti alle pagine, poi scegli il menu attivo sul sito.
          </p>
        </div>
        <button
          type="button"
          disabled={saving}
          onClick={() => {
            const id = crypto.randomUUID()
            setSnapshot({
              ...snapshot,
              menus: [...snapshot.menus, { id, name: 'Nuovo menu', items: [] }],
            })
            setSelectedId(id)
            setMessage('')
          }}
        >
          Nuovo menu
        </button>
      </div>
      {error ? (
        <p role="alert" className="error">
          {error}
        </p>
      ) : null}
      {message ? (
        <p role="status" className="success">
          {message}
        </p>
      ) : null}
      <article className="panel">
        <fieldset disabled={saving}>
          <div className="field">
            <label htmlFor="active-menu">Menu attivo</label>
            <select
              id="active-menu"
              value={snapshot.activeMenuId ?? ''}
              onChange={(event) => {
                setSnapshot({ ...snapshot, activeMenuId: event.target.value || null })
                setMessage('')
              }}
            >
              <option value="">Nessun menu</option>
              {snapshot.menus.map((menu) => (
                <option key={menu.id} value={menu.id}>
                  {menu.name}
                </option>
              ))}
            </select>
          </div>
          {snapshot.menus.length ? (
            <div className="field">
              <label htmlFor="menu-select">Menu da modificare</label>
              <select
                id="menu-select"
                value={selectedId}
                onChange={(event) => {
                  setSelectedId(event.target.value)
                  setPageKey('')
                }}
              >
                {snapshot.menus.map((menu) => (
                  <option key={menu.id} value={menu.id}>
                    {menu.name}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <p>Nessun menu creato.</p>
          )}
          {current ? (
            <>
              <div className="field">
                <label htmlFor="menu-name">Nome menu</label>
                <input
                  id="menu-name"
                  value={current.name}
                  maxLength={100}
                  onChange={(event) => update({ ...current, name: event.target.value })}
                />
              </div>
              <div className="field">
                <label htmlFor="menu-page">Pagina da aggiungere</label>
                <select
                  id="menu-page"
                  value={pageKey}
                  onChange={(event) => setPageKey(event.target.value)}
                >
                  <option value="">Seleziona pagina e lingua</option>
                  {pages.map((page) => (
                    <option key={page.localization.id} value={page.localization.id}>
                      {String(page.revision.document.title ?? page.localization.slug)} ·{' '}
                      {page.localization.locale} · {page.localization.status}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                disabled={!pageKey}
                onClick={() => {
                  const page = pages.find((item) => item.localization.id === pageKey)
                  if (page)
                    update({
                      ...current,
                      items: [
                        ...current.items,
                        { pageId: page.entry.id, locale: page.localization.locale, label: '' },
                      ],
                    })
                }}
              >
                Aggiungi pagina
              </button>
              <p className="muted">
                Sul sito compaiono solo le pagine pubblicate. Lascia vuota l’etichetta per usare il
                titolo della pagina.
              </p>
              <ol className="menu-items">
                {current.items.map((item, index) => {
                  const page = pages.find(
                    (page) =>
                      page.entry.id === item.pageId && page.localization.locale === item.locale,
                  )
                  return (
                    <li key={`${index}-${item.pageId}-${item.locale}`}>
                      <div className="field">
                        <label htmlFor={`menu-label-${index}`}>
                          {String(page?.revision.document.title ?? 'Pagina non disponibile')} ·{' '}
                          {item.locale}
                        </label>
                        <input
                          id={`menu-label-${index}`}
                          aria-label={`Etichetta voce ${index + 1}`}
                          maxLength={200}
                          value={item.label}
                          placeholder="Titolo della pagina"
                          onChange={(event) =>
                            update({
                              ...current,
                              items: current.items.map((entry, position) =>
                                position === index
                                  ? { ...entry, label: event.target.value }
                                  : entry,
                              ),
                            })
                          }
                        />
                      </div>
                      <div className="template-save-actions">
                        <button
                          type="button"
                          className="secondary"
                          aria-label={`Sposta su voce ${index + 1}`}
                          disabled={index === 0}
                          onClick={() => move(index, -1)}
                        >
                          Su
                        </button>
                        <button
                          type="button"
                          className="secondary"
                          aria-label={`Sposta giù voce ${index + 1}`}
                          disabled={index === current.items.length - 1}
                          onClick={() => move(index, 1)}
                        >
                          Giù
                        </button>
                        <button
                          type="button"
                          className="secondary"
                          onClick={() =>
                            update({
                              ...current,
                              items: current.items.filter((_, position) => position !== index),
                            })
                          }
                        >
                          Rimuovi voce
                        </button>
                      </div>
                    </li>
                  )
                })}
              </ol>
              <button
                type="button"
                className="secondary"
                onClick={() => {
                  if (
                    !window.confirm(
                      `Eliminare il menu “${current.name}”? La modifica sarà applicata al salvataggio.`,
                    )
                  )
                    return
                  const menus = snapshot.menus.filter((menu) => menu.id !== current.id)
                  setSnapshot({
                    ...snapshot,
                    menus,
                    activeMenuId:
                      snapshot.activeMenuId === current.id ? null : snapshot.activeMenuId,
                  })
                  setSelectedId(menus[0]?.id ?? '')
                }}
              >
                Elimina menu
              </button>
            </>
          ) : null}
        </fieldset>
        <div className="form-actions">
          <span className="muted">{dirty ? 'Modifiche non salvate' : 'Nessuna modifica'}</span>
          <button
            type="button"
            disabled={saving || !dirty || snapshot.menus.some((menu) => !menu.name.trim())}
            onClick={() => void save()}
          >
            {saving ? 'Salvataggio…' : 'Salva menu'}
          </button>
        </div>
        <p className="muted">
          Il tema starter mostra il menu nell’intestazione. Puoi inserire il componente{' '}
          <code>{'[[component:menu]]'}</code> anche nei template e nelle pagine.
        </p>
      </article>
    </section>
  )
}
