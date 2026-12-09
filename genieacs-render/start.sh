#!/bin/sh
set -eu

: "${PORT:=10000}"
: "${GENIEACS_MONGODB_CONNECTION_URL:?Set GENIEACS_MONGODB_CONNECTION_URL to a persistent MongoDB database URI}"
: "${GENIEACS_NBI_TOKEN:?Set GENIEACS_NBI_TOKEN to a random secret of at least 40 characters}"

case "$GENIEACS_NBI_TOKEN" in
  *[!A-Za-z0-9_-]* ) echo "GENIEACS_NBI_TOKEN must use only letters, numbers, underscore, or hyphen" >&2; exit 1 ;;
esac
if [ "${#GENIEACS_NBI_TOKEN}" -lt 40 ]; then
  echo "GENIEACS_NBI_TOKEN must be at least 40 characters" >&2
  exit 1
fi

export GENIEACS_MONGODB_CONNECTION_URL
export GENIEACS_CWMP_INTERFACE=127.0.0.1
export GENIEACS_CWMP_PORT=7547
export GENIEACS_CWMP_WORKER_PROCESSES=1
export GENIEACS_NBI_INTERFACE=127.0.0.1
export GENIEACS_NBI_PORT=7557
export GENIEACS_NBI_WORKER_PROCESSES=1

envsubst '${PORT} ${GENIEACS_NBI_TOKEN}' < /etc/nginx/nginx.conf.template > /etc/nginx/nginx.conf

genieacs-cwmp &
CWMP_PID=$!
genieacs-nbi &
NBI_PID=$!
nginx -g 'daemon off;' &
NGINX_PID=$!

cleanup() {
  kill "$CWMP_PID" "$NBI_PID" "$NGINX_PID" 2>/dev/null || true
}
trap cleanup EXIT INT TERM

# Exit the container if any essential process exits.
while kill -0 "$CWMP_PID" 2>/dev/null && kill -0 "$NBI_PID" 2>/dev/null && kill -0 "$NGINX_PID" 2>/dev/null; do
  sleep 2
done
echo "A GenieACS process exited unexpectedly" >&2
exit 1
