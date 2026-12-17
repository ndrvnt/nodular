import { describe, expect, it } from 'vitest'

import { fromDateTimeLocal, toDateTimeLocal } from './date-time.js'

describe('site timezone date helpers', () => {
  it('converte un istante UTC nel fuso del sito', () => {
    expect(toDateTimeLocal('2026-01-15T09:30:00.000Z', 'Europe/Rome')).toBe('2026-01-15T10:30')
  })

  it('converte il valore datetime-local del sito in UTC', () => {
    expect(fromDateTimeLocal('2026-07-15T12:30', 'Europe/Rome')?.toISOString()).toBe(
      '2026-07-15T10:30:00.000Z',
    )
  })

  it('rifiuta un orario locale inesistente durante il cambio DST', () => {
    expect(fromDateTimeLocal('2026-03-29T02:30', 'Europe/Rome')).toBeUndefined()
  })
})
