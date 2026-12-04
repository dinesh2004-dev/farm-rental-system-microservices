#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
LOGS_DIR="$ROOT_DIR/logs"
mkdir -p "$LOGS_DIR"

SKIP_BUILD=false
CLEAN=false
for arg in "$@"; do
  case "$arg" in
    --skip-build) SKIP_BUILD=true ;;
    --clean) CLEAN=true ;;
  esac
done

GOALS="install -DskipTests"
if [ "$CLEAN" = true ]; then
  GOALS="clean $GOALS"
fi

if [ "$SKIP_BUILD" = false ]; then
  if [ -x "$ROOT_DIR/mvnw" ]; then
    (cd "$ROOT_DIR" && ./mvnw $GOALS) || mvn $GOALS
  else
    (cd "$ROOT_DIR" && mvn $GOALS)
  fi
fi

PIDS=()
cleanup() {
  echo ""
  echo "Stopping all services..."
  for pid in "${PIDS[@]:-}"; do
    kill "$pid" 2>/dev/null || true
  done
  wait 2>/dev/null || true
}
trap cleanup EXIT INT TERM

start_service() {
  local name="$1"
  local jar="$ROOT_DIR/$name/target/$name-0.0.1-SNAPSHOT.jar"
  echo "Starting $name..."
  (cd "$ROOT_DIR/$name" && exec java -jar "$jar") > "$LOGS_DIR/$name.log" 2>&1 &
  PIDS+=($!)
}

start_service "eureka-server"
echo "Waiting for eureka-server on port 8761..."
for _ in $(seq 1 60); do
  if (echo >/dev/tcp/127.0.0.1/8761) 2>/dev/null; then
    break
  fi
  sleep 1
done

for svc in user-service equipment-service payment-service booking-service maps-service api-gateway; do
  start_service "$svc"
done

echo "All services started. Logs in $LOGS_DIR. Press Ctrl+C to stop."
wait

