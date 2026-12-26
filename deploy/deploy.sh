#!/bin/sh
set -eu
umask 077

APP_DIR=/opt/markai
RELEASE=$(CDPATH='' cd -- "$(dirname "$0")" && pwd)
IMAGE=${1:?Usage: deploy.sh <versioned-image> [registry-user]}
case "$IMAGE" in
  ghcr.io/markcxx/mark-ai:*) ;;
  *) echo "Unexpected image repository" >&2; exit 1 ;;
esac
printf '%s\n' "${IMAGE##*:}" | grep -Eq '^[a-f0-9]{40}$' || exit 1
test -s "$APP_DIR/.env.workbench"
test -s "$RELEASE/compose.yaml"
exec 9>"$APP_DIR/deploy.lock"
flock -n 9 || { echo "Another deployment is running" >&2; exit 1; }

compose() {
  image=$1
  spec=$2
  shift 2
  MARKAI_IMAGE="$image" docker compose --project-name markai --file "$spec" "$@"
}

# Keep the login scoped to this deployment, including during rollback.
if [ -n "${2:-}" ]; then
  DOCKER_CONFIG=$(mktemp -d)
  export DOCKER_CONFIG
  trap 'rm -rf "$DOCKER_CONFIG"' EXIT
  docker login ghcr.io --username "$2" --password-stdin
fi
docker pull "$IMAGE"
spec_next=$RELEASE/compose.yaml
compose "$IMAGE" "$spec_next" config --quiet

# Additive schema changes and read-only application checks run while the old site serves traffic.
compose "$IMAGE" "$spec_next" run --rm -T --no-deps app node --import tsx scripts/migrate.ts
compose "$IMAGE" "$spec_next" run --rm -T --no-deps app node --import tsx scripts/check-release.ts

prev=$(docker inspect --format '{{.Config.Image}}' markai 2>/dev/null || true)
if [ -n "$prev" ]; then
  test -s "$APP_DIR/compose.yaml"
  stamp=$(date -u +%Y%m%dT%H%M%SZ)
  snapshot=$APP_DIR/backups/$stamp
  mkdir -p "$snapshot"
  cp "$APP_DIR/compose.yaml" "$snapshot/compose.yaml"
  printf '%s\n' "$prev" > "$snapshot/previous-image"
fi

ready() {
  curl -fsS --max-time 15 http://127.0.0.1:3001/api/public/models | grep -q '"providers"'
}
if compose "$IMAGE" "$spec_next" up -d --no-build --wait --wait-timeout 100 app && ready; then
  install -m 600 "$spec_next" "$APP_DIR/compose.yaml.next"
  mv -f "$APP_DIR/compose.yaml.next" "$APP_DIR/compose.yaml"
  install -m 700 "$RELEASE/deploy.sh" "$APP_DIR/deploy.sh.next"
  mv -f "$APP_DIR/deploy.sh.next" "$APP_DIR/deploy.sh"
  echo "MarkAI is ready on 127.0.0.1:3001"
else
  if [ -n "$prev" ]; then
    echo "Release check failed, restoring previous service" >&2
    compose "$prev" "$snapshot/compose.yaml" up -d --no-build --wait --wait-timeout 100 app
  fi
  exit 1
fi
