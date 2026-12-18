export interface PreviewLink {
  readonly url: string
  readonly expiresAt: string
}

export type AdminExtensionSlot =
  'admin:sidebar' | 'admin:dashboard' | 'admin:content-editor' | 'admin:settings'

export interface AdminExtension {
  readonly id: string
  readonly slot: AdminExtensionSlot
  readonly component: unknown
}

export class AdminExtensionRegistry {
  private readonly extensions: AdminExtension[] = []

  register(extension: AdminExtension): this {
    this.extensions.push(extension)
    return this
  }

  list(slot?: AdminExtensionSlot): readonly AdminExtension[] {
    return slot ? this.extensions.filter((extension) => extension.slot === slot) : this.extensions
  }
}

export interface AdminApiClientOptions {
  readonly baseUrl: string
  readonly fetch?: typeof globalThis.fetch
  readonly onUnauthorized?: () => void
}

export class AdminApiError extends Error {
  public constructor(
    message: string,
    public readonly status: number,
    public readonly code?: string,
  ) {
    super(message)
    this.name = 'AdminApiError'
  }
}

export class AdminApiClient {
  private readonly request: typeof globalThis.fetch

  public constructor(private readonly options: AdminApiClientOptions) {
    this.request = (options.fetch ?? globalThis.fetch).bind(globalThis)
  }

  private async send<T>(path: string, init: RequestInit = {}): Promise<T> {
    const headers = new Headers(init.headers)
    if (init.body !== undefined && !headers.has('content-type')) {
      headers.set('content-type', 'application/json')
    }

    const response = await this.request(`${this.options.baseUrl}${path}`, {
      ...init,
      headers,
      credentials: 'include',
    })
    const text = await response.text()
    let payload: Record<string, unknown> | undefined
    if (text) {
      try {
        payload = JSON.parse(text) as Record<string, unknown>
      } catch {
        payload = undefined
      }
    }

    if (!response.ok) {
      const error = new AdminApiError(
        typeof payload?.message === 'string'
          ? payload.message
          : `Admin API request failed: ${response.status}`,
        response.status,
        typeof payload?.code === 'string' ? payload.code : undefined,
      )
      if (response.status === 401) this.options.onUnauthorized?.()
      throw error
    }

    return (payload ?? undefined) as T
  }

  upload<T>(path: string, file: Blob): Promise<T> {
    return this.send<T>(path, {
      method: 'POST',
      headers: { 'content-type': 'application/zip' },
      body: file,
    })
  }

  get<T>(path: string): Promise<T> {
    return this.send<T>(path)
  }

  post<T>(path: string, body: unknown): Promise<T> {
    return this.send<T>(path, {
      method: 'POST',
      body: JSON.stringify(body),
    })
  }

  patch<T>(path: string, body: unknown): Promise<T> {
    return this.send<T>(path, {
      method: 'PATCH',
      body: JSON.stringify(body),
    })
  }

  put<T>(path: string, body: unknown): Promise<T> {
    return this.send<T>(path, { method: 'PUT', body: JSON.stringify(body) })
  }

  delete<T = undefined>(path: string): Promise<T> {
    return this.send<T>(path, { method: 'DELETE' })
  }
}

export interface NavigationMenuItem {
  readonly pageId: string
  readonly locale: string
  readonly label: string
  readonly children?: readonly NavigationMenuItem[]
}

export interface NavigationMenu {
  readonly id: string
  readonly name: string
  readonly items: readonly NavigationMenuItem[]
}

export interface NavigationMenuSnapshot {
  readonly version: string
  readonly activeMenuId: string | null
  readonly menus: readonly NavigationMenu[]
}

export interface ThemeList {
  readonly activeThemeId: string
  readonly version: string
  readonly themes: readonly {
    readonly id: string
    readonly name: string
    readonly version: string
    readonly active: boolean
    readonly error?: string
  }[]
}

export interface ThemeFileDescriptor {
  readonly id: string
  readonly path: string
  readonly language: 'css' | 'javascript'
  readonly component?: string
}

export interface ThemeFiles {
  readonly themeId: string
  readonly files: readonly ThemeFileDescriptor[]
}

export interface EditableThemeFile extends ThemeFileDescriptor {
  readonly themeId: string
  readonly source: string
  readonly version: string
}
