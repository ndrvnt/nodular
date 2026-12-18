import { useCallback, useEffect, useState } from 'react'

export type AdminRoute =
  | { readonly kind: 'dashboard' }
  | { readonly kind: 'content' }
  | { readonly kind: 'content-editor'; readonly id?: string }
  | { readonly kind: 'templates' }
  | { readonly kind: 'components' }
  | { readonly kind: 'menus' }
  | { readonly kind: 'themes' }

function withoutAdminPrefix(pathname: string): string {
  const path = pathname.replace(/\/+$/, '') || '/'
  if (path === '/admin') return '/'
  if (path.startsWith('/admin/')) return path.slice('/admin'.length) || '/'
  return path
}

export function readAdminRoute(pathname = window.location.pathname): AdminRoute {
  const path = withoutAdminPrefix(pathname)
  const segments = path
    .split('/')
    .filter(Boolean)
    .map((segment) => decodeURIComponent(segment))

  if (path === '/content') return { kind: 'content' }
  if (segments[0] === 'content') {
    if (!segments[1] || segments[1] === 'new') return { kind: 'content-editor' }
    return { kind: 'content-editor', id: segments[1] }
  }
  if (path === '/themes') return { kind: 'themes' }
  if (path === '/templates') return { kind: 'templates' }
  if (path === '/menus') return { kind: 'menus' }
  if (path === '/components') return { kind: 'components' }
  return { kind: 'dashboard' }
}

export function useAdminRouter() {
  const [route, setRoute] = useState<AdminRoute>(() => readAdminRoute())

  useEffect(() => {
    const handlePopState = () => setRoute(readAdminRoute())
    window.addEventListener('popstate', handlePopState)
    return () => window.removeEventListener('popstate', handlePopState)
  }, [])

  const navigate = useCallback((path: string) => {
    if (window.location.pathname !== path) {
      window.history.pushState({}, '', path)
    }
    setRoute(readAdminRoute(path))
  }, [])

  return { route, navigate }
}
