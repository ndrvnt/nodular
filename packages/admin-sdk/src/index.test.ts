import { describe, expect, it } from 'vitest'

import { AdminApiClient, AdminApiError } from './index.js'

describe('AdminApiClient', () => {
  it('invoca il trasporto fetch con il contesto globale corretto', async () => {
    const fetchWithContext = function (this: unknown): Promise<Response> {
      expect(this).toBe(globalThis)
      return Promise.resolve(new Response(JSON.stringify({ status: 'ok' })))
    }
    const client = new AdminApiClient({
      baseUrl: 'http://admin.test',
      fetch: fetchWithContext as typeof globalThis.fetch,
    })

    await expect(client.get<{ status: string }>('/health')).resolves.toEqual({ status: 'ok' })
  })

  it('notifies the host when the session is unauthorized', async () => {
    let unauthorizedCalls = 0
    const client = new AdminApiClient({
      baseUrl: 'http://admin.test',
      fetch: async () =>
        new Response(JSON.stringify({ code: 'UNAUTHENTICATED' }), {
          status: 401,
          headers: { 'content-type': 'application/json' },
        }),
      onUnauthorized: () => {
        unauthorizedCalls += 1
      },
    })

    await expect(client.get('/api/admin/v1/content/page')).rejects.toBeInstanceOf(AdminApiError)
    expect(unauthorizedCalls).toBe(1)
  })
})
