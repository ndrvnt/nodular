import { createWorker } from '@nodular/queue'

const redisUrl = process.env.REDIS_URL ?? 'redis://localhost:6379'
const worker = createWorker(
  'nodular-events',
  async (job) => {
    console.info('Processed Nodular job', job.name, job.data)
  },
  { redisUrl, concurrency: Number(process.env.WORKER_CONCURRENCY ?? 2) },
)

const shutdown = async () => {
  await worker.close()
  process.exit(0)
}

process.once('SIGINT', shutdown)
process.once('SIGTERM', shutdown)
