#!/bin/zsh
set -e
unsetopt BGNICE
cd "$(dirname "$0")"
PORT=5512
if /usr/bin/curl -fsS "http://127.0.0.1:$PORT/" 2>/dev/null | /usr/bin/grep -qi 'CASH ON EXIT'; then
  /usr/bin/open "http://127.0.0.1:$PORT/"
  exit 0
fi
echo "CASH ON EXIT — Playtest"
echo "Keep this window open while playing. Press Control-C to stop."
/usr/bin/python3 -m http.server "$PORT" --bind 127.0.0.1 --directory dist &
SERVER_PID=$!
trap 'kill "$SERVER_PID" 2>/dev/null || true' EXIT INT TERM
for attempt in {1..30}; do
  if /usr/bin/curl -fsS "http://127.0.0.1:$PORT/" 2>/dev/null | /usr/bin/grep -qi 'CASH ON EXIT'; then
    /usr/bin/open "http://127.0.0.1:$PORT/"
    wait "$SERVER_PID"
    exit 0
  fi
  sleep 0.1
done
echo "The server did not start. Port $PORT may be in use."
exit 1
