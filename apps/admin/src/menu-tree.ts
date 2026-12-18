import type { NavigationMenuItem } from '@nodular/admin-sdk'

export function moveMenuItem(
  items: readonly NavigationMenuItem[],
  index: number,
  offset: number,
): readonly NavigationMenuItem[] {
  if (!items[index] || index + offset < 0 || index + offset >= items.length) return items
  const result = [...items]
  const [item] = result.splice(index, 1)
  result.splice(index + offset, 0, item!)
  return result
}

export function indentMenuItem(
  items: readonly NavigationMenuItem[],
  index: number,
): readonly NavigationMenuItem[] {
  const parent = items[index - 1]
  const item = items[index]
  if (!parent || !item) return items
  return [
    ...items.slice(0, index - 1),
    { ...parent, children: [...(parent.children ?? []), item] },
    ...items.slice(index + 1),
  ]
}

export function outdentMenuItem(
  items: readonly NavigationMenuItem[],
  parentIndex: number,
  childIndex: number,
): readonly NavigationMenuItem[] {
  const parent = items[parentIndex]
  const child = parent?.children?.[childIndex]
  if (!parent || !child) return items
  return [
    ...items.slice(0, parentIndex),
    { ...parent, children: parent.children!.filter((_, index) => index !== childIndex) },
    child,
    ...items.slice(parentIndex + 1),
  ]
}
