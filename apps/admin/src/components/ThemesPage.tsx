import { ThemeAssetsEditor } from './ThemeAssetsEditor.js'
import { useEffect, useRef, useState } from 'react'
import type { ThemeList } from '@nodular/admin-sdk'

import { adminApi } from '../api.js'

const path = '/api/admin/v1/themes'

export function ThemesPage() {
  const [themes, setThemes] = useState<ThemeList>()
  const [file, setFile] = useState<File>()
  const [assetDirty, setAssetDirty] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const input = useRef<HTMLInputElement>(null)

  useEffect(() => {
    let active = true
    adminApi
      .get<ThemeList>(path)
      .then((value) => {
        if (active) setThemes(value)
      })
      .catch((reason) => {
        if (active)
          setError(reason instanceof Error ? reason.message : 'Caricamento temi non riuscito')
      })
    return () => {
      active = false
    }
  }, [])

  async function upload() {
    if (!file) return
    if (file.size > 10 * 1024 * 1024) {
      setError('Lo ZIP può essere al massimo di 10 MB')
      return
    }
    setBusy(true)
    setError('')
    setMessage('')
    try {
      setThemes(await adminApi.upload<ThemeList>(path, file))
      setFile(undefined)
      if (input.current) input.current.value = ''
      setMessage('Tema caricato. Puoi attivarlo dall’elenco.')
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Caricamento non riuscito')
    } finally {
      setBusy(false)
    }
  }

  async function activate(id: string) {
    if (
      !themes ||
      !window.confirm(
        assetDirty
          ? 'Le modifiche CSS e JavaScript non salvate saranno scartate. Attivare questo tema per tutte le pagine del sito?'
          : 'Attivare questo tema per tutte le pagine del sito?',
      )
    )
      return
    setBusy(true)
    setError('')
    setMessage('')
    try {
      setThemes(
        await adminApi.post<ThemeList>(`${path}/${encodeURIComponent(id)}/activate`, {
          expectedVersion: themes.version,
        }),
      )
      setMessage('Tema attivato. Le pagine pubbliche usano ora il tema selezionato.')
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Attivazione non riuscita')
      try {
        setThemes(await adminApi.get<ThemeList>(path))
      } catch {
        /* Il messaggio dell’operazione resta visibile. */
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <section>
      <div className="page-heading">
        <div>
          <h1>Temi</h1>
          <p className="muted">Carica i temi del sito e scegli quello attivo.</p>
        </div>
        <a href={`${path}/base.zip`} download>
          Scarica tema base
        </a>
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
      <article className="panel">
        <h2>Carica tema</h2>
        <p className="muted">
          Scarica il tema base, personalizza i file e imposta un nome univoco nel manifest
          nodular.theme.json. Carica lo ZIP completo, fino a 10 MB.
        </p>
        <p className="muted">
          I temi possono includere JavaScript per il sito. Carica solo temi di cui conosci il
          codice.
        </p>
        <div className="field">
          <label htmlFor="theme-zip">Archivio ZIP del tema</label>
          <input
            ref={input}
            id="theme-zip"
            type="file"
            accept=".zip,application/zip"
            disabled={busy}
            onChange={(event) => setFile(event.target.files?.[0])}
          />
        </div>
        <button type="button" disabled={busy || !file} onClick={() => void upload()}>
          {busy ? 'Operazione in corso…' : 'Carica tema'}
        </button>
      </article>
      {!themes && !error ? <p role="status">Caricamento temi…</p> : null}
      {themes ? (
        <ThemeAssetsEditor
          key={themes.activeThemeId}
          themeId={themes.activeThemeId}
          disabled={busy}
          onSavingChange={setBusy}
          onDirtyChange={setAssetDirty}
        />
      ) : null}
      <div className="dashboard-grid">
        {themes?.themes.map((theme) => (
          <article className="panel" key={theme.id}>
            <div className="panel-heading">
              <h2>{theme.name}</h2>
              {theme.active ? <span className="status-pill">Attivo</span> : null}
            </div>
            <p>Versione {theme.version || 'non disponibile'}</p>
            {theme.error ? <p className="error">{theme.error}</p> : null}
            <button
              type="button"
              disabled={busy || theme.active || Boolean(theme.error)}
              onClick={() => void activate(theme.id)}
            >
              {theme.active ? 'Tema attivo' : 'Attiva tema'}
            </button>
          </article>
        ))}
      </div>
    </section>
  )
}
