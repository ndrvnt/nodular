import { createHash, randomBytes } from 'node:crypto'

export interface Session {
  readonly id: string
  readonly userId: string
  readonly expiresAt: Date
}

/** Resolves the session subject to the canonical user identifier used by storage. */
export interface UserIdentityResolver {
  resolve(userId: string): string | Promise<string>
}

export interface Invite {
  readonly id: string
  readonly email: string
  readonly tokenHash: string
  readonly expiresAt: Date
  readonly usedAt?: Date
}

export interface SessionStore {
  get(id: string): Promise<Session | undefined>
  set(session: Session, ttlSeconds: number): Promise<void>
  delete(id: string): Promise<void>
}

export interface InviteStore {
  save(invite: Invite): Promise<void>
  getByHash(tokenHash: string): Promise<Invite | undefined>
  markUsed(id: string, usedAt: Date): Promise<void>
}

export class InMemorySessionStore implements SessionStore {
  private readonly sessions = new Map<string, Session>()

  async get(id: string): Promise<Session | undefined> {
    const session = this.sessions.get(id)
    if (!session || session.expiresAt <= new Date()) {
      this.sessions.delete(id)
      return undefined
    }
    return session
  }

  async set(session: Session): Promise<void> {
    this.sessions.set(session.id, session)
  }

  async delete(id: string): Promise<void> {
    this.sessions.delete(id)
  }
}

export class InMemoryInviteStore implements InviteStore {
  private readonly invites = new Map<string, Invite>()

  async save(invite: Invite): Promise<void> {
    this.invites.set(invite.tokenHash, invite)
  }

  async getByHash(tokenHash: string): Promise<Invite | undefined> {
    return this.invites.get(tokenHash)
  }

  async markUsed(id: string, usedAt: Date): Promise<void> {
    for (const [hash, invite] of this.invites) {
      if (invite.id === id) this.invites.set(hash, { ...invite, usedAt })
    }
  }
}

export class AuthService {
  public constructor(
    private readonly sessions: SessionStore,
    private readonly invites: InviteStore,
    private readonly userIdentityResolver?: UserIdentityResolver,
  ) {}

  async createSession(userId: string, ttlSeconds: number): Promise<Session> {
    const session: Session = {
      id: randomToken(),
      userId,
      expiresAt: new Date(Date.now() + ttlSeconds * 1000),
    }
    await this.sessions.set(session, ttlSeconds)
    return session
  }

  getSession(id: string): Promise<Session | undefined> {
    return this.sessions.get(id)
  }

  resolveUserId(userId: string): string | Promise<string> {
    return this.userIdentityResolver?.resolve(userId) ?? userId
  }

  deleteSession(id: string): Promise<void> {
    return this.sessions.delete(id)
  }

  async createInvite(
    email: string,
    ttlSeconds: number,
  ): Promise<{ invite: Invite; token: string }> {
    const token = randomToken()
    const invite: Invite = {
      id: randomToken(),
      email: email.toLowerCase(),
      tokenHash: hash(token),
      expiresAt: new Date(Date.now() + ttlSeconds * 1000),
    }
    await this.invites.save(invite)
    return { invite, token }
  }

  async consumeInvite(token: string): Promise<Invite | undefined> {
    const invite = await this.invites.getByHash(hash(token))
    if (!invite || invite.usedAt || invite.expiresAt <= new Date()) return undefined
    await this.invites.markUsed(invite.id, new Date())
    return invite
  }
}

function randomToken(): string {
  return randomBytes(32).toString('base64url')
}

function hash(value: string): string {
  return createHash('sha256').update(value).digest('hex')
}
