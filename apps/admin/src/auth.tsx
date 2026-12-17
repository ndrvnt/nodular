import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'

import { AdminApiClient, AdminApiError } from '@nodular/admin-sdk'

import { notifySessionExpired, setSessionExpiredHandler } from './session.js'

export interface AdminSession {
  readonly userId: string
  readonly expiresAt: string
}

export interface AdminInvite {
  readonly inviteId: string
  readonly email: string
  readonly expiresAt: string
  readonly token?: string
}

const api = new AdminApiClient({ baseUrl: '' })

interface AuthContextValue {
  readonly session: AdminSession | undefined
  readonly isLoading: boolean
  readonly notice: string | undefined
  readonly login: (token: string) => Promise<void>
  readonly createInvite: (email: string) => Promise<AdminInvite>
  readonly logout: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined)

export function AuthProvider({ children }: { readonly children: ReactNode }) {
  const [session, setSession] = useState<AdminSession>()
  const [isLoading, setIsLoading] = useState(true)
  const [notice, setNotice] = useState<string>()

  useEffect(() => {
    setSessionExpiredHandler(() => {
      setSession(undefined)
      setNotice('La sessione è scaduta. Accedi nuovamente per continuare.')
    })
    return () => setSessionExpiredHandler(undefined)
  }, [])

  useEffect(() => {
    if (!session) return
    const expiresAt = Date.parse(session.expiresAt)
    if (!Number.isFinite(expiresAt)) return
    const delay = Math.max(0, expiresAt - Date.now())
    const timer = window.setTimeout(() => {
      notifySessionExpired()
    }, delay)
    return () => window.clearTimeout(timer)
  }, [session])

  useEffect(() => {
    let active = true

    api
      .get<AdminSession>('/api/admin/v1/auth/session')
      .then((currentSession) => {
        if (active) {
          setNotice(undefined)
          setSession(currentSession)
        }
      })
      .catch((error: unknown) => {
        if (!(error instanceof AdminApiError) || error.status !== 401) {
          console.error('Unable to restore the admin session', error)
        }
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })

    return () => {
      active = false
    }
  }, [])

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      isLoading,
      notice,
      login: async (token) => {
        const nextSession = await api.post<AdminSession>('/api/admin/v1/auth/login', { token })
        setNotice(undefined)
        setSession(nextSession)
      },
      createInvite: (email) => api.post<AdminInvite>('/api/admin/v1/auth/invites', { email }),
      logout: async () => {
        await api.delete('/api/admin/v1/auth/session')
        setSession(undefined)
      },
    }),
    [isLoading, notice, session],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used inside AuthProvider')
  return context
}
