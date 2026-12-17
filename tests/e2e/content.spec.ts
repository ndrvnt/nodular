import { expect, test } from '@playwright/test'

test('crea, pubblica e restituisce una pagina con fallback locale', async ({ request }) => {
  const create = await request.post('/api/admin/v1/content/page', {
    data: {
      locale: 'it-IT',
      slug: 'milestone-2',
      document: { title: 'Milestone 2' },
    },
  })

  expect(create.status()).toBe(201)
  const created = await create.json()

  const review = await request.post(`/api/admin/v1/content/page/${created.entry.id}/transition`, {
    data: { locale: 'it-IT', status: 'review', expectedVersion: 1 },
  })
  expect(review.ok()).toBe(true)

  const publish = await request.post(`/api/admin/v1/content/page/${created.entry.id}/transition`, {
    data: { locale: 'it-IT', status: 'published', expectedVersion: 1 },
  })
  expect(publish.ok()).toBe(true)

  const publicContent = await request.get('/api/public/v1/content/page/en-US/milestone-2')
  expect(publicContent.ok()).toBe(true)
  await expect(publicContent.json()).resolves.toMatchObject({
    resolvedLocale: 'it-IT',
    usedFallback: true,
  })
})
