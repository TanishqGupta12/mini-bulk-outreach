#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

echo "==> Starting MongoDB + RabbitMQ"
docker compose up -d mongo rabbitmq

if [[ ! -f .env ]]; then
  echo "==> Creating .env from .env.example"
  cp .env.example .env
else
  echo "==> .env already exists (skipping copy)"
fi

echo "==> Installing dependencies"
npm install

echo "==> Waiting for MongoDB + RabbitMQ to be healthy"
for i in {1..60}; do
  mongo_ok=$(docker compose ps --status running --format '{{.Service}} {{.Health}}' 2>/dev/null | grep -E '^mongo ' | grep -c healthy || true)
  rabbit_ok=$(docker compose ps --status running --format '{{.Service}} {{.Health}}' 2>/dev/null | grep -E '^rabbitmq ' | grep -c healthy || true)
  if [[ "$mongo_ok" -ge 1 && "$rabbit_ok" -ge 1 ]]; then
    break
  fi
  sleep 2
  if [[ "$i" -eq 60 ]]; then
    echo "Timed out waiting for mongo/rabbitmq health"
    exit 1
  fi
done

# npm only dies when we signal it. tsx/node (the process that binds the port)
# is a grandchild and keeps listening, so the next run hits EADDRINUSE.
kill_tree() {
  local pid="$1"
  local sig="${2:-TERM}"
  local child
  for child in $(pgrep -P "$pid" 2>/dev/null || true); do
    kill_tree "$child" "$sig"
  done
  kill -s "$sig" "$pid" 2>/dev/null || true
}

port_pids() {
  local port="$1"
  local pids=""
  if command -v lsof >/dev/null 2>&1; then
    pids=$(lsof -nP -tiTCP:"$port" -sTCP:LISTEN 2>/dev/null || true)
  fi
  if [[ -z "${pids//[$' \t\n']/}" ]] && command -v ss >/dev/null 2>&1; then
    pids=$(ss -lptn "sport = :${port}" 2>/dev/null | sed -n 's/.*pid=\([0-9][0-9]*\).*/\1/p' | sort -u || true)
  fi
  printf '%s\n' "$pids"
}

# tsx watch respawns the server if only the listener dies. Stop the npm/tsx parent too.
is_dev_cmd() {
  case "$1" in
    *node*|*npm*|*tsx*|*next*) return 0 ;;
    *) return 1 ;;
  esac
}

kill_dev_stack() {
  local pid="$1"
  local sig="${2:-TERM}"
  local parent cmd
  parent=$(ps -o ppid= -p "$pid" 2>/dev/null | tr -d ' ' || true)
  cmd=$(ps -p "$parent" -o args= 2>/dev/null || true)
  if [[ -n "$parent" && "$parent" != "1" ]] && is_dev_cmd "$cmd"; then
    kill_dev_stack "$parent" "$sig"
    return
  fi
  if [[ "$sig" == "TERM" ]]; then
    echo "==> Stopping leftover dev process pid ${pid}"
  fi
  kill_tree "$pid" "$sig"
}

free_port() {
  local port="$1"
  local pid cmd
  local found=0
  while read -r pid; do
    [[ -z "$pid" ]] && continue
    found=1
    cmd=$(ps -p "$pid" -o args= 2>/dev/null || true)
    if is_dev_cmd "$cmd"; then
      echo "==> Port ${port} is in use by pid ${pid} (leftover dev process)."
      kill_dev_stack "$pid"
    else
      echo "Port ${port} is in use by pid ${pid}: ${cmd:-unknown}"
      echo "Stop that process, then run this script again."
      exit 1
    fi
  done < <(port_pids "$port")

  if [[ "$found" -eq 0 ]]; then
    return 0
  fi

  local i
  for i in {1..25}; do
    if [[ -z "$(port_pids "$port" | tr -d '[:space:]')" ]]; then
      return 0
    fi
    sleep 0.2
  done

  echo "==> Port ${port} still busy; forcing stop"
  while read -r pid; do
    [[ -z "$pid" ]] && continue
    kill_dev_stack "$pid" KILL
  done < <(port_pids "$port")
}

pids=()
cleanup() {
  echo ""
  echo "==> Stopping api / worker / web"
  local pid
  for pid in "${pids[@]:-}"; do
    [[ -z "$pid" ]] && continue
    # setsid makes this pid the group leader, so the signal reaches npm and node.
    kill -- -"$pid" 2>/dev/null || kill_tree "$pid"
  done
  wait 2>/dev/null || true
}
trap cleanup EXIT INT TERM

echo "==> Freeing ports 4000 and 3000 if a previous run left them open"
free_port 4000
free_port 3000

start_service() {
  setsid "$@" &
  pids+=($!)
}

echo "==> Starting API (http://localhost:4000)"
start_service npm run dev:api

echo "==> Starting worker"
start_service npm run dev:worker

echo "==> Starting web (http://localhost:3000)"
start_service npm run dev:web

echo ""
echo "Dev stack running. Ctrl+C to stop api/worker/web (docker services stay up)."
wait
