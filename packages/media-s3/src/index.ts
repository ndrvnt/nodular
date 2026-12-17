import type { S3Client } from '@aws-sdk/client-s3'
import { GetObjectCommand, PutObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3'
import { getSignedUrl } from '@aws-sdk/s3-request-presigner'

import type { MediaStorage } from '@nodular/media'

export interface S3MediaOptions {
  readonly bucket: string
  readonly publicBaseUrl?: string
}

export class S3MediaStorage implements MediaStorage {
  public constructor(
    private readonly client: S3Client,
    private readonly options: S3MediaOptions,
  ) {}

  async put(key: string, content: Uint8Array, mimeType: string): Promise<void> {
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.options.bucket,
        Key: key,
        Body: content,
        ContentType: mimeType,
      }),
    )
  }

  async get(key: string): Promise<Uint8Array | undefined> {
    const response = await this.client.send(
      new GetObjectCommand({ Bucket: this.options.bucket, Key: key }),
    )
    if (!response.Body) return undefined
    return response.Body.transformToByteArray()
  }

  async delete(key: string): Promise<void> {
    await this.client.send(new DeleteObjectCommand({ Bucket: this.options.bucket, Key: key }))
  }

  async publicUrl(key: string): Promise<string> {
    return this.options.publicBaseUrl
      ? `${this.options.publicBaseUrl.replace(/\/$/, '')}/${encodeURI(key)}`
      : await this.signedUrl(key, 3600)
  }

  signedUrl(key: string, expiresInSeconds: number): Promise<string> {
    return getSignedUrl(
      this.client,
      new GetObjectCommand({ Bucket: this.options.bucket, Key: key }),
      { expiresIn: expiresInSeconds },
    )
  }
}
