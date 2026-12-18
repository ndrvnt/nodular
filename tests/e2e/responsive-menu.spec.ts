import { expect, test } from '@playwright/test'

import { LiquidRenderer, PageRenderer, loadTheme } from '../../packages/renderer/src/index.js'

let html: string
let script: string

test.beforeAll(async () => {
  const registry = await loadTheme(
    new URL('../../themes/starter/nodular.theme.json', import.meta.url),
  )
  script = registry.get('component:menu').scriptSource!
  html = await new PageRenderer(new LiquidRenderer(registry)).render({
    layout: 'layout:default',
    page: 'page:default',
    tree: [],
    context: {
      page: {
        title: 'Menu responsive',
        url: '/catalogo',
        locale: 'it-IT',
        body_html: '<h1>Menu responsive</h1>[[component:menu]]',
      },
      seo: { title: 'Menu responsive' },
      content_for_head: '',
      navigation: {
        main: '[[component:menu]]',
        active: {
          name: 'Principale',
          items: [
            {
              label: 'Prodotti',
              url: '/catalogo',
              children: [
                { label: 'Tutti i prodotti', url: '/prodotti' },
                {
                  label: 'Categorie',
                  url: '/categorie',
                  children: [{ label: 'Accessori', url: '/accessori' }],
                },
              ],
            },
            { label: 'Contatti', url: '/contatti' },
          ],
        },
      },
    },
  })
})

test.beforeEach(async ({ page }) => {
  await page.route('**/__responsive-menu', (route) =>
    route.fulfill({ contentType: 'text/html', body: html }),
  )
  await page.route('**/api/public/v1/components/menu.js', (route) =>
    route.fulfill({ contentType: 'text/javascript', body: script }),
  )
  await page.goto('/__responsive-menu')
})

test('desktop dropdowns support pointer, keyboard, Escape and separate parent links', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  const menu = page.getByRole('navigation', { name: 'Principale' }).first()
  await expect(menu).toHaveClass(/is-enhanced/)
  await expect(menu.getByRole('button', { name: 'Menu', exact: true })).toBeHidden()
  await expect(menu.getByRole('link', { name: 'Prodotti', exact: true })).toHaveAttribute(
    'href',
    '/catalogo',
  )
  await expect(menu.getByRole('link', { name: 'Tutti i prodotti' })).toBeHidden()
  await menu.getByRole('link', { name: 'Prodotti', exact: true }).hover()
  await expect(menu.getByRole('link', { name: 'Tutti i prodotti' })).toBeVisible()
  const toggle = menu.getByRole('button', { name: 'Apri sottomenu di Prodotti', exact: true })
  await toggle.focus()
  await toggle.press('ArrowDown')
  await expect(menu.getByRole('link', { name: 'Tutti i prodotti' })).toBeFocused()
  const childToggle = menu.getByRole('button', { name: 'Apri sottomenu di Categorie', exact: true })
  await childToggle.focus()
  await childToggle.press('ArrowDown')
  const child = menu.getByRole('link', { name: 'Accessori' })
  await expect(child).toBeFocused()
  await child.press('Escape')
  await expect(childToggle).toBeFocused()
  await expect(child).toBeHidden()
  await childToggle.press('Escape')
  await expect(toggle).toBeFocused()
  await expect(toggle).toHaveAttribute('aria-expanded', 'false')
  await page.addStyleTag({ content: 'header { display: flex; justify-content: flex-end; }' })
  await menu.getByRole('link', { name: 'Prodotti', exact: true }).hover()
  await childToggle.hover()
  await expect(child).toBeVisible()
  const bounds = await child.boundingBox()
  expect(bounds!.x).toBeGreaterThanOrEqual(0)
  expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(1280)
})

test('mobile hamburger and nested toggles reset on outside click and viewport change', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const menu = page.getByRole('navigation', { name: 'Principale' }).first()
  const hamburger = menu.getByRole('button', { name: 'Menu', exact: true })
  await expect(hamburger).toBeVisible()
  await expect(menu.getByRole('link', { name: 'Prodotti', exact: true })).toBeHidden()
  await hamburger.click()
  await expect(hamburger).toHaveAttribute('aria-expanded', 'true')
  await menu.getByRole('button', { name: 'Apri sottomenu di Prodotti', exact: true }).click()
  await menu.getByRole('button', { name: 'Apri sottomenu di Categorie', exact: true }).click()
  await expect(menu.getByRole('link', { name: 'Accessori' })).toBeVisible()
  const controls = await hamburger.getAttribute('aria-controls')
  const other = page
    .getByRole('navigation', { name: 'Principale' })
    .last()
    .getByRole('button', { name: 'Menu', exact: true })
  expect(await other.getAttribute('aria-controls')).not.toBe(controls)
  await page.getByRole('heading', { name: 'Menu responsive' }).click()
  await expect(hamburger).toHaveAttribute('aria-expanded', 'false')
  await hamburger.click()
  await hamburger.press('Escape')
  await expect(hamburger).toBeFocused()
  await expect(hamburger).toHaveAttribute('aria-expanded', 'false')
  await hamburger.click()
  await page.setViewportSize({ width: 1280, height: 900 })
  await expect(hamburger).toBeHidden()
  await expect(menu.getByRole('link', { name: 'Prodotti', exact: true })).toBeVisible()
  await page.setViewportSize({ width: 390, height: 844 })
  await expect(hamburger).toHaveAttribute('aria-expanded', 'false')
  await expect(menu.getByRole('link', { name: 'Prodotti', exact: true })).toBeHidden()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  )
})

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false })
  test('keeps all navigation links available', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    const menu = page.getByRole('navigation', { name: 'Principale' }).first()
    await expect(menu.getByRole('link', { name: 'Accessori' })).toBeVisible()
    await expect(menu.getByRole('button', { name: 'Menu', exact: true })).toBeHidden()
  })
})
