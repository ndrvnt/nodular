import { useState, type FormEvent } from 'react'

import { AdminApiError } from '@nodular/admin-sdk'

import type { AdminInvite } from '../auth.js'

export interface LoginPageProps {
  readonly onLogin: (token: string) => Promise<void>
  readonly onCreateInvite: (email: string) => Promise<AdminInvite>
  readonly notice: string | undefined
}

export function LoginPage({ onLogin, onCreateInvite, notice }: LoginPageProps) {
  const [token, setToken] = useState(
    () => new URLSearchParams(window.location.search).get('token') ?? '',
  )
  const [email, setEmail] = useState('admin@localhost.test')
  const [error, setError] = useState<string>()
  const [isSubmitting, setIsSubmitting] = useState(false)

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault()
    setError(undefined)
    setIsSubmitting(true)
    try {
      await onLogin(token.trim())
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Accesso non riuscito')
    } finally {
      setIsSubmitting(false)
    }
  }

  async function handleCreateInvite(): Promise<void> {
    setError(undefined)
    setIsSubmitting(true)
    try {
      const invite = await onCreateInvite(email.trim())
      if (!invite.token) {
        throw new Error('Il token viene restituito solo in ambiente development')
      }
      setToken(invite.token)
    } catch (reason) {
      if (reason instanceof AdminApiError && reason.status === 403) {
        setError('La creazione rapida degli inviti è disponibile solo in sviluppo')
      } else {
        setError(reason instanceof Error ? reason.message : 'Impossibile creare l’invito')
      }
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <main className="auth-page">
      <section className="auth-card" aria-labelledby="login-title">
        <div className="eyebrow">NODULAR ADMIN</div>
        <h1 id="login-title">Accedi al pannello</h1>
        <p className="muted">Usa il token monouso ricevuto con l’invito amministrativo.</p>
        {notice ? (
          <p className="info" role="status">
            {notice}
          </p>
        ) : null}

        <form onSubmit={handleSubmit}>
          <label htmlFor="invite-token">Token invito</label>
          <input
            id="invite-token"
            name="token"
            type="password"
            value={token}
            onChange={(event) => setToken(event.target.value)}
            autoComplete="one-time-code"
            required
            minLength={16}
            placeholder="Incolla il token"
          />
          <button type="submit" disabled={isSubmitting || token.trim().length < 16}>
            {isSubmitting ? 'Accesso…' : 'Accedi'}
          </button>
        </form>

        <details className="dev-tools">
          <summary>Bootstrap locale</summary>
          <p className="muted">Disponibile solo quando il server è in development.</p>
          <label htmlFor="invite-email">Email amministratore</label>
          <input
            id="invite-email"
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
          <button
            type="button"
            className="secondary"
            onClick={handleCreateInvite}
            disabled={isSubmitting}
          >
            Genera invito demo
          </button>
        </details>

        {error ? (
          <p className="error" role="alert">
            {error}
          </p>
        ) : null}
      </section>
    </main>
  )
}
