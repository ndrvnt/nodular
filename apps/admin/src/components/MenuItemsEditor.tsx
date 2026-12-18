import type { NavigationMenuItem } from '@nodular/admin-sdk'

import type { ContentSnapshot } from '../api.js'
import { indentMenuItem, moveMenuItem, outdentMenuItem } from '../menu-tree.js'

interface MenuItemsEditorProps {
  readonly items: readonly NavigationMenuItem[]
  readonly pages: readonly ContentSnapshot[]
  readonly onChange: (items: readonly NavigationMenuItem[]) => void
  readonly onOutdent?: (index: number) => void
  readonly prefix?: string
}

export function MenuItemsEditor({
  items,
  pages,
  onChange,
  onOutdent,
  prefix = 'menu',
}: MenuItemsEditorProps) {
  return (
    <ol className="menu-items">
      {items.map((item, index) => {
        const page = pages.find(
          (page) => page.entry.id === item.pageId && page.localization.locale === item.locale,
        )
        const id = `${prefix}-${index}`
        return (
          <li key={id}>
            <div className="field">
              <label htmlFor={`${id}-label`}>
                {String(page?.revision.document.title ?? 'Pagina non disponibile')} · {item.locale}
              </label>
              <input
                id={`${id}-label`}
                aria-label={`Etichetta voce ${id}`}
                maxLength={200}
                value={item.label}
                placeholder="Titolo della pagina"
                onChange={(event) =>
                  onChange(
                    items.map((entry, position) =>
                      position === index ? { ...entry, label: event.target.value } : entry,
                    ),
                  )
                }
              />
            </div>
            <div className="template-save-actions">
              <button
                type="button"
                className="secondary"
                aria-label={`Sposta su voce ${id}`}
                disabled={index === 0}
                onClick={() => onChange(moveMenuItem(items, index, -1))}
              >
                Su
              </button>
              <button
                type="button"
                className="secondary"
                aria-label={`Sposta giù voce ${id}`}
                disabled={index === items.length - 1}
                onClick={() => onChange(moveMenuItem(items, index, 1))}
              >
                Giù
              </button>
              <button
                type="button"
                className="secondary"
                title="Inserisci come ultima sottovoce della voce precedente"
                disabled={index === 0}
                onClick={() => onChange(indentMenuItem(items, index))}
              >
                Annida
              </button>
              <button
                type="button"
                className="secondary"
                disabled={!onOutdent}
                onClick={() => onOutdent?.(index)}
              >
                Porta fuori
              </button>
              <button
                type="button"
                className="secondary"
                onClick={() => {
                  if (
                    item.children?.length &&
                    !window.confirm('Rimuovere questa voce e tutte le sue sottovoci?')
                  )
                    return
                  onChange(items.filter((_, position) => position !== index))
                }}
              >
                Rimuovi voce
              </button>
            </div>
            {item.children?.length ? (
              <MenuItemsEditor
                items={item.children}
                pages={pages}
                prefix={id}
                onChange={(children) =>
                  onChange(
                    items.map((entry, position) =>
                      position === index ? { ...entry, children } : entry,
                    ),
                  )
                }
                onOutdent={(childIndex) => onChange(outdentMenuItem(items, index, childIndex))}
              />
            ) : null}
          </li>
        )
      })}
    </ol>
  )
}
