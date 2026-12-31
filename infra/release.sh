#!/usr/bin/env bash
# Puts newly built images of api and web into service without a pause: one by one, a new copy
# starts next to the old ones, and an old one stops when the new one is healthy. `docker compose up -d`
# replaces all copies at once, which takes the site down for some seconds.
#
#   GIT_COMMIT=$(git rev-parse --short HEAD) docker compose build
#   bash infra/release.sh
set -euo pipefail
cd "$(dirname "$0")/.."

echo '== database and lessons'
docker compose run --rm --no-deps migrate

for service in api web; do
  old=$(docker compose ps --quiet "$service")
  copies=$(wc -w <<<"$old")
  # One at a time: nginx tries two copies per request, so only one may be starting or stopping.
  for container in $old; do
    echo "== $service: replacing ${container:0:12}"
    docker compose up -d --no-build --no-deps --wait --no-recreate \
      --scale "$service=$((copies + 1))" "$service"
    sleep 6 # nginx looks up the addresses every 5 seconds
    docker stop "$container" >/dev/null
    docker rm "$container" >/dev/null
  done
done
docker compose ps api web
