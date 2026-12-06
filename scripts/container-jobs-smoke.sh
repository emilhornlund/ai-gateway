#!/bin/sh
set -eu
engine=${CONTAINER_ENGINE:-docker}
image=${1:?expected local image}
dir=/var/lib/ai-gateway/jobs
volume=$("$engine" volume create)
id=
cleanup() {
  if [ -n "$id" ]; then "$engine" rm -f "$id" >/dev/null; fi
  "$engine" volume rm "$volume" >/dev/null
}
trap cleanup EXIT
# Seed only this disposable volume, with no host mounts or real credentials.
"$engine" run --rm -i --network none --read-only --cap-drop ALL --security-opt no-new-privileges -v "$volume:$dir" "$image" sh -c 'cat > /var/lib/ai-gateway/jobs/smoke.mjs' < "$(dirname "$0")/../test/fixtures/container-job-recovery.mjs"
id=$("$engine" run -d --init --network none --read-only --cap-drop ALL --security-opt no-new-privileges --memory 768m --pids-limit 128 --tmpfs /tmp:rw,nosuid,nodev,size=128m,mode=1777 -v "$volume:$dir" "$image" node "$dir/smoke.mjs")
attempt=0
until "$engine" exec "$id" test -s "$dir/accepted.json"; do
  attempt=$((attempt+1))
  if [ "$attempt" -ge 30 ]; then "$engine" logs "$id"; exit 1; fi
  sleep 1
done
"$engine" kill --signal KILL "$id" >/dev/null
"$engine" start "$id" >/dev/null
code=$(timeout 90 "$engine" wait "$id")
"$engine" logs "$id"
test "$code" = 0
