#!/usr/bin/env bash
# Start or restart the development API (empties its in-memory rate-limit
# counters). Stops only the process group this script started itself, by id.
cd "$(dirname "$0")/../server" || exit 1
pidfile=../e2e/out/api.pid
mkdir -p ../e2e/out
if [ -f "$pidfile" ]; then
  pid=$(cat "$pidfile")
  kill -- "-$pid" 2>/dev/null
  for _ in $(seq 1 20); do kill -0 -- "-$pid" 2>/dev/null || break; sleep 0.5; done
fi
setsid nohup npx tsx src/index.ts >> ../e2e/out/api.log 2>&1 &
echo $! > "$pidfile"
for _ in $(seq 1 60); do curl -fsS http://localhost:4000/api/health >/dev/null 2>&1 && exit 0; sleep 0.5; done
exit 1
