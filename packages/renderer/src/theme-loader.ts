import { readFile } from 'node:fs/promises'
import { dirname, isAbsolute, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

import { TemplateRegistry } from './registry.js'
import type { ThemeManifest } from './types.js'

export async function loadTheme(manifestUrl: URL): Promise<TemplateRegistry> {
  const manifestPath = fileURLToPath(manifestUrl)
  const root = dirname(manifestPath)
  const manifest = JSON.parse(await readFile(manifestPath, 'utf8')) as ThemeManifest
  const registry = new TemplateRegistry().registerTheme(manifest)

  for (const template of manifest.templates) {
    if (template.type === 'component' && !/^component:[a-z][a-z0-9-]*$/.test(template.name)) {
      throw new Error(`Invalid component name: ${template.name}`)
    }
    const file = safeResolve(root, template.file)
    if (template.script && template.type !== 'component') {
      throw new Error(`Only components may declare scripts: ${template.name}`)
    }
    registry.register({
      manifest: template,
      source: await readFile(file, 'utf8'),
      ...(template.script
        ? { scriptSource: await readFile(safeResolve(root, template.script), 'utf8') }
        : {}),
    })
  }

  return registry
}

function safeResolve(root: string, file: string): string {
  if (isAbsolute(file)) throw new Error(`Theme path must be relative: ${file}`)
  const resolvedRoot = resolve(root)
  const resolvedFile = resolve(join(root, file))
  const relativePath = relative(resolvedRoot, resolvedFile)
  if (relativePath.startsWith('..') || isAbsolute(relativePath)) {
    throw new Error(`Theme path escapes theme root: ${file}`)
  }
  return resolvedFile
}
