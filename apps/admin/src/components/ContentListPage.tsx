import { useCallback, useEffect, useMemo, useState } from 'react'

import { AdminApiError } from '@nodular/admin-sdk'

import {
  adminApi,
  contentHomePath,
  siteContextPath,
  type ContentSnapshot,
  type ContentStatus,
  type SiteContext,
} from '../api.js'

export interface ContentListPageProps {
  readonly onCreate: () => void
  readonly onEdit: (id: string) => void
}

type StatusFilter = ContentStatus | 'all'
type SortMode = 'updated-desc' | 'updated-asc' | 'title-asc' | 'title-desc'

const pageSizeOptions = [10, 25, 50] as const

function titleOf(content: ContentSnapshot): string {
  const title = content.revision.document.title
  return typeof title === 'string' && title.trim() ? title : content.localization.slug
}

function formatDate(value: string): string {
  return new Intl.DateTimeFormat('it-IT', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value))
}

function publicPath(content: ContentSnapshot, defaultLocale: string): string {
  return content.localization.locale === defaultLocale
    ? `/${content.localization.slug}`
    : `/${content.localization.locale}/${content.localization.slug}`
}

function compareItems(left: ContentSnapshot, right: ContentSnapshot, sort: SortMode): number {
  if (sort === 'updated-desc' || sort === 'updated-asc') {
    const result = Date.parse(left.entry.updatedAt) - Date.parse(right.entry.updatedAt)
    return sort === 'updated-desc' ? -result : result
  }

  const result = titleOf(left).localeCompare(titleOf(right), 'it', { sensitivity: 'base' })
  return sort === 'title-desc' ? -result : result
}

