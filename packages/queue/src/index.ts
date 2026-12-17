import { Queue, Worker, type Job, type Processor } from 'bullmq'
import { Redis as IORedis } from 'ioredis'

export interface QueueOptions {
  readonly redisUrl: string
  readonly prefix?: string
}

export function createQueueConnection(options: QueueOptions): IORedis {
  return new IORedis(options.redisUrl, { maxRetriesPerRequest: null })
}

export function createQueue<T>(name: string, options: QueueOptions): Queue<T> {
  return new Queue<T>(name, {
    connection: createQueueConnection(options),
    prefix: options.prefix ?? 'nodular:queue',
  })
}

export function createWorker<T>(
  name: string,
  processor: Processor<T>,
  options: QueueOptions & { readonly concurrency?: number },
): Worker<T> {
  return new Worker<T>(name, processor, {
    connection: createQueueConnection(options),
    prefix: options.prefix ?? 'nodular:queue',
    concurrency: options.concurrency ?? 1,
  })
}

export interface LeaderElector {
  tryBecomeLeader(): Promise<boolean>
  release(): Promise<void>
}

export class RedisLeaderElector implements LeaderElector {
  private readonly token = `${process.pid}:${Math.random().toString(36).slice(2)}`

  public constructor(
    private readonly redis: IORedis,
    private readonly key: string,
    private readonly ttlMs = 30_000,
  ) {}

  async tryBecomeLeader(): Promise<boolean> {
    const result = await this.redis.set(this.key, this.token, 'PX', this.ttlMs, 'NX')
    return result === 'OK'
  }

  async release(): Promise<void> {
    const current = await this.redis.get(this.key)
    if (current === this.token) await this.redis.del(this.key)
  }
}

export async function processJob<T>(
  job: Job<T>,
  handler: (data: T) => Promise<void>,
): Promise<void> {
  await handler(job.data)
}
