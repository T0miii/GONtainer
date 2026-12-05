#!/usr/bin/env bash
set -euo pipefail

archive=$(realpath "${1:?Pass a package archive}")
registry=${2:?Pass an npm registry URL}
spec=$(tar -xOzf "$archive" package/package.json | node -pe 'const p = JSON.parse(require("fs").readFileSync(0)); `${p.name}@${p.version}`')
metadata=$(mktemp)
trap 'rm -f "$metadata"' EXIT
# A retry can encounter a version already published by the same run.
if npm view "$spec" dist --json --registry "$registry" > "$metadata"; then
  node --input-type=module - "$archive" "$metadata" <<'JS'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
const archive = readFileSync(process.argv[2])
const result = JSON.parse(readFileSync(process.argv[3]))
const dist = Array.isArray(result) ? result[0] : result
const matches = dist.integrity
  ? dist.integrity === `sha512-${createHash('sha512').update(archive).digest('base64')}`
  : dist.shasum === createHash('sha1').update(archive).digest('hex')
if (!matches) throw new Error('Registry already contains a different archive for this version')
JS
  echo "$spec is already published with the expected checksum"
else
  node -e "if (JSON.parse(require('fs').readFileSync(process.argv[1])).error?.code !== 'E404') process.exit(1)" "$metadata"
  npm publish "$archive" --ignore-scripts --registry "$registry" --tag latest "${@:3}"
fi