export function ContentListPage({ onCreate, onEdit }: ContentListPageProps) {
  const [items, setItems] = useState<readonly ContentSnapshot[]>([])
  const [defaultLocale, setDefaultLocale] = useState('it-IT')
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState<StatusFilter>('all')
  const [locale, setLocale] = useState('all')
  const [sort, setSort] = useState<SortMode>('updated-desc')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState<(typeof pageSizeOptions)[number]>(10)
  const [isLoading, setIsLoading] = useState(true)
  const [isSettingHome, setIsSettingHome] = useState<string>()
  const [error, setError] = useState<string>()
  const [message, setMessage] = useState<string>()

  const load = useCallback(async () => {
    setIsLoading(true)
    setError(undefined)
    setMessage(undefined)
    try {
      const [contents, site] = await Promise.all([
        adminApi.get<readonly ContentSnapshot[]>('/api/admin/v1/content/page'),
        adminApi.get<SiteContext>(siteContextPath()),
      ])
      setItems(contents)
      setDefaultLocale(site.defaultLocale)
    } catch (reason) {
      setError(reason instanceof AdminApiError ? reason.message : 'Impossibile caricare le pagine')
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const locales = useMemo(
    () => [...new Set(items.map((item) => item.localization.locale))].sort(),
    [items],
  )

  const filteredItems = useMemo(() => {
    const normalizedSearch = search.trim().toLocaleLowerCase('it-IT')
    return items
      .filter((item) => {
        if (status !== 'all' && item.localization.status !== status) return false
        if (locale !== 'all' && item.localization.locale !== locale) return false
        if (!normalizedSearch) return true
        return [titleOf(item), item.localization.slug, item.entry.id].some((value) =>
          value.toLocaleLowerCase('it-IT').includes(normalizedSearch),
        )
      })
      .sort((left, right) => compareItems(left, right, sort))
  }, [items, locale, search, sort, status])

  const pageCount = Math.max(1, Math.ceil(filteredItems.length / pageSize))
  const currentPage = Math.min(page, pageCount)
  const visibleItems = filteredItems.slice((currentPage - 1) * pageSize, currentPage * pageSize)

  useEffect(() => {
    if (page > pageCount) setPage(pageCount)
  }, [page, pageCount])

  useEffect(() => {
    setPage(1)
  }, [locale, pageSize, search, sort, status])

  function resetFilters(): void {
    setSearch('')
    setStatus('all')
    setLocale('all')
    setSort('updated-desc')
    setPage(1)
  }

  async function setHome(content: ContentSnapshot): Promise<void> {
    if (content.localization.status !== 'published' || content.localization.isHome) return

    setError(undefined)
    setMessage(undefined)
    setIsSettingHome(content.localization.id)
    try {
      const saved = await adminApi.post<ContentSnapshot>(contentHomePath(content.entry.id), {
        locale: content.localization.locale,
      })
      setItems((previous) =>
        previous.map((item) => {
          if (item.localization.locale !== saved.localization.locale) return item
          if (item.localization.id === saved.localization.id) return saved
          return {
            ...item,
            localization: { ...item.localization, isHome: false },
          }
        }),
      )
      setMessage(`Home impostata su /${saved.localization.locale}/${saved.localization.slug}`)
    } catch (reason) {
      setError(reason instanceof AdminApiError ? reason.message : 'Impossibile impostare la home')
    } finally {
      setIsSettingHome(undefined)
    }
  }

  const hasFilters = Boolean(search.trim()) || status !== 'all' || locale !== 'all'

  return (
    <section>
      <div className="page-heading">
        <div>
          <div className="eyebrow">CONTENUTI / PAGINE</div>
          <h1>Pagine</h1>
          <p className="muted">Gestisci bozze e contenuti localizzati del sito.</p>
        </div>
        <div className="heading-actions">
          <button
            type="button"
            className="secondary"
            onClick={() => void load()}
            disabled={isLoading}
          >
            Aggiorna
          </button>
          <button type="button" onClick={onCreate}>
            Nuova pagina
          </button>
        </div>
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

      <section className="panel filter-panel" aria-label="Filtri pagine">
        <div className="filters-grid">
          <div className="field filter-search">
            <label htmlFor="content-search">Cerca</label>
            <input
              id="content-search"
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Titolo, slug o identificativo"
            />
          </div>
          <div className="field">
            <label htmlFor="content-status">Stato</label>
            <select
              id="content-status"
              value={status}
              onChange={(event) => setStatus(event.target.value as StatusFilter)}
            >
              <option value="all">Tutti gli stati</option>
              <option value="draft">Bozza</option>
              <option value="review">In revisione</option>
              <option value="scheduled">Programmata</option>
              <option value="published">Pubblicata</option>
              <option value="archived">Archiviata</option>
            </select>
          </div>
          <div className="field">
            <label htmlFor="content-locale-filter">Lingua</label>
            <select
              id="content-locale-filter"
              value={locale}
              onChange={(event) => setLocale(event.target.value)}
            >
              <option value="all">Tutte le lingue</option>
              {locales.map((itemLocale) => (
                <option value={itemLocale} key={itemLocale}>
                  {itemLocale}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="content-sort">Ordina</label>
            <select
              id="content-sort"
              value={sort}
              onChange={(event) => setSort(event.target.value as SortMode)}
            >
              <option value="updated-desc">Più recenti</option>
              <option value="updated-asc">Meno recenti</option>
              <option value="title-asc">Titolo A–Z</option>
              <option value="title-desc">Titolo Z–A</option>
            </select>
          </div>
        </div>
        {hasFilters ? (
          <button type="button" className="link-button" onClick={resetFilters}>
            Azzera filtri
          </button>
        ) : null}
      </section>

      <section className="panel table-panel" aria-live="polite">
        {isLoading ? <p className="muted table-message">Caricamento pagine…</p> : null}
        {!isLoading && items.length === 0 ? (
          <div className="empty-state">
            <h2>Nessuna pagina</h2>
            <p className="muted">Crea la prima pagina del sito per iniziare.</p>
            <button type="button" onClick={onCreate}>
              Crea pagina
            </button>
          </div>
        ) : null}
        {!isLoading && items.length > 0 && filteredItems.length === 0 ? (
          <div className="empty-state">
            <h2>Nessun risultato</h2>
            <p className="muted">Nessuna pagina corrisponde ai filtri attivi.</p>
            <button type="button" className="secondary" onClick={resetFilters}>
              Azzera filtri
            </button>
          </div>
        ) : null}
        {!isLoading && visibleItems.length > 0 ? (
          <>
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Titolo</th>
                    <th>Slug</th>
                    <th>Lingua</th>
                    <th>Stato</th>
                    <th>Home</th>
                    <th>Versione</th>
                    <th>Aggiornata</th>
                    <th>
                      <span className="sr-only">Azioni</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {visibleItems.map((content) => (
                    <tr key={content.localization.id}>
                      <td>
                        <strong>{titleOf(content)}</strong>
                        <small>{content.entry.id}</small>
                      </td>
                      <td>
                        <code>{publicPath(content, defaultLocale)}</code>
                      </td>
                      <td>{content.localization.locale}</td>
                      <td>
                        <span className={`status status-${content.localization.status}`}>
                          {content.localization.status}
                        </span>
                      </td>
                      <td>
                        {content.localization.isHome ? (
                          <span className="status-pill">Home</span>
                        ) : content.localization.status === 'published' ? (
                          <button
                            type="button"
                            className="secondary compact"
                            disabled={isSettingHome !== undefined}
                            onClick={() => void setHome(content)}
                          >
                            {isSettingHome === content.localization.id
                              ? 'Impostazione…'
                              : 'Imposta home'}
                          </button>
                        ) : (
                          <small className="muted">Pubblica prima</small>
                        )}
                      </td>
                      <td>{content.localization.version}</td>
                      <td>{formatDate(content.entry.updatedAt)}</td>
                      <td>
                        <button
                          type="button"
                          className="secondary compact"
                          onClick={() => onEdit(content.entry.id)}
                        >
                          Modifica
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="pagination">
              <span className="muted">
                {filteredItems.length} risultati · pagina {currentPage} di {pageCount}
              </span>
              <div className="pagination-actions">
                <button
                  type="button"
                  className="secondary compact"
                  disabled={currentPage === 1}
                  onClick={() => setPage((value) => Math.max(1, value - 1))}
                >
                  Precedente
                </button>
                <button
                  type="button"
                  className="secondary compact"
                  disabled={currentPage === pageCount}
                  onClick={() => setPage((value) => Math.min(pageCount, value + 1))}
                >
                  Successiva
                </button>
              </div>
              <label className="page-size">
                <span className="sr-only">Risultati per pagina</span>
                <select
                  value={pageSize}
                  onChange={(event) =>
                    setPageSize(Number(event.target.value) as (typeof pageSizeOptions)[number])
                  }
                >
                  {pageSizeOptions.map((size) => (
                    <option value={size} key={size}>
                      {size} per pagina
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </>
        ) : null}
      </section>
    </section>
  )
}
