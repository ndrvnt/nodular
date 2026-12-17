#!/usr/bin/env bash

set -Eeuo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

LOG_DIR="$ROOT_DIR/.nodular/logs"
mkdir -p "$LOG_DIR"

SERVER_PID=""
ADMIN_PID=""
WORKER_PID=""

cleanup() {
  trap - EXIT INT TERM
  for pid in "$SERVER_PID" "$ADMIN_PID" "$WORKER_PID"; do
    if [[ -n "$pid" ]] && kill -0 "$pid" 2>/dev/null; then
      kill "$pid" 2>/dev/null || true
    fi
  done
}

trap cleanup EXIT INT TERM

require_command() {
  if ! command -v "$1" >/dev/null 2>&1; then
    echo "Errore: comando richiesto non trovato: $1" >&2
    exit 1
  fi
}

wait_for_port() {
  local host="$1"
  local port="$2"
  local label="$3"

  for _ in {1..30}; do
    if (echo >/dev/tcp/"$host"/"$port") >/dev/null 2>&1; then
      return 0
    fi
    sleep 1
  done

  echo "Errore: $label non disponibile su $host:$port" >&2
  exit 1
}

wait_for_postgres() {
  local container_id
  container_id="$("${COMPOSE[@]}" ps -q postgres)"
  if [[ -z "$container_id" ]]; then
    echo "Errore: container PostgreSQL non trovato" >&2
    exit 1
  fi

  for _ in {1..60}; do
    if [[ "$(docker inspect --format '{{.State.Health.Status}}' "$container_id" 2>/dev/null)" == "healthy" ]]; then
      return 0
    fi
    sleep 1
  done

  echo "Errore: PostgreSQL non è diventato healthy" >&2
  "${COMPOSE[@]}" logs --tail=40 postgres >&2
  exit 1
}

require_command node
require_command pnpm
require_command docker

if ! docker compose version >/dev/null 2>&1; then
  echo "Errore: Docker Compose non disponibile" >&2
  exit 1
fi

if [[ ! -f .env ]]; then
  cp .env.example .env
  echo "Creato .env da .env.example"
fi

set -a
source .env
set +a

export NODE_ENV="${NODE_ENV:-development}"
export PORT="${PORT:-3000}"
export CONTENT_STORAGE="postgres"
export AUTH_STORAGE="redis"
export DEMO_ADMIN_EMAIL="${DEMO_ADMIN_EMAIL:-admin@localhost.test}"

if [[ "$NODE_ENV" == "production" ]]; then
  echo "Errore: scripts/demo.sh è destinato allo sviluppo e non può essere eseguito con NODE_ENV=production" >&2
  exit 1
fi

if [[ ! -e packages/storage-postgres/node_modules/tsx || ! -e packages/storage-postgres/node_modules/postgres ]]; then
  echo "Installazione dipendenze..."
  pnpm install
fi

echo "Avvio PostgreSQL, Redis e storage S3..."
COMPOSE=(docker compose)
if docker compose up -d postgres redis minio >/dev/null 2>&1; then
  :
else
  echo "Rete bridge non disponibile: uso docker-compose.host.yml"
  docker compose down >/dev/null 2>&1 || true
  COMPOSE=(docker compose -f docker-compose.host.yml)
  "${COMPOSE[@]}" up -d
fi

wait_for_postgres
wait_for_port 127.0.0.1 5432 PostgreSQL
wait_for_port 127.0.0.1 6379 Redis
wait_for_port 127.0.0.1 9000 S3

echo "Applico le migrazioni..."
pnpm db:migrate

echo "Compilo i package necessari al server..."
pnpm --filter @nodular/server... build
pnpm --filter @nodular/worker... build
pnpm --filter @nodular/admin-sdk build

echo "Avvio server Nodular..."
pnpm --filter @nodular/server dev >"$LOG_DIR/server.log" 2>&1 &
SERVER_PID=$!

echo "Avvio worker..."
pnpm --filter @nodular/worker dev >"$LOG_DIR/worker.log" 2>&1 &
WORKER_PID=$!

echo "Avvio pannello admin..."
pnpm --filter @nodular/admin dev --host 0.0.0.0 >"$LOG_DIR/admin.log" 2>&1 &
ADMIN_PID=$!

wait_for_port 127.0.0.1 "$PORT" Nodular
wait_for_port 127.0.0.1 5173 Admin

echo "Creo l'invito amministratore demo..."
NODULAR_DEMO_URL="http://127.0.0.1:${PORT}" \
NODULAR_DEMO_EMAIL="$DEMO_ADMIN_EMAIL" \
node --input-type=module <<'NODE'
const response = await fetch(`${process.env.NODULAR_DEMO_URL}/api/admin/v1/auth/invites`, {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ email: process.env.NODULAR_DEMO_EMAIL }),
})
const body = await response.text()
let payload
try {
  payload = JSON.parse(body)
} catch {
  payload = undefined
}

if (!response.ok || typeof payload?.token !== 'string') {
  console.error(`Errore nella creazione dell'invito demo (${response.status}): ${body}`)
  process.exit(1)
}

console.log('')
console.log('Accesso demo Nodular')
console.log(`Email:  ${payload.email}`)
console.log(`Token:  ${payload.token}`)
console.log(`Admin:  http://localhost:5173`)
console.log('Il token è monouso: copialo nel pannello prima di chiudere questo terminale.')
NODE

echo
echo "Nodular è pronto."
echo "Server:  http://localhost:${PORT}"
echo "Admin:   http://localhost:5173"
echo "Health:  http://localhost:${PORT}/health/live"
echo "Log:     $LOG_DIR"
echo
echo "Premi Ctrl-C per fermare server, admin e worker. I container resteranno attivi."

wait
