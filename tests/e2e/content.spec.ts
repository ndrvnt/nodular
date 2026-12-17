import { randomUUID } from 'node:crypto'

import { expect, test } from '@playwright/test'

test('accede con invito, crea e pubblica una pagina HTML e JSON con fallback locale', async ({
  request,
  playwright,
  baseURL,
}) => {
  const slug = `pagina-${randomUUID()}`
  const title = 'Pagina di prova editoriale'
  const body = 'Contenuto pubblicato dal flusso editoriale.'
  const document = {
    title,
    body: {
      type: 'doc',
      content: [{ type: 'paragraph', content: [{ type: 'text', text: body }] }],
    },
  }

  const invite = await request.post('/api/admin/v1/auth/invites', {
    data: { email: `${slug}@example.test` },
  })
  expect(invite.status()).toBe(201)
  const { token } = await invite.json()
  const login = await request.post('/api/admin/v1/auth/login', { data: { token } })
  expect(login.status()).toBe(200)
  expect((await request.get('/api/admin/v1/auth/session')).status()).toBe(200)

  const create = await request.post('/api/admin/v1/content/page', {
    data: { locale: 'it-IT', slug, document },
  })
  expect(create.status()).toBe(201)
  const created = await create.json()
  expect(created).toMatchObject({
    localization: { locale: 'it-IT', slug, status: 'draft' },
    revision: { document },
  })

  // Un contesto indipendente verifica l'accesso pubblico senza cookie admin.
  const publicRequest = await playwright.request.newContext({ baseURL })
  try {
    const previewResponse = await request.post(
      `/api/admin/v1/content/page/${created.entry.id}/preview`,
      { data: { locale: 'it-IT' } },
    )
    expect(previewResponse.status()).toBe(200)
    const preview = await previewResponse.json()
    const draftHtml = await request.get(preview.url)
    expect(draftHtml.status()).toBe(200)
    expect(draftHtml.headers()['cache-control']).toBe('no-store')
    expect(draftHtml.headers()['x-robots-tag']).toContain('noindex')
    expect(await draftHtml.text()).toContain(`<p>${body}</p>`)
    expect((await publicRequest.get(preview.url)).status()).toBe(401)
    expect((await request.get(`${preview.url}tampered`)).status()).toBe(403)
    const wrongLocale = preview.url.replace('locale=it-IT', 'locale=en-US')
    expect((await request.get(wrongLocale)).status()).toBe(403)

    const jsonUrl = `/api/public/v1/content/page/it-IT/${slug}`
    expect((await publicRequest.get(jsonUrl)).status()).toBe(404)
    expect((await publicRequest.get(`/${slug}`)).status()).toBe(404)

    const transitionUrl = `/api/admin/v1/content/page/${created.entry.id}/transition`
    const review = await request.post(transitionUrl, {
      data: { locale: 'it-IT', status: 'review', expectedVersion: created.localization.version },
    })
    expect(review.status()).toBe(200)
    expect(await review.json()).toMatchObject({ localization: { status: 'review' } })
    expect((await publicRequest.get(jsonUrl)).status()).toBe(404)

    const publish = await request.post(transitionUrl, {
      data: { locale: 'it-IT', status: 'published', expectedVersion: created.localization.version },
    })
    expect(publish.status()).toBe(200)
    expect(await publish.json()).toMatchObject({ localization: { status: 'published' } })

    for (const locale of ['it-IT', 'en-US']) {
      const json = await publicRequest.get(`/api/public/v1/content/page/${locale}/${slug}`)
      expect(json.status()).toBe(200)
      expect(json.headers()['content-type']).toContain('application/json')
      expect(await json.json()).toMatchObject({
        resolvedLocale: 'it-IT',
        usedFallback: locale === 'en-US',
        revision: { document },
      })

      const html = await publicRequest.get(locale === 'it-IT' ? `/${slug}` : `/${locale}/${slug}`)
      expect(html.status()).toBe(200)
      expect(html.headers()['content-type']).toContain('text/html')
      const markup = await html.text()
      expect(markup).toContain(`<title>${title}</title>`)
      expect(markup).toContain(`<p>${body}</p>`)
    }
  } finally {
    await publicRequest.dispose()
  }
})
