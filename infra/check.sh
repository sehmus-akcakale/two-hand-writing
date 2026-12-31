#!/usr/bin/env bash
# Checks every configuration file with the program that reads it. Needs only Docker.
set -euo pipefail
cd "$(dirname "$0")/.."
# Git Bash on Windows would otherwise rewrite the container paths below.
export MSYS_NO_PATHCONV=1
root=$(pwd -W 2>/dev/null || pwd)

image() { grep -oE "image: $1:[^ ]+" compose.yaml | cut -d' ' -f2; }
check() {
  echo "== $1"
  shift
  docker run --rm "$@"
}

echo '== compose'
docker compose --profile monitoring --profile load config --quiet
docker compose -f compose.yaml -f compose.load.yaml config --quiet
docker compose -f compose.test.yaml config --quiet

for address in client-address.conf client-address.load.conf; do
  check "nginx with $address" --read-only --tmpfs /tmp:uid=101,gid=101 --user 101:101 \
    -v "$root/infra/nginx:/etc/nginx/site:ro" \
    -v "$root/infra/nginx/$address:/etc/nginx/site/client-address.conf:ro" \
    --entrypoint nginx "$(image nginx)" -t -c /etc/nginx/site/nginx.conf
done

prometheus=(-v "$root/infra/prometheus:/etc/prometheus:ro" -w /etc/prometheus/tests
  --entrypoint promtool "$(image prom/prometheus)")
check prometheus "${prometheus[@]}" check config /etc/prometheus/prometheus.yml
check 'alert tests' "${prometheus[@]}" test rules slo_test.yml slo_days_test.yml alerts_test.yml
check alertmanager -v "$root/infra/alertmanager:/config:ro" \
  --entrypoint amtool "$(image prom/alertmanager)" check-config /config/alertmanager.yml
check loki -v "$root/infra/loki:/etc/loki:ro" \
  "$(image grafana/loki)" -config.file=/etc/loki/config.yaml -verify-config
check alloy -v "$root/infra/alloy:/etc/alloy:ro" \
  "$(image grafana/alloy)" validate /etc/alloy/config.alloy
echo 'All configuration files are valid.'
