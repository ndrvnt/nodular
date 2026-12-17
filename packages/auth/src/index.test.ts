import { describe, expect, it } from 'vitest'

import { AuthService, InMemoryInviteStore, InMemorySessionStore } from './index.js'

describe('auth', () => {
  it('crea sessioni e inviti monouso', async () => {
    const service = new AuthService(new InMemorySessionStore(), new InMemoryInviteStore())
    const session = await service.createSession('user-1', 60)
    const invitation = await service.createInvite('EDITOR@EXAMPLE.COM', 60)

    expect((await service.getSession(session.id))?.userId).toBe('user-1')
    expect((await service.consumeInvite(invitation.token))?.email).toBe('editor@example.com')
    expect(await service.consumeInvite(invitation.token)).toBeUndefined()
  })

  it('risolve l’identità canonica senza cambiare il valore della sessione', async () => {
    const service = new AuthService(new InMemorySessionStore(), new InMemoryInviteStore(), {
      resolve: (userId) =>
        userId === 'admin@example.com' ? '018f2b48-7b6d-7c4c-9d4f-1c4cbfd6f4a1' : userId,
    })

    expect(await service.resolveUserId('admin@example.com')).toBe(
      '018f2b48-7b6d-7c4c-9d4f-1c4cbfd6f4a1',
    )
    expect((await service.createSession('admin@example.com', 60)).userId).toBe('admin@example.com')
  })
})
