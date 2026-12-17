function dateTimeParts(value: Date, timezone: string): Record<string, number> | undefined {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(value)
    const result: Record<string, number> = {}
    for (const part of parts) {
      if (part.type !== 'literal') result[part.type] = Number(part.value)
    }
    return result
  } catch {
    return undefined
  }
}

function validDateParts(parts: Record<string, number> | undefined): parts is {
  year: number
  month: number
  day: number
  hour: number
  minute: number
} {
  return Boolean(
    parts &&
    Number.isInteger(parts.year) &&
    Number.isInteger(parts.month) &&
    Number.isInteger(parts.day) &&
    Number.isInteger(parts.hour) &&
    Number.isInteger(parts.minute),
  )
}

function pad(value: number): string {
  return String(value).padStart(2, '0')
}

export function toDateTimeLocal(value: string | undefined, timezone: string): string {
  if (!value) return ''
  const date = new Date(value)
  if (!Number.isFinite(date.getTime())) return ''
  const parts = dateTimeParts(date, timezone)
  if (!validDateParts(parts)) return ''
  return `${parts.year}-${pad(parts.month)}-${pad(parts.day)}T${pad(parts.hour)}:${pad(parts.minute)}`
}

export function fromDateTimeLocal(value: string, timezone: string): Date | undefined {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value)
  if (!match) return undefined

  const [, yearText, monthText, dayText, hourText, minuteText] = match
  const year = Number(yearText)
  const month = Number(monthText)
  const day = Number(dayText)
  const hour = Number(hourText)
  const minute = Number(minuteText)
  const guess = Date.UTC(year, month - 1, day, hour, minute)
  const guessDate = new Date(guess)
  const guessParts = dateTimeParts(guessDate, timezone)
  if (!validDateParts(guessParts)) return undefined

  const representedAsUtc = Date.UTC(
    guessParts.year,
    guessParts.month - 1,
    guessParts.day,
    guessParts.hour,
    guessParts.minute,
  )
  const result = new Date(guess - (representedAsUtc - guess))
  const resultParts = dateTimeParts(result, timezone)
  if (
    !validDateParts(resultParts) ||
    resultParts.year !== year ||
    resultParts.month !== month ||
    resultParts.day !== day ||
    resultParts.hour !== hour ||
    resultParts.minute !== minute
  ) {
    return undefined
  }
  return result
}

export function formatDate(value: string, timezone: string): string {
  const date = new Date(value)
  if (!Number.isFinite(date.getTime())) return value
  try {
    return new Intl.DateTimeFormat('it-IT', {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone: timezone,
    }).format(date)
  } catch {
    return new Intl.DateTimeFormat('it-IT', {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(date)
  }
}
