export interface MediaObject {
  readonly id: string
  readonly key: string
  readonly mimeType: string
  readonly size: number
  readonly isPublic: boolean
}

export interface MediaStorage {
  put(key: string, content: Uint8Array, mimeType: string): Promise<void>
  get(key: string): Promise<Uint8Array | undefined>
  delete(key: string): Promise<void>
  publicUrl(key: string): Promise<string>
  signedUrl(key: string, expiresInSeconds: number): Promise<string>
}
