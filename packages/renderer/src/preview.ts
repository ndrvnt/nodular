import { createHmac, timingSafeEqual } from 'node:crypto'

export interface PreviewPayload {
  readonly path: string
  readonly expiresAt: number
  readonly subject?: string
}

export class PreviewTokenService {
  public constructor(private readonly secret: string) {}

  sign(payload: PreviewPayload): string {
    const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url')
    return `${encoded}.${this.signature(encoded)}`
  }

  verify(token: string): PreviewPayload | undefined {
    const [encoded, providedSignature] = token.split('.')
    if (!encoded || !providedSignature) return undefined

    const expected = Buffer.from(this.signature(encoded))
    const provided = Buffer.from(providedSignature)
    if (expected.length !== provided.length || !timingSafeEqual(expected, provided)) {
      return undefined
    }

    try {
      const payload = JSON.parse(
        Buffer.from(encoded, 'base64url').toString('utf8'),
      ) as PreviewPayload
      return payload.expiresAt > Date.now() ? payload : undefined
    } catch {
      return undefined
    }
  }

  private signature(value: string): string {
    return createHmac('sha256', this.secret).update(value).digest('base64url')
  }
}
