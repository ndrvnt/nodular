import { trace, type Span } from '@opentelemetry/api'
import pino, { type Logger } from 'pino'

export interface MetricSnapshot {
  readonly counters: Readonly<Record<string, number>>
}

export class Metrics {
  private readonly counters = new Map<string, number>()

  increment(name: string, value = 1): void {
    this.counters.set(name, (this.counters.get(name) ?? 0) + value)
  }

  snapshot(): MetricSnapshot {
    return { counters: Object.fromEntries(this.counters) }
  }
}

export function createLogger(): Logger {
  return pino({ level: process.env.LOG_LEVEL ?? 'info' })
}

export async function traced<T>(name: string, work: (span: Span) => Promise<T>): Promise<T> {
  const tracer = trace.getTracer('nodular')
  return tracer.startActiveSpan(name, async (span) => {
    try {
      return await work(span)
    } finally {
      span.end()
    }
  })
}
