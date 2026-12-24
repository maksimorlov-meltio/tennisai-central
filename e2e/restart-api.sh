#!/usr/bin/env bash
# Restart the development API (empties its in-memory rate-limit counters).
# A file, not an inline command: `pkill -f` must not match the calling shell.
cd "$(dirname "$0")/../server" || exit 1
pkill -f "[t]sx src/index.ts" || true
sleep 2
nohup npx tsx src/index.ts >> ../e2e/out/api.log 2>&1 &
for _ in $(seq 1 30); do curl -fsS http://localhost:4000/api/health >/dev/null && exit 0; sleep 1; done
exit 1
