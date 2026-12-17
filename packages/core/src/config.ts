import { Type, type Static } from '@sinclair/typebox'
import { Value } from '@sinclair/typebox/value'

export const configSchema = Type.Object({
  nodeEnv: Type.Union([
    Type.Literal('development'),
    Type.Literal('test'),
    Type.Literal('production'),
  ]),
  port: Type.Integer({ minimum: 1, maximum: 65535 }),
  databaseUrl: Type.String({ minLength: 1 }),
  redisUrl: Type.String({ minLength: 1 }),
  sessionSecret: Type.String({ minLength: 32 }),
})

export type NodularConfig = Static<typeof configSchema>

export type Environment = Record<string, string | undefined>

export function loadConfig(environment: Environment = process.env): NodularConfig {
  const config = {
    nodeEnv: environment.NODE_ENV ?? 'development',
    port: Number(environment.PORT ?? 3000),
    databaseUrl: environment.DATABASE_URL ?? 'postgres://nodular:nodular@localhost:5432/nodular',
    redisUrl: environment.REDIS_URL ?? 'redis://localhost:6379',
    sessionSecret: environment.SESSION_SECRET ?? 'development-only-secret-change-me-32chars',
  }

  if (!Value.Check(configSchema, config)) {
    const errors = [...Value.Errors(configSchema, config)]
      .map((error) => `${error.path}: ${error.message}`)
      .join('; ')
    throw new Error(`Invalid Nodular configuration: ${errors}`)
  }

  return config as NodularConfig
}
