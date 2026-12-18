import { expect, it } from 'vitest'
import type { NavigationMenuItem } from '@nodular/admin-sdk'

import { indentMenuItem, moveMenuItem, outdentMenuItem } from './menu-tree.js'

it('nests, reorders and promotes entire subtrees without changing the saved input', () => {
  const grandchild: NavigationMenuItem = { pageId: 'grandchild', locale: 'it-IT', label: 'Nipote' }
  const first: NavigationMenuItem = { pageId: 'first', locale: 'it-IT', label: 'Prima' }
  const second: NavigationMenuItem = {
    pageId: 'second',
    locale: 'it-IT',
    label: 'Seconda',
    children: [grandchild],
  }
  const third: NavigationMenuItem = { pageId: 'third', locale: 'it-IT', label: 'Terza' }
  const items = [first, second, third]
  const nested = indentMenuItem(items, 1)
  expect(nested).toEqual([{ ...first, children: [second] }, third])
  expect(items).toEqual([first, second, third])
  expect(moveMenuItem(nested, 0, 1)).toEqual([third, { ...first, children: [second] }])
  expect(outdentMenuItem(nested, 0, 0)).toEqual([{ ...first, children: [] }, second, third])
  expect(indentMenuItem(items, 0)).toBe(items)
  expect(moveMenuItem(items, 0, -1)).toBe(items)
  expect(outdentMenuItem(items, 0, 0)).toBe(items)
})

it('appends a nested item after existing children and preserves its own descendants', () => {
  const item: NavigationMenuItem = { pageId: 'page', locale: 'it-IT', label: 'Voce' }
  const parent = { ...item, label: 'Padre', children: [item] }
  const subtree = { ...item, label: 'Sottoalbero', children: [item] }
  const result = indentMenuItem([parent, subtree], 1)
  expect(result).toEqual([{ ...parent, children: [item, subtree] }])
  expect(outdentMenuItem(result, 0, 1)).toEqual([parent, subtree])
})
