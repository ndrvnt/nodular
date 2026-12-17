import type { NodularPlugin } from '@nodular/plugin-api'
import sharp from 'sharp'

export interface ImageVariantOptions {
  readonly width?: number
  readonly height?: number
  readonly format?: 'webp' | 'avif' | 'jpeg' | 'png'
}


export async function createImageVariant(
  input: Uint8Array,
  options: ImageVariantOptions,
): Promise<Uint8Array> {
  let pipeline = sharp(input)
  if (options.width || options.height) {
    pipeline = pipeline.resize(options.width, options.height, { fit: 'inside' })
  }
  if (options.format === 'webp') pipeline = pipeline.webp()
  if (options.format === 'avif') pipeline = pipeline.avif()
  if (options.format === 'jpeg') pipeline = pipeline.jpeg()
  if (options.format === 'png') pipeline = pipeline.png()
  return pipeline.toBuffer()
}

export const imageProcessingPlugin: NodularPlugin = {
  manifest: {
    name: '@nodular/plugin-image-processing',
    version: '0.1.0',
    nodular: { pluginApiVersion: '^1.0.0', permissions: ['media:read', 'media:write'] },
  },
  register({ api }) {
    api.addFunction('imageVariant', (input: unknown, options: unknown) =>
      createImageVariant(input as Uint8Array, options as ImageVariantOptions),
    )
  },
}
