import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto'

export class SecretBox {
  private readonly key: Buffer

  public constructor(key: string) {
    const decoded = Buffer.from(key, 'base64url')
    if (decoded.length !== 32) throw new Error('SecretBox key must decode to 32 bytes')
    this.key = decoded
  }

  encrypt(value: unknown): string {
    const iv = randomBytes(12)
    const cipher = createCipheriv('aes-256-gcm', this.key, iv)
    const encrypted = Buffer.concat([cipher.update(JSON.stringify(value), 'utf8'), cipher.final()])
    const tag = cipher.getAuthTag()
    return [iv, tag, encrypted].map((part) => part.toString('base64url')).join('.')
  }

  decrypt<T>(payload: string): T {
    const [ivEncoded, tagEncoded, valueEncoded] = payload.split('.')
    if (!ivEncoded || !tagEncoded || !valueEncoded) throw new Error('Invalid encrypted payload')
    const decipher = createDecipheriv(
      'aes-256-gcm',
      this.key,
      Buffer.from(ivEncoded, 'base64url'),
    )
    decipher.setAuthTag(Buffer.from(tagEncoded, 'base64url'))
    const value = Buffer.concat([
      decipher.update(Buffer.from(valueEncoded, 'base64url')),
      decipher.final(),
    ]).toString('utf8')
    return JSON.parse(value) as T
  }
}
