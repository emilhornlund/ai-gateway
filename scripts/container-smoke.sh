#!/bin/sh
set -eu
engine=${CONTAINER_ENGINE:-docker}
image=${1:-ai-gateway:local}
id=$("$engine" run -d --init --network none --read-only --cap-drop ALL --security-opt no-new-privileges --memory 768m --pids-limit 128 --tmpfs /tmp:rw,nosuid,nodev,size=128m,mode=1777 "$image")
trap '"$engine" rm -f "$id" >/dev/null' EXIT
"$engine" exec "$id" node --input-type=module -e '
import assert from "node:assert/strict";
import {existsSync, readFileSync} from "node:fs";
import {rootCertificates} from "node:tls";
import {setTimeout} from "node:timers/promises";
assert.notEqual(process.getuid(),0);
assert.ok(rootCertificates.length > 0);
assert.ok(readFileSync("/etc/ssl/certs/ca-certificates.crt","utf8") === rootCertificates.join("\n") + "\n", "System CA bundle differs from pinned public roots");
for(const file of ["/app/.git","/app/.env","/app/.pnpm-store","/app/node_modules/vitest","/app/node_modules/typescript"]) assert.equal(existsSync(file),false);
for(let attempt=0;attempt<30;attempt++){
 try{if((await fetch("http://127.0.0.1:8080/api/v1/health")).ok)break;}catch{}
 await setTimeout(100);
}
for(const [path,status] of [["health",200],["ready",200],["capabilities",401]])assert.equal((await fetch("http://127.0.0.1:8080/api/v1/"+path)).status,status);
'
script_dir=$(dirname "$0")
"$engine" exec -i -w /app/scripts "$id" node --input-type=module < "$script_dir/check-container-generation.mjs"
"$engine" exec -i -w /app/scripts "$id" node --input-type=module < "$script_dir/check-codex-tools.mjs"
# Transfer the test worker through stdin; no repository or host mount is needed.
"$engine" exec -i "$id" sh -c 'umask 077; cat > /tmp/gateway-cancel-worker.mjs' < "$script_dir/../test/fixtures/container-codex-worker.mjs"
"$engine" exec -i -w /app/scripts "$id" node --input-type=module < "$script_dir/check-codex-cancellation.mjs"
"$engine" stop -t 10 "$id" >/dev/null
test "$("$engine" inspect --format '{{.State.ExitCode}}' "$id")" = 0
"$script_dir/container-jobs-smoke.sh" "$image"
